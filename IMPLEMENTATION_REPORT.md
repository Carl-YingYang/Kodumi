# IMPLEMENTATION REPORT — Kodumi Unified Platform (Game Master + Player + Supabase)

Phase: Unified Game Master + Player learning platform on branch `feature/game-master-account-system`
Base commit: `ff800957afebfce3f300c80a3a211da15e2f48bb` ("Initialize Game Master account system")
Base branch preserved untouched: `redesign-testing` (nothing was pushed there)

---

## 1. Summary

This phase turns the two existing apps and the shared Supabase backend into one
connected platform:

- **Game Master Web Dashboard** (`teacher-web/`) now has real Game management
  (create, edit, activate/pause/archive), Join Code lifecycle
  (view/copy/regenerate/revoke), real Assignments with server-derived
  completion, a cross-game Assignments view, Player roster scoped to owned
  Games, and Game Master account flows (sign-up with bootstrap/invite code,
  forgot password, reset password).
- **Player Mobile App** (Expo root) gains a fifth **Game Master** tab (join by
  code, joined Games, Game detail with quests, leave Game, sync status),
  Player auth screens (sign in, create account, forgot password), Course
  library search + filters, an Account + Sync section in Settings, and an
  offline-first idempotent sync engine. Guest mode is fully preserved.
- **Supabase backend** gains an append-only migration `00002` with the Games
  domain (games, game_members, game_courses, game_assignments,
  assignment_submissions), Game Master invites, rate-limit ledgers, hardened
  identity (role can never be set by clients), ownership-scoped RLS (a Game
  Master only ever sees Players in their own Games), and secure RPCs
  (create_game, join-code lifecycle, join_game_by_code with brute-force
  throttling, leave_game, sync_player_progress with per-student idempotency,
  get_game_overview, create_game_master_invite). The public
  `register-game-master` Edge Function provisions Game Masters safely;
  `teacher-summary` now uses the current built-in secret key maps and returns
  only owned-Game data.

Terminology: every user-visible string says **Game Master** and **Player**.
Internal identifiers keep the legacy `teacher`/`student` values (no risky
terminology-only role migration).

## 2. Verified repository base

- Branch: `feature/game-master-account-system`
- HEAD at start: `ff800957afebfce3f300c80a3a211da15e2f48bb`, clean tree
- `redesign-testing` and `main` were never touched
- All work committed on the target branch only

## 3. File manifest

### Supabase backend
- `supabase/migrations/00002_roles_games_assignments_sync.sql` (NEW — full
  schema, triggers, RLS, RPCs; `00001` untouched)
- `supabase/functions/register-game-master/index.ts` (NEW — public controlled
  Game Master registration)
- `supabase/functions/teacher-summary/index.ts` (UPDATED — built-in key maps,
  owned-Game scoping, honest bounds)
- `supabase/config.toml` (UPDATED — `verify_jwt = false` for
  `register-game-master`)
- `supabase/config.toml.bak` (REMOVED — tracked backup file, per audit note)
- `supabase/seed.sql` (UPDATED — demo-account comment matches new role
  behavior; role metadata is ignored since 00002)
- `supabase/.env.example` (UPDATED — GM_SIGNUP_MODE / GM_BOOTSTRAP_CODE /
  GM_WEB_ORIGINS documentation)

### Game Master Web (`teacher-web/`)
- `src/types.ts` (Games/assignments/invites types), `src/lib/api.ts` (NEW,
  typed API + error mapping), `src/components/Modal.tsx` (NEW),
- `src/App.tsx` (new routes, unchanged fail-closed role gate),
  `src/components/Layout.tsx` (nav: Overview/Games/Players/Courses/Assignments/Account)
- NEW pages: `GamesPage`, `GameDetailPage` (6 tabs), `AssignmentsPage`,
  `PlayersPage` (renamed from StudentsPage), `PlayerDetailPage` (renamed,
  + Games + Assignment submissions cards), `SignUpPage`, `ForgotPasswordPage`,
  `ResetPasswordPage`
- UPDATED: `LoginPage` (sign-up/forgot links), `CoursesPage` (search +
  filters), `AccountPage` (invite manager + recovery email), `DashboardPage`
  (Games/Players/assignments stat tiles, all real queries), `styles.css`
  (~470 appended lines reusing existing tokens), `index.html` (meta wording)
- `src/vite-env.d.ts` (NEW — required for `import.meta.env` under strict TS)

### Player Mobile App (repo root `src/`)
- `src/constants/theme.ts` etc. untouched; all learning engines, exams,
  companions, audio untouched
- `src/database/database.ts` (UPDATED — DATA-SAFETY: a failed open/migration
  never deletes `codequest.db` anymore; safe retry + explicit confirmed reset)
- `src/database/schema.ts`, `migrations.ts` (v3: client event ids on
  attempts + durable `sync_outbox` queue; append-only, preserves all data)
- `src/database/repository.ts` (UPDATED — one permanent `client_event_id` per
  submitted attempt, outbox enqueue, sync status helpers, reset also clears
  outbox)
- `src/utils/eventId.ts` (NEW), `src/service/supabaseClient.ts` (UPDATED —
  SQLite-backed auth session storage; browser localStorage does not exist on
  native), `src/service/authService.ts` (NEW), `src/service/syncService.ts`
  (NEW — bounded batches, 15s abort timeout, backoff, foreground + post-attempt
  + sign-in triggers)
- `src/state/AuthProvider.tsx` (NEW), `src/state/AppStateProvider.tsx`
  (UPDATED — safe `retryOpen` vs explicit destructive reset)
