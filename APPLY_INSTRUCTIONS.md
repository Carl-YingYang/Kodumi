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

## 2. Apply the database migration (hosted project)

`supabase/migrations/00002_roles_games_assignments_sync.sql` is append-only;
`00001_initial_schema.sql` is never touched. Pick one:

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push            # applies pending migrations only
```

Or, from the Supabase Dashboard SQL editor, paste and run the whole
`00002_roles_games_assignments_sync.sql` file once.

## 3. Deploy the two Edge Functions

```bash
supabase functions deploy register-game-master
supabase functions deploy teacher-summary
```

`supabase/config.toml` already sets `verify_jwt = false` for
`register-game-master` and `verify_jwt = true` for `teacher-summary`.

## 4. Set the registration secrets (never in any client)

```bash
# Recommended: first Game Master via one-time bootstrap code
supabase secrets set GM_SIGNUP_MODE=bootstrap
supabase secrets set GM_BOOTSTRAP_CODE=choose-a-long-random-code

# Optional: lock CORS to your dashboard origins
supabase secrets set GM_WEB_ORIGINS=http://localhost:5173,https://your-dashboard-origin
```

After the first Game Master exists, switch to invite mode so every additional
Game Master needs an invite created on the web Account page:

```bash
supabase secrets set GM_SIGNUP_MODE=invite
```

No `SERVICE_ROLE_KEY` secret needs to be set: both functions resolve the
current built-in `SUPABASE_SECRET_KEYS` map automatically (legacy variable
kept only as fallback).

## 5. Configure the web dashboard (if not already done)

`teacher-web/.env.local` (never committed):

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon / publishable key>
```

Also make sure the Supabase Auth Site URL + redirect URLs include your
dashboard origin (`/reset` recovery path) and the mobile app origin if you
use password recovery from the app.

## 6. Configure the mobile app

Set at build time (EAS secrets or `.env.local`):

```
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon / publishable key>
```

Without them the app stays fully offline (explicit in-UI state). Building:
use the existing EAS workflow (`eas build -p android --profile preview` for an
APK) — nothing about the build setup changed.

## 7. Quick smoke test after applying

1. Open the dashboard → "Create Game Master Account" → register with the
   bootstrap code → sign in.
2. Games → Create game (name + courses + status Active) → Join Code tab →
   copy the code.
3. Mobile app → Game Master tab → sign up / sign in → enter the code →
   Connect → the Game appears with courses and quests.
4. Complete the target lesson of a published assignment → wait for sync
   (Game Master tab shows pending count, then "Up to date") → the dashboard
   Overview/Player detail and the assignment completed count update.
5. Account page → create an invite (72h) → sign out → sign up a second Game
   Master with that invite → verify the first Game Master's Games/roster are
   invisible to them.

## 8. Rollback notes

- The migration is append-only; rolling back would require manual SQL
  (dropping the new tables/functions) — not recommended once Games exist.
- Edge Functions can be redeployed from git at any time.
- The web app is stateless; redeploy the previous build to revert UI.
