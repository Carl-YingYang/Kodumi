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
| `functions/register-game-master/` | Public OPEN single-step Game Master registration: validates name/email/password, creates a CONFIRMED auth user through the admin API, grants the trusted `teacher` role server-side (no email verification step) |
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
- `00003_game_master_email_verification.sql` - pending-registration table
  (legacy; the current flow no longer uses it).
- `00004_custom_courses.sql` - Game Master custom JSON courses
  (`custom_courses` + `game_custom_courses`, read-only RLS for clients, all
  writes through the validating Edge Function), custom-course assignment
  targets and the extended `get_game_overview`.
- `00005_game_discovery_upgrade_analytics.sql` - game `visibility`
  (public/private), discovery/preview/public-join RPCs, status-transition
  guard, archived-game participation gate, `upgrade_to_game_master` and
  `gm_player_rollups` RPCs.

## Auth

- Email confirmations are DISABLED (`enable_confirmations = false` in
  `config.toml`; the hosted project needs the same change in Dashboard >
  Auth > Providers > Email). Registration collects a password on the form
  itself; password RECOVERY emails still work.
- Players sign up through the app (role defaults to `student` via the
  `on_auth_user_created` trigger; migration 00002 hardened it so client
  metadata can never set a role). Sign-up returns a session immediately.
- Game Masters register through the web dashboard with OPEN single-step
  registration: `register-game-master` validates the input, creates the auth
  user with `email_confirm: true` through the admin API (deterministic
  regardless of hosted confirmation settings), and grants the internal
  `teacher` role with the service role behind the `protect_profiles_role`
  trigger. The client signs in with the chosen password immediately.
- An existing Player upgrades through the explicit self-serve path:
  `upgrade_to_game_master()` (migration 00005, authenticated-only RPC) moves
  `student -> teacher` for the SAME user id - no duplicate account, learning
  history and memberships preserved. The dashboard shows an upgrade screen
  to Player-role sign-ins; the mobile app offers it in Settings.
- Player join codes and public-game discovery remain separate features;
  registration requires no codes.

## Edge Functions

```bash
supabase functions deploy health
supabase functions deploy register-game-master
supabase functions deploy save-custom-course
supabase functions deploy teacher-summary
```

(The legacy `complete-game-master-setup` function was removed with the
email-verification flow. If it is still deployed on the hosted project it is
unused and harmless; optionally delete it from the Supabase dashboard.)

`SERVICE_ROLE_KEY` is a server-side secret. It must exist only here and in the
function secrets - never in the Student APK, never in the Teacher Web build.

## Local development

```bash
supabase start     # local stack on ports from config.toml (API 54321, Studio 54323)
supabase db reset  # re-run migrations + seed.sql locally
```
