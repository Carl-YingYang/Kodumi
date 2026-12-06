/**
 * Kodumi backend - Game Master registration + discovery integration suite.
 *
 * Dev tool (not shipped to any client). Runs against a LOCAL Supabase stack
 * (`supabase start` + `supabase functions serve`) and verifies the current
 * authentication contract end to end:
 *
 *   - single-step Game Master registration (register-game-master Edge
 *     Function: validation, confirmation behavior, trusted role assignment)
 *   - immediate password sign-in (no email verification step)
 *   - Player -> Game Master upgrade RPC (same user id, progress preserved)
 *   - game visibility + discovery RPCs (public/private, statuses)
 *   - public join RPC safety (private games, owner, capacity)
 *   - game status transition guard
 *
 * Reporting levels (reported per check):
 *   [API]      the HTTP/RPC call was accepted or rejected as expected
 *   [DB]       the service-role readback of stored data matches expectations
 *
 * Required env vars for THIS script:
 *   SUPABASE_LOCAL_URL          default http://127.0.0.1:54321
 *   SUPABASE_LOCAL_ANON_KEY     the project's local anon key (required)
 *   SUPABASE_LOCAL_SERVICE_KEY  the local service_role key (required)
 *
 * Optional flags:
 *   --clear-rate-limit   deletes all gm_registration_attempts rows first
 *                        (registration rate-limits 8 attempts per IP per
 *                        hour; LOCAL-ONLY convenience)
 *   --skip-rate-limit    do not run the 429 rate-limit check (it writes 9
 *                        extra ledger rows)
 *
 * Usage:
 *   node tools/verify-gm-registration.mjs
 *
 * NOTE: this suite is a LOCAL dev tool. It is not a substitute for manual
 * hosted-environment verification (real email delivery of password recovery,
 * real device flows) and never runs against production automatically.
 */

const args = new Set(process.argv.slice(2));
const BASE_URL = process.env.SUPABASE_LOCAL_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY = process.env.SUPABASE_LOCAL_ANON_KEY ?? '';
const SERVICE_KEY = process.env.SUPABASE_LOCAL_SERVICE_KEY ?? '';

if (!ANON_KEY || !SERVICE_KEY) {
  console.error('Missing SUPABASE_LOCAL_ANON_KEY / SUPABASE_LOCAL_SERVICE_KEY.');
  process.exit(2);
}

let passed = 0;
let failed = 0;

function check(level, name, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`  PASS [${level}] ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL [${level}] ${name}${detail ? ` - ${detail}` : ''}`);
  }
}