- NEW screens: `src/app/(auth)/sign-in.tsx`, `src/app/(auth)/sign-up.tsx`,
  `src/app/(auth)/forgot-password.tsx`, `src/app/(tabs)/gamemaster.tsx`,
  `src/app/game/[gameId].tsx`
- UPDATED: `src/app/(tabs)/_layout.tsx` + `NeoTabBar.tsx` (five tabs:
  Home, Courses, Game Master, Progress, Companions), `src/app/(tabs)/courses.tsx`
  (search + language/difficulty/availability filters + result count + clear +
  no-match state), `src/app/settings.tsx` (Account + Progress sync cards,
  sign-out confirmation), `src/app/_layout.tsx` (AuthProvider, sync start,
  new routes, safe-recovery error screen)
- `bun.lock` (lockfile completion for the already-declared `supabase` CLI
  package — platform binaries only, no dependency changes)

### Delivery docs
- `IMPLEMENTATION_REPORT.md` (this file, rewritten), `APPLY_INSTRUCTIONS.md`
  (rewritten with hosted deployment steps)

## 4. Database schema / RLS summary (migration 00002)

- `profiles`: new accounts are always Player (`student`); the trigger ignores
  `raw_user_meta_data.role`; `role`/`id` columns are revoked from
  `anon`/`authenticated` and guarded by a trigger; self-update covers
  `display_name` only.
- Ownership helpers (`is_teacher`, `owns_game`, `is_active_game_member`,
  `gm_can_see_profile`, `gm_can_see_attempt`) are `SECURITY DEFINER` with
  pinned `search_path` so policies never recurse.
- Games domain with unique per-owner game names, unique active join codes
  (unambiguous 8-char alphabet, no O/0/I/1), capacity, status lifecycle.
- The old global "teachers read all" policies are REPLACED with ownership-
  scoped ones: a Game Master reads only Players/attempts inside Games they own.
- `lesson_attempts` / `exam_attempts`: new `client_event_id` with partial
  unique indexes `(student_id, client_event_id)`; submission triggers
  (SECURITY DEFINER) convert published-assignment targets (lesson /
  module exam / course exam) into `assignment_submissions` exactly once,
  only for active members.
- `join_code_attempts` + `gm_registration_attempts`: RLS-deny-all ledgers for
  server-side rate limiting.
- RPCs enforce everything server-side: `join_game_by_code` (10 attempts /
  10 min / player, expired/revoked/draft/paused/archived/full/already-joined
  cases), `sync_player_progress` (batch ≤ 200, field validation, upsert-do-
  nothing on the event id), `create_game` (available courses only),
  `get_game_join_code` / `regenerate_game_join_code` / `revoke_game_join_code`
  (owner-only; the code is never readable through table selects),
  `get_game_overview` (member-only, includes owner display name without
  exposing profile rows), `create_game_master_invite` (teacher-only,
  1–336h TTL, optional email binding), `leave_game` (history preserved).

## 5. Account / registration flows

- **Game Master web registration** (`register-game-master`, public endpoint):
  validates fields, IP rate limit (8/hour), then per `GM_SIGNUP_MODE` secret:
  `invite` (default) checks `game_master_invites` (expiry, uses, optional
  email binding), `bootstrap` accepts `GM_BOOTSTRAP_CODE` only while zero
  VERIFIED Game Masters exist, `open` is dev-only. No password is collected:
  the function requests a REAL invitation email through Supabase Auth
  (`auth.admin.inviteUserByEmail`) and records a pending row in
  `game_master_registrations` (migration 00003). It never reports success
  unless the email delivery request succeeded, detects and refuses the
  silently-autoconfirmed case (`email_verification_disabled`, stranded
  passwordless account cleaned up), and never grants the trusted role.
  `complete-game-master-setup` (JWT-verified) re-checks the email
  confirmation through the admin API, re-validates the mode/invite, and is
  the only place that promotes the profile to `teacher` (after the Game
  Master set a password on the dashboard /setup page). Invites are consumed
  only at completion, so abandoned or expired registrations never consume an
  invite or lock the bootstrap code. Service key resolves from the built-in
  `SUPABASE_SECRET_KEYS` map with legacy fallbacks; no secret is ever
  shipped to a client.
- **Player registration (mobile)**: `signUp` with safe display metadata only;
  handles confirmation-pending and duplicate email. Sessions persist through
  the SQLite storage adapter. Guest mode untouched; sign-up never wipes local
  progress.
- **Player → web rejection**: the dashboard role gate rejects any non-Game-
  Master session before mounting anything (fail-closed behavior preserved;
  the only exception is the caller's own pending Game Master registration
  row, readable via RLS, which routes them to /setup).

## 6. Offline sync architecture

Local SQLite stays the source of truth. Each submitted attempt gets one
permanent `client_event_id` (persisted before queueing) and an outbox row.
`flushSyncQueue` drains batches of 50 through `sync_player_progress` with a
15s abort timeout; acknowledgements mark events synced before continuing;
failures increment attempts and back off (status `error` after 8 tries,
manual retry available). Triggers: sign-in, app foreground (max 1/min),
after each submitted attempt (2.5s debounce), manual "Sync now". Sync never
blocks lessons or exams. Assignment completion is derived server-side from
the synced attempts (triggers), so dashboards only ever show real events.

## 7. Tests — what actually ran here

Executed in this environment:
- `bunx tsc --noEmit` on the Expo app: **pass, zero errors**
- `bun run lint` (expo lint, full repo): **pass, zero problems**
- `cd teacher-web && npm run build` (`tsc && vite build`): **pass**
  (1643 modules; one benign pre-existing warning about the root
  `expo/tsconfig.base` walking up from teacher-web)
