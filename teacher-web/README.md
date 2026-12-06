# Kodumi Game Master Dashboard

Independent React + Vite web control center for the Kodumi learning world:
Games, rosters, join codes, assignments, custom learning content and per-player
progress analytics. The people managing classrooms are **Game Masters** in the
Kodumi product experience - that is the visible identity across the UI, login
copy, navigation and notifications. (Internal database identifiers keep the
legacy `teacher` role value for backward compatibility; see the terminology
note below.)

The dashboard is the web-based counterpart of the Student Mobile App and uses
the app's actual design system: neo-brutalism (2.5px ink outlines, hard offset
shadows), the exact Kodumi light/dark palettes, Nunito + JetBrains Mono
typography and the existing pixel companion artwork. It talks to the SAME
Supabase project as the Student App through its own client and public (anon)
credentials only.

This app has its own dependencies, build and deployment. It is never bundled
into the Student APK (excluded by `/.easignore`) and never deployed together
with it.

## Pages

| Route | Purpose |
| --- | --- |
| `/login` | "Welcome, Game Master" sign-in with fail-closed role verification |
| `/signup` | OPEN Game Master registration (display name + email only; a real verification email is sent - no access codes) |
| `/setup` | Verification callback: password setup; grants the trusted role server-side for verified accounts |
| `/forgot`, `/reset` | Password recovery |
| `/` | Overview: totals, average accuracy, course performance, recent player activity, recent exam results |
| `/games` | Games list with rosters, statuses and attached courses |
| `/games/new` | Multi-step Create Game wizard: basic info + learning content (Kodumi catalog courses, custom JSON courses, or both) |
| `/games/:id` | Game detail: Overview, Roster, Courses (catalog + custom course management), Assignments, Join Code, Settings |
| `/players` | Player roster: server-side name search, pagination, per-player activity |
| `/players/:id` | Player profile: course activity, accuracy, mistake hotspots, exam performance |
| `/courses` | Course catalog card view (read-only metadata; custom courses live inside their Games) |
| `/assignments` | Cross-game assignment overview |
| `/account` | Game Master Account: identity, optional invite codes, appearance (light/dark/system), session facts, sign out |

## Custom course builder

Game Masters create their own learning content with the JSON-based custom
course system (schemaVersion "1.0", shaped after the Player app's bundled
course model):

- **Guided editor**: course meta, modules, lessons, code snippets and the
  common question types (multiple choice family, complete-the-code,
  arrange-the-code) - no JSON knowledge required.
- **JSON editor**: full control for advanced content (all 12 question types,
  module/course exams), with a downloadable template, a working example,
  `.json` import/export, formatting and instant validation.
- **Preview**: human-readable outline before saving.
- Validation runs in the browser AND again on the trusted backend
  (`save-custom-course` Edge Function) before anything is persisted; unsafe
  content (scripts, event handlers, javascript: URLs) is rejected with clear
  messages.
- The Course detail's Courses tab distinguishes "Kodumi catalog courses" from
  "Your custom courses" (edit JSON, export, remove from Game, delete with a
  Player-progress-safe policy).

See `src/lib/customCourseSchema.ts` for the exact schema and the mirrored
server validator in `supabase/functions/save-custom-course/validator.ts`.

## Setup

```bash
cd teacher-web
npm install
cp .env.example .env.local      # fill VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm run dev                     # http://localhost:5173
```

Environment values come from the shared Supabase project
(Project Settings > API). Only the URL and the public anon key are used; both
are safe for browsers because all sensitive access is guarded by Row Level
Security.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local dev server with HMR on port 5173 |
| `npm run build` | Type-check (`tsc`) then production build into `dist/` |
| `npm run preview` | Serve the production build locally |

## Data honesty

Every number on the dashboard comes from real Supabase rows. Cards render
honest empty states instead of placeholder statistics when no data exists.
Accuracy aggregates cover submitted runs only; roster counts are exact
(`count` queries); XP/time on a player profile reflect the recent runs kept
in the cloud (up to 50) and are labeled as such.

## Terminology note (Game Master vs. legacy `teacher`)

- **Visible UI**: always "Game Master" (dashboard title, login copy,
  navigation, empty states, notifications).
- **Internal identifiers**: `profiles.role = 'teacher'`, the `is_teacher()`
  RLS helper and the `teacher-summary` Edge Function keep their existing
  names. Renaming them would require a coordinated migration (constraints,
  policies, functions, seeds, clients) and is deliberately NOT part of this
  phase.

## Security

- OPEN self-registration with mandatory email verification through the
  register-game-master Edge Function; the trusted Game Master role is granted
  only by the complete-game-master-setup function for a verified email with a
  pending registration. Client-side role manipulation is impossible
  (`profiles.role` is protected by triggers + column grants).
- After sign-in the app verifies the caller's profile role (fail closed):
  anything other than the internal Game Master role is signed out immediately.
- Backend authorization stays with RLS (`is_teacher()` policies) - a UI check
  is convenience, not the security boundary.
- Custom course content is written ONLY through the save-custom-course Edge
  Function (validated server-side); `custom_courses` rows are read-only for
  browser clients via RLS.
- Only the publishable anon key is used in the browser; service role keys
  live exclusively in Edge Function secrets.

## Deployment

`npm run build` produces a fully static `dist/` folder. Deploy it to any
static host:

- **Vercel / Netlify**: build command `npm run build`, output directory `dist`,
  set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the project
  environment.
- **GitHub Pages / any CDN**: upload the contents of `dist/`.

Updating or redeploying the Game Master Dashboard never requires rebuilding
the Student APK, and vice versa (see `docs/DEPLOYMENT.md` and
`docs/VERSIONING.md`).
