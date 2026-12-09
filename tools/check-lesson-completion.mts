/**
 * Lesson completion rules check (dev tool, not shipped test suite).
 * Verifies THE completion rule (lessonEngine.isLessonComplete), the
 * sessionStats mistake list, an in-memory simulation of the learn -> fix
 * loop completion gate (nothing commits until every question is correct,
 * including the full retry queue), the resume/anti-farm award semantics and
 * the Inkbits wiring amounts (economy/rewards.calculateLessonReward).
 * Run: bun tools/check-lesson-completion.mts
 */
import './dev-preload'; // must be the FIRST import so __DEV__ exists before catalog/power evaluation

import {
  createLessonSession,
  isLessonComplete,
  sessionStats,
  submitLessonAnswer,
} from '../src/features/learning/lessonEngine';
import { calculateLessonReward } from '../src/features/market/economy/rewards';
import {
  LESSON_BASE_MIN,
  LESSON_BASE_REWARD,
  LESSON_PERFECT_BONUS,
  STREAK_BONUS_CAP,
  XP_PER_INKBIT,
} from '../src/features/market/economy/constants';
import type { Lesson, LessonSessionState, Question, SubmissionPayload } from '../src/types';

let failures = 0;
function check(name: string, cond: boolean) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`);
  if (!cond) failures++;
}

// ---------------------------------------------------------------------------
// Fixtures (framework-free: lessonEngine only touches types + pure modules)
// ---------------------------------------------------------------------------

let idCounter = 0;
function mcQuestion(xp: number): Question {
  idCounter += 1;
  const id = `q${idCounter}`;
  return {
    id,
    type: 'multiple_choice',
    topicId: 't-test',
    moduleId: 'm-test',
    lessonId: 'lesson-test',
    prompt: `Pick the right answer (${id})`,
    answers: [
      { id: `${id}-right`, text: 'right' },
      { id: `${id}-wrong`, text: 'wrong' },
    ],
    correctAnswerId: `${id}-right`,
    explanation: 'Because.',
    xp,
  } as unknown as Question;
}

function lessonOf(questions: Question[]): Lesson {
  return {
    id: 'lesson-test',
    moduleId: 'm-test',
    title: 'Test lesson',
    subtitle: 'Sub',
    intro: { body: 'Body' },
    questions,
  } as Lesson;
}

/** Submits one first-attempt answer and returns the next session state. */
function answer(
  session: LessonSessionState,
  question: Question,
  correct: boolean,
  mastered = false
): LessonSessionState {
  const payload: SubmissionPayload = {
    answerId: correct ? question.correctAnswerId : `${question.id}-wrong`,
  };
  return submitLessonAnswer(session, question, payload, mastered).nextSession;
}

// ---------------------------------------------------------------------------
// 1. THE completion rule (isLessonComplete)
// ---------------------------------------------------------------------------

const q1 = mcQuestion(10);
const q2 = mcQuestion(12);
const q3 = mcQuestion(15);
const lesson = lessonOf([q1, q2, q3]);

// (a) all-correct first pass
let session = createLessonSession({ id: 'course-test' }, lesson);
for (const q of lesson.questions) session = answer(session, q, true);
check('all-correct first pass -> isLessonComplete true', isLessonComplete(lesson.questions, session.outcomes) === true);
check('all-correct first pass banks full question XP', session.xpEarned === q1.xp + q2.xp + q3.xp);

// (d) empty outcomes (fresh session, nothing submitted)
const fresh = createLessonSession({ id: 'course-test' }, lesson);
check('empty outcomes -> isLessonComplete false', isLessonComplete(lesson.questions, fresh.outcomes) === false);

// (c) wrong answers still unresolved (two learn-phase mistakes)
let withMistakes = createLessonSession({ id: 'course-test' }, lesson);
withMistakes = answer(withMistakes, q1, true);
withMistakes = answer(withMistakes, q2, false);
withMistakes = answer(withMistakes, q3, false);
check('unresolved wrong answers -> isLessonComplete false', isLessonComplete(lesson.questions, withMistakes.outcomes) === false);

// (b2) retry queue only PARTIALLY fixed is still not complete (a fix pass
// that leaves ids wrong never updates the learn outcomes to correct)
const partiallyFixed = {
  ...withMistakes.outcomes,
  [q2.id]: { correct: true, payload: { answerId: q2.correctAnswerId } },
};
check('partially fixed retry queue -> isLessonComplete false', isLessonComplete(lesson.questions, partiallyFixed) === false);

// (b) wrong-then-all-fixed (learn outcomes merged with the fix results)
const fullyFixed = {
  ...partiallyFixed,
  [q3.id]: { correct: true, payload: { answerId: q3.correctAnswerId } },
};
check('wrong-then-all-fixed -> isLessonComplete true', isLessonComplete(lesson.questions, fullyFixed) === true);

// ---------------------------------------------------------------------------
// 2. sessionStats: wrongQuestionIds + first-attempt accuracy
// ---------------------------------------------------------------------------

const stats = sessionStats(withMistakes, lesson.questions);
check('sessionStats wrongQuestionIds = exactly the wrong ids', JSON.stringify(stats.wrongQuestionIds) === JSON.stringify([q2.id, q3.id]));
check('sessionStats submitted counts every first attempt', stats.submitted === 3);
check('sessionStats firstCorrect excludes wrong answers', stats.firstCorrect === 1);
check('sessionStats accuracy is first-attempt based', stats.accuracy === 33);

// ---------------------------------------------------------------------------
// 3. Resume + anti-farm award semantics
// ---------------------------------------------------------------------------

// Session-scoped first-attempt guard: re-submitting the same question inside
// one session never re-records the outcome nor re-awards XP.
const doubleAnswer = answer(session, q1, true);
check('second submit of the same question is a no-op', doubleAnswer === session && session.xpEarned === 37);

// Cross-session anti-farm: the persisted completedQuestionIds check zeroes
// the award for already-completed questions - the "Mastered - 0 XP"
// feedback reads exactly this award.
const replaySession = createLessonSession({ id: 'course-test' }, lesson);
const replayOutcome = submitLessonAnswer(replaySession, q1, { answerId: q1.correctAnswerId }, true);
check('replayed mastered question awards 0 XP', replayOutcome.xpAwarded === 0 && replayOutcome.alreadyMastered);
check('session XP stays 0 on a full replay', (() => {
  let s = replaySession;
  for (const q of lesson.questions) {
    const out = submitLessonAnswer(s, q, { answerId: q.correctAnswerId }, true);
    s = out.nextSession;
  }
  return s.xpEarned === 0 && isLessonComplete(lesson.questions, s.outcomes);
})());

// Resume: xpEarned persists inside the active_sessions JSON - a serialized
// session resumed mid-lesson keeps correct totals (SESSION-scoped awarding).
const midLesson = answer(answer(createLessonSession({ id: 'course-test' }, lesson), q1, true), q2, true);
const resumed: LessonSessionState = JSON.parse(JSON.stringify(midLesson));
const resumedDone = answer(resumed, q3, true);
check('resumed session keeps xpEarned and completes', resumedDone.xpEarned === 37 && isLessonComplete(lesson.questions, resumedDone.outcomes));

// ---------------------------------------------------------------------------
// 4. In-memory simulation of the completion decision (the screen's gates)
// ---------------------------------------------------------------------------

/**
 * Mirrors the repository + reward wiring: completed_questions rows are
 * INSERT OR IGNORE over a set, the lesson completes once (first write wins)
 * and Inkbits are earned by calculateLessonReward ONLY on the first
 * completion (replays award 0 XP by the anti-farm rule, so no earn call).
 */
function makeWorld() {
  const rows = new Set<string>();
  let lessonCompleted = false;
  let inkEarned = 0;
  return {
    get inkEarned() {
      return inkEarned;
    },
    get rowCount() {
      return rows.size;
    },
    commit(
      sessionState: LessonSessionState,
      fixCorrect: Record<string, boolean>
    ): { committed: boolean; xpAwarded: number } {
      const outcomes = { ...sessionState.outcomes };
      for (const [id, ok] of Object.entries(fixCorrect)) {
        if (ok) outcomes[id] = { correct: true, payload: {} };
      }
      // THE gate: nothing commits until every question is correct.
      if (!isLessonComplete(lesson.questions, outcomes)) {
        return { committed: false, xpAwarded: 0 };
      }
      // Rows are recorded for EVERY question correct at completion (learn +
      // fix passes); only learn-phase first attempts carry XP ("Second
      // chance - no XP"), so replays can never re-award anything.
      let xpAwarded = 0;
      for (const q of lesson.questions) {
        const learnCorrect = sessionState.outcomes[q.id]?.correct === true;
        if (!learnCorrect && outcomes[q.id]?.correct !== true) continue;
        if (!rows.has(q.id)) {
          rows.add(q.id); // INSERT OR IGNORE semantics
          xpAwarded += learnCorrect ? q.xp : 0;
        }
      }
      const isNewLesson = !lessonCompleted;
      lessonCompleted = true; // ON CONFLICT DO NOTHING: first write wins
      if (isNewLesson) {
        const learnStats = sessionStats(sessionState, lesson.questions);
        inkEarned += calculateLessonReward({
          lessonXp: xpAwarded,
          streakDays: 0,
          firstTryPerfect:
            learnStats.submitted === lesson.questions.length &&
            learnStats.firstCorrect === lesson.questions.length,
          equippedCompanionId: null,
        }).total;
      }
      return { committed: true, xpAwarded };
    },
  };
}

/** Runs a learn phase plus optional fix rounds against one world. */
function runLesson(world: ReturnType<typeof makeWorld>, answers: boolean[], fixRounds: Record<string, boolean>[]) {
  let s = createLessonSession({ id: 'course-test' }, lesson);
  lesson.questions.forEach((q, i) => {
    s = answer(s, q, answers[i] ?? false);
  });
  const atLearnEnd = world.commit(s, {});
  if (atLearnEnd.committed) return { session: s, atLearnEnd, committedInFix: null as null | { committed: boolean; xpAwarded: number } };
  const wrongIds = lesson.questions.filter((q) => !s.outcomes[q.id]?.correct).map((q) => q.id);
  let committedInFix: { committed: boolean; xpAwarded: number } | null = null;
  // Fix results ACCUMULATE across rounds (mirrors the screen's cumulative map):
  // each pass only holds its own round's ids, so earlier rounds' fixes must
  // stay part of the completion gate.
  let cumulative: Record<string, boolean> = {};
  for (const round of fixRounds) {
    cumulative = { ...cumulative, ...round };
    committedInFix = world.commit(s, cumulative);
    if (committedInFix.committed) break;
  }
  return { session: s, atLearnEnd, committedInFix };
}

// (f1) perfect learn pass commits exactly once and earns the perfect bonus
const perfectWorld = makeWorld();
const perfectRun = runLesson(perfectWorld, [true, true, true], []);
check('perfect learn pass commits exactly once', perfectRun.atLearnEnd.committed && perfectRun.committedInFix === null);
check('perfect first completion earns base Ink + perfect bonus', perfectWorld.inkEarned === Math.max(LESSON_BASE_MIN, Math.round(37 / XP_PER_INKBIT)) + LESSON_PERFECT_BONUS);

// (f2) mistakes -> no commit at learn end; completion only after the retry
// queue fully clears; XP granted for the correct first attempts (INSERT OR
// IGNORE rows) and the perfect bonus is NOT granted.
const fixWorld = makeWorld();
const fixRun = runLesson(fixWorld, [true, false, false], [
  { [q2.id]: true, [q3.id]: false },
  { [q3.id]: true },
]);
check('mistaken learn pass commits NOTHING at learn end', !fixRun.atLearnEnd.committed);
check('retry loop commits on the first fully-correct fix pass', fixRun.committedInFix?.committed === true);
check('completion after fix loop records every question row', fixWorld.rowCount === 3);
check('fix-loop XP banks only learn-phase correct answers', fixRun.committedInFix?.xpAwarded === q1.xp);
check('fix-loop completion earns base Ink WITHOUT the perfect bonus', fixWorld.inkEarned === Math.max(LESSON_BASE_MIN, Math.round(q1.xp / XP_PER_INKBIT)));

// (f3) quitting mid-retry never commits and never earns
const quitWorld = makeWorld();
const quitRun = runLesson(quitWorld, [true, false, true], [{ [q2.id]: false }]);
check('quit mid-retry commits nothing and earns nothing', !quitRun.atLearnEnd.committed && quitRun.committedInFix?.committed !== true && quitWorld.inkEarned === 0);

// (f4) replay of a completed lesson: rows exist -> 0 XP, no Ink, no re-record
const replayRun = runLesson(perfectWorld, [true, true, true], []);
check('replay completion re-records nothing and awards 0 XP', replayRun.atLearnEnd.committed && replayRun.atLearnEnd.xpAwarded === 0 && perfectWorld.rowCount === 3);
check('replay completion earns no Ink (isNewLesson gate)', perfectWorld.inkEarned === Math.max(LESSON_BASE_MIN, Math.round(37 / XP_PER_INKBIT)) + LESSON_PERFECT_BONUS);

// ---------------------------------------------------------------------------
// 5. Inkbits reward wiring amounts (economy/constants.ts + README.md)
// ---------------------------------------------------------------------------

const base = calculateLessonReward({ lessonXp: 40, streakDays: 0, firstTryPerfect: false, equippedCompanionId: null });
check('base reward = max(6, round(lessonXp / 8))', base.base === Math.max(LESSON_BASE_MIN, Math.round(40 / XP_PER_INKBIT)));
check('plain completion earns only the base', base.total === base.base);
check('perfect completion adds +5', calculateLessonReward({ lessonXp: 40, streakDays: 0, firstTryPerfect: true, equippedCompanionId: null }).total === base.base + LESSON_PERFECT_BONUS);
check('streak bonus is +1/day capped at +10', calculateLessonReward({ lessonXp: 40, streakDays: 99, firstTryPerfect: false, equippedCompanionId: null }).streakBonus === STREAK_BONUS_CAP);
check('no-XP-data completion falls back to flat 12', calculateLessonReward({ lessonXp: 0, streakDays: 0, firstTryPerfect: false, equippedCompanionId: null }).base === LESSON_BASE_REWARD);
check('unit completion adds +50 and a Wooden Chest', (() => {
  const r = calculateLessonReward({ lessonXp: 40, streakDays: 0, firstTryPerfect: false, equippedCompanionId: null, unitJustCompleted: true });
  return r.total === base.base + 50 && r.chest === 'wooden';
})());
check('course completion adds +200 and a Silver Chest', (() => {
  const r = calculateLessonReward({ lessonXp: 40, streakDays: 0, firstTryPerfect: false, equippedCompanionId: null, courseJustCompleted: true });
  return r.total === base.base + 200 && r.chest === 'silver';
})());

// ---------------------------------------------------------------------------
console.log('---------------------------------------------');
if (failures === 0) {
  console.log('LESSON COMPLETION CHECK: all checks passed');
} else {
  console.log(`LESSON COMPLETION CHECK: ${failures} check(s) failed`);
  process.exit(1);
}
