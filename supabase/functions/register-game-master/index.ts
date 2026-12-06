// Kodumi backend - Edge Function: register-game-master
//
// Public, controlled Game Master account provisioning. The web dashboard's
// "Create Game Master Account" page calls this endpoint; it never needs a
// secret key. Registration modes (Edge Function secrets, set with
// `supabase secrets set`):
//
//   GM_SIGNUP_MODE   'invite' (default) | 'bootstrap' | 'open'
//   GM_BOOTSTRAP_CODE  one-time bootstrap code for the FIRST Game Master
//                      (bootstrap mode refuses once a VERIFIED Game Master
//                      exists - abandoned registrations never lock it)
//   GM_WEB_ORIGINS   optional comma-separated allowed CORS origins;
//                    when unset the request origin is reflected (dev mode)
//   GM_SETUP_REDIRECT_URL  optional full URL of the dashboard /setup page
//                    (e.g. https://your-dashboard-origin/setup). When set it
//                    is passed to the invitation email so the verification
//                    link lands directly on the password-setup page. When
//                    unset, Supabase Auth redirects to the project Site URL,
//                    which must point at the dashboard (the dashboard routes
//                    a pending Game Master session to /setup itself).
//
// Flow (real email verification lifecycle):
//   validate -> rate limit -> verify mode/code ->
//   auth.admin.inviteUserByEmail (Supabase Auth SENDS the invitation email;
//   no password is collected at registration - the Game Master sets one after
//   clicking the email link) -> if the invite API returns an already-confirmed
//   user, email confirmations are DISABLED on the project: the stranded
//   passwordless account is deleted and 'email_verification_disabled' is
//   returned (never a fake "check your email") -> a pending row is recorded
//   in game_master_registrations (service role) -> response
//   { status: 'verification_email_sent' } only after the invite request
//   succeeded.
//
// The trusted 'teacher' role is NOT granted here. The invite link lands on
// the dashboard /setup page where the Game Master sets a password, and the
// JWT-verified complete-game-master-setup Edge Function re-checks the email
// confirmation through the admin API before promoting the profile. Verified
// accounts therefore receive the role; unverified ones never do. Duplicate
// confirmed emails return 'email_in_use'; a still-unconfirmed email is
// re-invited (safe recovery for expired or abandoned registrations).
//
// Deploy:
//   supabase functions deploy register-game-master
// Config (supabase/config.toml): [functions.register-game-master] verify_jwt = false
//
// Call:
//   POST /functions/v1/register-game-master
//   Headers: Content-Type: application/json, apikey: <anon key>
//   Body: { display_name, email, code? }   (password is ignored for backward
//          compatibility - passwords are set on the /setup page)
//   200 { status: 'verification_email_sent', email }
//   4xx/5xx { error: 'missing_fields' | 'invalid_email' | 'bad_display_name' |
//              'invalid_code' | 'expired_code' | 'used_code' |
//              'email_bound_mismatch' | 'email_in_use' | 'rate_limited' |
//              'signup_disabled' | 'email_verification_disabled' |
//              'server_error' }

import { createClient } from 'jsr:@supabase/supabase-js@2';

const REGISTRATION_TTL_MS = 72 * 60 * 60 * 1000; // bootstrap / open mode row expiry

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

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function validEmail(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('cf-connecting-ip') ?? '';
}

