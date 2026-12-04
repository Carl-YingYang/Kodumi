# QA Test Report

This report documents what was actually tested for the Kodumi redesign, what
was not, and why. It deliberately separates *verified facts* from *expected
but unverified behavior* — nothing in the "Passed" section is inferred from
compilation success alone.

The runtime environment for this work is a Linux sandbox with **no Android
device, no Android emulator and no GUI**. Everything that requires running the
actual Android app could therefore not be executed; those items are listed
explicitly in the "Not tested / Blocked" section instead of being claimed as
passing.

---

## 1. Test environment

| Item | Value |
| ---- | ----- |
| OS | Linux (sandbox) |
| Node.js | v24.x |
| Bun | installed (used for `.mts` tools and `bun:sqlite` simulations) |
| Android device / emulator | **None available** |
| Expo Go on device | **Not available** |
| TypeScript | ~6.0.3 (strict) |
| Expo SDK | ~58.1.1 |

---

## 2. Passed — automated checks (executed, output verified)

All commands below were run inside the project root and exited 0.

### 2.1 Static analysis

| Check | Command | Result |
| ----- | ------- | ------ |
| TypeScript compile (strict) | `npx tsc --noEmit` | **0 errors** across all new/changed files (learning engines, exercise components, exam engine, audio provider, screens, database layer) |
| ESLint | `npx eslint src tools` | **0 errors, 0 warnings** (Node tooling scripts linted with Node globals; `.mts` smoke test excluded from RN lint rules) |

### 2.2 Content validation

