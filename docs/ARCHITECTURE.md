# Architecture

## Monorepo overview

Kodumi is organized as a monorepo with three strictly isolated components. Each has its own
dependencies, build commands, deployment pipeline and version number.

1. **Student Mobile App** (repository root, Expo + React Native): offline-first learning app.
   Builds APK/AAB from the repository root via EAS (`eas.json`) or GitHub Actions. Communicates
   with Supabase only through the optional client in `src/services/supabaseClient.ts` using the
   public publishable (anon) key from `EXPO_PUBLIC_*` environment variables.
2. **Teacher Web App** (`teacher-web/`, React + Vite): teacher dashboard for students, course
   progress and exam results. Own `package.json`, own build (`npm run build`), own deployment
   (any static host). Communicates with the same Supabase project through its own Supabase
   client using `VITE_*` public credentials only.
3. **Supabase Backend** (`supabase/`): PostgreSQL schema (ordered migrations), Row Level
   Security policies, seed data and Edge Functions. Deployed exclusively through the Supabase
   CLI. Secrets (service role key) live only here - never in the mobile or web client builds.

### Isolation guarantees

- No file in `src/` imports from `teacher-web/` or `supabase/`.
- No file in `teacher-web/src` imports from the Expo application source.
- `teacher-web` and `supabase` ship their own `package.json`; Expo never installs their
  dependencies and they never install Expo dependencies.
- `/.easignore` excludes `teacher-web/`, `supabase/`, docs and tooling from the EAS upload so
  the Student APK build context contains only Student App files. EAS CLI uses `.easignore`
  instead of `.gitignore` when it exists, so it mirrors `.gitignore` 1:1 plus the monorepo
  rules (self-contained).
- Updating Teacher Web or the Supabase backend does not require rebuilding the Student APK,
  and updating the Student App does not redeploy Teacher Web or the database.

---
# Kodumi Architecture