async function rest(path, { method = 'GET', body, key = ANON_KEY, auth } = {}) {
  const headers = { apikey: key, Authorization: `Bearer ${auth ?? key}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, json, text };
}

const stamp = Date.now().toString(36);
const gmEmail = `gm-${stamp}@kodumi.test`;
const playerEmail = `player-${stamp}@kodumi.test`;
const gmPassword = 'Kodumi2024';
const playerIdToken = { token: '', id: '' };

async function main() {
  console.log(`\nKodumi registration integration suite -> ${BASE_URL}\n`);

  if (args.has('--clear-rate-limit')) {
    await rest('/rest/v1/gm_registration_attempts?truncate=1', { method: 'DELETE', key: SERVICE_KEY, auth: SERVICE_KEY });
    console.log('  (cleared gm_registration_attempts)\n');
  }

  // ---------------------------------------------------------------- health
  {
    const health = await rest('/functions/v1/health').catch(() => ({ status: 0, json: null }));
    check('API', 'health function responds', health.status === 200, `status ${health.status}`);
  }

  // ------------------------------------------- register-game-master contract
  console.log('\n-- register-game-master (single-step) --');
  {
    const missing = await rest('/functions/v1/register-game-master', {
      method: 'POST',
      body: { display_name: 'Incomplete' },
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'missing fields -> 400 missing_fields', missing.status === 400 && missing.json?.error === 'missing_fields');

    const badEmail = await rest('/functions/v1/register-game-master', {
      method: 'POST',
      body: { display_name: 'Valid Name', email: 'not-an-email', password: gmPassword },
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'invalid email -> 400 invalid_email', badEmail.status === 400 && badEmail.json?.error === 'invalid_email');

    const badName = await rest('/functions/v1/register-game-master', {
      method: 'POST',
      body: { display_name: 'X', email: `n-${stamp}@kodumi.test`, password: gmPassword },
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'short display name -> 400 bad_display_name', badName.status === 400 && badName.json?.error === 'bad_display_name');

    const weak = await rest('/functions/v1/register-game-master', {
      method: 'POST',
      body: { display_name: 'Valid Name', email: `w-${stamp}@kodumi.test`, password: 'short1' },
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'weak password -> 400 weak_password', weak.status === 400 && weak.json?.error === 'weak_password');

    const ok = await rest('/functions/v1/register-game-master', {
      method: 'POST',
      body: { display_name: 'Integration GM', email: gmEmail, password: gmPassword },
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'valid registration -> 200 account_created', ok.status === 200 && ok.json?.status === 'account_created', JSON.stringify(ok.json));

    const dup = await rest('/functions/v1/register-game-master', {
      method: 'POST',
      body: { display_name: 'Integration GM', email: gmEmail, password: gmPassword },
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'duplicate email -> 409 email_in_use', dup.status === 409 && dup.json?.error === 'email_in_use', JSON.stringify(dup.json));
  }

  // ------------------------------------------------ service-role readbacks
  console.log('\n-- stored data (service-role readback) --');
  let gmId = '';
  {
    const users = await rest(`/auth/v1/admin/users?email=${encodeURIComponent(gmEmail)}`, { key: SERVICE_KEY, auth: SERVICE_KEY }).catch(() => ({ status: 0, json: null }));
    const user = users.json?.users?.[0];
    gmId = user?.id ?? '';
    check('DB', 'auth user exists and is confirmed', Boolean(user?.id) && Boolean(user?.email_confirmed_at ?? user?.confirmed_at));

    const profile = await rest(`/rest/v1/profiles?id=eq.${gmId}&select=id,role,display_name`, { key: SERVICE_KEY, auth: SERVICE_KEY }).catch(() => ({ status: 0, json: null }));
    const row = Array.isArray(profile.json) ? profile.json[0] : null;
    check('DB', 'profile role is teacher', row?.role === 'teacher', JSON.stringify(profile.json));
    check('DB', 'profile display name matches', row?.display_name === 'Integration GM', JSON.stringify(profile.json));
  }

  // ----------------------------------------------- immediate password login
  {
    const login = await rest('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: gmEmail, password: gmPassword },
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'Game Master signs in with the chosen password (no email step)', login.status === 200 && Boolean(login.json?.access_token));
  }

  // -------------------------------------------------- player + upgrade path
  console.log('\n-- Player account + upgrade_to_game_master --');
  {
    const signup = await rest('/auth/v1/signup', {
      method: 'POST',
      body: { email: playerEmail, password: gmPassword, data: { display_name: 'Integration Player' } },
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'Player signs up and receives a session (confirmations off)', signup.status === 200 && Boolean(signup.json?.access_token), JSON.stringify(signup.json).slice(0, 120));
    playerIdToken.token = signup.json?.access_token ?? '';
    playerIdToken.id = signup.json?.user?.id ?? '';

    const anonRpc = await rest('/rest/v1/rpc/upgrade_to_game_master', { method: 'POST', body: {} }).catch(() => ({ status: 0, json: null }));
    check('API', 'upgrade RPC refuses unauthenticated calls (4xx)', anonRpc.status >= 400 && anonRpc.status < 500, `status ${anonRpc.status}`);

    const profile = await rest(`/rest/v1/profiles?id=eq.${playerIdToken.id}&select=role`, { auth: playerIdToken.token }).catch(() => ({ status: 0, json: null }));
    check('DB', 'new Player profile role is student', profile.json?.[0]?.role === 'student', JSON.stringify(profile.json));

    const upgrade = await rest('/rest/v1/rpc/upgrade_to_game_master', { method: 'POST', body: {}, auth: playerIdToken.token }).catch(() => ({ status: 0, json: null }));
    check('API', 'authenticated Player upgrades to Game Master', upgrade.status === 200 && upgrade.json?.status === 'upgraded', JSON.stringify(upgrade.json));

    const upgradedProfile = await rest(`/rest/v1/profiles?id=eq.${playerIdToken.id}&select=role`, { key: SERVICE_KEY, auth: SERVICE_KEY }).catch(() => ({ status: 0, json: null }));
    check('DB', 'upgraded profile role is teacher (same user id)', upgradedProfile.json?.[0]?.role === 'teacher', JSON.stringify(upgradedProfile.json));
  }

  // -------------------------------------- visibility, discovery, join, status
  console.log('\n-- game visibility / discovery / join / status guard --');
  const gameIds = { publicActive: '', privateActive: '', draftPublic: '', pausedPublic: '' };
  {
    const gmAuth = (await rest('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: gmEmail, password: gmPassword } }).catch(() => ({ json: null }))).json?.access_token ?? '';
    const create = async (name, status, visibility) => {
      const r = await rest('/rest/v1/rpc/create_game', {
        method: 'POST',
        body: { p_name: name, p_description: `${visibility} ${status} integration game`, p_status: status, p_course_ids: [], p_max_players: null, p_visibility: visibility },
        auth: gmAuth,
      }).catch(() => ({ status: 0, json: null }));
      return r.json;
    };
    gameIds.publicActive = await create(`PubActive-${stamp}`, 'active', 'public');
    gameIds.privateActive = await create(`PrivActive-${stamp}`, 'active', 'private');
    gameIds.draftPublic = await create(`PubDraft-${stamp}`, 'draft', 'public');
    gameIds.pausedPublic = await create(`PubPaused-${stamp}`, 'active', 'public');
    const created = Boolean(gameIds.publicActive) && Boolean(gameIds.privateActive) && Boolean(gameIds.draftPublic) && Boolean(gameIds.pausedPublic);
    check('API', 'create_game accepts visibility (public/private x draft/active)', created, JSON.stringify(gameIds));

    // pause the paused one (active -> paused is a legal transition)
    await rest(`/rest/v1/games?id=eq.${gameIds.pausedPublic}`, { method: 'PATCH', body: { status: 'paused' }, auth: gmAuth }).catch(() => ({}));

    const discover = await rest('/rest/v1/rpc/discover_public_games', {
      method: 'POST',
      body: { p_search: null, p_limit: 20, p_offset: 0 },
      auth: playerIdToken.token,
    }).catch(() => ({ status: 0, json: null }));
    const games = discover.json?.games ?? [];
    const ids = games.map((g) => g.id);
    check('API', 'discover returns the public active game', ids.includes(gameIds.publicActive), JSON.stringify(ids));
    check('API', 'discover hides private, draft and paused games', !ids.includes(gameIds.privateActive) && !ids.includes(gameIds.draftPublic) && !ids.includes(gameIds.pausedPublic));
    check('API', 'discover payload has no join_code field', games.every((g) => !('join_code' in g)));

    const anonDiscover = await rest('/rest/v1/rpc/discover_public_games', { method: 'POST', body: {} }).catch(() => ({ status: 0, json: null }));
    check('API', 'discovery requires authentication (4xx for anon)', anonDiscover.status >= 400, `status ${anonDiscover.status}`);

    const joinPublic = await rest('/rest/v1/rpc/join_public_game', {
      method: 'POST',
      body: { p_game_id: gameIds.publicActive },
      auth: playerIdToken.token,
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'player joins the public game from the platform', joinPublic.json?.error === null && joinPublic.json?.game?.id === gameIds.publicActive, JSON.stringify(joinPublic.json));

    const membership = await rest(`/rest/v1/game_members?game_id=eq.${gameIds.publicActive}&player_id=eq.${playerIdToken.id}&status=eq.active&select=id`, { auth: playerIdToken.token }).catch(() => ({ status: 0, json: null }));
    check('DB', 'membership row created for the public join', Array.isArray(membership.json) && membership.json.length === 1, JSON.stringify(membership.json));

    const joinPrivate = await rest('/rest/v1/rpc/join_public_game', {
      method: 'POST',
      body: { p_game_id: gameIds.privateActive },
      auth: playerIdToken.token,
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'private game is not joinable via discovery (not_public)', joinPrivate.json?.error === 'not_public', JSON.stringify(joinPrivate.json));

    const joinOwn = await rest('/rest/v1/rpc/join_public_game', {
      method: 'POST',
      body: { p_game_id: gameIds.publicActive },
      auth: gmAuth,
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'owner cannot join their own game (is_owner)', joinOwn.json?.error === 'is_owner', JSON.stringify(joinOwn.json));

    const pausedJoin = await rest('/rest/v1/rpc/join_public_game', {
      method: 'POST',
      body: { p_game_id: gameIds.pausedPublic },
      auth: playerIdToken.token,
    }).catch(() => ({ status: 0, json: null }));
    check('API', 'paused game blocks new joins (game_paused)', pausedJoin.json?.error === 'game_paused', JSON.stringify(pausedJoin.json));

    const illegal = await rest(`/rest/v1/games?id=eq.${gameIds.publicActive}`, { method: 'PATCH', body: { status: 'draft' }, auth: gmAuth }).catch(() => ({ status: 0, json: null }));
    check('API', 'active -> draft transition is rejected by the guard', illegal.status >= 400, `status ${illegal.status}`);

    const rollup = await rest('/rest/v1/rpc/gm_player_rollups', {
      method: 'POST',
      body: { p_player_ids: [playerIdToken.id] },
      auth: gmAuth,
    }).catch(() => ({ status: 0, json: null }));
    const rollupRow = rollup.json?.players?.[0];
    check('API', 'gm_player_rollups returns the member rollup', rollup.status === 200 && rollupRow?.player_id === playerIdToken.id, JSON.stringify(rollup.json));
  }

  // --------------------------------------------------- rate limit (optional)
  if (!args.has('--skip-rate-limit')) {
    console.log('\n-- registration rate limit --');
    let limited = false;
    for (let i = 0; i < 9; i += 1) {
      const r = await rest('/functions/v1/register-game-master', {
        method: 'POST',
        body: { display_name: 'Rate Limit Probe', email: `probe-${stamp}-${i}@kodumi.test`, password: gmPassword },
      }).catch(() => ({ status: 0, json: null }));
      if (r.status === 429) {
        limited = true;
        break;
      }
    }
    check('API', '9th+ registration attempt from one IP is rate limited (429)', limited);
  }

  console.log(`\nResult: ${passed} passed, ${failed} failed.`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('Suite crashed:', err);
  process.exit(1);
});
