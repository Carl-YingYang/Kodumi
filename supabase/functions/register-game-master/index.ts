// Kodumi backend - Edge Function: register-game-master
//
// Public, controlled Game Master account provisioning. The web dashboard's
// "Create Game Master Account" page calls this endpoint; it never needs a
// secret key. Registration modes (Edge Function secrets, set with
// `supabase secrets set`):
//
//   GM_SIGNUP_MODE   'invite' (default) | 'bootstrap' | 'open'
//   GM_BOOTSTRAP_CODE  one-time bootstrap code for the FIRST Game Master
//                      (bootstrap mode refuses once a Game Master exists)
//   GM_WEB_ORIGINS   optional comma-separated allowed CORS origins;
//                    when unset the request origin is reflected (dev mode)
//
// Flow: validate -> rate limit -> verify mode/code -> admin createUser
// (display_name metadata only, never a role) -> the DB trigger creates the
// profile as Player -> this function promotes the fresh profile to
// 'teacher' with the service key -> on promotion failure the auth user is
// deleted so no half-provisioned account is left behind.
//
// Deploy:
//   supabase functions deploy register-game-master
// Config (supabase/config.toml): [functions.register-game-master] verify_jwt = false
//
// Call:
//   POST /functions/v1/register-game-master
//   Headers: Content-Type: application/json, apikey: <anon key>
//   Body: { display_name, email, password, code? }
//   200 { status: 'ok' } | { status: 'confirmation_pending' }
//   4xx { error: 'missing_fields' | 'weak_password' | 'invalid_email' |
//                'bad_display_name' | 'invalid_code' | 'expired_code' |
//                'used_code' | 'email_bound_mismatch' | 'email_in_use' |
//                'rate_limited' | 'signup_disabled' | 'server_error' }

import { createClient } from 'jsr:@supabase/supabase-js@2';

const PASSWORD_MIN = 8;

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

function validPassword(password: string): boolean {
  return password.length >= PASSWORD_MIN && /[A-Za-z]/.test(password) && /\d/.test(password);
}

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('cf-connecting-ip') ?? '';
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
  const password = body.password ?? '';
  const code = (body.code ?? '').trim().toUpperCase();

  // ---- input validation -------------------------------------------------
  if (!email || !password || !displayName || password.length < PASSWORD_MIN) {
    return json({ error: 'missing_fields' }, 400, cors);
  }
  if (!validEmail(email)) {
    return json({ error: 'invalid_email' }, 400, cors);
  }
  if (!validPassword(password)) {
    return json({ error: 'weak_password' }, 400, cors);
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
      // Bootstrap is strictly for the FIRST Game Master; afterwards invites only.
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
    if (invite.email && invite.email !== email) {
      return json({ error: 'email_bound_mismatch' }, 403, cors);
    }
    inviteId = invite.id as string;
  }

  // ---- account creation (server-trusted; never trust client role data) --
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    user_metadata: { display_name: displayName },
    // email confirmation stays governed by the project's auth settings
  });

  if (createError || !created?.user) {
    const err = createError as { code?: string; message?: string } | null;
    if (err && (err.code === 'email_exists' || /already|exists/i.test(err.message ?? ''))) {
      return json({ error: 'email_in_use' }, 409, cors);
    }
    return json({ error: 'server_error' }, 500, cors);
  }

  const userId = created.user.id;

  // ---- trusted promotion to Game Master ---------------------------------
  const { error: promoteError } = await admin
    .from('profiles')
    .update({ role: 'teacher' })
    .eq('id', userId);

  if (promoteError) {
    // Compensating cleanup: never leave a half-provisioned Game Master.
    await admin.auth.admin.deleteUser(userId);
    return json({ error: 'server_error' }, 500, cors);
  }

  // ---- consume the invitation (only after full success) ------------------
  if (inviteId) {
    await admin
      .from('game_master_invites')
      .update({ use_count: 1, used_by: userId, used_at: new Date().toISOString() })
      .eq('id', inviteId);
  }

  const pendingConfirmation = !created.user.email_confirmed_at;
  return json(
    { status: pendingConfirmation ? 'confirmation_pending' : 'ok' },
    200,
    cors,
  );
});
