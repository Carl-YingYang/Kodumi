// Kodumi backend - Edge Function: register-game-master
//
// OPEN Game Master registration - no bootstrap code, no invite code. Anyone
// with a valid email address can register as a Game Master. The web
// dashboard's "Create Game Master Account" page calls this endpoint; it never
// needs a secret key. (The GM_SIGNUP_MODE / GM_BOOTSTRAP_CODE environment
// variables are intentionally GONE - registration no longer depends on them.
// Existing Game Master invite codes, Player join codes and Game access codes
// are separate platform features and remain untouched.)
//
// Server-only secrets used:
//   GM_WEB_ORIGINS         optional comma-separated allowed CORS origins;
//                          when unset the request origin is reflected (dev)
//   GM_SETUP_REDIRECT_URL  optional full URL of the dashboard /setup page
//                          (e.g. https://your-dashboard-origin/setup). When
//                          set it is passed to verification emails so the
//                          link lands directly on the password-setup page.
//                          When unset, Supabase Auth redirects to the project
//                          Site URL (the dashboard routes a pending Game
//                          Master session to /setup itself).
//
// Flow (real email verification lifecycle; no silent auto-confirm):
//   1. validate -> rate limit (>= 8 attempts per IP per hour is refused)
//   2. NEW email: auth.admin.inviteUserByEmail - Supabase Auth SENDS the
//      invitation email itself. No password is collected at registration;
//      the Game Master sets one after clicking the email link. If the invite
//      API returns an already-confirmed user, email confirmations are
//      DISABLED on the project: the stranded passwordless account is deleted
//      and 'email_verification_disabled' is returned (never a fake "check
//      your email").
//   3. EXISTING email (already an auth user):
//        - already a verified Game Master -> 'email_in_use' (sign in instead)
//        - Player account -> secure ownership-verified upgrade path:
//          the pending registration is bound to the existing user id and a
//          REAL magic-link email is sent through the public /otp endpoint
//          (create_user: false, so it only ever emails EXISTING accounts).
//          The magic link signs the owner in; the dashboard routes the
//          pending session to /setup where they confirm the password and
//          complete-game-master-setup promotes the verified account. The
//          account, its progress and its role are never overwritten silently.
//   4. a pending row is recorded in game_master_registrations (service role)
//      and the response { status: ... } is only returned after an email
//      delivery request actually succeeded.
//
// The trusted 'teacher' role is NOT granted here. Verification links land on
// the dashboard /setup page, and the JWT-verified complete-game-master-setup
// Edge Function re-checks the email confirmation through the admin API before
// promoting the profile. Verified accounts receive the role; unverified ones
// never do.
//
// Deploy:
//   supabase functions deploy register-game-master
// Config (supabase/config.toml): [functions.register-game-master] verify_jwt = false
//
// Call:
//   POST /functions/v1/register-game-master
//   Headers: Content-Type: application/json, apikey: <anon key>
//   Body: { display_name, email }   (password is ignored for backward
//         compatibility - passwords are set on the /setup page)
//   200 { status: 'verification_email_sent' | 'ownership_verification_sent',
//         email }
//   4xx/5xx { error: 'missing_fields' | 'invalid_email' | 'bad_display_name' |
//              'email_in_use' | 'rate_limited' | 'email_verification_disabled'
//              | 'ownership_email_failed' | 'server_error' }

import { createClient } from 'jsr:@supabase/supabase-js@2';

const REGISTRATION_TTL_MS = 72 * 60 * 60 * 1000;

function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', ...cors },
    status,
  });
}

