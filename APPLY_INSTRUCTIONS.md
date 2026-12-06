# APPLY INSTRUCTIONS — Kodumi Phase 1: Game Master Dashboard

How to merge `Kodumi_Phase1_GameMaster_Updates.zip` into your existing Kodumi
repository. All archive paths are already repository-relative, so the whole
ZIP extracts straight over the repo root. Nothing is deleted, and no
unchanged files are included - you apply only this phase's delta.

These two markdown files (`APPLY_INSTRUCTIONS.md`, `IMPLEMENTATION_REPORT.md`)
are delivery documents. Keep them anywhere you like (e.g. `docs/`); they do
not need to be committed for the dashboard to work.

---

## 1. Where each file goes

Extract the ZIP at the repository root (the folder that contains `app.json`,
`src/`, `teacher-web/`, `supabase/`, `docs/`). The archive creates/overwrites
exactly these paths:

```
docs/DEPLOYMENT.md                              (overwrite)
teacher-web/README.md                           (overwrite)
teacher-web/index.html                          (overwrite)
teacher-web/package.json                        (overwrite)
teacher-web/package-lock.json                   (overwrite)
teacher-web/public/favicon.svg                  (overwrite)
teacher-web/public/companions/ember.png         (new)
teacher-web/public/companions/mochi.png         (new)
teacher-web/public/companions/moss.png          (new)
teacher-web/public/companions/nimbus.png        (new)
teacher-web/public/companions/orbit.png         (new)
teacher-web/src/App.tsx                         (overwrite)
teacher-web/src/components/Layout.tsx           (overwrite)
teacher-web/src/components/ui.tsx               (new)
teacher-web/src/lib/supabase.ts                 (overwrite)
teacher-web/src/main.tsx                        (overwrite)
teacher-web/src/pages/AccountPage.tsx           (new)
teacher-web/src/pages/CoursesPage.tsx           (overwrite)
teacher-web/src/pages/DashboardPage.tsx         (overwrite)
teacher-web/src/pages/LoginPage.tsx             (overwrite)
teacher-web/src/pages/StudentDetailPage.tsx     (overwrite)
teacher-web/src/pages/StudentsPage.tsx          (overwrite)
teacher-web/src/state/ThemeMode.tsx             (new)
teacher-web/src/styles.css                      (overwrite)
teacher-web/src/theme.ts                        (new)
teacher-web/src/types.ts                        (overwrite)
```

Quick check after extraction: `git status` should show modified files only in
`docs/` and `teacher-web/`, plus the five new companions and four new source
files listed above. The Student App (`src/`, `app.json`, `eas.json`, ...),
the `supabase/` folder and the scripts are NOT touched by this ZIP.

File purposes (details in IMPLEMENTATION_REPORT.md):

- `teacher-web/src/theme.ts` - design tokens extracted 1:1 from the Student
  App (light + dark palettes, fonts, helpers). Pure data, no dependencies.
- `teacher-web/src/styles.css` - the web design system consuming those
  tokens (neo-brutalist cards, chips, buttons, tables, dark theme,
  responsive rules incl. the mobile bottom tab bar).
- `teacher-web/src/components/ui.tsx` - shared primitives (NeoCard, Chip,
  StatTile, ProgressBar, DetailCell, EmptyState, ErrorState, ...).
- `teacher-web/src/state/ThemeMode.tsx` - light/dark/system provider
  (persists in localStorage, mirrors the app's ThemeProvider).
- `teacher-web/src/pages/AccountPage.tsx` - new Account page (identity,
  appearance switcher, session facts, backend connection, sign out).
- `teacher-web/public/companions/*.png` - copies of existing repo sprites
  (`assets/characters/...`) used as mascot/empty-state art on the web only.
- Everything else - the existing dashboard files, rewritten in the Game
  Master identity.

## 2. Post-extract steps

```bash
# 1) install the one new dependency (lucide-react) inside teacher-web
cd teacher-web
npm install

# 2) environment (unchanged from before; skip if .env.local already exists)
cp .env.example .env.local
#    fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from
#    Supabase Project Settings > API (publishable anon key only)

# 3) verify and build
npm run build        # tsc type-check + production build into dist/
npm run dev          # or: local dev server on http://localhost:5173
```

## 3. Database and Edge Functions

- **No new migration** - do NOT run `supabase db push` for this phase; the
  schema, RLS policies, `is_teacher()` and seed data are untouched.
- **No function redeploy** - `health` and `teacher-summary` are unchanged.
- Game Master accounts are provisioned in Supabase Studio (Authentication >
  Users) with user metadata `{"role":"teacher"}`; students keep the default
  role and sign in from the mobile app only.

## 4. Verify after applying

1. `npm run build` in `teacher-web` completes with zero errors.
2. Open the app: the login says "Welcome, Game Master" / "Sign in to manage
   your Kodumi learning world." and shows the pixel mascot.
3. Sign in with a Game Master account: the Overview renders real counts.
4. Sign in with a student account: it is rejected with "This account does
   not have Game Master access. Students sign in from the mobile app."
5. Repo hygiene (unchanged by this phase, quick regression net):
   `node scripts/verify-monorepo.mjs && node scripts/verify-eas-context.mjs`
6. Commit with your own message. This archive was produced from local commit
   `914cd43` on branch `redesign-testing`; nothing was pushed to GitHub.

## 5. Rollback

All changes are contained in `docs/DEPLOYMENT.md` and `teacher-web/`.
`git checkout -- teacher-web docs/DEPLOYMENT.md` plus deleting the four new
source files and the `teacher-web/public/companions/` folder restores the
previous state. The Student App and the Supabase backend were never touched.
