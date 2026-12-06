// Kodumi backend - Edge Function: register-game-master
//
// SIMPLE, SINGLE-STEP Game Master registration. Email verification is no
// longer part of the product flow at this stage: the Game Master chooses a
// password on the registration form itself and can sign in immediately.
//
// Server-only secrets used:
//   GM_WEB_ORIGINS  optional comma-separated allowed CORS origins;
//                   when unset the request origin is reflected (dev)
//
// Flow:
//   1. validate (display name, email, password >= 8 chars with letter+number)
//   2. rate limit (>= 8 attempts per IP per hour is refused)
//   3. auth.admin.createUser({ email, password, email_confirm: true }):
//        - email_confirm: true means the account is usable right away. This
//          is done server-side through the ADMIN API, so the behavior is
//          deterministic no matter how the hosted project's "Confirm email"
//          setting is configured - no email is expected, so no fake
//          "check your inbox" state can ever exist.
//        - the DB trigger (00002) creates the profile as 'student' first.
//   4. the service-role client promotes the fresh profile to 'teacher'
//      (the protect_profiles_role trigger from 00002 allows only trusted
//      service contexts to change roles). Registration IS the explicit
//      Game Master flow - nothing is silently promoted anywhere else.
//   5. if the role promotion unexpectedly fails, the account still exists as
//      a Player; the caller can sign in and use the explicit upgrade path
//      (upgrade_to_game_master RPC / dashboard upgrade screen) - recovery is
//      always possible, nothing is stranded.
//
// Legacy `code` payloads are still accepted but ignored (old clients).
//
// Deploy:
//   supabase functions deploy register-game-master
// Config (supabase/config.toml): [functions.register-game-master] verify_jwt = false
//
// Call:
//   POST /functions/v1/register-game-master
//   Headers: Content-Type: application/json, apikey: <anon key>
//   Body: { display_name, email, password }
//   200 { status: 'account_created', email }
//   4xx/5xx { error: 'missing_fields' | 'invalid_email' | 'bad_display_name'
//             | 'weak_password' | 'email_in_use' | 'rate_limited'
//             | 'server_error' }

import { createClient } from 'jsr:@supabase/supabase-js@2';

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

/** Same policy the dashboard enforces client-side: >= 8 chars, letter + number. */
function validPassword(password: string): boolean {
  return typeof password === 'string'
    && password.length >= 8
    && /[A-Za-z]/.test(password)
    && /[0-9]/.test(password);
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
  const password = typeof body.password === 'string' ? body.password : '';
  // `code` is accepted for old-client compatibility but no longer used:
  // registration is open, no bootstrap/invite code is required.

  // ---- input validation -------------------------------------------------
  if (!email || !displayName || !password) {
    return json({ error: 'missing_fields' }, 400, cors);
  }
  if (!validEmail(email)) {
    return json({ error: 'invalid_email' }, 400, cors);
  }
  if (displayName.length < 2 || displayName.length > 40) {
    return json({ error: 'bad_display_name' }, 400, cors);
  }
  if (!validPassword(password)) {
    return json({ error: 'weak_password' }, 400, cors);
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

  // ---- create the account (confirmed server-side, password chosen now) ---
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayName },
  });

  if (createError || !created?.user) {
    const err = createError as { code?: string; status?: number; message?: string } | null;
    const emailTaken =
      err?.code === 'email_exists' ||
      (err?.status === 422 && /already|registered|in use/i.test(err?.message ?? ''));
    if (emailTaken) {
      return json({ error: 'email_in_use' }, 409, cors);
    }
    const weak =
      err?.code === 'weak_password' ||
      (err?.status === 422 && /password/i.test(err?.message ?? ''));
    if (weak) {
      return json({ error: 'weak_password' }, 400, cors);
    }
    return json({ error: 'server_error' }, 500, cors);
  }

  // ---- trusted Game Master role assignment ------------------------------
  // The DB trigger created the profile as 'student'; promote the fresh
  // account to 'teacher' via the service role (trusted context). If this
  // step fails the account is NOT deleted - the caller can still sign in
  // and use the explicit upgrade path, so nobody is ever stranded.
  const { error: promoteError } = await admin
    .from('profiles')
    .update({ role: 'teacher' })
    .eq('id', created.user.id);

  return json(
    {
      status: 'account_created',
      email,
      role_promoted: !promoteError,
    },
    200,
    cors,
  );
});
