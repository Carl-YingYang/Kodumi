# Kodumi Learning and Exam System

This document explains how learning works in Kodumi: every exercise type and its validation, the Fix Mistakes flow, XP rules (including anti-farming), time tracking, accuracy, the Jump Ahead rules, exam blueprints, question randomization, exam scoring, review and retakes.

## 1. Exercise types (12 total)

Kodumi ships two full courses - Python Foundations (163 questions) and C# Foundations (163 questions) - for 326 questions across 12 exercise types. Per-type counts per course:

| Type | Python | C# | Kind |
| ---- | ------ | -- | ---- |
| `multiple_choice` | 45 | 45 | Choice |
| `predict_output` | 16 | 16 | Choice |
| `missing_code` | 13 | 14 | Choice |
| `correct_syntax` | 8 | 9 | Choice |
| `find_error` | 8 | 6 | Choice |
| `understand_code` | 15 | 15 | Interactive |
| `trace_code` | 15 | 15 | Interactive |
| `arrange_code` | 15 | 15 | Interactive |
| `complete_code` | 15 | 15 | Interactive |
| `debug_code` | 5 | 4 | Interactive |
| `write_code` | 4 | 4 | Interactive |
| `mini_challenge` | 4 | 5 | Interactive |

### How each type works

| Type | Learner interaction |
| ---- | ------------------- |
| Multiple choice | Read a prompt (optionally with code) and tap one of the shuffled answers |
| Predict the output | Read a code snippet and choose what it prints |
| Fill the blank (missing code) | Choose which line fills a marked gap in the code |
| Pick the valid code (correct_syntax) | Choose which snippet is syntactically valid |
| Find the bug | Choose which line or behavior is wrong |
| Understand the code | Tap token chips overlaid on annotated code (variables, values, operators, functions, keywords, syntax); each tap reveals a short note. The question completes when every token has been inspected and the learner confirms understanding |
| Trace the code | Step through a pre-authored execution walkthrough: highlighted line, variables table, accumulated output; prev/next/replay controls. Completes after every step has been replayed |
| Arrange the code | Tap code blocks from a shuffled pool into an ordered answer area, then submit the sequence |
| Complete the code | Type the missing token into a single `___` blank; an optional hint bank of tappable keywords is available |
| Debug the code | Two-step interaction: tap the buggy line in the code, then choose the correct replacement line from fix options |
| Write your code | Write a short program in a multiline editor (optional starter code); validated by a static checklist with a visible sample solution |
| Mini challenge | A larger authoring task with the same editor and checklist validation |

All five legacy choice types are rendered by one shared component (`MultipleChoiceExercise`) with a stable, shuffled-safe answer model.

## 2. Answer validation per type

Validation lives in `src/features/learning/answerValidation.ts` as pure functions. Deterministic and shuffle-safe by design: correctness is compared against **stable answer ids**, never positional indexes.

| Type | Correct when... |
| ---- | --------------- |
| Choice types (multiple_choice, predict_output, missing_code, correct_syntax, find_error) | The submitted `answerId` equals the question's `correctAnswerId` |
| Debug code | The selected line equals `buggyLine` **and** the chosen fix id equals `correctFixId` (both conditions must hold) |
| Complete code | The typed text, after whitespace collapsing, trimming and lowercasing, matches any of `acceptedAnswers` (same normalization) |
| Arrange code | The submitted block sequence has the full length and each position holds the canonical block for that position |
| Understand code | The payload carries the `__understood__` sentinel, set once every token note has been inspected |
| Trace code | The payload carries the `__traced__` sentinel, set once every step has been replayed |
| Write code / Mini challenge | Every checklist item passes on the submitted code (comments stripped first) and the submission is non-empty |

Checklist items (`CodeCheck`) are substring or regular-expression patterns (`regex`, optional `multiline` flag). A failed regex compilation counts as a failed check rather than crashing. **User code is never executed**: there is no `eval`, `Function` or `exec` anywhere in the app, and the content validator rejects content containing them. Write-code questions therefore grade structure and key constructs, not arbitrary runtime behavior.

## 3. Fix Mistakes (lesson and exam)

The redesign removes the mid-lesson "Try Again" loop. Wrong answers are locked in, acknowledged, and corrected at the end.

### Lesson completion rules

**A lesson counts as completed if and only if EVERY question was answered correctly, including the full retry queue** (`lessonEngine.isLessonComplete`; progress-level persistence lives in `courseRegistry.isLessonCompleted`):

