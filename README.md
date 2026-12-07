# Kodumi - Monorepo Overview

This repository is a monorepo with three independent, separately deployable components:

| Component | Location | Stack | Responsibility |
| --- | --- | --- | --- |
| Learner Mobile App | repository root (`src/`, `app.json`, `eas.json`) | Expo + React Native + TypeScript | Learner experience for any subject, works offline, APK/AAB builds |
| Instructor Web App | `teacher-web/` | React + Vite + TypeScript | "Kodumi for Instructors": classes, learners, courses, assignments |
| Backend | `supabase/` | Supabase (PostgreSQL, Auth, Edge Functions) | Shared, secured data layer for both applications |

Isolation rules: no source imports across components, no shared build tooling, no shared version numbers. Updating one component never forces rebuilding another. Full details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/VERSIONING.md](docs/VERSIONING.md).

---

# Kodumi Learner App

Kodumi is a friendly learning app for everyone and any subject, built with React Native, Expo and TypeScript. Lessons are short and calm, progress is tracked per course, and everything keeps working without an account or a connection. The first bundled courses are Python and C#; the catalog is organized by subject so new courses can be anything - accounting, business, languages, and more.

- Clean modern UI with a single blue accent, readable light and dark modes
- Five original pixel-art companions that join lessons and celebrations
- Multi-course catalog grouped by subject (Technology today; more subjects ready to add)
- Two full courses: 15 interactive Python lessons and 15 interactive C# lessons, 326 questions in 12 question types
- Unit tests, a final test per course, and a short "skip ahead" test if you already know a unit - all randomized per attempt
- XP, streaks, daily goals and achievements; review mistakes without changing your score
- Optional account: join classes with an invite code and back up progress automatically
- Original background music and sound effects (programmatically generated, license-free)

## Quick start

Requirements: Node.js 18+ and the Expo Go app on your Android phone.

```bash
npm install
npx expo start
```

Then either press `a` in the terminal to launch an Android emulator, or scan the QR code shown in the terminal with Expo Go (Android). The whole application runs inside Expo Go - no custom development build required.

More detailed, step-by-step setup instructions for Windows live in [NEXT_STEPS.md](docs/NEXT_STEPS.md).

## Main features

| Area | What you get |
| ---- | ------------ |
| Courses | "My learning" (started or joined courses) and "Explore" grouped by subject; search appears only when the library is big enough to need it |
| Lessons | Compact intro with the question count and time estimate, randomized question sequence, instant feedback that never covers the answer, "Review mistakes" round, calm results screen |
| Questions | 12 types: multiple choice, predict the output, fill the blank, pick the valid code, find the bug, understand the code, trace the code, arrange the code, complete the code, debug the code, write your answer, mini challenge |
| Tests | Unit tests, a course final test and a skip-ahead test; seeded question draw, topic-spread ordering, timed auto-submit |
| Progress | Weekly XP chart, streak, total XP, per-course progress, recent activity, achievements grid |
| Companions | Five companions with sprite animations that react to your answers and unlock through milestones |
| Account | Guest by default; optional sign-in for classes and automatic backup of finished lessons and tests |
| Resume | Lesson, review and test sessions persist locally and resume exactly where you left them |

## Technology stack

| Layer | Technology |
| ----- | ---------- |
| Framework | Expo SDK ~58.1.1, React Native 0.88.1, React 19.3.0 |
| Language | TypeScript ~6.0.3 (strict; `npx tsc --noEmit` passes with 0 errors) |
| Navigation | expo-router ~58.0.34 (file-based routing, 4 bottom tabs + stack screens) |
| Storage | expo-sqlite ~58.0.18 (local database, versioned migrations via `PRAGMA user_version`) |
| Audio | expo-audio ~58.0.12 (one looping BGM player + lazily created SFX players) |
| Animation | react-native-reanimated 4.7.1 (120-200ms, reduced-motion aware) |
| Fonts | Nunito (400/600/700) and JetBrains Mono (400/700, code only) |

## Offline behavior

The learner app works entirely offline:

- All course content ships as bundled JSON files; nothing is fetched at runtime.
- All art (240 generated sprite frames, icons, splash) and all audio (11 WAV files) are bundled assets.
- All progress lives in a local SQLite database (`codequest.db`) including XP, streaks, completed questions and lessons, attempt history, test attempts, test-out records, resumable sessions, achievements, companions and audio preferences.
- Accounts are optional and only needed for classes and cloud backup. Everything else is on-device; streaks use the device's local date.

