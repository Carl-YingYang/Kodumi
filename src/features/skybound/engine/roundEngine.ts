import type {
  GradeOutcome,
  SkyboundQuestion,
  SkyboundRoundResult,
} from '../types';
import { SKYBOUND_RULES } from '../constants';
import { gradeAnswer, isEmptyAnswer } from './answerGrader';
import {
  calculateAltitude,
  calculateRoundScore,
  calculateTotalScore,
} from './scoreCalculator';
import { highestLandmarkForScore, sectionIndexForScore } from '../data/environments';

/**
 * Round engine - the stateful core of a SKYBOUND match.
 *
 * Enforced invariants:
 * - Exactly SKYBOUND_RULES.promptsPerMatch rounds.
 * - A completed round can never be resubmitted (no double grading).
 * - No negative altitude, no score above the tier cap.
 * - The match ends exactly after the seventh graded round.
 *
 * The engine holds no React/RN code so it is testable in isolation.
 */

export interface RoundEngineState {
  questions: SkyboundQuestion[];
  /** 0-based index of the current round. */
  currentRound: number;
  rounds: SkyboundRoundResult[];
  finished: boolean;
}

export function createRoundEngine(questions: SkyboundQuestion[]): RoundEngineState {
  return {
    questions: questions.slice(0, SKYBOUND_RULES.promptsPerMatch),
    currentRound: 0,
    rounds: [],
    finished: false,
  };
}

/** The question for the current round (null when the match is finished). */
export function currentQuestion(state: RoundEngineState): SkyboundQuestion | null {
  if (state.finished) return null;
  return state.questions[state.currentRound] ?? null;
}

/**
 * Submits an answer for the current round. Returns the grading outcome plus
 * the updated state, or null when the engine refuses the submission
 * (match finished / round already graded / invalid round).
 */
export function submitAnswer(
  state: RoundEngineState,
  rawAnswer: string,
  source: 'submit' | 'timeout',
): { state: RoundEngineState; outcome: GradeOutcome; round: SkyboundRoundResult } | null {
  if (state.finished) return null;
  const question = state.questions[state.currentRound];
  if (!question) return null;
  // Re-entrancy guard: rounds.length === currentRound means the current round
  // is not graded yet; if they differ, the round was already submitted.
  if (state.rounds.length !== state.currentRound) return null;

  const outcome = gradeAnswer(question, rawAnswer, source);
  const round: SkyboundRoundResult = {
    round: state.currentRound + 1,
    questionId: question.id,
    rawAnswer,
    source,
    points: outcome.points,
    tier: outcome.tier,
    noLiftReason: outcome.noLiftReason,
    matchedCanonical: outcome.matchedCanonical,
    unrecognized: outcome.unrecognized,
  };

  const nextRounds = [...state.rounds, round];
  const isLast = state.currentRound + 1 >= state.questions.length;
  const nextState: RoundEngineState = {
    ...state,
    rounds: nextRounds,
    currentRound: isLast ? state.currentRound : state.currentRound + 1,
    finished: isLast,
  };

  return { state: nextState, outcome, round };
}

/** Total score of the engine's graded rounds (0..700). */
export function totalScore(state: RoundEngineState): number {
  return calculateTotalScore(state.rounds);
}

/** Current altitude in meters (0..7000), monotonic - never decreases. */
export function currentAltitude(state: RoundEngineState): number {
  return calculateAltitude(totalScore(state));
}

/**
 * Restores an in-progress engine from persisted round results (daily
 * recovery). Questions must be the SAME question list the saved rounds were
 * answered against (the daily set for the same date).
 */
export function restoreRoundEngine(
  questions: SkyboundQuestion[],
  savedRounds: SkyboundRoundResult[],
): RoundEngineState {
  const engine = createRoundEngine(questions);
  let state = engine;
  for (const round of savedRounds) {
    const submitted = submitAnswer(
      state,
      round.rawAnswer,
      round.source,
    );
    if (!submitted) break; // corrupted save - recover at the safe prefix
    state = submitted.state;
  }
  return state;
}

/**
 * Builds a player result snapshot from the engine's graded rounds.
 * Only call after the match is finished (rounds.length === prompts).
 */
export function buildPlayerResult(
  state: RoundEngineState,
  playerId: string,
  playerName: string,
): {
  totalScore: number;
  altitude: number;
  highestSection: number;
  highestLandmarkId: string;
  rounds: SkyboundRoundResult[];
} {
  const score = totalScore(state);
  const landmark = highestLandmarkForScore(score);
  return {
    totalScore: score,
    altitude: calculateAltitude(score),
    highestSection: sectionIndexForScore(score) + 1,
    highestLandmarkId: landmark?.id ?? 'ground',
    rounds: state.rounds,
  };
}

/** Empty-answer helper re-exported for the UI lock logic. */
export { isEmptyAnswer };
