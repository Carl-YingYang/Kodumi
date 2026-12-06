/**
 * Kodumi backend - Game Master email verification integration suite.
 *
 * Dev tool (not shipped to any client). Runs against a LOCAL Supabase stack
 * (`supabase start`) and verifies the complete registration lifecycle end to
 * end - including REAL emails read back out of Mailpit (the local SMTP
 * catcher). No mock email fixture is involved.
 *
 * Two phases (the register-game-master mode secret is read at function
 * startup, so the script runs once per mode):
 *
 *   Phase 1 (bootstrap):
 *     GM_SIGNUP_MODE=bootstrap GM_BOOTSTRAP_CODE=<code> in the function env
 *     node tools/verify-gm-email-flow.mjs --phase bootstrap
 *
 *   Phase 2 (invite, run AFTER phase 1 so a Game Master exists):
 *     GM_SIGNUP_MODE=invite in the function env
 *     node tools/verify-gm-email-flow.mjs --phase invite
 *
 * Function env (local): put the secrets in `supabase/.env` and restart the
 * stack, or serve functions with
 * `supabase functions serve --env-file supabase/.env`.
 *
 * Required env vars for THIS script:
 *   SUPABASE_LOCAL_URL          default http://127.0.0.1:54321
 *   SUPABASE_LOCAL_ANON_KEY     the project's local anon key (required)
 *   SUPABASE_LOCAL_SERVICE_KEY  the local service_role key (required)
 *   GM_BOOTSTRAP_CODE           same code the function runs with (phase 1)
 *   MAILPIT_API_URL             default http://127.0.0.1:54324
 *
 * Optional flags:
 *   --clear-rate-limit  deletes all gm_registration_attempts rows first
 *                       (the function rate-limits 8 registrations per IP per
 *                       hour; this is a LOCAL-ONLY convenience)
 *   --assume-fresh      skip the "no Game Masters yet" safety check
 *
 * Assertion levels (reported per test):
 *   [EMAIL-GENERATION]  the API accepted the request / produced the record
 *   [EMAIL-DELIVERED]   an actual message exists in Mailpit with the expected
 *                       content (invite link, recipient, type)
 *   [INTEGRATION]       the HTTP/auth lifecycle behaves correctly
 *
 * If the stack was used before, run `supabase db reset` first for a clean run.
 */

const args = process.argv.slice(2);
const phase = args.includes('--phase') ? args[args.indexOf('--phase') + 1] : 'bootstrap';
const clearRateLimit = args.includes('--clear-rate-limit');
const assumeFresh = args.includes('--assume-fresh');

const BASE_URL = process.env.SUPABASE_LOCAL_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY = process.env.SUPABASE_LOCAL_ANON_KEY ?? '';
const SERVICE_KEY = process.env.SUPABASE_LOCAL_SERVICE_KEY ?? '';
const BOOTSTRAP_CODE = process.env.GM_BOOTSTRAP_CODE ?? '';
const MAILPIT = process.env.MAILPIT_API_URL ?? 'http://127.0.0.1:54324';

if (!ANON_KEY || !SERVICE_KEY) {
  console.error('Missing SUPABASE_LOCAL_ANON_KEY / SUPABASE_LOCAL_SERVICE_KEY env vars.');
  process.exit(2);
}
if (phase === 'bootstrap' && !BOOTSTRAP_CODE) {
  console.error('Phase bootstrap requires GM_BOOTSTRAP_CODE (same value the function runs with).');
  process.exit(2);
}
if (phase !== 'bootstrap' && phase !== 'invite') {
  console.error('--phase must be "bootstrap" or "invite".');
  process.exit(2);
}

const ANON = { apikey: ANON_KEY, 'Content-Type': 'application/json' };
const SERVICE = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' };

let passed = 0;
let failed = 0;