Kodumi is an offline-first React Native (Expo) application. This document describes the course architecture, the exercise engine, the content model, the randomization system, exam generation, progress tracking, the audio architecture and the database structure - and explains how to add a new course (for example C#) without touching the learning engine.

## 1. High-level layering

```
data/courses/*.json            Content (data, not code)
        |
src/features/learning/         Pure engines: registry, lesson, exams, randomization, validation
        |
src/database/repository.ts     Persistence (SQLite) + src/state/AppStateProvider.tsx (React state)
        |
src/app/**                     Screens (expo-router) + src/components/** presentation
```

Key properties:

- The engines in `src/features/learning/` are pure functions: no UI, no storage. They take content and state in and return results out.
- Content is loaded from bundled JSON; nothing is hardcoded in UI components.
- All writes go through the repository, which owns transactions and XP bookkeeping.

## 2. Course architecture

### Catalog

`data/courses/catalog.json` lists every course, available or planned. Current entries:

| Course id | Title | Status |
| --------- | ----- | ------ |
| `python-foundations` | Python Foundations | Available |
| `csharp-foundations` | C# Foundations | Available |
| `javascript-basics` | JavaScript Basics | Coming soon (locked) |
| `sql-fundamentals` | SQL Fundamentals | Planned (locked) |

Coming-soon entries render as locked cards on the Courses tab; they are not clickable into lessons.

### Course JSON model

Each available course is a JSON file typed by the interfaces in `src/types/index.ts`:

| Level | Fields |
| ----- | ------ |
| Course | `id`, `title`, `language`, `description`, `difficulty`, `available`, `accent`, `objectives[]`, `modules[]`, `lessons[]`, `courseExam` |
| Module | `id`, `title`, `description`, `accent`, `lessons[]` (ids), `objectives[]`, `exam` (ExamBlueprint) |
| Lesson | `id`, `moduleId`, `title`, `subtitle`, `intro` (body/code/output), `objectives[]`, `questions[]` |
| Question | `id`, `courseId`, `moduleId`, `lessonId`, `topicId`, `learningObjective`, `type`, `difficulty` (1-3), `prompt`, `code?`, `explanation`, `xp` (10/12/15/20), `tags?` |

An `ExamBlueprint` carries `questionCount`, `durationMinutes`, `passScore`, `passBonusXp` and a `blueprint[]` of `{ topicId, count, types? }` coverage items whose counts must sum to `questionCount` (the validator enforces this).

### Registry and lookups

`src/features/learning/courseRegistry.ts` is the single point where content enters the app:

- `CATALOG` is loaded from `catalog.json`.
- `AVAILABLE_COURSES` maps course ids to their JSON files (`python-foundations` and `csharp-foundations`).
- Lookup helpers: `getCourse`, `requireCourse`, `availableCourses`, `catalogEntry`, `courseOrder`, `getLesson`, `getModule`, `getModuleLessons`, `moduleQuestions`, `courseQuestions`, `questionById`.
- Progress predicates: `isLessonUnlocked`, `isLessonCompleted`, `isModuleCompleted`, `isModuleExamUnlocked`, `isCourseExamUnlocked`, `isCourseCompleted`, `getNextLesson`, `courseCompletionPercent`.
- `resolveContinueTarget` powers the Home screen's continue card (most recently active incomplete course first).

All predicates are pure functions of `(course, progress)` - no side effects, easy to reason about and test.

## 3. Exercise engine

Twelve exercise types are supported. The first five are legacy choice types kept compatible with migrated content; the rest are interactive experiences rendered by dedicated components in `src/components/exercises/`.

| Type | Component | Interaction summary |
| ---- | --------- | ------------------- |
| `multiple_choice` | `MultipleChoiceExercise` | Choose one of the shuffled answers |
| `predict_output` | `MultipleChoiceExercise` | Predict what code prints |
| `missing_code` | `MultipleChoiceExercise` | Pick the line that fills a blank |
| `correct_syntax` | `MultipleChoiceExercise` | Pick the syntactically valid code |
| `find_error` | `MultipleChoiceExercise` | Pick the buggy line/behavior |
| `understand_code` | `UnderstandCodeExercise` | Tap token chips to inspect code parts; completes via the `__understood__` sentinel |
| `trace_code` | `TraceCodeExercise` | Step through execution with variables table and output; completes via `__traced__` |
| `arrange_code` | `ArrangeCodeExercise` | Tap shuffled blocks into the correct order |
| `complete_code` | `CompleteCodeExercise` | Type the missing token (normalized matching) |
| `debug_code` | `DebugCodeExercise` | Tap the buggy line, then choose a fix |
| `write_code` | `WriteCodeExercise` | Multiline editor checked by a static checklist |
| `mini_challenge` | `MiniChallengeExercise` | Larger authoring task with the same checklist |

`ExerciseRenderer` dispatches to the right component; every component returns a `SubmissionPayload` (`answerId`, `selectedLine`, `arranged`, `typed`) that is evaluated by `answerValidation.ts`:

- Choice types and debug fixes compare **stable answer ids**, never indexes, so shuffling cannot break correctness.
- `complete_code` normalizes whitespace and case before comparing against `acceptedAnswers`.
- `arrange_code` requires the submitted block order to equal the canonical order.
- `understand_code` / `trace_code` complete when the learner has explored every annotation or replayed every step (sentinel payloads `__understood__` / `__traced__`).
- `write_code` / `mini_challenge` run a checklist of substring/regex patterns against the submitted code (comments stripped first). **User code is never executed** - there is no `eval`, `Function` or `exec` anywhere in the app, and the content validator rejects content that contains them.

The lesson flow itself is implemented in `lessonEngine.ts` (session creation, seeded ordering, first-attempt outcome recording, statistics) and orchestrated by the lesson screen.

## 4. Content model conventions

- Question ids are stable and globally unique (`l01-q1`, `l04-x2`, ...). Lesson and module ids are also stable, inherited from the legacy content (`l01-what-is-python` ... `l15-problem-solving`, modules `m1`-`m3`).
- Choice questions use `{ answers: [{ id, text }], correctAnswerId }`. The legacy `correctIndex` model was converted by `tools/migrate-content.mjs`, which generated stable ids such as `l01-q1-a0`.
- Every question carries a `topicId` from a fixed 14-topic taxonomy (`t-syntax` ... `t-problem-solving`) plus a `learningObjective` and a `difficulty` of 1-3. This metadata is what makes blueprint-driven exams possible.
- XP per question is one of 10/12/15/20.
- The Python course contains 163 questions: 75 migrated from the legacy course plus 88 hand-authored interactive ones.

## 5. Randomization system

`src/features/learning/randomization.ts`:

- **Seeded PRNG**: mulberry32, wrapped by `createRng(seed)`. Deterministic - the same seed always produces the same sequence.
- **Fisher-Yates shuffle** via `shuffleWithSeed(items, rng)` (non-mutating).
- **Per-attempt seeds**: every lesson session, correction session and exam attempt gets a fresh seed (`newSeed()`), and the seed is persisted with the attempt. Resuming a session reproduces exactly the same arrangement; a retake gets a different one.
- **What is shuffled**:
  - Choice order per question (`shuffledChoiceOrder`), stored as answer-id arrays in `choiceOrder` maps.
  - Arrange-block display order (`shuffledArrangeOrder`), derived from `session.seed ^ hash(question.id)` so it stays stable across resumes.
  - Question order within a lesson session and exam form.
- **Topic-spread ordering** (`topicSpreadOrder`): a greedy algorithm that repeatedly picks the largest remaining topic pool different from the previous pick, so same-topic exam questions do not sit next to each other.
- **Honest limits**: this is client-side randomization for an offline app. It prevents rote memorization of positions and easy copying between attempts; it cannot prevent screenshots or determined data inspection.

## 6. Exam generation

`src/features/learning/examEngine.ts` supports three exam kinds, identified by string ids:

| Kind | examId format | Blueprint source |
| ---- | ------------- | ---------------- |
| Module exam | `module:<courseId>:<moduleId>` | The module's `exam` blueprint |
| Course exam | `course:<courseId>` | The course's `courseExam` blueprint |
| Diagnostic | `diagnostic:<courseId>:<moduleId>` | Generated at runtime: sample evenly across the module's topics, up to 8 questions |

`generateExamForm(examId, seed?)`:

1. Parses the exam id and resolves the course and blueprint.
2. Builds the question pool: all questions of the module's lessons (module exams) or the whole course (course exam).
3. Draws per blueprint item: filters the pool by topic, optionally preferring requested exercise types, shuffles with the seed, and takes up to `count`. A topic pool smaller than the requested count yields an honest, recorded coverage gap (`coverageGaps` on the form) rather than a silently short exam.
4. Orders the drawn questions with `topicSpreadOrder` and stores the per-question choice order.

Blueprints for the Python course:

| Exam | Questions | Duration | Pass score | Pass bonus |
| ---- | --------- | -------- | ---------- | ---------- |
| Module 1 exam | 10 | 10 min | 70% | 40 XP |
| Module 2 exam | 10 | 10 min | 70% | 40 XP |
| Module 3 exam | 12 | 12 min | 70% | 40 XP |
| Course exam | 16 | 25 min | 70% | 100 XP |

Module pools hold roughly 53-55 questions each; the course bank is 163, so all current pools fully satisfy their blueprints. Scoring is `round(correct / total * 100)` (`examScoreFromAnswers`).

## 7. Progress tracking

Progress lives in SQLite (see section 9) and is projected into React state by `src/state/AppStateProvider.tsx`:

- **Global**: `totalXp`, `streak`, `lastLearnDate`, `todayXp`, `dailyGoalXp`, achievements, selected companion.
- **Per course** (`CourseProgressState`): course-scoped `xp`, `completedLessonIds`, `completedQuestionIds`, `testedOut` scopes, per-exam best/latest/attempts/passed, `timeSpentSec`, `lastActivityAt`.
- **Actions**: `answerQuestion` (records a first-attempt result and awards XP once), `finishLesson` (lesson completion, bonuses, achievements, companion unlocks), `submitExam` (score, pass bonus, test-out), `passDiagnostic`, `addTime`, plus settings actions.

Time tracking:

- Lessons use a **count-up** timer of active seconds; it pauses while the app is backgrounded via an `AppState` listener and only real active time is persisted (`addCourseTime`).
- Exams use a **countdown** when the blueprint has a duration; elapsed time is persisted with the session so a resumed attempt restores the correct remaining time, and expiry triggers auto-submit. Untimed exams record elapsed time.
- Time is tracked for awareness only and is never converted into XP.

XP anti-farming: `answerQuestion` re-checks the freshly persisted `completedQuestionIds` before awarding anything, so replays, resumed sessions and duplicate submissions can never farm question XP.

## 8. Audio architecture

- `src/features/audio/AudioProvider.tsx` wraps the app in a context exposing `prefs`, `playSfx(name)` and `updatePrefs(partial)`.
- One looping BGM player is created lazily from the bundled `bgm-kodumi-loop.wav`; SFX players are created lazily per sound and reused.
- A 70 ms throttle per sound prevents rapid taps from stacking.
- `setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' })` configures the session.
- An `AppState` listener pauses BGM on background/inactive and resumes on active only when enabled.
- Preferences (`AudioPrefs`: bgm enabled/volume, sfx enabled/volume, master mute) default to BGM on at 15%, SFX on at 60%, master mute off, and persist through the settings table via `getAudioPrefs`/`saveAudioPrefs`.
- `src/assets/audio.ts` is the registry mapping SFX names to `require()`d WAV files.

## 8b. Theming (light / dark mode)

- `src/constants/theme.ts` defines the `Palette` interface (one semantic key set for both modes), `LIGHT_COLORS` (soft-blue neo-brutalism) and `DARK_COLORS` (deep navy night surfaces, light ink, deepened pastel accents, near-black hard shadows). `navy` is the ink color: dark borders/text in light mode, light borders/text in dark mode; pastel accent keys darken in dark mode so text on accents stays readable.
- `src/state/ThemeProvider.tsx` exposes `{ mode, resolved, colors, isDark, setMode }`. The preference (`'light' | 'dark' | 'system'`) persists as the `appearance_mode` key of the existing settings table (`getAppearanceMode`/`saveAppearanceMode` in `src/database/repository.ts`) - no schema change. `'system'` follows the OS through `useColorScheme()`.
- Components never import the static palette: they call `useThemeColors()` (or `useTheme()`) and build styles via `makeStyles(C)` factories memoized on the palette, so a mode switch re-renders the whole themed tree.
- The option lives in Settings > Appearance (Light / Dark / System) plus a one-tap sun/moon toggle in the Home header.
- `app.json` sets `userInterfaceStyle: "automatic"` so the OS dark mode is detectable; the native splash stays light for the brief startup window.
- Progress screen uses `useWindowDimensions()` for responsive grids: global stats 2x2 on phones (4 columns at >= 520 px), achievements 2 columns (3 at >= 520 px); labels are never truncated.

## 8c. Progress screen structure

- Layout order: header -> global stats -> weekly chart -> per-course accordion -> recent activity -> achievements.
- The weekly chart draws honest bars: 0 XP days render a 3 px flat stub on the baseline (never a fake raised bar), a shared baseline line sits under the bars, a dashed guide line marks the daily goal, and today's bar/label are highlighted.
- `src/components/cards/CourseProgressCard.tsx` is a compact accordion: collapsed shows title, language, percent, thin progress bar and lesson count; expanded (one course at a time, controlled by the screen) shows XP, completed/tested-out counts, best/latest final exam ("Not attempted" when missing), best module exam, time learning, last activity and per-module progress. Courses without saved rows render a display-only zero fallback from the registry - nothing is written to SQLite.
- Achievements render as a compact card grid; locked cards use a dashed border plus lock icon and a "Locked - requirement" text line, so state never relies on color alone.

## 8d. Companions screen structure

- Roster layout: equipped-friend summary card, a real "N of 5 unlocked" line, then a responsive 2-column grid (3 columns at >= 520 px) of compact cards (sprite, name, Equipped/Unlocked/Locked badge, one-line role, "Tap to view").
- `src/components/companions/CompanionDetailsModal.tsx` is a bottom sheet (slide-in Modal) showing the hero sprite, role, full personality and state. Unlocked-but-not-equipped companions offer "Choose <name>" wired to the existing `actions.selectCompanion(id)`; equipped ones show a non-actionable "Currently equipped" note; locked ones show a disabled button plus the exact unlock hint. Closes via backdrop tap, the close button, or the Android back gesture (`onRequestClose`).
- Companion ids, personalities, unlock rules (`isCompanionUnlocked`) and persistence are untouched.

## 8e. Landing tutorial (first-launch onboarding)

- `src/components/onboarding/LandingTutorial.tsx` is a five-slide, tap-driven walkthrough (welcome, learn by doing, exams/diagnostics, companions, streaks). One slide at a time, Back/Next controls, page dots, Skip/Close, no swiping required; slide fades use Reanimated with `ReduceMotion.System`; fully themed via `useThemeColors()` so it follows light/dark mode.
- First launch: `src/app/index.tsx` redirects to `/tutorial` when `state.tutorialDone` is false; `src/app/tutorial.tsx` renders the flow in `'first'` mode and finishing (or skipping, or Android back from slide 1) calls `actions.completeTutorial()` then `router.replace('/(tabs)/home')` - the user can never get trapped.
- Replay: Settings > "Landing tutorial" > "Replay tutorial" opens the same component in `'replay'` mode inside a plain RN Modal; closing it never touches the stored flag.
- The `tutorial_done` flag persists as a settings-table key (read in `loadState()`, written by `saveTutorialDone()` in `src/database/repository.ts`) - no schema change, survives restarts and progress resets (like appearance and audio).

## 9. Database structure

Opened by `src/database/database.ts` (`codequest.db`, WAL mode, versioned by `PRAGMA user_version`, one transaction per migration, damaged-file recreation fallback). Version 1 tables:

| Table | Purpose |
| ----- | ------- |
| `profile` | Single row: total XP, streak, last learn date, companion, daily goal (+ v2: last course/lesson) |
| `daily_progress` | Per local date: XP and lessons done |
| `completed_questions` | One row per correctly answered question (+ v2: course_id) |
| `completed_lessons` | One row per completed lesson with XP earned and accuracy (+ v2: course_id) |
| `granted_bonuses` | One-time bonus ledger (lesson/module/exam bonus ids) |
| `achievements` | Unlocked achievements |
| `settings` | Key-value store (audio preferences) |

Version 2 additions (append-only, backfilled for existing users):

| Addition | Purpose |
| -------- | ------- |
| `profile.last_course_id`, `profile.last_lesson_id` | Continue-first Home |
| `course_id` columns on `completed_lessons` / `completed_questions` | Multi-course scoping |
| `course_progress` | Per-course XP, time spent, last activity |
| `lesson_attempts` | Full attempt history: duration, submitted/first-correct/total, accuracy, XP, mistakes JSON, corrected flag |
| `exam_attempts` | Per attempt: exam id, kind, seed, question ids, answers JSON, score, passed, duration |
| `test_out_records` | Passed Jump Ahead scopes (primary key course + scope type + scope id) |
| `active_sessions` | Resumable session payloads (lesson, fix, exam) keyed by string |

Full migration details, the data mapping for existing users and test results are in [DATABASE_MIGRATION.md](DATABASE_MIGRATION.md).

## 10. How C# Foundations was added WITHOUT duplicating the engine

The learning engine is language-agnostic: it consumes the course JSON model and never branches on which language a course teaches. **C# Foundations** shipped with exactly the recipe below - data changes plus two one-line registrations. The same recipe applies to any future course (for example JavaScript Basics).

### Step 1 - Create the content file

The shipped `data/courses/csharp-foundations.json` follows the same structure as `python-foundations.json` (3 modules, 15 lessons, 163 questions, module + course exams). The shape it must follow:

```json
{
  "id": "csharp-foundations",
  "title": "C# Foundations",
  "language": "csharp",
  "description": "...",
  "difficulty": "beginner",
  "available": true,
  "accent": "lavender",
  "objectives": ["..."],
  "modules": [
    {
      "id": "cs-m1",
      "title": "First Steps",
      "description": "...",
      "accent": "lavender",
      "lessons": ["csl01-hello-world"],
      "objectives": ["..."],
      "exam": {
        "questionCount": 10,
        "durationMinutes": 10,
        "passScore": 70,
        "passBonusXp": 40,
        "blueprint": [{ "topicId": "t-syntax", "count": 3 }]
      }
    }
  ],
  "lessons": [
    {
      "id": "csl01-hello-world",
      "moduleId": "cs-m1",
      "title": "Hello, C#",
      "subtitle": "...",
      "intro": { "body": "..." },
      "questions": [
        {
          "id": "csl01-q1",
          "courseId": "csharp-foundations",
          "moduleId": "cs-m1",
          "lessonId": "csl01-hello-world",
          "topicId": "t-syntax",
          "learningObjective": "...",
          "type": "multiple_choice",
          "difficulty": 1,
          "prompt": "...",
          "answers": [{ "id": "csl01-q1-a0", "text": "..." }],
          "correctAnswerId": "csl01-q1-a0",
          "explanation": "...",
          "xp": 10
        }
      ]
    }
  ],
  "courseExam": { "questionCount": 16, "durationMinutes": 25, "passScore": 70, "passBonusXp": 100, "blueprint": [] }
}
```

Notes:

- Topic ids (`t-syntax`, `t-variables`, `t-loops`, ...) are language-neutral labels; a C# course reuses the same taxonomy. If a genuinely new topic is needed, extend the `TopicId` union and `TOPIC_LABELS` in `src/types/index.ts` (the only shared-code change, and only when necessary).
- Use any of the 12 exercise types; interactive types work for any language because they carry their own tokens, steps, blocks, checks and fixes.
- Never use `correctIndex` - always stable answer ids.
- No emojis in content (the validator enforces this).

### Step 2 - Register the course (one line)

In `src/features/learning/courseRegistry.ts`, import the JSON and add it to `AVAILABLE_COURSES`:

```ts
import csharpCourse from '../../../data/courses/csharp-foundations.json';

const AVAILABLE_COURSES: Record<string, Course> = {
  'python-foundations': pythonCourse as unknown as Course,
  'csharp-foundations': csharpCourse as unknown as Course,
};
```

### Step 3 - Flip the catalog entry

In `data/courses/catalog.json`, set `"available": true` for `csharp-foundations` (and remove or adjust its `statusNote`). The Courses tab, Home continue logic, exam engine, achievements and progress storage all pick the course up automatically - they are already written course-agnostically against `courseRegistry`.

### Step 4 - Validate

```bash
node tools/validate-content.mjs
```

The validator checks the new file against the same contract (ids, references, blueprints, answer ids). One extra rule matters across courses: **question ids must be unique across ALL courses** - Python and C# both number their lessons `l01`...`l15`, so the C# bank namespaces every question id with its full lesson slug (and guided exercises use a `-csx` infix). `bun tools/smoke-test.mts` covers catalog integrity for both courses.

### Why nothing else changes

- Lesson, exam, diagnostic, randomization and validation code all receive `Course` objects and question lists; none of them read a course id or a language name.
- Progress predicates, XP rules and achievements iterate `availableCourses()`.
- The database is already course-scoped (`course_id` columns everywhere that matters).
- Companion unlock rules that mention a specific module are scoped to `python-foundations` explicitly, so new courses cannot affect them unintentionally.

This is exactly how Python Foundations itself is wired: one JSON file, one registry entry, one catalog entry.

## 11. Navigation map

```
RootStack
  (tabs)
    home          -> course/[courseId] -> lesson/[courseId]/[lessonId]
                                         exam/[examId] (module / course / diagnostic)
                  -> settings
                  -> tutorial (first launch, until tutorial_done)
    courses       -> course/[courseId]
    progress
    companions
```

`src/app/index.tsx` redirects `/` to the Home tab, or to `/tutorial` when the device has not completed the landing tutorial yet (`tutorial_done` in the settings table). `src/app/_layout.tsx` mounts `ThemeProvider`, `AudioProvider`, `AppStateProvider` and `ToastProvider` above the navigator and registers the stack screens.
