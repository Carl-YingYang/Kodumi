# Next Steps After Extracting the ZIP

Welcome to your updated Kodumi project. This document tells you exactly what
to do next on a **Windows PC**, with copy-paste-ready PowerShell commands.

> **Already done by the AI (do not redo):** all source-code changes, the
> multi-course data model and converted content (163 questions), the v1→v2
> SQLite migration, original BGM + 10 sound effects (already generated and
> bundled), all 9 documentation files, TypeScript compile (`0 errors`),
> ESLint (`0 errors, 0 warnings`), the content validator, the 14-check engine
> smoke test and the simulated v1→v2 migration verification. You do **not**
> need to run `tools/generate-audio.mjs` or `tools/migrate-content.mjs` — the
> generated outputs are already committed.

---

## 1. Prerequisites (one-time)

You need Node.js 18+ and a phone (or emulator) with **Expo Go** installed.
No Android Studio and no custom development build are required.

```powershell
# Check Node.js (needs 18 or newer). If missing, install from https://nodejs.org
node --version

# Install the Expo Go app on your Android phone:
#   Play Store -> search "Expo Go" -> Install
```

## 2. Install the project

```powershell
# Extract Kodumi-Redesign-Delivery.zip anywhere, then:
cd C:\path\to\Kodumi

npm install
```

## 3. Start the app

```powershell
npx expo start
```

- Press **`a`** in the terminal to open it in an Android emulator (if you have
  Android Studio installed), **or**
- Scan the QR code with **Expo Go** on your phone (use the same Wi-Fi network
  as the PC; if the QR fails, press `s` in the terminal to switch to the
  tunnel/connection URL mode).

The whole application runs inside Expo Go — `expo-audio` is included with the
Expo SDK's bundled native modules, so **no `expo prebuild` / dev client build
is required**.

## 4. First 10-minute smoke test on device

Walk this checklist once after launching (these are the things the AI could
not verify without a real device — see QA_TEST_REPORT.md §4):

1. **Boot** — the Home screen shows the companion card and
   "PICK UP WHERE YOU LEFT OFF" (empty state on first launch is correct).
2. **Audio** — background music starts softly; Settings (gear icon on Home)
   → toggle BGM/SFX, drag the volume sliders, press the preview buttons.
3. **First lesson** — Courses → Python Foundations → Start. Lesson l01 opens
   with an intro card, then mixes multiple choice, understand-the-code (tap
   the highlighted tokens) and other exercise types.
4. **Wrong answer behavior** — answer one question wrong on purpose: it must
   lock in, the companion reacts, and the lesson moves on (no Try Again).
5. **Results + Fix Mistakes** — finish the lesson; the results screen shows
   accuracy/time/XP and a "Fix Mistakes" button (re-answers the wrong ones,
   grants no XP).
6. **Exam** — complete the m1 lessons, then take the Module 1 exam: note the
   timer, flag a question, submit, confirm, and view the per-topic breakdown.
7. **Persistence** — force-close the app mid-lesson, reopen, press Continue:
   it resumes the same question in the same order.
8. **Background audio** — background the app: music pauses; return: it
   resumes (if enabled).

If everything above works, you have verified the full golden path.

## 5. Database migration verification (only if you had the old app installed)

The migration (v1→v2) runs automatically on first launch and is append-only —
it never deletes your old progress. To confirm on a device that already has
the previous CodeQuest/Kodumi build:

```powershell
# On the device, simply open the new version via Expo Go and check:
#  - old XP / streak / completed lessons are still shown
#  - Progress screen lists them under the python-foundations course
#  - Settings -> Reset Progress still works (this one is intentionally destructive)
```

Technical details: see DATABASE_MIGRATION.md. A simulated migration test
(`bun tools/check-db.mjs`) already passed with legacy sample data.

## 6. Useful verification commands (optional, PC-side)

```powershell
npx tsc --noEmit          # TypeScript strict check (expect: no output, exit 0)
npx eslint src tools      # Lint (expect: no output, exit 0)
node tools\validate-content.mjs   # Content contract (expect: OK ...)
bun tools/smoke-test.mts  # Engine smoke test (expect: 14x PASS)  # if bun is installed
```

## 7. Remaining development priorities (what to do next)

These are the honest gaps, in recommended order:

1. **On-device QA pass** — complete §4 above on your phone; fix anything that
   feels off (spacing, keyboard behavior, sound loudness). Do the same walk
   for the new C# Foundations course (it was machine-verified but not yet
   played end-to-end on a device).
2. **Audio polish** — if you want richer music, replace
   `assets/audio/bgm-kodumi-loop.wav` with an original track of your own
   (keep the filename/format) or tweak `tools/generate-audio.mjs`.
3. **Exam question bank growth** — the current pools are sufficient for the
   blueprints, but 20–30 more questions per module would widen per-attempt
   variety.
4. **Real offline code execution** — the big future milestone (§9).
5. **Third course** — bring JavaScript Basics to life the same way C# was
   added (see §8, which documents the recipe that already shipped once).

## 8. Adding a course (done once for C# Foundations — the recipe)

The engine is course-agnostic; no engine changes are needed. This exact
recipe shipped C# Foundations (163 questions, 3 modules, module + course
exams) without touching any engine code:

1. Author `data/courses/csharp-foundations.json` with the full schema:
   modules → lessons → questions with `correctAnswerId`, topics, exams.
   Question ids must be unique across ALL courses — the C# bank namespaces
   every id with its full lesson slug and uses `-csx` for guided exercises.
2. Flip the catalog entry in `data/courses/catalog.json` to
   `available: true` (and drop the `statusNote`). ✅ done for C#.
3. Register it in `src/features/learning/courseRegistry.ts`
   (`AVAILABLE_COURSES`). ✅ done for C#.
4. Validate: `node tools\validate-content.mjs` (it checks duplicates across
   courses, references, answer ids, exam blueprint sums). ✅ passing.
5. No database migration is needed — course-scoped tables key everything by
   `course_id`.

Repeat steps 1–4 for JavaScript Basics when you are ready for course three.

## 9. The offline code-execution decision

`write_code` / `mini_challenge` answers are validated by a **static
checklist** (no `eval`, no `Function`, no `exec` — validator-enforced), and
`trace`/`understand` exercises are clearly labeled walkthroughs. Real Python
execution on-device remains open. Options, in order of practicality:

| Option | Effort | Notes |
| ------ | ------ | ----- |
| Ship a tiny interpreter (e.g. Python-in-JS subset such as Skulpt/Brython bundles) | Medium | Runs in JS, offline, safe sandbox; supports only a language subset; must verify Expo/Android compatibility |
| Native Python runtime (Chaquopy-style) | High | Requires a custom dev build (leaves Expo Go); document why before choosing |
| Expanded static checklists per challenge | Low | Current approach; scale it per-exercise with more accepted patterns |

**Recommendation:** stay with static checklists for now, prototype a
Skulpt-style subset interpreter behind a feature flag, and only consider a
custom dev build if real execution becomes essential. Whatever you choose:
never `eval` user input, and keep the "walkthrough, not execution" labeling
honest.

## 10. What the AI completed vs. what remains for you

| Completed by AI | Your tasks |
| --------------- | ---------- |
| All source code, content conversion, migration, audio generation, docs, automated tests | `npm install`, `npx expo start`, on-device smoke test (§4), feedback/polish pass, future course content, code-execution decision |

---

Enjoy building Kodumi!