1. Phases: intro -> learn -> fixIntro -> fix -> results.
2. The learn pass ending with **zero wrong answers is the completion**. The completion sequence runs once: the attempt row is finalized (one row covers the whole lesson), all correctly-answered questions are bulk-recorded and question XP is banked, the one-time lesson/module bonuses fire, achievements/companions unlock, course time is added and the Inkbits reward is earned.
3. The learn pass ending with **wrong answers commits NOTHING** - no completion flag, no XP, no streak, no bonuses, no unlocks, no Inkbits. Only the fix session + loop payload are saved (resume data), and the attempt row stays open until completion.
4. Each fix pass must clear its still-wrong ids. Fix results accumulate across rounds (`lessonloop:` payload); the loop ends only when `isLessonComplete` holds for every question of the lesson. Then the same completion sequence runs (the perfect flag is false whenever the learn phase had any mistake).
5. **Quitting mid-learn or mid-fix grants nothing** and never shows the results screen; the session stays resumable. The learn phase now uses the same leave-confirmation dialog as the fix phases ("Your answers in this lesson won't count yet").
6. Completion is idempotent: replays re-record nothing (`INSERT OR IGNORE` / `ON CONFLICT DO NOTHING`), re-awarded XP is 0, bonuses stay ledger-guarded and replays earn no Inkbits. Old progress is never deleted (forward-only).

Mechanics (unchanged): on a wrong answer there is no immediate retry - the answer locks, the companion reacts confused and the learner continues. The **Fix Mistakes** session loads only the wrongly answered questions as a separate correction session (fresh seed, new shuffles) and is resumable through the `active_sessions` table like normal lessons. The original first-attempt accuracy is never rewritten; corrections are recorded separately (`lesson_attempts.corrected`) and never award XP.

### Exam flow

- After an exam, Review Answers shows every question with the learner's submission and the correct answer (read-only; the official score is preserved).
- **Fix Mistakes** for exams works like the lesson version: a separate session with only the wrong questions, never changing the official attempt's score, awarding no XP.

## 4. XP rules

All XP bookkeeping is centralized in `src/features/gamification/xp.ts` and the repository:

| Rule | Detail |
| ---- | ------ |
| Question XP | 10 / 12 / 15 / 20 per question (set per question in content). Decided per first-attempt answer, but **banked once at lesson completion** (quitting mid-lesson leaves no XP) and only for questions not already mastered in an earlier completion |
| Lesson bonus | One-time 20 XP for the first completion of a lesson (`lesson:<courseId>:<lessonId>`) |
| Module bonus | One-time 50 XP when every lesson of a module is completed or tested out (`module:<courseId>:<moduleId>`) |
| Exam pass bonus | One-time bonus for the first passing attempt: 40 XP per module exam, 100 XP for the course exam (`exam:<courseId>:<examId>:pass`) |
| Fix Mistakes | Never awards XP (fix-corrected questions are recorded with 0 XP so replays cannot re-award them) |
| Jump Ahead diagnostics | Never awards XP |
| Inkbits | Earned at first completion only: base 1 Ink per ~8 lesson XP (min 6, flat 12 without XP data), +5 first-try perfect, +1/streak day (cap 10), +50 unit / +200 course - see `features/market/economy/README.md` |
| Time | Tracked for awareness, never converted into XP |

### Anti-farming

- One-time bonuses are granted through the `granted_bonuses` ledger; `grantBonusOnce` is a single atomic `INSERT OR IGNORE` (reading `changes`), so bonuses can never re-trigger or double-grant.
- **No DB writes happen during the learn phase anymore.** `answerQuestion` is read-only: it re-checks the freshly persisted `completedQuestionIds` for the per-answer award decision. At completion, `completeLessonRecords` bulk-inserts the correctly-answered questions (`INSERT OR IGNORE`) and marks the lesson (`INSERT ... ON CONFLICT DO NOTHING`) in one transaction; XP is granted once from the newly-inserted rows only, so resumed legacy sessions and replays never double-grant.
- The lesson engine additionally refuses to record a second outcome for the same question inside one session.
- Exam retakes never re-award the pass bonus; the bonus key stays in the ledger.
- XP awarded during a session is computed against the session's stored outcomes, so a resumed session cannot double-award.

### Streaks and daily goals

- Earning XP on consecutive local days increases the streak; missing a day resets it. Streak logic uses the device's local date.
- The daily goal (default 30 XP, configurable to 20/30/50/75/100 in Settings) drives the Home "Today's quest" card and daily progress records.

## 5. Time tracking

| Context | Behavior |
| ------- | -------- |
| Lessons | Count-up timer of **active** seconds. An `AppState` listener pauses accumulation while the app is backgrounded or inactive; only real foreground time is counted |
| Lesson finish | Active seconds are persisted on the lesson attempt row and accumulated into `course_progress.time_spent_sec` |
| Timed exams | Countdown from the blueprint duration (minutes). Elapsed time is persisted with the exam session so resuming restores the correct remaining time; when the timer reaches zero the exam **auto-submits** |
| Untimed exams (diagnostics) | Elapsed time is recorded but no countdown is shown |
| Exam finish | Duration is persisted on the exam attempt row and accumulated into course time |

Time is displayed on results screens (minutes, minimum 1) and per course on the Progress screen. It never affects XP or scoring.

## 6. Accuracy

- **Accuracy means first-attempt accuracy.** It is computed as `first_attempt_correct / submitted` and rounded to a percentage.
- Corrections from Fix Mistakes are stored separately and never rewritten into the first-attempt numbers.
- The lesson results screen shows accuracy alongside correct/incorrect counts; the progress system stores accuracy per lesson attempt.
- The "perfect lesson" achievement (Flawless Mind) requires 100% first-attempt accuracy.

