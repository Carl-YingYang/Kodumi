import {
  AnswerCheckResult,
  FixSessionState,
  Lesson,
  LessonSessionState,
  OrderStepsQuestion,
  Question,
  SubmissionPayload,
} from '@/types';
import { checkAnswer } from './answerValidation';
import {
  buildChoiceOrderMap,
  createRng,
  newSeed,
  shuffledArrangeOrder,
  shuffledIndexOrder,
} from './randomization';

/**
 * Lesson session engine.
 *
 * A session = one randomized attempt of a lesson. The question order and
 * choice shuffles are generated from a seed that is stored together with the
 * session, so closing the app mid-lesson never changes the arrangement of the
 * same attempt. First-attempt outcomes are recorded per question and are
 * never rewritten by later corrections.
 */

export const lessonSessionKey = (courseId: string, lessonId: string) => `lesson:${courseId}:${lessonId}`;
export const fixSessionKey = (courseId: string, lessonId: string) => `fix:${courseId}:${lessonId}`;
/**
 * Marker for the mistake-fix loop (learn finished with mistakes, results not
 * reached yet). Exists only between the end of the learn phase and the first
 * fully-correct fix pass, so resume can restore the loop directly.
 */
export const lessonLoopKey = (courseId: string, lessonId: string) => `lessonloop:${courseId}:${lessonId}`;

/** Builds a fresh lesson session (seeded, persisted by the caller). */
export function createLessonSession(course: { id: string }, lesson: Lesson): LessonSessionState {
  const seed = newSeed();
  const rng = createRng(seed);
  const questionIds = lesson.questions.map((q) => q.id);
  return {
    seed,
    courseId: course.id,
    lessonId: lesson.id,
    questionIds,
    choiceOrder: buildChoiceOrderMap(lesson.questions, rng),
    startedAt: new Date().toISOString(),
    index: 0,
    xpEarned: 0,
    outcomes: {},
    // Additive interleaving fields: the screen rewrites planPos after the
    // intro gateway (card 1 already seen); combo counts the visual streak.
    planPos: 0,
    combo: 0,
  };
}

/** Rebuilds the same question order from a stored seed (resume support). */
export function orderedQuestions(lesson: Lesson, session: LessonSessionState): Question[] {
  const byId = new Map(lesson.questions.map((q) => [q.id, q]));
  return session.questionIds.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q));
}

/** Minimal shape the display-order helpers need (lesson, fix and exam sessions all satisfy it). */
export interface OrderSource {
  seed: number;
  choiceOrder: Record<string, string[]>;
}

/** Display order of answer ids for a choice question inside this session. */
export function choiceOrderFor(session: OrderSource, question: Question): string[] | null {
  // Visual comparison options shuffle like choice answers, but the ids live
  // in `options` instead of `answers`.
  if (question.type === 'visual_compare') {
    const storedVisual = session.choiceOrder[question.id];
    if (storedVisual && storedVisual.length === question.options.length) return storedVisual;
    return question.options.map((o) => o.id);
  }
  if (
    question.type !== 'multiple_choice' &&
    question.type !== 'predict_output' &&
    question.type !== 'missing_code' &&
    question.type !== 'correct_syntax' &&
    question.type !== 'find_error' &&
    // Scenario decisions shuffle exactly like choice questions.
    question.type !== 'scenario_choice'
  ) {
    return null;
  }
  const stored = session.choiceOrder[question.id];
  if (stored && stored.length === question.answers.length) return stored;
  return question.answers.map((a) => a.id);
}

/** Display order of block indices for an arrange question (derived from the seed). */
export function arrangeOrderFor(session: OrderSource, question: Question): number[] | null {
  if (question.type !== 'arrange_code') return null;
  // Arrange display order is derived from the session seed so it stays stable
  // across resumes of the same attempt.
  const rng = createRng(session.seed ^ hashString(question.id));
  return shuffledArrangeOrder(question, rng);
}

/**
 * Scrambled display order of step indices for an order_steps question
 * (derived from the session seed, stable across resumes). The learner must
 * reorder the scrambled rows into the correct sequence, so the initial
 * display is never the authored (correct) order for multi-step questions.
 */
