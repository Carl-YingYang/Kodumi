// Kodumi backend - Edge Function: complete-game-master-setup
//
// Final step of the Game Master email verification lifecycle (open
// registration - no bootstrap or invite codes). The web dashboard /setup page
// calls this AFTER the Game Master:
//   1. opened the verification email link (invitation email for brand-new
//      accounts, magic-link ownership email for existing Player accounts),
//   2. got a session from the verification redirect,
//   3. set their password with supabase.auth.updateUser({ password }).
//
// This function is the ONLY place that grants the trusted 'teacher' role. It
// re-checks, through the admin API, that the caller is a real, VERIFIED auth
// user with a pending game_master_registrations row (created by
// register-game-master), then:
//   - refuses expired registrations (register again to receive a fresh email),
//   - promotes the caller's profile to 'teacher',
//   - marks the registration row completed (idempotent: after completion the
//     pending row no longer matches, so a retry can never re-promote).
//
// A Player account (or any random authenticated user) with no pending
// registration row is rejected - client-side role manipulation is impossible
// because profiles.role only changes here (service role) and the
// protect_profiles_role trigger blocks every other writer.
//
// Deploy:
//   supabase functions deploy complete-game-master-setup
// Config (supabase/config.toml): [functions.complete-game-master-setup]
// verify_jwt = true (the caller must carry their own Supabase session JWT).
//
// Call:
//   POST /functions/v1/complete-game-master-setup
//   Headers: Authorization: Bearer <session access token>, apikey: <anon key>
//   Body: {} (empty)
//   200 { status: 'ok' }
//   4xx/5xx { error: 'not_authenticated' | 'email_not_verified' |
//              'no_pending_registration' | 'registration_expired' |
//              'server_error' }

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

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors, status: 204 });
  }
  if (req.method !== 'POST') {
    return json({ error: 'not_authenticated' }, 405, cors);
  }

  const serverUrl = Deno.env.get('SUPABASE_URL');
  const secretKey = resolveSecretKey();
  if (!serverUrl || !secretKey) {
    return json({ error: 'server_error' }, 500, cors);
  }
  const admin = createClient(serverUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // ---- caller identity (from their own session JWT, re-fetched fresh) ----
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return json({ error: 'not_authenticated' }, 401, cors);
  }
  const { data: fetched, error: userError } = await admin.auth.admin.getUser(token);
  if (userError || !fetched?.user) {
    return json({ error: 'not_authenticated' }, 401, cors);
  }
  const user = fetched.user;
  const email = (user.email ?? '').trim().toLowerCase();

  // ---- requirement: the email must actually be verified ------------------
  // The session could predate a confirmation; always trust the admin API's
  // current confirmation state, never the JWT claims.
  if (!user.email_confirmed_at) {
    return json({ error: 'email_not_verified' }, 403, cors);
  }

  // ---- pending registration created by register-game-master --------------
  const { data: registration } = await admin
    .from('game_master_registrations')
    .select('id, mode, email, expires_at')
    .eq('user_id', user.id)
    .eq('status', 'invited')
    .maybeSingle();

  if (!registration) {
    return json({ error: 'no_pending_registration' }, 404, cors);
  }
  if ((registration.email as string).trim().toLowerCase() !== email) {
    return json({ error: 'no_pending_registration' }, 404, cors);
  }
  if (new Date(registration.expires_at as string).getTime() < Date.now()) {
    // Safe recovery: the person simply registers again on the dashboard and
    // receives a fresh verification email (the row is refreshed, never
    // consumed by an abandoned attempt).
    return json({ error: 'registration_expired' }, 410, cors);
  }

  // ---- trusted promotion to Game Master ----------------------------------
  const { error: promoteError } = await admin
    .from('profiles')
    .update({ role: 'teacher' })
    .eq('id', user.id);
  if (promoteError) {
    // Leave the pending row in place so the Game Master can simply retry.
    return json({ error: 'server_error' }, 500, cors);
  }

  // ---- completion (idempotency boundary) ---------------------------------
  await admin
    .from('game_master_registrations')
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('id', registration.id as string);

  return json({ status: 'ok' }, 200, cors);
});
