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

- Students sign up through the app (role defaults to `student` via the
  `on_auth_user_created` trigger in `00001_initial_schema.sql`).
- Create teacher accounts in Supabase Studio (Authentication > Add user) with
  `raw_user_meta_data` = `{"role": "teacher", "display_name": "..."}`, or use the
  commented SQL snippet at the bottom of `seed.sql`.

## Edge Functions

```bash
supabase secrets set SERVICE_ROLE_KEY=<service_role key>   # required by teacher-summary
supabase functions deploy health
supabase functions deploy teacher-summary
```

`SERVICE_ROLE_KEY` is a server-side secret. It must exist only here and in the
function secrets - never in the Student APK, never in the Teacher Web build.

## Local development

```bash
supabase start     # local stack on ports from config.toml (API 54321, Studio 54323)
supabase db reset  # re-run migrations + seed.sql locally
```
