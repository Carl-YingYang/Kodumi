# Kodumi for Instructors

Independent React + Vite web dashboard for Kodumi instructors: classes,
learners, courses, assignments and progress. Instructors create classes,
add courses, share an invite code and follow up on learners - while learners
use the Kodumi mobile app.

The dashboard is the web counterpart of the Kodumi learner app and shares its
design system: the exact same color tokens (one blue accent, neutral light and
dark themes), a system font stack and the pixel companion artwork. It talks to
the SAME Supabase project through its own client and public (anon) credentials
only.

This app has its own dependencies, build and deployment. It is never bundled
into the mobile APK (excluded by `/.easignore`) and never deployed together
with it.

## Pages

| Route | Purpose |
| --- | --- |
| `/login` | Instructor sign-in with fail-closed role verification |
| `/signup` | Open instructor registration (display name + email; one quick form) |
| `/forgot`, `/reset` | Password recovery |
| `/` | Home: greeting, three compact numbers (Classes, Learners, Due this week), "Needs attention", your classes; first-run checklist for new instructors |
| `/games` | Classes: card list, search when more than 8, "New class" |
| `/games/new` | One-page class creation: Name, Courses, Access (description and learner limit under "More options") |
| `/games/:id` | Class detail: Overview (invite code + status + numbers), Learners, Assignments, Courses, Settings |
| `/players/:id` | Learner detail: per-course progress, recent activity, test results (reachable from a class's Learners tab) |
| `/courses` | Courses: "Library" (Kodumi catalog with "Add to class") and "Your courses" (create, edit, export, delete) |
| `/account` | Account: identity, appearance (light/dark/system), password reset email, sign out |

Notes:
- Old `/players` and `/assignments` bookmarks redirect to Home (that data lives
  inside each class now); `/my-courses` redirects to `/courses`.
- Assignment targets are picked from real titles: the web keeps a generated
  outline of the bundled catalog courses (see below), so nobody types ids like
  `py-l03`.

## Course outlines for catalog courses

The bundled course content lives with the mobile app, so the web keeps a
small generated outline file for assignment pickers:

- Generator: `scripts/generate-course-outlines.mjs`
- Output (committed): `src/lib/courseOutlines.ts`

Regenerate after changing `data/courses/*.json`:

```bash
node teacher-web/scripts/generate-course-outlines.mjs
```

## Course builder

Instructors create their own courses with the custom course system
(schemaVersion "1.0", shaped after the app's bundled course model):

- **Guided editor** (default): course meta, units, lessons, question types -
  no technical knowledge required.
- **Advanced**: direct content editing for power users (all 12 question types,
  unit/final tests), with a downloadable template, a working example, import/
  export, formatting and instant validation.
- **Preview**: human-readable outline before saving.
- Validation runs in the browser AND again on the trusted backend
  (`save-custom-course` Edge Function) before anything is persisted; unsafe
  content (scripts, event handlers, javascript: URLs) is rejected with clear
  messages.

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

## Performance notes

- Every page is a lazy-loaded chunk (`React.lazy` + `Suspense`) with a shared
  skeleton; vendor libraries are split into stable chunks (react, router,
  supabase, lucide).
- The course builder and its schema load only when a page needs them.
- Reads go through a small in-memory stale-while-revalidate cache (~45s) so
  tab switching and back navigation are instant; every mutation invalidates it.
- The initial Home route ships well under 200 KB of JavaScript gzipped
  (measured ~65 KB including vendor chunks).

## Data honesty

Every number on the dashboard comes from real Supabase rows. Cards render
honest empty states instead of placeholder statistics when no data exists.
Counts are exact (`count` queries); per-learner XP and last-activity values
come from the `gm_player_rollups` RPC and degrade to "--" when unavailable.

## Terminology note (instructor vs. legacy `teacher`)

- **Visible UI**: always "Instructor" (and learner/class/assignment/unit/test
  wording throughout).
- **Internal identifiers**: `profiles.role = 'teacher'`, the `is_teacher()`
  RLS helper, the `games`/`game_members`/`game_courses`/`game_assignments`
  tables and the `teacher-summary` Edge Function keep their existing names.
  Renaming them would require a coordinated migration (constraints, policies,
  functions, seeds, clients) and is deliberately NOT part of this phase.

## Security

- Open self-registration; the trusted instructor role is granted server-side
  only through the existing Edge Functions. Client-side role manipulation is
  impossible (`profiles.role` is protected by triggers + column grants).
- After sign-in the app verifies the caller's profile role (fail closed):
  anything other than the internal instructor role is signed out immediately.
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

Updating or redeploying the dashboard never requires rebuilding the mobile
APK, and vice versa (see `docs/DEPLOYMENT.md` and `docs/VERSIONING.md`).
