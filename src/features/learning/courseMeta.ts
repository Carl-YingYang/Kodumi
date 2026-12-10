/**
 * Pure course metadata helpers shared by the Courses hub, the course detail
 * screen and their tests. No React, no storage, no course-content loading:
 * everything derives from numbers / metadata the caller already has, so the
 * lazy course-loading architecture is untouched.
 */

/** Planning heuristic: one lesson takes about six focused minutes. */
export const MINUTES_PER_LESSON = 6;

/**
 * Estimated completion time for a number of lessons (lessons x ~6 min).
 * Callers must present the result as an ESTIMATE (label it "Estimated") -
 * it is a planning aid, never a promise.
 */
export function estimateCourseMinutes(lessonCount: number): number {
  const lessons = Math.max(0, Math.round(lessonCount));
  return lessons * MINUTES_PER_LESSON;
}

/**
 * Human duration label. Under an hour renders as minutes ("45 min"), an hour
 * or more as "1 h 30 min". Zero lessons render as an honest "0 min".
 */
export function formatEstimatedDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}

/** Full estimated-duration label for a course, e.g. "≈ 1 h 30 min". */
export function estimatedDurationLabel(lessonCount: number): string {
  return `\u2248 ${formatEstimatedDuration(estimateCourseMinutes(lessonCount))}`;
}
