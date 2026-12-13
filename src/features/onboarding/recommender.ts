/**
 * First-run setup recommender (pure, tested).
 *
 * Maps the 3-question setup answers to concrete app settings:
 *  - daily goal XP from the chosen minutes-per-day (constants aligned with
 *    the Settings goal options: 20 / 30 / 50);
 *  - the best matching first course from the catalog metadata (beginner
 *    courses, ordered per interest).
 *
 * No React, no storage - fully testable with `bun run` (see
 * recommender.test.ts).
 */

export type SetupInterest = 'money' | 'business' | 'creative' | 'tech-ai' | 'coding';
export type SetupLevel = 'brand-new' | 'some-experience';
export type SetupMinutes = 5 | 10 | 15;

/** Daily goal XP per minutes-per-day choice (Settings shows the same options). */
export const GOAL_BY_MINUTES: Record<SetupMinutes, number> = {
  5: 20,
  10: 30,
  15: 50,
};

/** Fallback when the stored interest is unknown (the permanent course). */
export const DEFAULT_COURSE_ID = 'python-foundations';

/**
 * Ordered first-course candidates per interest. Every candidate is a
 * beginner catalog course; the FIRST entry is the recommendation.
 */
export const INTEREST_COURSES: Record<SetupInterest, string[]> = {
  money: ['budgeting-saving', 'investing-fundamentals'],
  business: ['project-management-basics', 'entrepreneurship-fundamentals'],
  creative: ['graphic-design-foundations'],
  'tech-ai': ['ai-foundations'],
  coding: ['python-foundations'],
};

/** Daily goal XP for a setup time choice; unknown values fall back to 30. */
export function goalXpFromMinutes(minutes: number): number {
  if (minutes === 5 || minutes === 10 || minutes === 15) {
    return GOAL_BY_MINUTES[minutes];
  }
  return 30;
}

/**
 * The recommended first course for a setup result. The interest decides the
 * category; the level is part of the signature so future catalog additions
 * (intermediate starters) can use it - today every candidate is a beginner
 * course, so both levels resolve to the first candidate.
 */
export function recommendFirstCourse(interest: SetupInterest, _level: SetupLevel): string {
  const candidates = INTEREST_COURSES[interest];
  if (!candidates || candidates.length === 0) return DEFAULT_COURSE_ID;
  return candidates[0];
}

/** True when the raw stored value is a valid interest (defensive load). */
export function isSetupInterest(value: unknown): value is SetupInterest {
  return typeof value === 'string' && value in INTEREST_COURSES;
}

/** True when the raw stored value is a valid level (defensive load). */
export function isSetupLevel(value: unknown): value is SetupLevel {
  return value === 'brand-new' || value === 'some-experience';
}

/** True when the raw stored value is a valid minutes choice (defensive load). */
export function isSetupMinutes(value: unknown): value is SetupMinutes {
  return value === 5 || value === 10 || value === 15;
}
