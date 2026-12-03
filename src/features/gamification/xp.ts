import { Question } from '@/types';

/**
 * XP rules (documented in LEARNING_AND_EXAM_SYSTEM.md):
 *
 * 1. Question XP is awarded once per question, only for a correct FIRST
 *    attempt, and only if the question was not already mastered in an earlier
 *    session. Replays, corrections and retakes never award question XP again.
 * 2. Completing a lesson for the first time awards a one-time lesson bonus.
 * 3. Completing every lesson of a module (completed or tested out) awards a
 *    one-time module bonus, granted via the granted_bonuses table.
 * 4. Passing a module exam / the course exam for the first time awards a
 *    one-time pass bonus (blueprint passBonusXp). Retakes never farm XP.
 * 5. Fix Mistakes and Jump Ahead diagnostics award no XP.
 * 6. Time on task is tracked for awareness but never converted into XP.
 */

/** One-time bonus awarded the first time a lesson is completed. */
export const LESSON_BONUS_XP = 20;

/** One-time bonus awarded the first time every lesson of a module is done. */
export const MODULE_BONUS_XP = 50;

/** Default daily goal (editable in Settings). */
export const DAILY_GOAL_DEFAULT_XP = 30;

/** Composite, course-scoped bonus ids (granted once, ever). */
export function lessonBonusId(courseId: string, lessonId: string): string {
  return `lesson:${courseId}:${lessonId}`;
}

export function moduleBonusId(courseId: string, moduleId: string): string {
  return `module:${courseId}:${moduleId}`;
}

export function examPassBonusId(courseId: string, examId: string): string {
  return `exam:${courseId}:${examId}:pass`;
}

/** XP for a question: full reward on the first correct answer, zero on replays. */
export function questionXp(question: Question, alreadyCompleted: boolean): number {
  return alreadyCompleted ? 0 : question.xp;
}
