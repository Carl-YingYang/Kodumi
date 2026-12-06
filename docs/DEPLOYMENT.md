# Kodumi Build and Deployment Guide

Each component of the Kodumi monorepo builds and deploys independently.
Updating one component never forces rebuilding or redeploying another.

## 1. Student Mobile App (repository root)

Stack: Expo + React Native. Builds from the repository root.

### EAS builds (config in `eas.json`)

```bash
# install once: npm install -g eas-cli ; eas login
eas build -p android --profile preview     # installable APK (internal distribution)
eas build -p android --profile production  # Play Store AAB
```

The `preview` profile builds an APK with auto-incremented version codes; the
`production` profile builds an AAB for store submission.

### GitHub Actions (already wired)

Every push to `main` or `redesign-testing` runs `.github/workflows/build-apk.yml`
(cloud `expo prebuild` + Gradle `assembleRelease`) and uploads a `CodeQuest-APK`
artifact. Pushing a tag `v*` additionally publishes the APK as a GitHub Release.
This path exists as a zero-setup alternative to EAS; both use the repository root
as the build context and are isolated by `/.easignore` (EAS) and by the fact that
the Game Master Dashboard / Supabase are separate projects (Actions).

### Isolation

- `/.easignore` excludes `teacher-web/`, `supabase/`, docs, scripts and tooling
  from the EAS upload, so the APK build context contains Student App files only.
  EAS CLI uses `.easignore` INSTEAD of `.gitignore` when it exists, therefore
  `.easignore` mirrors `.gitignore` 1:1 before adding the monorepo rules - keep
  both files in sync.
- Verify the upload context any time:
  `node scripts/verify-monorepo.mjs && node scripts/verify-eas-context.mjs`.
- The Game Master Dashboard and the Supabase backend have their own
  repositories-in-repository tooling (own `package.json`, own lockfiles); neither
  is installed by `npm install`/`bun install` at the root.

## 2. Game Master Dashboard (`teacher-web/`)

Stack: React + Vite. Fully static build, any static host.
Product terminology: the UI says "Game Master" everywhere (login, navigation,
headings, notifications). The folder/package keep the legacy `teacher-web`
name for repository compatibility, and the database role identifier stays
`teacher` - see `teacher-web/README.md` for the terminology note.

```bash
cd teacher-web
npm install
cp .env.example .env.local   # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
npm run build                # outputs dist/
```

Deployment targets:

- **Vercel / Netlify**: import `teacher-web/` as the project root; build command
  `npm run build`; output directory `dist`; add the two `VITE_*` env vars.
- **Any CDN / GitHub Pages**: upload the contents of `dist/`.

Isolation: updating or redeploying the Game Master Dashboard never rebuilds the
Student APK; the Student App never imports dashboard source or dependencies.

## 3. Supabase Backend (`supabase/`)

Stack: PostgreSQL (migrations), Auth, Row Level Security, Edge Functions.

```bash
cd supabase
supabase login
supabase link --project-ref <project-ref>
supabase db push                                  # apply ordered migrations
supabase db execute --file ../supabase/seed.sql   # or paste seed.sql in Studio
supabase secrets set SERVICE_ROLE_KEY=<key>       # used by teacher-summary
supabase functions deploy health
supabase functions deploy teacher-summary
```

Isolation: migrations and functions deploy exclusively through the Supabase CLI.
Client apps receive only the project URL + anon key through their environment
files; the service role key never leaves this folder / function secrets.

### Verification after deployment

1. `GET <project-url>/functions/v1/health` returns `{"status":"ok"}`.
2. Sign a Game Master in on the dashboard and confirm the Overview loads
   (student accounts are rejected at the login gate).
3. The Student App (with env vars set) can read course rows; without env vars it
   stays fully offline.

## Deliverable ZIP

`node scripts/package-deliverable.mjs` produces one complete ZIP of the whole
monorepo (all three components + docs + scripts) with local artifacts excluded.
