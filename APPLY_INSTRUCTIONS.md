# APPLY INSTRUCTIONS — Platform overhaul phase (`feature/game-master-account-system`)

This phase is delivered as commits directly on the
`feature/game-master-account-system` branch — no ZIP merging needed. Pull the
branch, then apply the backend steps below in order. Nothing in
`redesign-testing` or `main` was changed.

What this phase changes at a glance:

- **Authentication simplified**: one registration form everywhere (display
  name, email, password, confirm password + show/hide toggles). No email
  verification step, no separate password-setup page, no fake success
  screens. Game Master registration is a single server step; Players sign up
  and get a session immediately.
- **Game Discovery**: games gain a `visibility` setting (Public / Private).
  Public active games appear in the mobile app's new Discover section
  (searchable, joinable in-app). Private games stay hidden and are joined
  with the Game Master's join code. Deep links (`kodumi://join?code=…`) prefill
  the code box.
- **Game Master upgrade path**: an existing Player can upgrade their own
  account to Game Master (same user id — progress, memberships and login are
  preserved) from the mobile Settings screen or the dashboard upgrade screen.
- **Game status enforcement**: server-side transition rules
  (draft→active→paused→archived, archived→active restore) and archived games
  stop completing quests.
- **Game Master analytics**: dashboard wires the `teacher-summary` Edge
  Function (exam pass rates, per-course accuracy), lifetime player rollups
  (XP from synced runs, lessons completed, last activity), assignment
  completion "X of Y players" with Overdue chips, and real custom-course
  titles everywhere.
- **Custom course reliability**: custom-course exams/diagnostics now actually
  start (the exam engine accepts resolved custom courses), `understand_code`
  questions validate and render safely, the guided builder can author
  objectives, module exams, the final exam, and per-question XP/difficulty,
  and a new "My Courses" page manages orphaned custom courses.

## 1. Get the code

```bash
git fetch origin
git checkout feature/game-master-account-system
git pull origin feature/game-master-account-system

# Web dashboard deps
cd teacher-web && npm install && npm run build && cd ..
# Mobile app deps (optional, for dev): bun install
```

## 2. Apply the database migrations (hosted project)

**Hosted migration status (verified with a dry-run against the linked
project): only `00001`–`00003` are applied. BOTH
`00004_custom_courses.sql` and `00005_game_discovery_upgrade_analytics.sql`
are PENDING.** Do not assume the hosted history from the local migration
folder — always confirm against the linked project before deploying.

**Order matters.** `00005` reads `public.game_custom_courses`, which is
created by `00004`. `00004` must exist on the hosted database before
`00005` runs. Never apply `00005` on its own.

**CLI v3 target flag — `--remote` is REQUIRED.** In the current Supabase
CLI, database commands default to the LOCAL stack: running
`supabase migration list` or `supabase db push` without `--remote`
inspects and migrates the local `supabase start` database — never the
linked hosted project. Every database command below therefore passes
`--remote` (the dry run additionally passes `--dry-run`). Omitting the
flag does not error out — it silently targets the wrong database, which
is why it is spelled out on every line.

Prerequisites (one-time login + linking; nothing is applied here):

```bash
supabase login
supabase link --project-ref <your-project-ref>
```

Final deployment sequence:

```bash
# 1. List migrations ON THE HOSTED project (local files vs remote history).
#    Expected: 00004 and 00005 local-only (not yet on the remote).
npx supabase migration list --remote

# 2. DRY RUN - prints the deployment plan only. Nothing is executed and
#    nothing on the hosted database changes.
npx supabase db push --dry-run --remote
```

3. **Inspect and verify** the dry-run plan: it must list EXACTLY
   `00004_custom_courses.sql` and
   `00005_game_discovery_upgrade_analytics.sql`, in that order — nothing
   else. If anything differs, stop.

4. **Only after explicit user approval**, execute the deployment:

```bash
# 4. ACTUAL DEPLOYMENT - executes the pending migrations on the hosted
#    database, in filename order (00004, then 00005).
npx supabase db push --remote

# 5. Verify again on the hosted project: both migrations now applied.
npx supabase migration list --remote
```

