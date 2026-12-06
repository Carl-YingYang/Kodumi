# APPLY INSTRUCTIONS — Unified Platform phase (`feature/game-master-account-system`)

This phase is delivered as commits directly on the
`feature/game-master-account-system` branch — no ZIP merging needed. Pull the
branch, then apply the backend steps below in order. Nothing in
`redesign-testing` or `main` was changed.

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

`00001_initial_schema.sql` and `00002_roles_games_assignments_sync.sql` are
append-only and already applied — never edit them. The PENDING migrations are
`00003_game_master_email_verification.sql` (if not applied yet) and the NEW
`00004_custom_courses.sql` (Game Master custom JSON courses + open
registration support). Pick one:

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push            # applies pending migrations only (00003, 00004)
```

Or, from the Supabase Dashboard SQL editor, paste and run each pending file
once, in order (00003 before 00004).

What 00004 does (safe, additive; no existing rows touched):
- creates `custom_courses` (server-validated JSONB content, read-only RLS for
  clients) and `game_custom_courses` (Game ↔ custom course associations);
- lets `game_assignments` reference custom courses as well (the hard FK to the
  catalog is replaced by a trigger that validates ids against BOTH tables);
- replaces `get_game_overview` so Players also receive the Game's custom
  courses.

## 3. Configure the HOSTED Supabase Auth settings (manual, one-time)

Local `config.toml` changes do NOT modify the hosted project. In the Supabase
Dashboard for the hosted project:

1. **Auth > Providers > Email > "Confirm email" = ON.** REQUIRED. Real
   verification emails (invitation + magic-link ownership emails) are only
   sent when email confirmations are enabled. Without it the register
   endpoint refuses with `email_verification_disabled` instead of faking
   success. Note: Players in the mobile app also receive confirmation emails
   on sign-up — the app already handles the pending state.
2. **Auth > URL Configuration > Site URL** = your dashboard origin (e.g.
   `https://your-dashboard-origin`).
3. **Auth > URL Configuration > Redirect URLs** = add
   `https://your-dashboard-origin/**` (covers `/setup` and `/reset`) and keep
   the mobile app origin if you use password recovery from the app.
4. **Auth > Providers > Email > "Enable magic link" (login with magic link)
   = ON.** REQUIRED for the existing-account upgrade path: registering with
   an email that already belongs to a Player account sends a magic-link
   ownership email through the public `/otp` endpoint.
5. Optional but recommended for production deliverability: configure custom
   SMTP (**Auth > SMTP Settings**). The built-in sender works but has strict
   rate limits; with custom SMTP, verification emails are sent through your
   own provider. (SMTP credentials stay server-side; nothing is exposed to
   the apps.)

## 4. Deploy the four Edge Functions

```bash
supabase functions deploy register-game-master
supabase functions deploy complete-game-master-setup
supabase functions deploy save-custom-course
supabase functions deploy teacher-summary
```

`supabase/config.toml` sets `verify_jwt = false` for
`register-game-master` (public, self-validating) and `verify_jwt = true` for
`complete-game-master-setup`, `save-custom-course` and `teacher-summary`.

## 5. Set the registration secrets (never in any client)

Registration is now OPEN — **`GM_SIGNUP_MODE` and `GM_BOOTSTRAP_CODE` no
longer exist and should be unset if present**:

```bash
supabase secrets unset GM_SIGNUP_MODE || true
supabase secrets unset GM_BOOTSTRAP_CODE || true

# Recommended: land verification links directly on the dashboard setup page
supabase secrets set GM_SETUP_REDIRECT_URL=https://your-dashboard-origin/setup

# Optional: lock CORS to your dashboard origins
supabase secrets set GM_WEB_ORIGINS=http://localhost:5173,https://your-dashboard-origin
```

No `SERVICE_ROLE_KEY` secret needs to be set: all functions resolve the
current built-in `SUPABASE_SECRET_KEYS` map automatically (legacy variable
kept only as fallback).

## 6. Configure the web dashboard (if not already done)

`teacher-web/.env.local` (never committed):

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon / publishable key>
```

If `GM_SETUP_REDIRECT_URL` is not set, make sure the hosted **Site URL**
points at the dashboard origin — verification links then land on the
dashboard root, where the app itself routes a pending Game Master session to
`/setup`.

## 7. Configure the mobile app

Set at build time (EAS secrets or `.env.local`):

```
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon / publishable key>
```

Without them the app stays fully offline (explicit in-UI state). Building:
use the existing EAS workflow (`eas build -p android --profile preview` for an
APK) — nothing about the build setup changed. The app's local database
migrates itself to v4 on first launch after update (progress tables are
rebuilt with course-scoped keys; every existing row is preserved — no reset).

## 8. Quick smoke test after applying

1. Open the dashboard -> "Create Game Master Account" -> enter display name +
   email (NO code field) -> submit. You must receive a real "Check your
   email" state AND an actual invitation email must arrive in the inbox.
2. Open the email link -> the dashboard `/setup` page appears -> set a
   password -> "Email verified and password set" -> the dashboard opens and
   Game Master access is granted.
3. Sign out -> sign in with the new email + password (normal login path).
4. Games -> Create game -> Step 1 basic info -> Step 2: select a catalog
   course AND create a custom course with the builder (guided editor or JSON
   import) -> Create game -> the Game opens with both courses attached.
5. Game detail -> Courses tab -> verify the custom course appears under "Your
   custom courses" with Edit JSON / Export / Remove / Delete actions.
6. Join Code tab -> copy the code. Mobile app -> Game Master tab -> sign in ->
   enter the code -> Connect -> the Game shows the catalog course AND the
   custom course (marked "Custom") -> open the custom course -> lessons and
   activities play through the standard learning flow -> progress syncs.
7. Complete the target lesson of a published assignment (catalog or custom) ->
   wait for sync (Game Master tab shows pending count, then "Up to date") ->
   the dashboard assignment completed count updates. Custom-course assignment
   targets use the picker in the assignment form (no free-typing needed).
8. Registration of an email that already belongs to a PLAYER account (from the
   mobile app): register on the dashboard -> a magic-link ownership email
   arrives -> opening it signs the owner in -> `/setup` sets the password ->
   the account becomes a Game Master and its Player progress is untouched.
9. Abandoned-registration recovery: register an email and do NOT open the
   email -> registering the same email again sends a fresh link (no codes
   involved, nothing is consumed).

## 9. Rollback notes

- Migrations are append-only; rolling back would require manual SQL — not
  recommended once registrations or custom courses exist.
- Edge Functions can be redeployed from git at any time; the previous
  register-game-master behavior (bootstrap/invite codes, or password at
  registration with no email) is not recommended to restore because it
  creates unverified or locked-out Game Masters.
- The web app is stateless; redeploy the previous build to revert UI.
- The mobile app's v4 local migration is one-way (composite progress keys);
  downgrading the app would require clearing app data (NOT recommended —
  Player progress would be lost).
- Hosted Auth settings (step 3) are toggles: turning "Confirm email" off
  again reverts to auto-confirm behavior (NOT recommended — the registration
  flow will refuse to send emails and returns
  `email_verification_disabled`).