- Structural SQL validation of migration 00002 (balanced bodies/parens,
  statement review) — no local Postgres was available
- Secret scan: no tokens/keys anywhere in changed files or the working tree
- Terminology grep over `teacher-web/src`: no user-visible
  Teacher/Instructor/Student strings (remaining occurrences are internal
  identifiers, column names, and code comments)

NOT executed here (needs the owner's hosted project / devices):
- Applying migration 00002, setting secrets, deploying the two Edge Functions
  (exact commands in APPLY_INSTRUCTIONS.md)
- Real device join/leave/assignment flows, email delivery, hosted RLS probes
- APK/EAS build

## 8. Known limitations / honest notes

1. Assignment targets are intentionally limited to `lesson`, `module_exam`,
   `course_exam` — the only targets provable from real synced attempts. Draft
   assignments are invisible to Players (RLS), and late labeling uses
   `due_at` when set.
2. The dashboard "Players" tile counts distinct active members across owned
   Games (deduped client-side); roster pagination stays server-side.
3. Guest-to-account progress linking (import of existing offline history into
   a cloud account) is NOT implemented in this phase; the single local
   profile remains, sign-in/out never deletes it, and the platform treats it
   as device-local until a dedicated migration (documented follow-up).
4. `teacher-summary` bounds its aggregate feed to the 1000 most recent
   submitted runs; the dashboard Overview uses direct RLS-scoped queries and
   does not depend on this function.
5. Email deliverability depends on the project's SMTP configuration
   (confirmations/recovery); default rate limits apply. With confirmations
   now required ON, the built-in sender's rate limits apply to invitation
   and Player confirmation emails until custom SMTP is configured.
6. Expo app requires `EXPO_PUBLIC_SUPABASE_URL` +
   `EXPO_PUBLIC_SUPABASE_ANON_KEY` at build time for cloud features; without
   them the app stays fully offline (explicit in-UI state, no crash).

---

# FOLLOW-UP REPAIR — Game Master email verification lifecycle

## R1. Why (critical issue found in review)

The original `register-game-master` created the auth user with
`admin.auth.admin.createUser()` and later read `created.user.email_confirmed_at`.
`createUser` NEVER sends an email, yet the frontend showed a "Check your email"
state whenever the function returned `confirmation_pending` (i.e. whenever the
hosted project had email confirmations enabled). Result: an unverified account
that already carried the internal `teacher` role, the bootstrap lock ("refuse
while a Game Master exists") consumed by that unverified registration, and a
permanently locked initial registration flow.

## R2. What changed

| Area | File | Change |
| --- | --- | --- |
| Migration (append-only) | `supabase/migrations/00003_game_master_email_verification.sql` | NEW. `game_master_registrations` table (pending/complete registration state, mode, invite binding, `invite_sent_at`, soft `expires_at`), RLS "user reads own row", `updated_at` trigger. No existing schema object touched. |
| Edge Function (rewrite) | `supabase/functions/register-game-master/index.ts` | `createUser` replaced by `auth.admin.inviteUserByEmail` (Supabase Auth sends the invitation email itself). No password collected (legacy `password` field accepted and ignored). Autoconfirm guard: if the invite call returns an already-confirmed user (confirmations disabled), the stranded passwordless account is deleted and `email_verification_disabled` (503) is returned — never a fake success. `email_exists` mapped to 409. Pending registration row recorded/refreshed; invite NOT consumed here. Success payload: `{ status: 'verification_email_sent' }`. |
| Edge Function (new) | `supabase/functions/complete-game-master-setup/index.ts` | JWT-verified final step. Re-fetches the caller via the admin API and refuses unless `email_confirmed_at` is set, a pending `game_master_registrations` row exists for the caller (email-matched, unexpired), and the mode checks pass (bootstrap: no GM yet; invite: unexpired, uses left, email binding). Only then promotes the profile to `teacher`, consumes the invite, marks the registration completed. |
| Auth config | `supabase/config.toml` | Removed the deprecated `auth.email.enable_signup` key (signup governed by `[auth] enable_signup` — same behavior). `enable_confirmations = true` (required for real invitation emails; without it Supabase Auth silently auto-confirms and sends nothing). Wildcard redirect URLs for the dashboard auth routes (`http://localhost:5173/**`). `[functions.complete-game-master-setup] verify_jwt = true`. |
| Web page (new) | `teacher-web/src/pages/SetupAccountPage.tsx` | `/setup` verification callback: detects the session created by the invitation link, password setup (`updateUser`), then calls `complete-game-master-setup` and reports per-error states ("link not active", expired/used invite, bootstrap closed...). |
| Web page (rewrite) | `teacher-web/src/pages/SignUpPage.tsx` | Password fields removed (password is set after verification). "Check your email" state is shown ONLY for `verification_email_sent` (a real delivery request succeeded). New error copy for `email_verification_disabled`. |
| Web gate | `teacher-web/src/App.tsx` | New `pending_setup` access state: a session whose account has a pending registration row (RLS-readable own row) is routed to `/setup` instead of being rejected; everything else keeps failing closed. `/setup` registered in all three routing states. |
| Docs | `APPLY_INSTRUCTIONS.md`, `IMPLEMENTATION_REPORT.md`, `supabase/README.md` | Hosted Auth settings checklist (Confirm email ON, Site URL/Redirect URLs, optional custom SMTP), migration 00003 + three function deploys, `GM_SETUP_REDIRECT_URL` secret, rewritten smoke test, honest manual-verification list. |
| Test tooling | `tools/verify-gm-email-flow.mjs` | Runnable integration suite for a LOCAL Supabase stack (with Mailpit), covering the full registration matrix and clearly separating email-GENERATION assertions from email-DELIVERED assertions (see R4). |

## R3. Lifecycle guarantees (mapped to requirements)

1. A real invitation email is generated and sent by Supabase Auth
   (`inviteUserByEmail`) — `createUser` is gone.
2. `{ status: 'verification_email_sent' }` (and the "Check your email" UI)
   is returned ONLY when the invite API call succeeded; the autoconfirm
   case returns `email_verification_disabled` instead.
3. No silent auto-confirm: the function detects and refuses it (and cleans
   the stranded passwordless user); `enable_confirmations = true` locally and
   hosted "Confirm email" ON are required.
4. No privileged credentials exposed: only the anon key is used by clients;
   the service role stays inside the Edge Functions; no secret reaches any
   client bundle.
5. Trusted role assignment preserved: only `complete-game-master-setup`
   (server-side, admin-API-rechecked) grants `teacher`.
6. Bootstrap can no longer be consumed by an abandoned registration: the
   lock is `profiles.role='teacher' count > 0`, and that role now exists only
   for verified accounts.
7. Safe recovery: unconfirmed emails are re-invited (fresh email + refreshed
   expiry); expired/abandoned registrations are refused at completion with a
   clear message and can be re-registered.
8. Password setup + sign-in: invitation link -> /setup -> `updateUser`
   password -> completion -> sign-in with email+password works.
9. The verified account receives the internal `teacher` role at completion.
10. Bootstrap stays strictly one-time: the first fully provisioned Game
    Master closes it; until then retries are allowed (that is the recovery,
    not a leak — the code is a secret only the operator holds).

## R4. Registration test matrix

Executable locally with `node tools/verify-gm-email-flow.mjs` (against a
`supabase start` stack — see the script header for env vars). Email-GENERATION
tests assert the API-level outcome; email-DELIVERED tests read the actual
messages out of Mailpit (locally delivered). Hosted delivery to real inboxes
remains a manual step (see R5).

| # | Case | Level | Expected |
| --- | --- | --- | --- |
| 1 | Valid first GM registration (bootstrap) | generation + delivered | 200 `verification_email_sent`; pending row; Mailpit message to the address with a `type=invite` link |
| 2 | Actual verification email/link generation | generation | Invite API success + pending row with `invite_sent_at` |
| 3 | Verification callback | integration | Verify link -> session fragment -> `/setup` reachable; role gate shows setup form (pending row RLS) |
| 4 | Password setup | integration | `updateUser` ok; completion function returns `ok` |
| 5 | Successful GM login | integration | `grant_type=password` ok; profile role `teacher` |
| 6 | Bootstrap retry after abandoned registration | integration | Register + never verify -> second bootstrap registration still allowed; after a verified GM exists, bootstrap returns `invalid_code` |
| 7 | Duplicate email (confirmed account) | integration | `email_in_use` (409) |
| 8 | Invalid bootstrap code | generation | `invalid_code` (403) |
| 9 | Expired invitation | generation | Invite with past `expires_at` -> `expired_code` (403) |
| 10 | Additional GM through an invite | generation + delivered | Invite mode registration -> invite email delivered -> completion -> second `teacher` |
| 11 | Player cannot register as GM without valid invitation | generation | Invite mode + wrong/no code -> `invalid_code`; Player session calling completion -> `no_pending_registration` (404) |

## R5. What still requires manual hosted verification

- Dashboard toggles: **Confirm email ON**, Site URL + Redirect URLs
  (`https://<dashboard-origin>/**`) — see APPLY_INSTRUCTIONS step 3.
- Apply migration 00003 and deploy all three functions (steps 2 and 4).
- Optional `GM_SETUP_REDIRECT_URL` secret (otherwise Site URL must point at
  the dashboard).
- Real-inbox delivery of invitation and Player confirmation emails (custom
  SMTP recommended for production volume); the built-in sender rate-limits.
- End-to-end pass of the smoke test in APPLY_INSTRUCTIONS step 8 on the
  hosted project.

---

# PHASE ADDENDUM — Open GM registration, custom JSON course builder & cross-platform responsive pass

Phase: Open Game Master registration + custom learning content + Player
integration + responsive hardening, all on `feature/game-master-account-system`
(committed on top of the email-verification lifecycle fix `bf59521`).
`main` and `redesign-testing` remain untouched.

## A1. Summary of completed features

1. **OPEN Game Master registration (no codes).** The bootstrap/invite-code
   requirement is removed from the complete frontend and backend registration
   flow. `GM_SIGNUP_MODE` and `GM_BOOTSTRAP_CODE` no longer exist anywhere.
   Email verification remains mandatory and trusted role assignment is
   unchanged (only `complete-game-master-setup` promotes, only for verified
   emails with a pending registration). A NEW secure path upgrades existing
   Player accounts: registering an email that already belongs to an
   authenticated Player sends a REAL magic-link ownership email (public
   `/otp` endpoint, `create_user: false` - it can only email existing
   accounts); opening it signs the owner in and the same `/setup` password
   flow completes the upgrade. The account and its progress are never
   deleted, overwritten or duplicated.
2. **Custom JSON course system.** A versioned document schema
   (schemaVersion "1.0") shaped after the Player app's actual course model;
   dual validation (browser + trusted backend), server-side persistence
   through the new `save-custom-course` Edge Function, ownership-scoped RLS
   (clients are read-only), safe deletion (blocked while Player progress
   exists; detaching never deletes), template + example documents, import /
   export, guided editor + full JSON editor + preview.
3. **Create Game overhaul.** New multi-step wizard page (`/games/new`):
   Step 1 basic Game information (all previous settings kept), Step 2
   learning content with catalog courses, custom courses, or any mix. Games
   are no longer restricted to catalog courses.
4. **Player app integration.** Custom courses appear in the joined Game with
   a "Custom" badge, open through the same course/lesson/exam screens, render
   via the standard learning engine, track progress in SQLite (now
   course-scoped so ids like `lesson-1` can never collide between two custom
   courses), cache offline (previously synchronized content stays playable
   without a connection), and sync through the existing idempotent outbox.
   Assignment completion works for custom courses (server trigger matches
   course_id + target; dashboard provides a target picker so ids always
   match what the app records). Also fixes a real sync bug: diagnostic exam
   attempts now map to the cloud `jump_ahead` kind instead of erroring.
5. **Responsive / cross-platform hardening.** The builder becomes a
   full-viewport sheet on phones, modals use `100dvh` + safe areas, action
   buttons stretch to 44px+ touch targets, the wizard stacks vertically,
   custom-course actions wrap into full-width buttons, and long titles wrap
   with `overflow-wrap`. The existing mobile navigation (bottom tab bar
   <=760px, table->card transforms) is preserved; no desktop-only patterns
   were introduced.

## A2. Files created

- `supabase/migrations/00004_custom_courses.sql`
- `supabase/functions/save-custom-course/index.ts`
- `supabase/functions/save-custom-course/validator.ts` (server validator)
- `teacher-web/src/lib/customCourseSchema.ts` (client validator mirror +
  template + example + outline helper)
- `teacher-web/src/components/CustomCourseBuilder.tsx`
- `teacher-web/src/pages/CreateGamePage.tsx`
- `src/features/learning/customCourses.ts` (mobile mapper/resolver/hook)

## A3. Files modified

Backend: `supabase/functions/register-game-master/index.ts` (rewritten for
open registration + ownership path), `supabase/functions/complete-game-master-setup/index.ts`
(simplified to open-only lifecycle), `supabase/config.toml`
(+save-custom-course), `supabase/.env.example` (codes removed),
`supabase/README.md`.

Web: `src/pages/SignUpPage.tsx` (code field removed, honest statuses),
`src/pages/LoginPage.tsx`, `src/pages/SetupAccountPage.tsx`,
`src/pages/GamesPage.tsx` (wizard navigation), `src/pages/GameDetailPage.tsx`
(Courses tab custom management, assignment target picker),
`src/pages/AccountPage.tsx` (invite copy), `src/pages/CreateGamePage.tsx`
(new), `src/App.tsx` (`/games/new` route), `src/lib/api.ts` (custom course
APIs), `src/styles.css` (builder/wizard/responsive), `README.md`.

Mobile: `src/database/schema.ts` + `migrations.ts` (v4: composite progress
keys + offline custom cache), `src/database/repository.ts` (course-scoped
lesson completion + cache helpers), `src/features/learning/customCourses.ts`
(new), screens `src/app/course/[courseId].tsx`, `src/app/lesson/[courseId]/[lessonId].tsx`,
`src/app/exam/[examId].tsx`, `src/app/game/[gameId].tsx` (custom course
listing + friendly names), `src/app/(tabs)/progress.tsx` (custom course
titles), `src/service/syncService.ts` (diagnostic kind mapping).

Docs: `APPLY_INSTRUCTIONS.md`, `IMPLEMENTATION_REPORT.md` (this addendum),
`supabase/README.md`, `teacher-web/README.md`.

## A4. Registration flow explanation

`register-game-master` (public, rate-limited 8/h/IP):
1. validate + normalize email, validate display name;
2. NEW email -> `auth.admin.inviteUserByEmail` -> Supabase Auth sends the
   invitation -> autoconfirm guard (delete + `email_verification_disabled` if
   confirmations are off - never a fake "check your email") -> pending row
   (mode 'open', 72h) -> `200 { status: 'verification_email_sent' }`;
3. email exists -> admin `generateLink` lookup (returns the user, sends
   nothing) -> already teacher? -> `409 email_in_use`; otherwise the public
   `/auth/v1/otp` endpoint with `create_user: false` sends a REAL magic-link
   ownership email honoring `GM_SETUP_REDIRECT_URL` -> pending row bound to
   the existing user id -> `200 { status: 'ownership_verification_sent' }`;
4. `/setup` sets the password; `complete-game-master-setup` (JWT) re-checks
   verification + pending registration + expiry via the admin API, promotes
   to `teacher`, marks the row completed (idempotent; failed registration
   simply re-registers - nothing is consumed).

## A5. Custom JSON schema documentation + examples

Documented in `teacher-web/src/lib/customCourseSchema.ts` (schemaVersion
"1.0", course/modules/lessons/questions mirroring the app model, 12 question
types, topicId enumeration, size limits, unsafe-content rejection). The
downloadable template and a complete working example live in the same module
(`CUSTOM_COURSE_TEMPLATE`, `CUSTOM_COURSE_EXAMPLE`) and are loadable from the
builder UI (JSON editor tab -> Load template / Load example).

## A6. How custom courses reach the Player app

Dashboard (builder -> save-custom-course -> `custom_courses` JSONB, attached
via `game_custom_courses`) -> Player joins the Game -> `get_game_overview`
(extended in 00004) returns catalog + custom course metadata -> opening a
custom course fetches the content through RLS (member or owner) -> content is
mapped into the standard `Course` model and cached in SQLite
(`custom_courses_cache`) -> identical lesson/quiz/exam engines, progress
tables, XP, achievements and sync outbox as bundled courses -> attempts sync
to the cloud with the custom course id as `course_id`, and the
`on_attempt_submission` trigger auto-completes matching assignments.

## A7. Build and test results (executed)

- Mobile: `tsc --noEmit` PASS, `expo lint` PASS (0 errors).
- Web: `tsc` PASS, `vite build` PASS (362 kB JS bundle).
- Custom course validator: 5 scripted scenarios PASS (valid example incl.
  exams + 5 question types; missing title/answer ref/bad regex/ghost lesson
  refs; malformed JSON; unsafe `<script>` rejection; duplicate ids) - run
  against the server validator with bun.
- Web validator mirror: template + example validate PASS.
- NOT executed (no Docker/local Supabase in this environment): hosted DB
  migration run, hosted email delivery, real device run. See A9.

## A8. Known limitations

- The guided editor covers the common question types (choice family,
  complete_code, arrange_code); the advanced types (understand_code,
  trace_code, debug_code, write_code, mini_challenge) are created/edited via
  the JSON tab. Validation and rendering fully support all 12 types.
- Custom course titles in Player progress "recent activity" come from the
  offline cache; a never-opened custom course shows its id until first open.
- `random_join_code` still uses `random()` (existing behavior, unchanged).

## A9. Requires manual hosted deployment / verification

Updated for this phase (hosted status verified by dry-run: 00001–00003
applied; 00004 and 00005 PENDING):

1. Verify and apply the PENDING migrations on the hosted project, in
   filename order: `npx supabase migration list --remote` first, then
   `npx supabase db push --dry-run --remote` (plan only), and — only after
   explicit user approval — `npx supabase db push --remote` (applies 00004,
   then 00005). `--remote` is REQUIRED: without it the CLI v3 defaults to
   the LOCAL database. 00005 must never run before 00004 — it reads
   `public.game_custom_courses`. See APPLY_INSTRUCTIONS step 2 for the full
   verification flow.
2. Deploy functions: register-game-master, save-custom-course,
   teacher-summary. (`complete-game-master-setup` was removed this phase;
   delete the hosted copy if present.)
3. Unset the retired `GM_SETUP_REDIRECT_URL` / `GM_SIGNUP_MODE` /
   `GM_BOOTSTRAP_CODE` secrets; set `GM_WEB_ORIGINS`.
4. Hosted Auth toggles: Confirm email OFF (single-step registration with
   the password collected on the form), Site URL + Redirect URLs at the
   dashboard origin (APPLY_INSTRUCTIONS step 3).
5. Real-inbox verification of password recovery and the full smoke test
   (APPLY_INSTRUCTIONS step 8) on the hosted project.

---

# PLATFORM OVERHAUL — Discovery, simplified auth, custom-course reliability, GM analytics

## P0. Scope

Audit-first overhaul of the whole platform on `feature/game-master-account-system`
only. Four parallel audits (auth, games/RLS, custom courses, dashboard/player
app) preceded any code change; working features were preserved and all fixes
target the actual root causes found.

## P1. Summary of what changed

### Authentication (simplified, single form, no email verification)
- `register-game-master` Edge Function rewritten: takes `{display_name, email,
  password}`, validates server-side (8+ chars, letter+number), rate-limits
  per IP (unchanged ledger), creates the auth user with `email_confirm: true`
  via the admin API (deterministic regardless of hosted confirmation
  settings), and grants the trusted `teacher` role with the service role. If
  the role promotion ever fails, the account still exists as a Player and the
  explicit upgrade path recovers it — nobody is stranded.
- Web `SignUpPage` rewritten as one form (display name, email, password,
  confirm, per-field show/hide toggles, inline validation); it calls the
  function then signs in immediately. `SetupAccountPage` and the
  `pending_setup` gate were deleted. `LoginPage` gained the password toggle.
- New dashboard `UpgradePage`: a signed-in Player-role user gets a clear,
  secure upgrade surface instead of a dead end (uses the new
  `upgrade_to_game_master` RPC).
- Mobile sign-up keeps its single form and gained show/hide toggles, the
  unified 8-char password policy, and an honest fallback dialog (confirmation
  flows are gone because confirmations are disabled). Settings gained the
  "Become a Game Master" upgrade card (student-role users only).
- `supabase/config.toml`: `enable_confirmations = false`; obsolete
  `complete-game-master-setup` function and its config removed.
- All security hardening from previous phases is intact: password hashing via
  Supabase Auth, RLS everywhere, `protect_profiles_role` trigger (only
  service contexts change roles), rate limiting, no service-role keys in
  clients.

### Game discovery (public/private)
- Migration `00005`: `games.visibility` ('public'|'private', default
  'private'), `create_game` accepts `p_visibility`.
- Discovery is RPC-only by design: `discover_public_games` (search, paging,
  member counts, course counts, joined/owner flags),
  `get_public_game_preview` (details + attached course lists),
  `join_public_game` (capacity + status + visibility + rate-limit checks,
  reactivates returning Players, owner cannot join own game). No new
  table-level SELECT policy exists, so private games and the `join_code`
  column can never leak through client queries.
- Mobile: the games hub tab (renamed "Games") gained a Discover section with
  debounced search, Load more pagination, capacity/course chips, join
  buttons and mapped error messages; a new `/discover/[gameId]` preview
  screen; deep links (`kodumi://join?code=…` or `https://…/join?code=…`)
  prefill + auto-join; archived/paused/draft banners on the game screen;
  "Start quest" disabled for archived games.
- Web: visibility choice in the create-game wizard, Public/Private chips in
  the games list and game detail, visibility radio in Settings, and corrected
  status copy (paused = no NEW joins, learning continues; archived = quests
  close, history preserved).

### Game status enforcement (server-side)
- New `validate_game_status_transition` trigger on `games` (every writer):
  draft→active|archived, active→paused|archived, paused→active|archived,
  archived→active restore; back to draft is rejected.
- `on_attempt_submission` replaced (append-only): archived games stop
  creating assignment submissions while raw lesson/exam attempts still sync —
  Player learning history is never broken.

### Game Master analytics (real data, no mocks)
- Dashboard now calls the previously-dead `teacher-summary` Edge Function
  (bounded server-side aggregates) for per-course accuracy and a new
  "Exam results by course" section (submitted / pass rate / average score),
  with an honest client-side fallback if the call fails.
- New `gm_player_rollups` RPC (lifetime, ownership-scoped): Players page
  gained Lessons done / XP (synced runs) / Last activity columns + sort;
  PlayerDetail uses lifetime totals instead of the recent-50 approximation.
- Assignments page: "Completed by X of Y players", Overdue/Complete chips;
  custom-course titles resolve everywhere (Dashboard, Assignments, rollups)
  instead of raw uuids.

### Custom course reliability (P0 fixes)
- **Custom-course exams could never start**: `generateExamForm` resolved
  courses only from the bundled registry, so every custom-course exam threw
  `Unknown course: <uuid>` (unhandled). Now the exam screen threads the
  already-resolved custom course into `generateExamForm` / `recommendedLessons`,
  and exam start failures surface as an inline error card instead of a
  frozen screen. Module exams, the final exam, Jump Ahead diagnostics and
  exam-type assignments all work for custom courses.
- **`understand_code` crashed the Player app**: validators accepted the type
  without `tokens` (and the server sanitizer silently dropped tokens even
  when present), while the renderer read `question.tokens` unguarded. Fixed
  in three layers: both validators (server + web mirror) now require and
  preserve strictly-shaped tokens with exact field-level error messages, and
  the mobile mapping layer guarantees a usable token list (deriving a safe
  fallback from the code) so legacy content can never crash a lesson.
- Guided builder gains: course/module/lesson objectives editors, course
  language, module exam + final exam blueprint editors (with inline
  under-coverage warning), per-question XP/difficulty, JSON-only type hints,
  double-save guard, and a fix for the inverted edit-loading indicator.
- New "My Courses" page (`/my-courses` + nav): lists every owned custom
  course (previously unattached courses were unreachable), with Edit /
  Export / Attach-to-game / Delete (progress-guarded) and search.
- Player app: joined-game courses (catalog + custom) now appear in the
  Courses library ("From your Games"), in the Progress accordion, and in
  Home's "Pick up where you left off" (async custom-course resolution).

## P2. Root causes of the original problems

1. **Complicated auth** — the GM flow inherited the email-verification
   lifecycle built to fix an earlier fake-verification bug (invite email →
   /setup password page → promotion function). That machinery, not
   registration itself, created the friction.
2. **No discovery** — `games` had no visibility column and RLS only allowed
   owner/member reads, so the only join path was an externally shared code.
3. **Broken custom-course exams** — the exam engine hard-wired the bundled
   course registry while custom courses live in Supabase; the resolution
   step added in the custom-course phase never reached the exam engine.
4. **understand_code crash** — the mobile renderer assumed a field that the
   validators neither required nor preserved (the bundled content validator
   did require it; the custom-course copies drifted).
5. **Dashboard gaps** — `teacher-summary` was deployed but never wired in;
   lifetime player aggregates simply did not exist server-side.

## P3. Files changed

Backend:
- `supabase/migrations/00005_game_discovery_upgrade_analytics.sql` (NEW)
- `supabase/functions/register-game-master/index.ts` (rewritten)
- `supabase/functions/complete-game-master-setup/` (DELETED)
- `supabase/functions/save-custom-course/validator.ts` (tokens validation +
  preservation)
- `supabase/config.toml`, `supabase/README.md`

Web (`teacher-web/src`):
- `pages/SignUpPage.tsx` (rewritten), `pages/SetupAccountPage.tsx` (DELETED),
  `pages/UpgradePage.tsx` (NEW), `pages/LoginPage.tsx`, `App.tsx` (gate +
  routes), `pages/AccountPage.tsx` (dead invite UI removed)
- `pages/CreateGamePage.tsx`, `pages/GamesPage.tsx`, `pages/GameDetailPage.tsx`
  (visibility + corrected status copy)
- `pages/DashboardPage.tsx`, `pages/PlayersPage.tsx`, `pages/PlayerDetailPage.tsx`,
  `pages/AssignmentsPage.tsx` (analytics)
- `components/CustomCourseBuilder.tsx` (guided exams/objectives/XP),
  `pages/MyCoursesPage.tsx` (NEW), `components/Layout.tsx`,
  `pages/CoursesPage.tsx`
- `lib/api.ts` (registerGameMaster, upgradeToGameMaster, gmPlayerRollups,
  fetchTeacherSummary, visibility plumbing, custom-title helper data),
  `lib/customCourseSchema.ts` (tokens validation mirror), `types.ts`
  (GameVisibility)

Mobile (`src`):
- `features/learning/examEngine.ts`, `features/learning/jumpAhead.ts`,
  `app/exam/[examId].tsx` (custom-course exam fix + error card)
- `features/learning/customCourses.ts` (tokens guarantee)
- `app/(tabs)/gamemaster.tsx` (Games hub + Discover + deep links),
  `app/discover/[gameId].tsx` (NEW), `app/game/[gameId].tsx` (banners +
  archived quest gating), `app/_layout.tsx` (route),
  `components/navigation/NeoTabBar.tsx` (label)
- `features/learning/joinedCourses.ts` (NEW), `app/(tabs)/courses.tsx`,
  `app/(tabs)/progress.tsx`, `app/(tabs)/home.tsx`
- `service/authService.ts`, `app/(auth)/sign-up.tsx`, `app/(auth)/sign-in.tsx`,
  `app/settings.tsx` (upgrade path), `components/ui/NeoInput.tsx` (toggles)

Tooling/docs:
- `tools/verify-gm-registration.mjs` (NEW — replaces the retired email-flow
  suite), `APPLY_INSTRUCTIONS.md` (rewritten for this phase),
  `IMPLEMENTATION_REPORT.md` (this section)

## P4. Database migrations created

- `00005_game_discovery_upgrade_analytics.sql` — the only new migration.
  Column add + function replacements + trigger; the superseded five-parameter
  `create_game` signature is dropped so exactly one signature exists (no
  PostgREST overload ambiguity). Full purpose and rollback notes are in the
  file header. NOT applied anywhere automatically; 00005 must run after the
  pending 00004.

## P5. Supabase functions changed

- `register-game-master` — rewritten (single-step registration). Deploy:
  `supabase functions deploy register-game-master`.
- `save-custom-course` — validator change (tokens). Deploy:
  `supabase functions deploy save-custom-course`.
- `teacher-summary` — unchanged code; now actually consumed by the dashboard.
- `complete-game-master-setup` — removed from the repo; optionally delete the
  deployed copy (harmless if left).
- Nothing was deployed to the hosted project from here.

## P6. Tests performed and actual results

Executed in this environment:
- Mobile TypeScript check (`npx tsc --noEmit` at repo root): PASS (0 errors).
- Web TypeScript check (`teacher-web npx tsc --noEmit`): PASS (0 errors).
- Web production build (`npx vite build`): PASS (1648 modules, built in 2.3s).
- Root ESLint (`bun run lint`): PASS (0 errors, 0 warnings after fixes).
- Migration SQL structural parse (sqlglot envelope): 25 statements parse OK;
  PL/pgSQL bodies reviewed manually (sqlglot cannot fully parse plpgsql).
- Builder round-trip smoke (agent-run, node against the real validator):
  guided-edited docs re-validate, blueprints/objectives/XP survive, an
  under-covered blueprint is correctly rejected.

NOT executed here (cannot be, honestly):
- `tools/verify-gm-registration.mjs` — written for a LOCAL Supabase stack;
  requires `supabase start` + `supabase functions serve` which are not
  available in this environment. Static inspection only.
- Any hosted/real-device test: real registration through the deployed
  function, real email delivery (password recovery), RLS behavior against
  the hosted project, mobile flows on a device/emulator, discovery against
  live data.

## P7. Remaining issues / known limitations

- Password recovery from the mobile app lands on the dashboard's `/reset`
  page (Site URL). A native in-app reset screen would need deep-link session
  handling — future work.
- "XP (synced runs)" intentionally excludes device-only bonuses (lesson/
  module bonuses, exam passBonus) — those exist only in local SQLite; the
  label is honest about this.
- Rollups cover active members of owned games only; a removed member's
  history disappears from the GM view by existing RLS design (attempts of
  ex-members are invisible) — unchanged, documented.
- Deep links need the OS-level scheme registration for `kodumi://` on real
  devices (`app.json` already declares the scheme; intent filters for
  universal links are a build-time step).
- Guided builder still covers 7/12 question types (understand_code,
  trace_code, debug_code, write_code, mini_challenge remain JSON-tab-only,
  now clearly hinted).
- Registration rate limiting still trusts `x-forwarded-for` (platform
  behavior, unchanged).
- `game_master_invites` table/RPC remain but no UI consumes them (invite
  codes are decorative since registration is open).

## P8. Exact manual steps required from you

See `APPLY_INSTRUCTIONS.md` (rewritten). Short version:
1. Pull the branch; `cd teacher-web && npm install && npm run build`.
2. `npx supabase db push --remote` (applies pending 00004, then 00005;
   verify with `npx supabase db push --dry-run --remote` first per
   APPLY_INSTRUCTIONS step 2) or run both files in the SQL editor
   (00004 before 00005).
3. Hosted Dashboard: Auth > Providers > Email > "Confirm email" OFF; Site
   URL + Redirect URLs at your dashboard origin; optional custom SMTP.
4. Deploy: `register-game-master`, `save-custom-course`, `teacher-summary`;
   optionally delete `complete-game-master-setup`.
5. `supabase secrets set GM_WEB_ORIGINS=<dashboard origins>` (lock CORS).
6. Rebuild/redeploy the web dashboard and the Android build.
7. Run the smoke test in APPLY_INSTRUCTIONS step 8 (registration, discovery,
   join, upgrade, custom-course exams, analytics).

## P9. Production configuration changes needed

- Hosted Auth: "Confirm email" OFF (required for the new Player flow).
- Hosted Auth: Site URL / Redirect URLs pointing at the dashboard origin.
- Edge Function secrets: set `GM_WEB_ORIGINS`; remove the obsolete
  `GM_SETUP_REDIRECT_URL` secret if present.
- No database secrets change; the anon key remains the only client-side key.