**Dry run vs deployment:** `--dry-run` only prints what WOULD be applied
(no SQL is executed). `npx supabase db push --remote` actually applies
the migrations on the hosted project. Always run steps 1–3 and read the
dry-run output before approving step 4.

Dashboard SQL editor fallback (only when the CLI is unavailable): paste and
run `00004_custom_courses.sql` FIRST, then
`00005_game_discovery_upgrade_analytics.sql` — in that order, once each.
Running 00005 before 00004 fails: it queries `public.game_custom_courses`,
which does not exist until 00004 is applied.

What 00005 does (safe, additive; no existing rows are destroyed):
- adds `games.visibility` (`'public' | 'private'`, default `'private'` — every
  existing game becomes private automatically);
- replaces `create_game` with a version accepting an optional `p_visibility`
  parameter. The old five-parameter signature is dropped in the same
  migration so exactly ONE `create_game` exists — this prevents PostgREST
  ambiguous-function (PGRST203) errors for older five-argument clients,
  which keep working through the `p_visibility` default. The new signature
  is granted to `authenticated` + `service_role` only (matching the 00002
  lockdown);
- adds discovery/preview/public-join RPCs
  (`discover_public_games`, `get_public_game_preview`, `join_public_game`)
  that expose ONLY whitelisted fields — private games and `join_code` can
  never leak through them (there is deliberately NO new table-level SELECT
  policy on `games`);
- adds a status-transition guard trigger
  (`draft→active|archived`, `active→paused|archived`, `paused→active|archived`,
  `archived→active`; back to draft is rejected);
- replaces `on_attempt_submission` so archived games stop creating assignment
  submissions (raw learning attempts still sync — Player history is never
  broken);
- adds `upgrade_to_game_master()` (authenticated-only self-serve promotion,
  service context behind the existing `protect_profiles_role` trigger) and
  `gm_player_rollups(uuid[])` (lifetime per-player aggregates, restricted to
  Players in games the caller owns).

Rollback notes are in the migration header comment (drop functions/column —
only if no public games/rollups exist yet).

## 3. Configure the HOSTED Supabase Auth settings (manual, one-time)

Local `config.toml` changes do NOT modify the hosted project. In the Supabase
Dashboard for the hosted project:

1. **Auth > Providers > Email > "Confirm email" = OFF.** REQUIRED for the new
   flow. Registration collects a password on the form itself; accounts are
   created confirmed server-side by the register Edge Function (so the
   dashboard flow works either way), but Player sign-up returns a session
   immediately only when confirmations are off. Leaving it ON would re-introduce
   a confirmation email for mobile Player sign-ups only.