## 7. Jump Ahead rules

Jump Ahead lets a confident learner prove knowledge of a module and skip its lessons.

| Rule | Value |
| ---- | ----- |
| Questions | Up to 8, sampled evenly across every topic that has questions in the module (`diagnostic:<courseId>:<moduleId>`) |
| Pass score | 80% |
| On pass | A `test_out_records` row is written for the module scope. Every lesson of the module shows a distinct **"Tested out"** state (not "completed"). The module exam remains available. Review access is kept. No XP is awarded |
| On fail | No state changes. The diagnostic result recommends the lessons of the weakest topics (most wrong answers), with Study buttons |
| Retakes | Allowed with a fresh randomized form; still no XP |
| Eligibility | Offered only for modules that are not already tested out and have questions |

Lesson states supported by `LessonNode`: locked, available, current (up next), in progress, completed, tested out, mastered.

## 8. Exam blueprints

Exams are generated from coverage blueprints: each item names a topic and how many questions it contributes. Blueprint counts must sum to `questionCount` (the content validator enforces this).

| Exam | examId | Questions | Duration | Pass score | Pass bonus |
| ---- | ------ | --------- | -------- | ---------- | ---------- |
| Module 1 exam (First Steps) | `module:python-foundations:m1` | 10 | 10 min | 70% | 40 XP |
| Module 2 exam (Logic and Conditions) | `module:python-foundations:m2` | 10 | 10 min | 70% | 40 XP |
| Module 3 exam (Repetition and Reuse) | `module:python-foundations:m3` | 12 | 12 min | 70% | 40 XP |
| Course exam (Python Foundations) | `course:python-foundations` | 16 | 25 min | 70% | 100 XP |
| Module 1 exam (First Steps) | `module:csharp-foundations:m1` | 10 | 10 min | 70% | 40 XP |
| Module 2 exam (Logic and Conditions) | `module:csharp-foundations:m2` | 10 | 10 min | 70% | 40 XP |
| Module 3 exam (Repetition and Reuse) | `module:csharp-foundations:m3` | 10 | 10 min | 70% | 40 XP |
| Course exam (C# Foundations) | `course:csharp-foundations` | 16 | 25 min | 70% | 100 XP |

- Module exams draw from the module's lesson questions only (pools of roughly 53-55 questions per module). The course exam draws from the whole 163-question bank of its course, covering all 14 topics.
- Blueprint items may prefer specific exercise types for a coverage slice; when the preferred subset is too small, the generator falls back to the rest of the topic pool (best effort by design).
- Unlock rules: a module exam unlocks when every lesson of the module is completed or tested out; the course exam unlocks when every module is cleared.

## 9. Question randomization

- Every attempt (lesson session, fix session, exam attempt) is generated from a numeric seed using a deterministic mulberry32 PRNG and Fisher-Yates shuffles.
- The seed is stored with the attempt (lesson session state, exam attempt row, diagnostic session). Resuming reproduces exactly the same arrangement; retakes receive a fresh seed.
- What is randomized:
  - **Choice order** per question - answers are shuffled by id, and the stored order is replayed on resume. Stable answer ids keep validation correct under any order.
  - **Arrange blocks** are shuffled for display (derived from the session seed so the pool order stays stable across resumes).
  - **Question order** within a session or exam form.
- **Topic-spread ordering** rearranges the drawn exam questions greedily so questions on the same topic are not adjacent wherever pool sizes allow.
- Exams never draw the same question twice within one attempt.
- Honest limits: this is client-side randomization for an offline app. It defeats positional memorization and attempt-to-attempt copying; it cannot prevent screenshots or determined data inspection.

## 10. Exam scoring

- Score = `round(correct / total * 100)` across the exam's questions, computed from per-question correctness records at submit time.
- Passed when `score >= passScore` (70% for all current exams; configurable per blueprint).
- During the exam there is no correctness feedback, no XP feedback, and no retry of submitted questions - the attempt is graded as a whole at the end.
- Unanswered questions count as incorrect. The submit confirmation dialog warns about unanswered and flagged questions first.
- Timed exams auto-submit at expiry with whatever has been answered.

## 11. Exam review and retakes

- **Results**: score, correct/total, time used, pass/fail against the configured pass score, per-topic breakdown (correct/total per topic), companion reaction, and the one-time XP bonus when newly passed.
- **Review Answers**: read-only walkthrough of every question showing the learner's submission and the correct answer (shuffle-safe correct-answer text). The official score is never altered.
- **Fix Mistakes**: a separate correction session containing only the wrongly answered questions; results are recorded separately (`lesson_attempts.corrected` semantics for lessons; exams record the fix session under its own key). It never changes the official attempt's score and awards no XP.
- **Retake**: generates a fresh randomized form from a new seed and creates a new attempt row. Retakes never re-award the pass bonus. Best and latest scores per exam are tracked on the course progress state (`exams[examId]`), and the Progress screen shows best module/final exam scores per course.
