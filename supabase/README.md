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
| `functions/register-game-master/` | Public OPEN Game Master registration (real invitation email for new emails; magic-link ownership email for existing Player accounts; no trusted role granted here) |
| `functions/complete-game-master-setup/` | JWT-verified final step of Game Master registration (re-checks email verification, grants the trusted role, marks the registration completed) |
| `functions/save-custom-course/` | JWT-validated persistence for Game Master custom JSON learning content (server-side schema validation, safe deletion policy) |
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
Current migrations:

- `00001_initial_schema.sql` - profiles, catalog metadata, attempts, RLS.
- `00002_roles_games_assignments_sync.sql` - Games domain, join codes,
  assignments, idempotent Player progress sync.
- `00003_game_master_email_verification.sql` - pending-registration table.
- `00004_custom_courses.sql` - Game Master custom JSON courses
  (`custom_courses` + `game_custom_courses`, read-only RLS for clients, all
  writes through the validating Edge Function), custom-course assignment
  targets and the extended `get_game_overview`.

## Auth

- Players sign up through the app (role defaults to `student` via the
  `on_auth_user_created` trigger; migration 00002 hardened it so client
  metadata can never set a role). Email confirmations are enabled
  (`enable_confirmations = true`): Players receive a confirmation email and
  the app already handles the "check your inbox" + "email not confirmed"
  states.
- Game Masters register through the web dashboard with OPEN registration (no
  bootstrap or invite codes):
  - A brand-new email receives a real invitation email (Supabase Auth
    `inviteUserByEmail`); the link lands on the dashboard `/setup` page, the
    Game Master sets a password, and complete-game-master-setup grants the
    internal `teacher` role ONLY for the verified account.
  - An email that already belongs to an existing Player account receives a
    REAL magic-link ownership email (public `/otp` endpoint with
    `create_user: false` - it can only email existing accounts). Opening it
    verifies ownership; the same `/setup` flow upgrades the account to Game
    Master without touching its progress or password history.
  - Unverified accounts never hold the role; `profiles.role` only ever changes
    inside complete-game-master-setup (service role) behind the
    `protect_profiles_role` trigger.
- Existing Game Master invite codes (`game_master_invites` + Account page) and
  Player join codes remain untouched; registration simply no longer requires
  any code.

## Edge Functions

```bash
supabase secrets unset GM_SIGNUP_MODE || true   # REMOVED - open registration
supabase secrets unset GM_BOOTSTRAP_CODE || true # REMOVED - open registration
# Optional: land verification links directly on the dashboard setup page
supabase secrets set GM_SETUP_REDIRECT_URL=https://<dashboard-origin>/setup
supabase functions deploy health
supabase functions deploy register-game-master
supabase functions deploy complete-game-master-setup
supabase functions deploy save-custom-course
supabase functions deploy teacher-summary
```

`SERVICE_ROLE_KEY` is a server-side secret. It must exist only here and in the
function secrets - never in the Student APK, never in the Teacher Web build.

## Local development

```bash
supabase start     # local stack on ports from config.toml (API 54321, Studio 54323)
supabase db reset  # re-run migrations + seed.sql locally
```