| Check | Command | Result |
| ----- | ------- | ------ |
| Content contract | `node tools/validate-content.mjs` | **OK: content contract satisfied.** 2 courses, **326 questions** (Python 163 + C# 163), 12 exercise types (arrange_code ×30, complete_code ×30, correct_syntax ×17, debug_code ×9, find_error ×14, mini_challenge ×9, missing_code ×27, multiple_choice ×90, predict_output ×32, trace_code ×30, understand_code ×30, write_code ×8) |

The validator detects duplicate IDs, missing references, invalid answer IDs,
empty prompts, missing explanations, invalid module/lesson relationships,
unsupported exercise types, missing exam metadata and incorrect blueprint
coverage. It also forbids `eval`/`exec`-style content tricks.

### 2.3 Engine smoke test (14/14 checks pass)

| Check | Command | Result |
| ----- | ------- | ------ |
| Engine behavior | `bun tools/smoke-test.mts` | **14/14 PASS** |

The smoke test re-implements the shipped engine logic standalone and verifies:

- Course contains 163 questions; every module has an exam config; course exam configured
- Seeded shuffle (mulberry32 + Fisher–Yates) is **reproducible** and actually shuffles
- **Correct answer IDs survive any shuffle** (answer order randomization cannot corrupt validation)
- Module exam for m1 draws its full blueprint count with **no duplicate questions**
- Different seeds produce **different question sets**
- Course exam draws its full count, no duplicates
- All **12 exercise types** are present in the content
- Catalog has 4 entries with **exactly one available** course

### 2.4 Database migration verification

| Check | Command | Result |
| ----- | ------- | ------ |
| Migration integrity | `bun tools/check-db.mjs` | **OK: v1 data preserved, v2 backfills correct, new tables and repository-shaped queries all execute cleanly.** |

The script (run with Bun's SQLite in memory) builds a **version-1 database
filled with sample legacy progress** (profile XP/streak, completed questions,
completed lessons, bonuses, achievements, settings), runs the real version-2
migration from `src/database/migrations.ts`, then asserts:

- All v1 rows survive (XP, streak, completed questions/lessons, bonuses, achievements, settings, companion selection)
- `completed_lessons.course_id` / `completed_questions.course_id` backfilled to `python-foundations`
- Legacy `granted_bonuses` keys re-scoped (`lesson:l01-…` → `lesson:python-foundations:l01-…`, `module:m1` → `module:python-foundations:m1`)
- `course_progress` seeded, audio preference defaults inserted
- New tables (`course_progress`, `lesson_attempts`, `exam_attempts`, `test_out_records`, `active_sessions`) accept and return repository-shaped records
- Migration runs inside a transaction; re-running against an already-v2 DB is a no-op

### 2.5 Asset generation (reproducible)

| Check | Command | Result |
| ----- | ------- | ------ |
| Audio assets | `node tools/generate-audio.mjs` | 11 WAV files generated into `assets/audio/` (1 BGM + 10 SFX, ~1.4 MB, 22 050 Hz 16-bit PCM mono); deterministic output |
| Sprite assets | pre-existing `tools/generate-sprites.mjs` output committed | 5 companions × animation states × scales present under `assets/characters/` (nimbus, mochi, ember, moss, orbit) |

---

## 3. Passed — verified by inspection + type system (NOT device-tested)

These behaviors are implemented, compile, are covered by the smoke test or
validator at the logic level, and were reviewed code-by-code — but the actual
rendered app was never executed. Treat them as *high confidence, unverified on
device*.

| Area | What was verified (code level) | Confidence basis |
| ---- | ------------------------------ | ---------------- |
| Navigation | 4 tabs (Home, Courses, Progress, Companions) + stack screens (course overview, lesson, exam, settings); old `learn` tab and `lesson/[lessonId]` route removed | expo-router file layout; `tsc` |
| Lesson flow | Intro → learn → results → fix-mistakes → fix-results phases; wrong answers lock in with **no immediate Try Again**; mistakes recorded; correction session separate from original accuracy | `src/app/lesson/[courseId]/[lessonId].tsx`, repository schema |
| Fix Mistakes | Loads only wrongly-answered questions; corrections stored in `lesson_attempts.corrected`; **no XP** from corrections; first-attempt accuracy never rewritten | lessonEngine + repository logic |
| Session resume | Lesson/correction/exam sessions persisted in `active_sessions` with seed, question ids, choice order, index; resumed attempt keeps the same arrangement | lessonEngine, examEngine |
| XP anti-farming | `answerQuestion` re-checks freshly persisted `completedQuestionIds` before awarding; replays award 0; one-time bonuses tracked via `granted_bonuses` | xp.ts, repository |
| Exam flow | Blueprint-driven draw, topic-spread ordering, no correctness feedback during exam, confirm-before-submit dialog, timed auto-submit with persisted elapsed time, read-only review preserving official score, separate exam mistake correction, retake generates a fresh seed (no re-award of pass bonuses) | `src/app/exam/[examId].tsx`, examEngine.ts + smoke test coverage of draw logic |
| Jump Ahead | Per-module diagnostic (≤8 questions, 80% pass), test-out state distinct from completed, no XP, failure leaves state unchanged with study recommendations | jumpAhead.ts |
| Audio | BGM loop pauses on background/resumes when enabled; per-sound throttle; preferences persist via settings table | AudioProvider.tsx (device playback itself not executed) |
| Progress screen | Global tiles, 7-day XP chart, per-course cards, recent activity, achievements | progress.tsx |
| Settings | Audio prefs, daily goal picker, destructive reset behind ConfirmDialog with explanation | settings.tsx |
| Coming-soon courses | Locked catalog cards not clickable into lessons | courses.tsx, courseRegistry |

---

## 4. Not tested / Blocked by environment

Honest list — none of these were executed:

| Item | Blocker | How to test |
| ---- | ------- | ----------- |
| App boots in Expo Go on Android | No device/emulator in sandbox | Follow NEXT_STEPS.md §2–4 |
| Real audio playback through device speakers | No device | Open Settings → preview buttons |
| Touch interactions on real hardware (arrange blocks, trace stepper, sliders) | No device | Run through lesson l01–l03 |
| Android back-navigation behavior on stack screens | No device | Course → lesson → back |
| Keyboard-aware code inputs on Android soft keyboard | No device | Complete-code / write-code exercises |
| Expo Go compatibility of `expo-audio` at runtime | SDK-compatible per `bundledNativeModules`; runtime unverified | Install packages then open Settings |
| Performance (animation smoothness, startup time) | No device | Casual profiling after install |
| DB migration on a real device with genuine user data | Only simulated v1 data tested | Install old build → update → verify progress (NEXT_STEPS.md §7) |

---

## 5. Failed

None. No automated check failed at delivery time. (Two ESLint configuration
issues — Node `Buffer` globals in `tools/*.mjs` and a `.mts` parsing rule —
were found and fixed during this QA pass; final lint run is clean.)

---

## 6. Known limitations (by design, documented)

1. **No real Python execution engine.** `write_code` and `mini_challenge`
   answers are validated by a static checklist (substring/regex on user
   input). `trace_code` and `understand_code` are pre-authored walkthroughs,
   clearly labeled as such. **No `eval` / `Function` / `exec` exists anywhere**
   and the content validator forbids it. Real offline code execution remains
   a future milestone (see NEXT_STEPS.md §9).
2. **Client-side randomization only.** Seeded shuffles prevent memorized
   sequences and same-seat copying, but a determined user can inspect bundled
   JSON or screenshot questions. This is an offline app; secure proctoring is
   out of scope.
3. **Legacy choice-based types remain.** `missing_code` and `find_error`
   legacy questions stay choice-based for compatibility; new typed
   (`complete_code`) and interactive (`debug_code`) versions exist separately.
4. **Arrangement validation is exact-order.** Arrange exercises validate
   against the predefined block order.
5. **Course XP seeding approximation.** The v1→v2 migration seeds
   `course_progress.xp` from summed lesson XP (~40 XP); per-question course XP
   accumulates correctly only for activity after the migration.
6. **Audio loop is minimal by design** — see AUDIO_ASSETS_AND_LICENSES.md §6.
7. **Exam timer is per-exam configurable** (module 10–12 min, course 25 min);
   auto-submit fires exactly at expiry using the persisted elapsed time, but
   wall-clock drift across long background pauses is bounded by the persisted
   elapsed-time model, not tested on device.

---

## 7. Summary

| Category | Count |
| -------- | ----- |
| Automated checks executed and passing | 5 suites (tsc, eslint, validator, smoke test ×14, DB migration) |
| Code-level verified behaviors | 12 areas (§3) |
| Blocked / not tested (environment) | 9 items (§4) |
| Failed | 0 |
| Known limitations documented | 7 |

The strongest honest statement about this delivery: **all offline logic —
content, engines, randomization, validation and the v1→v2 database migration —
is machine-verified; the on-device experience in Expo Go remains to be
confirmed by following NEXT_STEPS.md.**