export function stepOrderFor(session: OrderSource, question: Question): number[] | null {
  if (question.type !== 'order_steps') return null;
  const rng = createRng(session.seed ^ hashString(`steps:${question.id}`));
  const order = shuffledIndexOrder((question as OrderStepsQuestion).steps.length, rng);
  // Guarantee the scramble differs from the correct order when there are at
  // least two steps (rotate once otherwise) so the answer is never pre-solved.
  const isIdentity = order.every((value, index) => value === index);
  if (isIdentity && order.length > 1) {
    order.push(order.shift()!);
  }
  return order;
}

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface SubmitOutcome {
  result: AnswerCheckResult;
  /** XP awarded now (0 when the question was already mastered or answered wrong). */
  xpAwarded: number;
  alreadyMastered: boolean;
  /** New immutable session state including the recorded outcome. */
  nextSession: LessonSessionState;
}

/**
 * Records one submitted answer inside the session (first attempt only).
 * Pure: returns the next session instead of mutating. The caller is
 * responsible for awarding XP via the repository and persisting the session.
 */
export function submitLessonAnswer(
  session: LessonSessionState,
  question: Question,
  payload: SubmissionPayload,
  isQuestionMastered: boolean
): SubmitOutcome {
  const result = checkAnswer(question, payload);
  const alreadyRecorded = Boolean(session.outcomes[question.id]);
  let xpAwarded = 0;
  if (result.correct && !isQuestionMastered && !alreadyRecorded) {
    xpAwarded = question.xp;
  }
  const nextSession: LessonSessionState = alreadyRecorded
    ? session
    : {
        ...session,
        xpEarned: session.xpEarned + xpAwarded,
        outcomes: {
          ...session.outcomes,
          [question.id]: { correct: result.correct, payload },
        },
      };
  return { result, xpAwarded, alreadyMastered: isQuestionMastered, nextSession };
}

/**
 * THE lesson completion rule: a lesson is complete if and only if EVERY
 * question in the session has a first-attempt outcome with correct === true
 * (the learn pass with zero wrongs, or any pass after the full retry queue
 * has been cleared). Quitting mid-lesson or mid-retry never satisfies this
 * predicate, so nothing may be committed in that case.
 *
 * This predicate only decides the completion moment of the CURRENT session.
 * Whether a lesson was ever completed (progress-level persistence) is
 * tracked separately by `courseRegistry.isLessonCompleted` from the
 * `completed_lessons` table.
 */
export type SessionOutcomes = LessonSessionState['outcomes'];

export function isLessonComplete(questions: Question[], outcomes: SessionOutcomes): boolean {
  if (questions.length === 0) return false;
  return questions.every((q) => outcomes[q.id]?.correct === true);
}

/** First-attempt statistics for the results screen. */
export function sessionStats(session: LessonSessionState, questions: Question[]): {
  submitted: number;
  firstCorrect: number;
  accuracy: number;
  wrongQuestionIds: string[];
} {
  const submittedIds = Object.keys(session.outcomes);
  const firstCorrect = submittedIds.filter((id) => session.outcomes[id].correct).length;
  const accuracy = submittedIds.length === 0 ? 0 : Math.round((firstCorrect / submittedIds.length) * 100);
  const wrongQuestionIds = questions
    .filter((q) => session.outcomes[q.id] && !session.outcomes[q.id].correct)
    .map((q) => q.id);
  return { submitted: submittedIds.length, firstCorrect, accuracy, wrongQuestionIds };
}

// ---------------------------------------------------------------------------
// Mistake correction sessions (Fix Mistakes)
// ---------------------------------------------------------------------------

export interface FixSessionSummary {
  corrected: number;
  total: number;
}

/** Creates a correction session that contains ONLY the wrong questions. */
export function createFixSession(
  course: { id: string },
  lesson: Lesson,
  wrongQuestionIds: string[]
): FixSessionState {
  const seed = newSeed();
  const rng = createRng(seed);
  const questions = lesson.questions.filter((q) => wrongQuestionIds.includes(q.id));
  return {
    seed,
    courseId: course.id,
    lessonId: lesson.id,
    questionIds: questions.map((q) => q.id),
    choiceOrder: buildChoiceOrderMap(questions, rng),
    index: 0,
    results: {},
    startedAt: new Date().toISOString(),
  };
}

/** Adapts a fix session to the shape the display-order helpers expect. */
export function fixAsSessionState(fix: FixSessionState): LessonSessionState {
  return {
    seed: fix.seed,
    courseId: fix.courseId,
    lessonId: fix.lessonId,
    questionIds: fix.questionIds,
    choiceOrder: fix.choiceOrder,
    startedAt: fix.startedAt,
    index: fix.index,
    xpEarned: 0,
    outcomes: {},
  };
}