2. **Auth > URL Configuration > Site URL** = your dashboard origin (e.g.
   `https://your-dashboard-origin`). This is where password-recovery emails
   land ( Players who use the mobile "Forgot password" flow finish the reset
   on the dashboard's `/reset` page ).
3. **Auth > URL Configuration > Redirect URLs** = add
   `https://your-dashboard-origin/**` (covers `/reset`) and keep the mobile
   app origin if you use password recovery from the app.
4. Optional but recommended for production deliverability: configure custom
   SMTP (**Auth > SMTP Settings**) — recovery emails go through your own
   provider. (SMTP credentials stay server-side; nothing is exposed to the
   apps.)

## 4. Deploy the Edge Functions

```bash
supabase functions deploy register-game-master
supabase functions deploy save-custom-course
supabase functions deploy teacher-summary
```

`supabase/config.toml` sets `verify_jwt = false` for `register-game-master`
(public, self-validating) and `verify_jwt = true` for `save-custom-course` and
`teacher-summary`.

The legacy `complete-game-master-setup` function is no longer used. If it is
still deployed on the hosted project it is harmless (it requires both a valid
JWT and an old pending-registration row); optionally delete it in the
Supabase Dashboard (Edge Functions > complete-game-master-setup > Delete).

## 5. Secrets (never in any client)

```bash
# Recommended: lock CORS to your dashboard origins (open by default = dev only)
supabase secrets set GM_WEB_ORIGINS=http://localhost:5173,https://your-dashboard-origin
```

No other registration secret is needed. The removed
`GM_SETUP_REDIRECT_URL` / `GM_SIGNUP_MODE` / `GM_BOOTSTRAP_CODE` secrets can
be unset if present. `SERVICE_ROLE_KEY` resolves automatically from the
built-in `SUPABASE_SECRET_KEYS` map (legacy variable kept as fallback) and
must exist only server-side.

## 6. Configure the web dashboard (if not already done)

`teacher-web/.env.local` (never committed):

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon / publishable key>
```

## 7. Configure the mobile app

Set at build time (EAS secrets or `.env.local`):

```
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon / publishable key>
```

Without them the app stays fully offline (explicit in-UI state). Building:
use the existing EAS workflow (`eas build -p android --profile preview` for an
APK) — nothing about the build setup changed.

Optional (join deep links): to make `kodumi://join?code=…` links open the app
on devices, register the scheme intent filter for the Android/iOS build
(`app.json` already declares scheme `kodumi`; the in-app listener is live).
Links in the form `https://<any-host>/join?code=XXXXXXXX` also work when the
app handles them; otherwise Players simply paste the code.

## 8. Quick smoke test after applying

1. Dashboard -> "Create Game Master Account" -> display name + email +
   password + confirm (show/hide toggles work) -> submit. The dashboard
   opens immediately — NO email step, NO password-setup page.
2. Sign out -> sign in with the same email + password.
3. Games -> Create game -> choose **Public** -> create. Mobile app (signed in
   as a Player) -> Games tab -> "Discover public games" -> the game appears
   (name, Game Master name, capacity, course count) -> Join -> welcome
   dialog -> the game opens.
4. Create a **Private** game -> it never appears in Discover; joining works
   only through its join code (or a `…/join?code=…` link, which prefills the
   code box).
5. Game settings -> flip visibility Public <-> Private -> Discovery reflects
   it. Pause the game -> Discover stops listing it; existing Players keep
   access with a "paused" banner. Archive it -> quests close (server-side),
   Players see the archived banner, learning history keeps syncing.
6. Mobile Settings -> "Become a Game Master" on a Player account (or sign in
   with a Player account on the dashboard -> upgrade screen) -> the SAME
   account gains Game Master access; login, XP, memberships all unchanged.
7. Custom courses: Courses tab -> "My custom courses" page lists everything
   you authored (attach/edit/export/delete). Build a course with a module
   exam + final exam via the guided editor -> attach to a game -> mobile:
   open the game -> start the module exam AND the course exam (this used to
   fail) -> complete -> XP and completion appear in Progress and on the
   dashboard.
8. Dashboard: Overview shows exam pass rates (teacher-summary); Players page
   shows Lessons done / XP (synced runs) / Last activity; Assignments page
   shows "Completed by X of Y players" with Overdue chips; custom-course
   titles appear instead of raw uuids.
9. Invalid data is rejected with exact field errors (weak password, missing
   understand_code tokens, blueprint covering fewer questions than
   questionCount, etc.).

## 9. Local integration suite

With a local stack running (`supabase start`,
`supabase functions serve`):

```bash
node tools/verify-gm-registration.mjs --clear-rate-limit
```

It verifies the registration contract (validation errors, creation, trusted
role assignment via service-role readback, immediate sign-in), the Player
upgrade RPC, discovery/visibility behavior (public active listed; private,
draft and paused hidden; no `join_code` in payloads), public-join safety
(`not_public`, `is_owner`, `game_paused`), the status-transition guard, and
the player rollup RPC.

## 10. Rollback notes

- Migrations are append-only; rolling back would require manual SQL (see the
  header of 00005) — not recommended once public games or rollups exist.
- Edge Functions can be redeployed from git at any time.
- The web app is stateless; redeploy the previous build to revert UI.
- The mobile app's local database is unchanged in this phase (no new local
  migration); downgrading the app is safe for data.
- Hosted Auth settings (step 3) are toggles; turning "Confirm email" ON
  again only affects mobile Player sign-ups (they would start receiving
  confirmation emails again — the app keeps an honest fallback dialog for
  that case).
