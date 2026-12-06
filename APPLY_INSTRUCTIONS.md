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
append-only and already applied — never edit them. The NEW migration
`00003_game_master_email_verification.sql` (pending-registration table for the
email verification lifecycle) must be applied. Pick one:

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push            # applies pending migrations only (00003)
```

Or, from the Supabase Dashboard SQL editor, paste and run the whole
`00003_game_master_email_verification.sql` file once.

## 3. Configure the HOSTED Supabase Auth settings (manual, one-time)

Local `config.toml` changes do NOT modify the hosted project. In the Supabase
Dashboard for the hosted project:

1. **Auth > Providers > Email > "Confirm email" = ON.** This is REQUIRED for
   the new registration flow: Supabase Auth only sends real
   invitation/confirmation emails when email confirmations are enabled.
   Without it, `inviteUserByEmail` silently auto-confirms and no email is
   sent (the register endpoint detects this and refuses with
   `email_verification_disabled` instead of faking success).
   Note: Players in the mobile app will also receive confirmation emails on
   sign-up — the app already handles the pending/`email not confirmed`
   states, no app change needed.
2. **Auth > URL Configuration > Site URL** = your dashboard origin (e.g.
   `https://your-dashboard-origin`).
3. **Auth > URL Configuration > Redirect URLs** = add
   `https://your-dashboard-origin/**` (covers `/setup` and `/reset`) and keep
   the mobile app origin if you use password recovery from the app.
4. Optional but recommended for production deliverability: configure custom
   SMTP (**Auth > SMTP Settings**). The built-in sender works but has strict
   rate limits; with custom SMTP, verification emails are sent through your
   own provider. (Hosting a custom SMTP does not expose any Supabase
   credential to the apps — SMTP credentials stay server-side.)

## 4. Deploy the three Edge Functions

```bash
supabase functions deploy register-game-master
supabase functions deploy complete-game-master-setup
supabase functions deploy teacher-summary
```

`supabase/config.toml` sets `verify_jwt = false` for
`register-game-master` (public, self-validating) and `verify_jwt = true` for
`complete-game-master-setup` and `teacher-summary`.

## 5. Set the registration secrets (never in any client)

```bash
# Recommended: first Game Master via one-time bootstrap code
supabase secrets set GM_SIGNUP_MODE=bootstrap
supabase secrets set GM_BOOTSTRAP_CODE=choose-a-long-random-code

# Recommended: land invitation links directly on the dashboard setup page
supabase secrets set GM_SETUP_REDIRECT_URL=https://your-dashboard-origin/setup

# Optional: lock CORS to your dashboard origins
supabase secrets set GM_WEB_ORIGINS=http://localhost:5173,https://your-dashboard-origin
```

After the first Game Master exists, switch to invite mode so every additional
Game Master needs an invite created on the web Account page:

```bash
supabase secrets set GM_SIGNUP_MODE=invite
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
points at the dashboard origin — the invitation link then lands on the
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
APK) — nothing about the build setup changed. Players now receive a
confirmation email on sign-up (see step 3.1) and the app already shows the
"check your inbox" dialog and blocks sign-in until confirmed.

## 8. Quick smoke test after applying

1. Open the dashboard -> "Create Game Master Account" -> enter display name +
   email + bootstrap code -> submit. You must receive a real "Check your
   email" state AND an actual invitation email must arrive in the inbox.
2. Open the email link -> the dashboard `/setup` page appears -> set a
   password -> "Email verified and password set" -> the dashboard opens and
   Game Master access is granted.
3. Sign out -> sign in with the new email + password (normal login path).
4. Games -> Create game (name + courses + status Active) -> Join Code tab ->
   copy the code.
5. Mobile app -> Game Master tab -> sign up (confirmation email arrives ->
   confirm) / sign in -> enter the code -> Connect -> the Game appears with
   courses and quests.
6. Complete the target lesson of a published assignment -> wait for sync
   (Game Master tab shows pending count, then "Up to date") -> the dashboard
   Overview/Player detail and the assignment completed count update.
7. Account page -> create an invite (72h) -> sign out -> register a second
   Game Master with that invite code -> verify the invite email arrives ->
   complete setup -> the first Game Master's Games/roster are invisible to
   them.
8. Abandoned-registration recovery (optional): register a bootstrap account
   and do NOT open the email. The bootstrap code remains usable (register
   again with the same code works); after the first verified Game Master
   completes, the bootstrap code stops working.

## 9. Rollback notes

- Migrations are append-only; rolling back would require manual SQL
  (dropping `game_master_registrations` and its policy/trigger) — not
  recommended once registrations exist.
- Edge Functions can be redeployed from git at any time; the previous
  register-game-master behavior (password at registration, no email) is not
  recommended to restore because it creates unverified Game Masters.
- The web app is stateless; redeploy the previous build to revert UI.
- Hosted Auth settings (step 3) are toggles: turning "Confirm email" off
  again reverts to auto-confirm behavior (NOT recommended — the registration
  flow will refuse to send emails and returns
  `email_verification_disabled`).