function corsHeaders(req: Request): Record<string, string> {
  const configured = (Deno.env.get('GM_WEB_ORIGINS') ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const origin = req.headers.get('Origin') ?? '';
  const allow = configured.length === 0 || configured.includes(origin) ? origin : '';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'Content-Type, apikey, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

/** Resolves the server-only secret key from the current Supabase key maps. */
function resolveSecretKey(): string | null {
  const mapRaw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (mapRaw) {
    try {
      const map = JSON.parse(mapRaw) as Record<string, string>;
      const value = map.default ?? Object.values(map)[0];
      if (value) return value;
    } catch {
      // fall through to legacy variables
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SERVICE_ROLE_KEY') ?? null;
}

function validEmail(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('cf-connecting-ip') ?? '';
}

/** Optional dashboard /setup redirect URL for verification emails. */
function setupRedirectUrl(): string | null {
  const value = (Deno.env.get('GM_SETUP_REDIRECT_URL') ?? '').trim();
  return /^https?:\/\//.test(value) ? value : null;
}

interface RegistrationRowUpdate {
  mode: string;
  display_name: string;
  user_id: string;
  invite_id: string | null;
  invite_sent_at: string;
  expires_at: string;
}

async function recordPendingRegistration(
  admin: ReturnType<typeof createClient>,
  email: string,
  payload: Omit<RegistrationRowUpdate, 'invite_id'> & { invite_id: string | null },
): Promise<void> {
  const { data: pending } = await admin
    .from('game_master_registrations')
    .select('id')
    .eq('status', 'invited')
    .eq('email', email)
    .maybeSingle();

  if (pending?.id) {
    // Re-registration (recovery for expired/abandoned registrations): refresh
    // the user id, expiry and display name so the newest email works.
    await admin
      .from('game_master_registrations')
      .update(payload)
      .eq('id', pending.id);
  } else {
    await admin.from('game_master_registrations').insert({ email, ...payload });
  }
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors, status: 204 });
  }
  if (req.method !== 'POST') {
    return json({ error: 'missing_fields' }, 405, cors);
  }

  const serverUrl = Deno.env.get('SUPABASE_URL');
  const secretKey = resolveSecretKey();
  if (!serverUrl || !secretKey) {
    return json({ error: 'server_error' }, 500, cors);
  }
  const admin = createClient(serverUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let body: { display_name?: string; email?: string; password?: string; code?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'missing_fields' }, 400, cors);
  }

  const displayName = (body.display_name ?? '').trim();
  const email = (body.email ?? '').trim().toLowerCase();
  // NOTE: `password`/`code` are accepted (old clients) but intentionally
  // IGNORED. Passwords are set by the Game Master on the /setup page after
  // verifying the email link; codes are no longer part of registration.

  // ---- input validation -------------------------------------------------
  if (!email || !displayName) {
    return json({ error: 'missing_fields' }, 400, cors);
  }
  if (!validEmail(email)) {
    return json({ error: 'invalid_email' }, 400, cors);
  }
  if (displayName.length < 2 || displayName.length > 40) {
    return json({ error: 'bad_display_name' }, 400, cors);
  }

  // ---- rate limiting (per IP, one hour window) --------------------------
  const ip = clientIp(req);
  const { count: recent } = await admin
    .from('gm_registration_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('ip', ip)
    .gt('attempted_at', new Date(Date.now() - 60 * 60 * 1000).toISOString());
  if ((recent ?? 0) >= 8) {
    return json({ error: 'rate_limited' }, 429, cors);
  }
  await admin.from('gm_registration_attempts').insert({ ip });

  const redirectTo = setupRedirectUrl();
  const expiresAt = new Date(Date.now() + REGISTRATION_TTL_MS).toISOString();

  // ---- attempt the invitation email first -------------------------------
  // Supabase Auth sends the invitation email itself. admin.createUser()
  // never sends email and caused the historical fake "Check your email".
  const inviteOptions: { data: Record<string, string>; redirectTo?: string } = {
    data: { display_name: displayName },
  };
  if (redirectTo) inviteOptions.redirectTo = redirectTo;

  const { data: invited, error: inviteEmailError } = await admin.auth.admin.inviteUserByEmail(
    email,
    inviteOptions,
  );

  if (!inviteEmailError && invited?.user) {
    // Autoconfirm guard: when the project has email confirmations DISABLED,
    // inviteUserByEmail silently confirms the user and sends NO email. The
    // returned account would be confirmed yet passwordless (unsignable,
    // never promoted). Never report success for that: clean it up and tell
    // the operator to enable email confirmations.
    if (invited.user.email_confirmed_at) {
      await admin.auth.admin.deleteUser(invited.user.id);
      return json({ error: 'email_verification_disabled' }, 503, cors);
    }

    await recordPendingRegistration(admin, email, {
      mode: 'open',
      display_name: displayName,
      user_id: invited.user.id,
      invite_id: null,
      invite_sent_at: new Date().toISOString(),
      expires_at: expiresAt,
    });

    // Success: the invitation email delivery request actually succeeded.
    return json({ status: 'verification_email_sent', email }, 200, cors);
  }

  // ---- invitation failed: is this an already-registered email? -----------
  const err = inviteEmailError as { code?: string; status?: number; message?: string } | null;
  const alreadyRegistered =
    err?.code === 'email_exists' ||
    (err?.status === 422 && /already|registered|in use/i.test(err?.message ?? ''));
  if (!alreadyRegistered) {
    return json({ error: 'server_error' }, 500, cors);
  }

  // ---- existing account: identify it and its role ------------------------
  // admin.generateLink does NOT send an email, but it reliably looks the
  // account up by email and returns it - we only use it for the lookup here.
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  if (linkError || !link?.user) {
    return json({ error: 'email_in_use' }, 409, cors);
  }
  const existingUser = link.user;

  // Already a verified Game Master? Point them at sign-in instead.
  const { data: existingProfile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', existingUser.id)
    .maybeSingle();
  if ((existingProfile?.role as string | undefined) === 'teacher') {
    return json({ error: 'email_in_use' }, 409, cors);
  }

  // ---- secure ownership-verified upgrade path (Player -> Game Master) ----
  // Send a REAL magic-link email through the public /otp endpoint with
  // create_user: false (it only ever emails EXISTING accounts - unknown
  // emails are refused, so this can never create or confirm anything new).
  // The `redirect_to` header steers the link onto the dashboard /setup page.
  const otpResponse = await fetch(`${serverUrl}/auth/v1/otp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: secretKey,
      ...(redirectTo ? { redirect_to: redirectTo } : {}),
    },
    body: JSON.stringify({ email, create_user: false }),
  });

  if (!otpResponse.ok) {
    // 429-ish (per-address resend limit) or provider trouble: be honest and
    // let the person retry in a minute. Never claim an email was sent.
    return json({ error: 'ownership_email_failed' }, 503, cors);
  }

  await recordPendingRegistration(admin, email, {
    mode: 'open',
    display_name: displayName,
    user_id: existingUser.id,
    invite_id: null,
    invite_sent_at: new Date().toISOString(),
    expires_at: expiresAt,
  });

  // The existing account keeps its progress and password history; the magic
  // link verifies ownership and the /setup flow completes the upgrade.
  return json({ status: 'ownership_verification_sent', email }, 200, cors);
});
