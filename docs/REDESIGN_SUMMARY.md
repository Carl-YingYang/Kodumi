# Kodumi Redesign Summary

This document describes what changed in the Kodumi redesign: the move from a single-course app to a multi-course platform, the new navigation, the new screens, the overhauled exercise experience, examinations, companion behavior, and the audio experience.

The redesign was a structural overhaul, not a reskin: the content model, the learning engine, the database and the audio layer were all rebuilt, while every existing user's progress was preserved through a non-destructive database migration.

## 1. Major design changes at a glance

| Area | Before | After |
| ---- | ------ | ----- |
| Identity | CodeQuest | Kodumi (app name, slug, scheme, package name, headers, copy) |
| Scope | Single Python course (75 questions, 5 exercise types) | Multi-course platform; Python Foundations and C# Foundations each ship with 163 questions in 12 exercise types (326 total) |
| Navigation | Tabs: home, learn, progress, companions | Tabs: home, courses, progress, companions |
| Home | Generic dashboard | Continue-first dashboard built around "Pick up where you left off" |
| Lessons | Immediate "Try Again" loop | Wrong answers lock in, mistakes are collected and corrected in a dedicated end-of-lesson Fix Mistakes session |
| Assessment | None | Blueprint-driven module exams, a comprehensive course exam, and Jump Ahead test-out diagnostics |
| Randomization | None | Seeded per-attempt shuffling of question order, choices and arrange blocks |
| Progress model | Global-only progress | Global XP plus per-course XP, time, attempts, exam scores and test-out records |
| Audio | None | Looping BGM + 10 SFX via expo-audio, with per-channel volume, master mute and persistence |
| Database | Version 1 schema | Version 2 schema (append-only migration, no data loss) |

## 2. Brand and naming

- The app is renamed to Kodumi everywhere user-visible: `app.json` (name, slug, scheme `kodumi`), `package.json` name, the Home header, theme comments and companion copy.
- Two identifiers are deliberately kept from the old name and documented as such:
  - The Android package / iOS bundle identifier `com.codequest.app` - changing it would break upgrade compatibility for installed users.
  - The SQLite filename `codequest.db` - renaming it would orphan existing local progress.

## 3. Navigation changes

### Tabs

The old **Learn** tab was replaced by a **Courses** tab, reflecting the multi-course catalog:

| Tab | Purpose |
| --- | ------- |
| Home | Continue-first dashboard with companion hero, daily quest and latest achievement |
| Courses | Course catalog with availability status |
| Progress | Global and per-course statistics, activity feed, achievements |
| Companions | Companion roster, unlock hints and selection |

### Stack screens

| Route | Purpose |
| ----- | ------- |
| `course/[courseId]` | Course overview plus the learning path per module |
| `lesson/[courseId]/[lessonId]` | Lesson runner (now course-scoped; the old unscoped `lesson/[lessonId]` route was removed) |
| `exam/[examId]` | One screen for module exams, the course exam and diagnostics |
| `settings` | New screen, reachable from the gear icon in the Home header |

Old routes removed: `(tabs)/learn.tsx` and `lesson/[lessonId].tsx`.

## 4. New and rewritten screens

### Home (`src/app/(tabs)/home.tsx`)

- Kodumi header with XP and streak chips plus a settings gear.
- Companion hero card with animated sprite.
- **Pick up where you left off** card: shows the course name, module, lesson title and percent progress with a Continue button. The target is resolved by `resolveContinueTarget`, which prefers the most recently active incomplete course and its stored last lesson, falling back to the first available course.
- Today's quest (daily goal progress).
- Active courses list, or a discovery card when nothing is started.
- Latest achievement card.

### Courses (`src/app/(tabs)/courses.tsx`)

