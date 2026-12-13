/**
 * Review queue glue between the pure Leitner engine (practiceEngine), the
 * SQLite repository and the screens. EVERY function here:
 *  - resolves the account scope from the signed-in user id (guests share the
 *    'guest' scope, matching the market/care never-leak pattern),
 *  - is failure-tolerant: a queue hiccup must NEVER break a lesson or a
 *    practice session, so errors collapse to safe no-ops.
 */
import {
  countDueReviewItems,
  dueReviewItems,
  recordReviewHits,
  recordReviewMisses,
} from '@/database/repository';
import { GUEST_SCOPE, scopeForUser } from '@/features/market/persistence';
import { getLesson } from '@/features/learning/courseRegistry';
import {
  buildPracticeQueue,
  hitUpdates,
  PRACTICE_SESSION_LIMIT,
  type ReviewItem,
} from '@/features/learning/practiceEngine';
import type { Course, Question } from '@/types';

/**
 * Finds an exercise anywhere in the course tree by id. Content lookup only -
 * never fabricates a question: unfound ids resolve to null and the caller
 * skips them (content may have changed under a queued row).
 */
function findExerciseInCourse(course: Course, exerciseId: string): Question | null {
  for (const mod of course.modules) {
    for (const lessonId of mod.lessons) {
      const lesson = getLesson(course, lessonId);
      const found = lesson?.questions.find((q) => q.id === exerciseId);
      if (found) return found;
    }
  }
  return null;
}

/** A queue item with its resolved exercise (unresolvable rows are skipped). */
export interface ResolvedPracticeItem {
  item: ReviewItem;
  question: Question;
}

/** Maps queue items to exercises, skipping the ones that no longer resolve. */
export function resolvePracticeItems(
  course: Course,
  queue: readonly ReviewItem[],
): ResolvedPracticeItem[] {
  const resolved: ResolvedPracticeItem[] = [];
  const seen = new Set<string>();
  for (const item of queue) {
    if (seen.has(item.exerciseId)) continue;
    seen.add(item.exerciseId);
    const question = findExerciseInCourse(course, item.exerciseId);
    if (question) resolved.push({ item, question });
  }
  return resolved;
}

/** Account scope for review rows (same keying as market/care state). */
export function reviewScope(userId: string | null): string {
  return userId ? scopeForUser(userId) : GUEST_SCOPE;
}

/**
 * Lesson-completion hook: wrong FIRST answers feed the queue. Fire-and-forget
 * safe; dedupes ids so a double submission cannot double-count misses.
 */
export async function recordLessonMisses(
  userId: string | null,
  courseId: string,
  wrongExerciseIds: readonly string[],
): Promise<void> {
  try {
    const ids = Array.from(new Set(wrongExerciseIds.filter((id) => Boolean(id))));
    if (ids.length === 0) return;
    await recordReviewMisses(reviewScope(userId), courseId, ids, new Date().toISOString());
  } catch {
    // The queue is decoration for learning, never a blocker.
  }
}

/** Due count for badges/entry points (0 on any error). */
export async function countDueReviews(userId: string | null, courseId: string): Promise<number> {
  try {
    return await countDueReviewItems(reviewScope(userId), courseId, new Date().toISOString());
  } catch {
    return 0;
  }
}

/**
 * One practice session's content: due rows resolved against the course's
 * real exercises. Exercises whose content changed resolve to nothing and are
 * skipped - nothing is ever fabricated. Returns [] on any error.
 */
export async function loadDuePractice(
  userId: string | null,
  course: Course,
  limit: number = PRACTICE_SESSION_LIMIT,
): Promise<ResolvedPracticeItem[]> {
  try {
    const rows = await dueReviewItems(reviewScope(userId), course.id, new Date().toISOString(), limit);
    const queue: ReviewItem[] = rows.map((row) => ({
      exerciseId: row.exerciseId,
      box: row.box,
      dueAt: row.dueAt,
      misses: row.misses,
    }));
    return resolvePracticeItems(course, buildPracticeQueue(queue, new Date(), limit));
  } catch {
    return [];
  }
}

/**
 * Commits one practice answer immediately (so closing mid-session keeps the
 * outcome): correct -> promote one box, wrong -> back to box 1, due now.
 */
export async function recordPracticeAnswer(
  userId: string | null,
  courseId: string,
  exerciseId: string,
  box: number,
  correct: boolean,
): Promise<void> {
  try {
    const scope = reviewScope(userId);
    const now = new Date();
    if (correct) {
      await recordReviewHits(
        scope,
        courseId,
        hitUpdates([{ exerciseId, box }], now),
        now.toISOString(),
      );
    } else {
      await recordReviewMisses(scope, courseId, [exerciseId], now.toISOString());
    }
  } catch {
    // Same contract as every queue write: never surface, never block.
  }
}