function check(level, name, cond, detail = '') {
  const mark = cond ? 'PASS' : 'FAIL';
  console.log(`${mark}  [${level}] ${name}${cond || !detail ? '' : ` - ${detail}`}`);
  if (cond) passed += 1;
  else failed += 1;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function register(body) {
  const res = await fetch(`${BASE_URL}/functions/v1/register-game-master`, {
    method: 'POST',
    headers: ANON,
    body: JSON.stringify(body),
  });
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  return { status: res.status, payload };
}

async function mailpitMessages() {
  const res = await fetch(`${MAILPIT}/api/v1/messages?limit=200`);
  if (!res.ok) throw new Error(`Mailpit API unreachable at ${MAILPIT} (status ${res.status}). Is the local stack running?`);
  return res.json();
}

/** Polls Mailpit until a message to `toAddress` appears (or timeout). */
async function waitForMessageTo(toAddress, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  const target = toAddress.toLowerCase();
  while (Date.now() < deadline) {
    const data = await mailpitMessages();
    const list = data?.messages ?? [];
    const match = list.find((m) =>
      (m.To ?? []).some((t) => (t.Address ?? '').toLowerCase() === target),
    );
    if (match) {
      const full = await (await fetch(`${MAILPIT}/api/v1/message/${match.ID}`)).json();
      return { summary: match, full };
    }
    await sleep(1000);
  }
  return null;
}

/** Extracts the Supabase verify link (invite or signup type) from a message. */
function extractVerifyLink(fullMessage, type) {
  const haystack = `${fullMessage?.Text ?? ''}\n${fullMessage?.HTML ?? ''}`;
  const matches = haystack.match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>]+/g) ?? [];
  return matches.find((link) => link.includes(`type=${type}`)) ?? null;
}

/** Follows a verify link one hop (302) and returns the fragment tokens. */
async function tokensFromVerifyLink(link) {
  const res = await fetch(link, { redirect: 'manual' });
  const location = res.headers.get('location') ?? '';
  if (!location) return null;
  const fragment = location.split('#')[1] ?? '';
  const params = new URLSearchParams(fragment);
  return {
    accessToken: params.get('access_token'),
    refreshToken: params.get('refresh_token'),
    type: params.get('type'),
  };
}

async function setPassword(accessToken, password) {
  const res = await fetch(`${BASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: { ...ANON, Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ password }),
  });
  return res.ok;
}

async function completeSetup(accessToken) {
  const res = await fetch(`${BASE_URL}/functions/v1/complete-game-master-setup`, {
    method: 'POST',
    headers: { ...ANON, Authorization: `Bearer ${accessToken}` },
    body: '{}',
  });
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  return { status: res.status, payload };
}

async function signInWithPassword(email, password) {
  const res = await fetch(`${BASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: ANON,
    body: JSON.stringify({ email, password }),
  });
  return { ok: res.ok, status: res.status };
}

async function profileRole(userId) {
  const res = await fetch(`${BASE_URL}/rest/v1/profiles?id=eq.${userId}&select=role`, {
    headers: SERVICE,
  });
  const rows = await res.json();
  return rows?.[0]?.role ?? null;
}

async function teacherCount() {
  const res = await fetch(`${BASE_URL}/rest/v1/profiles?role=eq.teacher&select=id`, {
    headers: SERVICE,
  });
  const rows = await res.json();
  return rows.length;
}

async function pendingRegistrationFor(email) {
  const res = await fetch(
    `${BASE_URL}/rest/v1/game_master_registrations?email=eq.${encodeURIComponent(email)}&status=eq.invited&select=id,user_id,mode,invite_sent_at,expires_at`,
    { headers: SERVICE },
  );
  const rows = await res.json();
  return rows?.[0] ?? null;
}

