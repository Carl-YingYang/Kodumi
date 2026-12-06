# Supabase Backend (Kodumi)

Independent backend project for the Kodumi monorepo: PostgreSQL schema, Row Level
Security, seed data and Edge Functions. It serves both the Student Mobile App
(repository root) and the Teacher Web App (`teacher-web/`), which connect to the
SAME Supabase project using their own Supabase clients and public (anon) keys.

This folder is deployed exclusively through the Supabase CLI. It is never part of
the Student APK (excluded by `/.easignore`) and never built by the Teacher Web app.

## Folder contents

| Path | Purpose |
| --- | --- |
| `migrations/` | Ordered SQL migrations (schema version source of truth) |
| `seed.sql` | One-time demo/course-catalog seed data (independent of migrations) |
| `functions/health/` | Public smoke-test Edge Function |
| `functions/register-game-master/` | Public Game Master registration (sends a real invitation email via Supabase Auth; no trusted role granted here) |
| `functions/complete-game-master-setup/` | JWT-verified final step of Game Master registration (re-checks email verification, grants the trusted role, consumes invites) |
| `functions/teacher-summary/` | Teacher-only aggregated analytics Edge Function |
| `config.toml` | Supabase CLI project configuration |
| `.env.example` | Developer-side CLI credentials (NEVER shipped to any client) |

## Setup

1. Install the CLI once: `npm install -g supabase` (or use `npx supabase`).
2. Create a project at https://supabase.com (one project shared by both apps).
3. Login and link this folder to that project:
   ```bash
   supabase login
   supabase link --project-ref <your-project-ref>
   ```
4. Copy `.env.example` to `.env` and fill in developer-side values
   (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`).

## Database

```bash
supabase db push                 # apply all ordered migrations
supabase db execute --file supabase/seed.sql   # apply seed data (or paste in Studio)
```

Migrations are applied in filename order and must never be edited after they
have shipped - create a new migration instead (`supabase migration new <name>`).

## Auth

- Players sign up through the app (role defaults to `student` via the
  `on_auth_user_created` trigger; migration 00002 hardened it so client
  metadata can never set a role). Email confirmations are enabled
  (`enable_confirmations = true`): Players receive a confirmation email and
  the app already handles the "check your inbox" + "email not confirmed"
  states.
- Game Masters register through the web dashboard: register-game-master sends
  a real invitation email (Supabase Auth `inviteUserByEmail`), the invite
  link lands on the dashboard `/setup` page, the Game Master sets a password,
  and complete-game-master-setup grants the internal `teacher` role ONLY for
  the verified account. Unverified accounts never hold the role.
- The bootstrap/invite code check and the "first Game Master" lock live in
  the Edge Functions, so abandoned registrations can never permanently lock
  the bootstrap flow.

## Edge Functions

```bash
supabase secrets set SERVICE_ROLE_KEY=<service_role key>   # required by teacher-summary
supabase secrets set GM_SIGNUP_MODE=bootstrap
supabase secrets set GM_BOOTSTRAP_CODE=<one-time code>      # first Game Master only
# Optional: land invitation links directly on the dashboard setup page
supabase secrets set GM_SETUP_REDIRECT_URL=https://<dashboard-origin>/setup
supabase functions deploy health
supabase functions deploy register-game-master
supabase functions deploy complete-game-master-setup
supabase functions deploy teacher-summary
```

`SERVICE_ROLE_KEY` is a server-side secret. It must exist only here and in the
function secrets - never in the Student APK, never in the Teacher Web build.

## Local development

```bash
supabase start     # local stack on ports from config.toml (API 54321, Studio 54323)
supabase db reset  # re-run migrations + seed.sql locally
```
