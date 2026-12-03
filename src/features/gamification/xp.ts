import { Question } from '@/types';

/** One-time bonus awarded the first time a lesson is completed. */
export const LESSON_BONUS_XP = 20;

/** One-time bonus awarded the first time every lesson of a module is done. */
export const MODULE_BONUS_XP = 50;

/** Default daily goal (editable in a future release). */
export const DAILY_GOAL_DEFAULT_XP = 30;

/**
 * XP for a question: full reward on the first correct answer, zero on replays.
 * Completed question ids are persisted, so XP cannot be farmed.
 */
export function questionXp(question: Question, alreadyCompleted: boolean): number {
  return alreadyCompleted ? 0 : question.xp;
}
