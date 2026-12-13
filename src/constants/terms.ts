/**
 * THE app glossary (Phase: navigation clarity for non-technical users).
 *
 * One source of truth for learner-facing words. Rules that ship with it:
 *  - Course -> Unit -> Lesson (a course contains units, a unit contains
 *    lessons; "Module" is engine vocabulary and never learner-facing);
 *  - "Unit test" replaces "Module exam";
 *  - "Test out" replaces "Jump ahead" (the diagnostic);
 *  - "Final test" replaces "Course exam";
 *  - buttons max 3 words, helper text max 12 words, and non-coding areas
 *    never use technical words.
 *
 * Anything user-visible that names these concepts MUST come from here so a
 * future wording change is a one-file edit.
 */

export const TERMS = {
  course: 'Course',
  unit: 'Unit',
  lesson: 'Lesson',
  /** The per-unit exam (engine: module exam). */
  unitTest: 'Unit test',
  /** The unit diagnostic that skips completed material (engine: Jump Ahead). */
  testOut: 'Test out',
  /** The whole-course exam (engine: course exam). */
  finalTest: 'Final test',
} as const;

/** Learner-facing label for a unit's exam. */
export const unitTestLabel = () => TERMS.unitTest;

/** Learner-facing label for the unit diagnostic button. */
export const testOutLabel = () => TERMS.testOut;

/** Learner-facing label for the whole-course exam. */
export const finalTestLabel = () => TERMS.finalTest;

/**
 * Sentence-friendly variants for copy that already includes the noun, e.g.
 * "Passed the test-out quiz" or "the unit test stays available".
 */
export const TERMS_COPY = {
  unitLower: 'unit',
  unitTestLower: 'unit test',
  testOutLower: 'test-out',
  finalTestLower: 'final test',
} as const;