## Project structure

```
src/
  app/                          # Expo Router routes
    index.tsx                   # Redirects to the tutorial or Home tab
    _layout.tsx                 # Root stack: AudioProvider + AppStateProvider + ToastProvider
    (tabs)/                     # Bottom tabs: home, courses, progress, companions
    classes.tsx                 # Join by code, discover public classes, joined classes
    course/[courseId].tsx       # Course overview + learning path
    lesson/[courseId]/[lessonId].tsx  # Lesson runner (intro/learn/review/results)
    exam/[examId].tsx           # Unit test, final test, skip-ahead test
    settings.tsx                # Account, appearance, sound, daily goal, reset, about
  components/
    characters/                 # AnimatedSprite, PixelParticles, CharacterStage
    exercises/                  # One component per interactive question type + ExerciseRenderer
    cards/                      # CompanionCard, CourseProgressCard
    navigation/                 # Bottom tab bar
    ui/                         # Shared components: Card, Button, Badge, FormField, BottomSheet...
  constants/theme.ts            # Design tokens shared with the instructor web
  database/                     # database.ts (open/migrate), schema.ts, migrations.ts, repository.ts
  features/
    learning/                   # courseRegistry, lessonEngine, examEngine, randomization,
                                # answerValidation, jumpAhead (skip-ahead), continueTarget
    gamification/               # XP rules, achievements
    companions/                 # Companion roster + unlock rules
    audio/                      # AudioProvider (BGM/SFX playback + persistence)
  assets/                       # Generated sprite registry (sprites.ts) + audio registry (audio.ts)
  state/AppStateProvider.tsx    # Global progress state + actions (React context)
  types/index.ts                # Shared TypeScript types (content model, sessions, exams)
  utils/date.ts                 # Local-date helpers
assets/
  characters/                   # 240 generated pixel-art frames (md/lg/hero sets)
  audio/                        # 11 generated WAV files (1 BGM loop + 10 SFX)
  icons/                        # Sparkle particle sprite
  images/                       # App icon set + splash
data/
  courses/catalog.json          # Multi-course catalog grouped by subject
  courses/python-foundations.json  # The full Python course (units, lessons, tests)
  courses/csharp-foundations.json  # The full C# course (units, lessons, tests)
  python-lessons.json           # Legacy single-course source (kept for the migration tool)
tools/
  generate-sprites.mjs          # Pixel-art asset pipeline (Node, zero deps)
  generate-audio.mjs            # Audio synthesis pipeline (Node, zero deps)
  migrate-content.mjs           # Legacy content converter (deterministic)
  validate-content.mjs          # Content contract validator
  smoke-test.mts                # Engine smoke test (bun)
  check-db.mjs                  # Database migration test (bun, in-memory SQLite)
  preview-contact-sheet.png     # Visual review sheet for all 5 companions
  preview-frames.png            # Idle frame strips (bob/blink review)
```

## Course content architecture

Course content is data, not code. `data/courses/catalog.json` describes every course with a `category` field for subject grouping; each available course is a full JSON file such as `data/courses/python-foundations.json` containing units, lessons, questions, test blueprints and metadata (topics, learning objectives, difficulty, XP).

The learning engine (`src/features/learning/`) is subject-agnostic: it reads whatever course JSON is registered. Adding a course for any subject means adding one JSON file, one loader entry and one catalog entry - no engine changes. This is documented step by step in [ARCHITECTURE.md](ARCHITECTURE.md).

To edit or extend content, modify the JSON, then run:

```bash
node tools/validate-content.mjs
```

The validator checks ids, references, answer ids, question types, test blueprints and emoji-free text, and exits non-zero on any violation.

## Audio asset handling

All 11 audio files in `assets/audio/` (1 background-music loop + 10 sound effects) are original, synthesized by `tools/generate-audio.mjs` from primitive waveforms - no copyrighted material, no attribution required. Regenerate them any time:

```bash
node tools/generate-audio.mjs
```

Playback is handled by `expo-audio` through `AudioProvider` (one looping BGM player, lazily created per-sound SFX players, 70 ms throttle against rapid-tap stacking). Defaults for new installs: music off, sound effects on. Stored preferences are never overwritten. Details and licenses: [AUDIO_ASSETS_AND_LICENSES.md](AUDIO_ASSETS_AND_LICENSES.md).