- Catalog view: **Available** (Python Foundations and C# Foundations, each with progress summary and Continue/View actions) and **Coming soon** (locked, non-clickable cards for JavaScript Basics "Coming soon" and SQL Fundamentals "Planned").

### Course overview (`src/app/course/[courseId].tsx`)

- Course header: title, language, difficulty, description, progress summary, objectives.
- Learning path per module using the zigzag `LessonNode` component, which now supports all lesson states: locked, available, current, in progress, completed, tested out, mastered.
- Per-module exam buttons (unlocked when every lesson of the module is completed or tested out).
- Jump Ahead buttons per module.
- Comprehensive course final exam card (unlocked when every module is cleared).

### Lesson runner (`src/app/lesson/[courseId]/[lessonId].tsx`)

- Phases: intro -> learn -> results -> fix -> fixResults.
- No mid-lesson "Try Again": a wrong answer locks, the companion reacts confused, a sheet explains that the mistake is saved for the end, and the learner continues.
- Results screen with first-attempt accuracy, correct/incorrect counts, active time, XP breakdown, module progress, companion celebration by accuracy tier, and newly unlocked achievements and companions.
- Fix Mistakes session at the end, containing only the wrongly answered questions.
- Full resume support: closing the app mid-lesson restores the same seeded attempt.

### Exam screen (`src/app/exam/[examId].tsx`)

- Intro with instructions, coverage chips, and stats (question count, time limit, pass score).
- Question-dot navigation, Prev/Next, flag-for-review, answered counter, sticky Submit bar, and a confirmation dialog that warns about unanswered questions.
- Timed exams show remaining time (turning coral under one minute) and auto-submit at expiry.
- Results with score, pass/fail, per-topic breakdown, companion reaction, Review Answers, Fix Mistakes and Retake.

### Progress (`src/app/(tabs)/progress.tsx`)

- Global stat tiles and a 7-day XP chart.
- Per-course cards: completion percent, completed/tested-out lesson counts, course XP, best final and module exam scores, latest score, and time spent.
- Recent activity list assembled from lesson attempts and exam attempts.
- Achievements list.

### Settings (`src/app/settings.tsx`) - new

- Audio preferences: BGM on/off + volume slider, SFX on/off + volume slider, master mute, and preview buttons (tap, correct, xp, fanfare) using a custom tap-to-set `NeoSlider`.
- Daily goal selection (20/30/50/75/100 XP).
- Reset progress with a confirmation dialog that explicitly explains what will be deleted.
- About section.

## 5. Exercise experience

Five legacy choice types were kept compatible (multiple choice, predict the output, fill the blank, pick the valid code, find the bug) and were migrated to stable answer ids so shuffling can never break validation.

Seven new interactive exercise types were added, each with a dedicated component:

| Type | Interaction |
| ---- | ----------- |
| Understand the code | Tap token chips over the code to inspect what each part does; completes when everything has been explored |
| Trace the code | Step through execution line by line with a variables table and accumulated output; prev/next/replay controls |
| Arrange the code | Tap blocks from a shuffled pool into an ordered answer area |
| Complete the code | Type the missing token into a single blank; whitespace/case normalized, optional hint bank |
| Debug the code | Tap the buggy line, then choose the correct fix option |
| Write your code | Multiline editor validated by a static checklist (substring/regex) with a sample solution |
| Mini challenge | Larger authoring task with the same static checklist validation |

Answer submission is uniform (`ExerciseRenderer`), feedback arrives in a bottom sheet with the explanation, and every question carries topic, objective, difficulty and XP metadata.

## 6. Companion behavior

The roster is unchanged (Nimbus, Mochi, Ember, Moss, Orbit) but behavior is richer:

- Companions react per answer: celebrate on correct answers, confused on locked-in mistakes, and celebrate/happy tiers on the results screen based on accuracy.
- Ember's unlock is now course-scoped: complete Module 2 (Logic and Conditions) of Python Foundations rather than a global lesson count.
- Companion unlocks surface on the lesson results screen alongside new achievements.

## 7. Exam experience

A full examination layer was added on top of the lesson engine:

- **Module exams**: 10 questions / 10 minutes for m1 and m2, 12 questions / 12 minutes for m3; pass at 70%; one-time 40 XP pass bonus.
- **Course exam**: 16 questions / 25 minutes across all 14 topics; pass at 70%; one-time 100 XP pass bonus.
- **Jump Ahead diagnostics**: 8 questions sampled evenly across a module's topics; pass at 80% to test out of the module (no XP).
- Every attempt is generated from a fresh seed: questions drawn from per-topic pools, no duplicates within an attempt, same-topic questions spread apart.
- During an exam there is no correctness feedback and no retry; timed exams auto-submit when time expires.
- After an exam: score, per-topic breakdown, read-only Review Answers, a separate Fix Mistakes session that never changes the official score, and Retakes with a fresh randomized form (retakes never re-award the pass bonus).

## 8. Audio experience

- A soft, whimsical chiptune BGM loop (about 23 seconds) plays at a default 15% volume; ten short sound effects cover taps, correct/wrong answers, XP, lesson completion, achievements, companion unlocks, exam submit/results and celebration.
- SFX default to 60% volume; a 70 ms throttle prevents rapid taps from stacking into noise.
- BGM pauses automatically when the app is backgrounded or inactive and resumes when it becomes active again (only if enabled).
- The audio session is configured with `playsInSilentMode: true` and `interruptionMode: 'mixWithOthers'` so it coexists with music apps.
- All preferences persist in SQLite and survive restarts; the Settings screen offers on/off switches, sliders, master mute and preview buttons.

## 9. What did not change

- The neo-brutalist visual language and token palette (background `#F4F8FF`, primary `#5B7CFA`, navy `#273451`, plus lavender/mint/yellow/coral accents).
- Global XP, streaks, daily goals and the daily progress model.
- The generated pixel-art pipeline (`tools/generate-sprites.mjs`) and the companion sprite system.
- The offline-first, no-account, no-network principle.
