# Kodumi Independent Versioning

The three components version independently. They must never share one release
number, and updating one component never bumps the others.

| Component | Version source | Bump when | Deployment artifact |
| --- | --- | --- | --- |
| Student Mobile App | `app.json` (`expo.version`) + Android `versionCode` (auto-incremented by EAS `preview`/`production` profiles) | Student-facing content, lessons, UI or exercise changes | APK (internal) / AAB (store) / GitHub Release |
| Teacher Web App | `teacher-web/package.json` (`version`) | Dashboard UI, queries or teacher-facing features | Static `dist/` deploy |
| Supabase Backend | `supabase/migrations/` ordered filenames (`00001_...`) | Any schema, policy or function change | Applied database state + deployed functions |

## Rules

1. **Student App**: bump `expo.version` (user-visible release) and let EAS
   auto-increment `versionCode`. Tags `vX.Y.Z` on the repository publish the
   matching APK as a GitHub Release (for example `v1.0.0`).
2. **Teacher Web**: bump its own `package.json` version per web release. The web
   deploy is independent from the mobile release train.
3. **Supabase**: never edit an applied migration. Create a new ordered
   migration file (`supabase migration new <name>`); the highest index is the
   current schema version. Seed data changes go to `seed.sql`, not to migrations.
4. Client compatibility: schema migrations must stay backward compatible with
   already-published Student APKs (additive columns/tables, optional payloads).
   This mirrors the Student App rule that saved local sessions must always
   restore.