## Database persistence

The SQLite database (`codequest.db`, opened via expo-sqlite) is versioned with `PRAGMA user_version`. Version 1 held the original single-course tables; later versions add course-scoped columns, lesson attempt history, exam attempts, test-out records, resumable sessions, audio preferences and the sync outbox - as append-only, non-destructive migrations that preserve every existing row. Migrations run in one transaction per version; a damaged database file is detected at startup and never deleted automatically (the learner chooses between a safe retry and an explicit, confirmed reset).

The migration itself, the data mapping for existing users, and the test results are documented in [DATABASE_MIGRATION.md](DATABASE_MIGRATION.md).

## Known limitations

- No real code execution engine: `write_code` and `mini_challenge` answers are validated by a static substring/regex checklist only; `trace_code` and `understand_code` are pre-authored walkthroughs clearly labeled as such. User code is never executed anywhere (no `eval`, `Function`, or `exec`; the content validator forbids them in content).
- The Android app has not been run on a device or emulator in the development environment. Expo Go compatibility is expected (expo-audio matches the SDK's bundled native modules) but unverified on real hardware. See [QA_TEST_REPORT.md](QA_TEST_REPORT.md).
- Arrange-the-code validation expects the exact block order.
- The background-music loop is composed programmatically and sounds intentionally minimal; it can be regenerated or replaced.
- Exam coverage gaps are recorded honestly when a topic pool cannot satisfy the blueprint (all current pools are sufficient).
- Legacy `missing_code` and `find_error` questions remain choice-based by design for content compatibility; typed completion and interactive debugging exist as separate question types.

## Deliberate decisions kept from the original project

Two identifiers intentionally retain the project's previous name (CodeQuest):

- The Android package and iOS bundle identifier remain `com.codequest.app`. Changing them would make Android treat the updated build as a different app, breaking upgrade compatibility for installed users.
- The SQLite database filename remains `codequest.db`. Renaming the file would orphan all locally stored progress for existing users, defeating the non-destructive migration.

Everything else user-visible (app name, slug, scheme, headers, README) has been renamed to Kodumi.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) - course architecture, engines, how to add a course
- [DATABASE_MIGRATION.md](DATABASE_MIGRATION.md) - database versioning details
- [LEARNING_AND_EXAM_SYSTEM.md](LEARNING_AND_EXAM_SYSTEM.md) - question types, XP rules, tests
- [AUDIO_ASSETS_AND_LICENSES.md](AUDIO_ASSETS_AND_LICENSES.md) - audio files and licensing
- [QA_TEST_REPORT.md](QA_TEST_REPORT.md) - what was tested and what was not
- [NEXT_STEPS.md](docs/NEXT_STEPS.md) - setup and next development steps

## Regenerating the pixel art

All companion sprites, icons and the sprite registry are generated deterministically:

```bash
node tools/generate-sprites.mjs
```

Each character has 4 states (idle, happy, confused, celebrate) with 4 frames each, exported at 96 / 128 / 192 px so on-screen rendering is always 1:1 and pixel edges stay crisp.

## Companion unlock rules

| Companion | Unlock condition |
| --------- | ---------------- |
| Nimbus    | Default companion |
| Mochi     | First achievement |
| Moss      | 3-day learning streak |
| Ember     | Complete Unit 2 (Logic and Conditions) of Python Foundations |
| Orbit     | 500 total XP |

## Troubleshooting

- Expo Go version mismatch: keep Expo Go updated to the SDK version used here (check `npx expo --version` against the Expo Go banner).
- Dependency drift: run `npx expo install --fix` to align versions with the SDK.
- Reset progress: use Settings > Reset progress inside the app (confirmation required), or clear app data for Expo Go.

---

# Kodumi for Instructors (teacher-web)

The web dashboard at `teacher-web/` is where instructors manage classes. Details, setup and deployment live in [teacher-web/README.md](teacher-web/README.md).

- Four pages: Home (what needs attention), Classes, Courses, Account
- Classes: create a class, add courses, share an invite code, close joining, archive
- Assignments: pick course -> unit -> lesson or test from real titles (no internal ids)
- Learners: progress, XP and last activity per class; learner detail with recent activity
- Course builder: guided editor by default, advanced direct editing for power users
- Same design tokens as the mobile app; light and dark themes; responsive down to 360px