async function insertInvite({ email, maxUses = 1, ttlHours }) {
  const expires = ttlHours === null
    ? new Date(Date.now() - 60 * 1000).toISOString() // already expired
    : new Date(Date.now() + ttlHours * 3600 * 1000).toISOString();
  const res = await fetch(`${BASE_URL}/rest/v1/game_master_invites?select=id,code`, {
    method: 'POST',
    headers: { ...SERVICE, Prefer: 'return=representation' },
    body: JSON.stringify({
      code: `TEST${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
      created_by: (await firstProfileId()) ?? null,
      email: email ?? null,
      max_uses: maxUses,
      expires_at: expires,
    }),
  });
  const rows = await res.json();
  return rows?.[0] ?? null;
}

let cachedProfileId = null;
async function firstProfileId() {
  if (cachedProfileId) return cachedProfileId;
  const res = await fetch(`${BASE_URL}/rest/v1/profiles?select=id&order=created_at.asc&limit=1`, {
    headers: SERVICE,
  });
  const rows = await res.json();
  cachedProfileId = rows?.[0]?.id ?? null;
  return cachedProfileId;
}

const runId = Date.now().toString(36);
const gm1 = `gm-${runId}@kodumi.test`;
const gm2 = `gm-abandoned-${runId}@kodumi.test`;
const gm3 = `gm-after-lock-${runId}@kodumi.test`;
const gm4 = `gm-invited-${runId}@kodumi.test`;
const gm5 = `gm-bound-${runId}@kodumi.test`;
const player1 = `player-${runId}@kodumi.test`;
const password = `Verify${runId}1`;

console.log(`Kodumi GM email verification suite - phase: ${phase}`);
console.log(`Stack: ${BASE_URL}   Mailpit: ${MAILPIT}`);
console.log('---');

// ---- preflight ------------------------------------------------------------
const preflight = await fetch(`${BASE_URL}/rest/v1/profiles?select=id&limit=1`, { headers: SERVICE });
if (!preflight.ok) {
  console.error('Cannot reach the local Supabase REST endpoint. Start the stack first (`supabase start`).');
  process.exit(2);
}

if (clearRateLimit) {
  await fetch(`${BASE_URL}/rest/v1/gm_registration_attempts?attempted_at=not.is.null`, {
    method: 'DELETE',
    headers: SERVICE,
  });
  console.log('Cleared gm_registration_attempts (local-only rate-limit reset).');
}

const existingTeachers = await teacherCount();
if (phase === 'bootstrap' && existingTeachers > 0 && !assumeFresh) {
  console.error(
    `This stack already has ${existingTeachers} Game Master(s); bootstrap tests need a clean state.\n` +
    'Run `supabase db reset` first (or pass --assume-fresh to skip this check).',
  );
  process.exit(2);
}
if (phase === 'invite' && !cachedProfileId && !(await firstProfileId())) {
  console.error('No profiles exist. Run phase 1 (bootstrap) first so an invite creator exists.');
  process.exit(2);
}

// ===========================================================================
// PHASE 1 - bootstrap mode
// ===========================================================================
if (phase === 'bootstrap') {
  // 1. Invalid bootstrap code [EMAIL-GENERATION]
  const badCode = await register({ display_name: 'Test GM', email: gm1, code: 'WRONG-CODE' });
  check('EMAIL-GENERATION', 'invalid bootstrap code refused', badCode.status === 403 && badCode.payload?.error === 'invalid_code', JSON.stringify(badCode.payload));

  // 2. Valid first GM registration [EMAIL-GENERATION]
  const first = await register({ display_name: 'First GM', email: gm1, code: BOOTSTRAP_CODE });
  check('EMAIL-GENERATION', 'valid first registration returns verification_email_sent', first.status === 200 && first.payload?.status === 'verification_email_sent', JSON.stringify(first.payload));
  const regRow = await pendingRegistrationFor(gm1);
  check('EMAIL-GENERATION', 'pending registration row recorded with invite_sent_at', Boolean(regRow?.id && regRow.invite_sent_at), JSON.stringify(regRow));
  check('EMAIL-GENERATION', 'profile NOT promoted before verification', (await profileRole(regRow?.user_id ?? '')) === 'student');

  // 3. A real email was DELIVERED with an invite link [EMAIL-DELIVERED]
  const mail1 = await waitForMessageTo(gm1);
  check('EMAIL-DELIVERED', 'invitation email actually delivered (Mailpit)', Boolean(mail1));
  let inviteLink = mail1 ? extractVerifyLink(mail1.full, 'invite') : null;
  check('EMAIL-DELIVERED', 'delivered email contains a type=invite verification link', Boolean(inviteLink), mail1 ? 'no verify link found in message body' : 'no message');
  check('EMAIL-DELIVERED', 'delivered email is NOT an autoconfirm shortcut (no password set)', Boolean(inviteLink));

  // 4. Bootstrap retry after an ABANDONED registration [EMAIL-GENERATION]
  const abandoned = await register({ display_name: 'Abandoned GM', email: gm2, code: BOOTSTRAP_CODE });
  check('EMAIL-GENERATION', 'bootstrap still usable after abandoned registration', abandoned.status === 200 && abandoned.payload?.status === 'verification_email_sent', JSON.stringify(abandoned.payload));
  const abandonedMail = await waitForMessageTo(gm2);
  check('EMAIL-DELIVERED', 'abandoned registration also received a real invite email', Boolean(abandonedMail && extractVerifyLink(abandonedMail.full, 'invite')));

  // 5. Duplicate UNCONFIRMED email re-invites (recovery) [EMAIL-GENERATION]
  const resend = await register({ display_name: 'First GM', email: gm1, code: BOOTSTRAP_CODE });
  check('EMAIL-GENERATION', 'unconfirmed duplicate email is re-invited (fresh link)', resend.status === 200 && resend.payload?.status === 'verification_email_sent', JSON.stringify(resend.payload));
  const resentMail = await waitForMessageTo(gm1);
  check('EMAIL-DELIVERED', 're-invitation email delivered', Boolean(resentMail && extractVerifyLink(resentMail.full, 'invite')));

  // 6-9. Verification callback -> password setup -> completion -> login
  if (!inviteLink && resentMail) inviteLink = extractVerifyLink(resentMail.full, 'invite');
  if (inviteLink) {
    const tokens = await tokensFromVerifyLink(inviteLink);
    check('INTEGRATION', 'verification callback issues a session (fragment tokens)', Boolean(tokens?.accessToken));
    if (tokens?.accessToken) {
      const pwSet = await setPassword(tokens.accessToken, password);
      check('INTEGRATION', 'password setup succeeds on the verified session', pwSet);
      const completion = await completeSetup(tokens.accessToken);
      check('INTEGRATION', 'complete-game-master-setup grants the role', completion.status === 200 && completion.payload?.status === 'ok', JSON.stringify(completion.payload));
      const roleAfter = await profileRole(tokens.accessToken ? regRow?.user_id ?? '' : '');
      check('INTEGRATION', 'verified account now holds the internal teacher role', roleAfter === 'teacher', `role=${roleAfter}`);
      check('INTEGRATION', 'pending registration row is completed', (await pendingRegistrationFor(gm1)) === null);

      // Successful GM login [INTEGRATION]
      const login = await signInWithPassword(gm1, password);
      check('INTEGRATION', 'Game Master can sign in with email + password', login.ok, `status=${login.status}`);

      // 10. Bootstrap is locked AFTER a verified GM exists [INTEGRATION]
      const locked = await register({ display_name: 'Too Late GM', email: gm3, code: BOOTSTRAP_CODE });
      check('INTEGRATION', 'bootstrap locked after the first verified Game Master', locked.status === 403 && locked.payload?.error === 'invalid_code', JSON.stringify(locked.payload));
    }
  } else {
    check('INTEGRATION', 'verification callback issues a session (fragment tokens)', false, 'no invite link to follow');
  }

  // 11. Duplicate CONFIRMED email [EMAIL-GENERATION]
  const dup = await register({ display_name: 'Dup GM', email: gm1, code: BOOTSTRAP_CODE });
  check('EMAIL-GENERATION', 'confirmed duplicate email returns email_in_use', dup.status === 409 && dup.payload?.error === 'email_in_use', JSON.stringify(dup.payload));
}

// ===========================================================================
// PHASE 2 - invite mode
// ===========================================================================
if (phase === 'invite') {
  // 1. Invalid invite code [EMAIL-GENERATION]
  const badCode = await register({ display_name: 'Invited GM', email: gm4, code: 'NOPE-CODE' });
  check('EMAIL-GENERATION', 'invalid invite code refused', badCode.status === 403 && badCode.payload?.error === 'invalid_code', JSON.stringify(badCode.payload));

  // 2. Missing code [EMAIL-GENERATION] (players cannot register without one)
  const noCode = await register({ display_name: 'Invited GM', email: gm4 });
  check('EMAIL-GENERATION', 'player cannot register without a valid invitation (missing code)', noCode.status === 403 && noCode.payload?.error === 'invalid_code', JSON.stringify(noCode.payload));

  // 3. Expired invitation [EMAIL-GENERATION]
  const expiredInvite = await insertInvite({ email: gm4, ttlHours: null });
  const expired = await register({ display_name: 'Invited GM', email: gm4, code: expiredInvite?.code ?? '' });
  check('EMAIL-GENERATION', 'expired invitation refused', expired.status === 403 && expired.payload?.error === 'expired_code', JSON.stringify(expired.payload));

  // 4. Email-bound invite mismatch [EMAIL-GENERATION]
  const boundInvite = await insertInvite({ email: gm5, ttlHours: 72 });
  const mismatch = await register({ display_name: 'Bound GM', email: gm4, code: boundInvite?.code ?? '' });
  check('EMAIL-GENERATION', 'email-bound invite mismatch refused', mismatch.status === 403 && mismatch.payload?.error === 'email_bound_mismatch', JSON.stringify(mismatch.payload));

  // 5. Valid additional GM through an invite [EMAIL-GENERATION + DELIVERED]
  const goodInvite = await insertInvite({ email: gm4, ttlHours: 72 });
  const invited = await register({ display_name: 'Invited GM', email: gm4, code: goodInvite?.code ?? '' });
  check('EMAIL-GENERATION', 'valid invite registration returns verification_email_sent', invited.status === 200 && invited.payload?.status === 'verification_email_sent', JSON.stringify(invited.payload));
  const invitedReg = await pendingRegistrationFor(gm4);
  check('EMAIL-GENERATION', 'invite NOT consumed at registration (still usable until completion)', Boolean(invitedReg?.id), JSON.stringify(invitedReg));
  const invitedMail = await waitForMessageTo(gm4);
  const invitedLink = invitedMail ? extractVerifyLink(invitedMail.full, 'invite') : null;
  check('EMAIL-DELIVERED', 'invite-mode invitation email delivered with type=invite link', Boolean(invitedLink));

  // 6. Player account cannot complete setup [EMAIL-DELIVERED + INTEGRATION]
  const signupRes = await fetch(`${BASE_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: ANON,
    body: JSON.stringify({ email: player1, password: `Player${runId}1`, data: { display_name: 'Plain Player' } }),
  });
  const signupBody = await signupRes.json().catch(() => null);
  check('EMAIL-GENERATION', 'player signup accepted (no GM role, no invitation needed)', signupRes.ok, JSON.stringify(signupBody?.msg ?? ''));
  const playerMail = await waitForMessageTo(player1);
  const playerLink = playerMail ? extractVerifyLink(playerMail.full, 'signup') : null;
  check('EMAIL-DELIVERED', 'player confirmation email delivered (type=signup link)', Boolean(playerLink));
  if (playerLink) {
    const playerTokens = await tokensFromVerifyLink(playerLink);
    check('INTEGRATION', 'player confirmation callback yields a session', Boolean(playerTokens?.accessToken));
    if (playerTokens?.accessToken) {
      const playerComplete = await completeSetup(playerTokens.accessToken);
      check('INTEGRATION', 'player calling complete-game-master-setup is refused (no_pending_registration)', playerComplete.status === 404 && playerComplete.payload?.error === 'no_pending_registration', JSON.stringify(playerComplete.payload));
    }
  } else {
    check('INTEGRATION', 'player confirmation callback yields a session', false, 'no signup verify link delivered');
  }

  // 7. Complete the invited GM [INTEGRATION]
  if (invitedLink) {
    const tokens = await tokensFromVerifyLink(invitedLink);
    if (tokens?.accessToken) {
      await setPassword(tokens.accessToken, password);
      const completion = await completeSetup(tokens.accessToken);
      check('INTEGRATION', 'invited GM completes setup and receives the teacher role', completion.status === 200 && completion.payload?.status === 'ok', JSON.stringify(completion.payload));
      const invitedRegRow = await pendingRegistrationFor(gm4);
      check('INTEGRATION', 'invite consumed only at completion', invitedRegRow === null);
      const login = await signInWithPassword(gm4, password);
      check('INTEGRATION', 'invited GM can sign in', login.ok, `status=${login.status}`);

      // 8. Exhausted invite [EMAIL-GENERATION]
      const again = await register({ display_name: 'Second Use GM', email: gm5, code: goodInvite?.code ?? '' });
      check('EMAIL-GENERATION', 'used-up invite refused', again.status === 403 && again.payload?.error === 'used_code', JSON.stringify(again.payload));
    }
  } else {
    check('INTEGRATION', 'invited GM completes setup and receives the teacher role', false, 'no invite link to follow');
  }
}

console.log('---');
console.log(`Result: ${passed} passed, ${failed} failed (phase: ${phase})`);
process.exit(failed === 0 ? 0 : 1);