/** Optional dashboard /setup redirect URL for the invitation email. */
function setupRedirectUrl(): string | null {
  const value = (Deno.env.get('GM_SETUP_REDIRECT_URL') ?? '').trim();
  return /^https?:\/\//.test(value) ? value : null;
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
  const code = (body.code ?? '').trim().toUpperCase();
  // NOTE: `password` is accepted (old clients) but intentionally IGNORED.
  // Passwords are set by the Game Master on the /setup page after verifying
  // the email link; registration never creates a password-bearing account.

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

  // ---- registration mode / code validation ------------------------------
  const mode = (Deno.env.get('GM_SIGNUP_MODE') ?? 'invite').toLowerCase();
  let inviteId: string | null = null;
  let inviteExpiresAt: string | null = null;

  if (mode === 'open') {
    // Explicitly configured open mode (development only, not recommended).
  } else if (mode === 'bootstrap') {
    const bootstrapCode = Deno.env.get('GM_BOOTSTRAP_CODE');
    if (!bootstrapCode) {
      return json({ error: 'signup_disabled' }, 403, cors);
    }
    const { count: teacherCount } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'teacher');
    if ((teacherCount ?? 0) > 0) {
      // Bootstrap is strictly for the FIRST Game Master. Because 'teacher'
      // is granted only after email verification (complete-game-master-
      // setup), this lock closes exactly when a real, verified Game Master
      // exists - an abandoned or expired registration can never consume it.
      return json({ error: 'invalid_code' }, 403, cors);
    }
    if (!code || !constantTimeEqual(code, bootstrapCode.trim().toUpperCase())) {
      return json({ error: 'invalid_code' }, 403, cors);
    }
  } else {
    // invite mode (default)
    if (!code) {
      return json({ error: 'invalid_code' }, 403, cors);
    }
    const { data: invite, error: inviteError } = await admin
      .from('game_master_invites')
      .select('id, email, max_uses, use_count, expires_at')
      .eq('code', code)
      .maybeSingle();
    if (inviteError || !invite) {
      return json({ error: 'invalid_code' }, 403, cors);
    }
    if (new Date(invite.expires_at as string).getTime() < Date.now()) {
      return json({ error: 'expired_code' }, 403, cors);
    }
    if ((invite.use_count as number) >= (invite.max_uses as number)) {
      return json({ error: 'used_code' }, 403, cors);
    }
    if (invite.email && invite.email.toLowerCase() !== email) {
      return json({ error: 'email_bound_mismatch' }, 403, cors);
    }
    inviteId = invite.id as string;
    inviteExpiresAt = invite.expires_at as string;
  }

  // ---- invitation email (real verification; no silent auto-confirm) -----
  // Supabase Auth sends the invitation email itself. admin.createUser()
  // (the previous implementation) never sends email and was the root cause
  // of the fake "Check your email" state.
  const redirectTo = setupRedirectUrl();
  const inviteOptions: { data: Record<string, string>; redirectTo?: string } = {
    data: { display_name: displayName },
  };
  if (redirectTo) inviteOptions.redirectTo = redirectTo;

  const { data: invited, error: inviteEmailError } = await admin.auth.admin.inviteUserByEmail(
    email,
    inviteOptions,
  );

  if (inviteEmailError || !invited?.user) {
    const err = inviteEmailError as { code?: string; status?: number; message?: string } | null;
    const alreadyRegistered =
      err?.code === 'email_exists' ||
      (err?.status === 422 && /already|registered|in use/i.test(err?.message ?? ''));
    if (alreadyRegistered) {
      return json({ error: 'email_in_use' }, 409, cors);
    }
    return json({ error: 'server_error' }, 500, cors);
  }

  // Autoconfirm guard: when the project has email confirmations DISABLED,
  // inviteUserByEmail silently confirms the user and sends NO email. The
  // returned account would be confirmed yet passwordless (unsignable, never
  // promoted). Never report success for that: clean it up and tell the
  // operator to enable email confirmations.
  if (invited.user.email_confirmed_at) {
    await admin.auth.admin.deleteUser(invited.user.id);
    return json({ error: 'email_verification_disabled' }, 503, cors);
  }

  // ---- record / refresh the pending registration -------------------------
  // The invite is NOT consumed here - only complete-game-master-setup
  // consumes it after the email is verified, so an abandoned registration
  // leaves the code (and the bootstrap slot) usable.
  const nowIso = new Date().toISOString();
  const expiresAt =
    inviteExpiresAt ?? new Date(Date.now() + REGISTRATION_TTL_MS).toISOString();
  const { data: pending } = await admin
    .from('game_master_registrations')
    .select('id')
    .eq('status', 'invited')
    .eq('email', email)
    .maybeSingle();

  if (pending?.id) {
    // Re-registration (recovery for expired/abandoned invites): refresh the
    // user id, expiry and invite binding so the newest email works.
    await admin
      .from('game_master_registrations')
      .update({
        mode,
        display_name: displayName,
        user_id: invited.user.id,
        invite_id: inviteId,
        invite_sent_at: nowIso,
        expires_at: expiresAt,
      })
      .eq('id', pending.id);
  } else {
    await admin.from('game_master_registrations').insert({
      mode,
      email,
      display_name: displayName,
      user_id: invited.user.id,
      invite_id: inviteId,
      invite_sent_at: nowIso,
      expires_at: expiresAt,
    });
  }

  // Success: the invitation email delivery request actually succeeded.
  return json({ status: 'verification_email_sent', email }, 200, cors);
});
