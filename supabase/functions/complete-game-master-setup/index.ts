// Kodumi backend - Edge Function: complete-game-master-setup
//
// Final step of the Game Master email verification lifecycle. The web
// dashboard /setup page calls this AFTER the Game Master:
//   1. opened the invitation email link (email verified by Supabase Auth),
//   2. got a session from the verification redirect,
//   3. set their password with supabase.auth.updateUser({ password }).
//
// This function is the ONLY place that grants the trusted 'teacher' role in
// the invitation flow. It re-checks, through the admin API, that the caller
// is a real, VERIFIED auth user with a pending game_master_registrations row
// (created by register-game-master), then:
//   - bootstrap mode: refuses if any Game Master already exists (the
//     bootstrap slot closes exactly when the first Game Master completes),
//   - invite mode: re-validates the invite (exists, unexpired, uses left,
//     email binding) and consumes one use,
//   - promotes the caller's profile to 'teacher',
//   - marks the registration row completed.
//
// A Player account (or any random authenticated user) has no pending
// registration row and is rejected. An expired/abandoned registration is
// refused; the Game Master simply registers again (re-invite) - the
// bootstrap code stays available until a verified Game Master completes.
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
//              'invite_expired' | 'invite_exhausted' | 'bootstrap_closed' |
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
    .select('id, mode, email, invite_id, expires_at')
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
    return json({ error: 'registration_expired' }, 410, cors);
  }

  // ---- mode-specific trusted checks --------------------------------------
  let inviteRow: { id: string; use_count: number; max_uses: number } | null = null;

  if (registration.mode === 'bootstrap') {
    const { count: teacherCount } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'teacher');
    if ((teacherCount ?? 0) > 0) {
      // Only the first, fully provisioned Game Master completes bootstrap.
      return json({ error: 'bootstrap_closed' }, 403, cors);
    }
  } else if (registration.mode === 'invite') {
    if (!registration.invite_id) {
      return json({ error: 'no_pending_registration' }, 404, cors);
    }
    const { data: invite } = await admin
      .from('game_master_invites')
      .select('id, email, max_uses, use_count, expires_at')
      .eq('id', registration.invite_id as string)
      .maybeSingle();
    if (!invite) {
      return json({ error: 'no_pending_registration' }, 404, cors);
    }
    if (new Date(invite.expires_at as string).getTime() < Date.now()) {
      return json({ error: 'invite_expired' }, 410, cors);
    }
    if ((invite.use_count as number) >= (invite.max_uses as number)) {
      return json({ error: 'invite_exhausted' }, 410, cors);
    }
    if (invite.email && (invite.email as string).trim().toLowerCase() !== email) {
      return json({ error: 'no_pending_registration' }, 404, cors);
    }
    inviteRow = invite as { id: string; use_count: number; max_uses: number };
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

  // ---- consume the invitation (only after full success) ------------------
  if (inviteRow) {
    await admin
      .from('game_master_invites')
      .update({
        use_count: (inviteRow.use_count as number) + 1,
        used_by: user.id,
        used_at: new Date().toISOString(),
      })
      .eq('id', inviteRow.id);
  }

  await admin
    .from('game_master_registrations')
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('id', registration.id as string);

  return json({ status: 'ok' }, 200, cors);
});
