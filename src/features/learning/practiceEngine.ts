/**
 * Leitner scheduling engine for the Practice review queue (Phase 6).
 *
 * PURE functions only - no app/UI/database imports - so the scheduling rules
 * are testable standalone (practiceEngine.test.ts) and reusable by both the
 * Practice screen and the lesson-completion hook.
 *
 * Rules (deliberately simple for non-technical learners):
 *  - A wrong first answer in a lesson puts the exercise in BOX 1, due NOW.
 *  - A correct answer in a Practice session promotes the exercise one box
 *    up (2..5); the box decides the next due date (1/2/4/8 days).
 *  - A wrong answer in Practice drops it back to BOX 1 (due now).
 *  - Practice never awards XP or streaks - reviewing is its own reward -
 *    so the economy constants are untouched.
 */

/** Leitner boxes 1..5. Box 1 = due immediately, then 1/2/4/8 days. */
export const LEITNER_BOXES = 5;

/** Days until an item comes due again, indexed by (box - 1). */
export const LEITNER_INTERVAL_DAYS: readonly number[] = [0, 1, 2, 4, 8];

/** Default cap for one practice session: short, finishable, 2-4 minutes. */
export const PRACTICE_SESSION_LIMIT = 10;

/** One queued review item as the engine sees it (row shape, not SQL). */
export interface ReviewItem {
  exerciseId: string;
  box: number;
  /** ISO timestamp; the item is due when dueAt <= now. */
  dueAt: string;
  misses: number;
}

/** Clamps a stored box into the valid 1..5 range (corrupt rows never crash). */
export function clampBox(box: number): number {
  if (!Number.isFinite(box)) return 1;
  return Math.min(LEITNER_BOXES, Math.max(1, Math.round(box)));
}

/** Next box after an answer: correct climbs one, wrong resets to 1. */
export function nextBox(current: number, correct: boolean): number {
  return correct ? Math.min(LEITNER_BOXES, clampBox(current) + 1) : 1;
}

/** ISO due date for an item sitting in `box` after an answer at `now`. */
export function dueAtFor(box: number, now: Date): string {
  const days = LEITNER_INTERVAL_DAYS[clampBox(box) - 1] ?? 0;
  const due = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return due.toISOString();
}

/** True when the item should be offered in a practice session. */
export function isDue(item: Pick<ReviewItem, 'dueAt'>, now: Date): boolean {
  const due = Date.parse(item.dueAt);
  if (Number.isNaN(due)) return true; // corrupt timestamp -> treat as due
  return due <= now.getTime();
}

/**
 * The practice queue: due items only, most overdue first, weakest box first,
 * capped at `limit` (short sessions). Pure - sorts a copy, never mutates.
 */
export function buildPracticeQueue(
  items: readonly ReviewItem[],
  now: Date,
  limit: number = PRACTICE_SESSION_LIMIT,
): ReviewItem[] {
  const due = items.filter((item) => isDue(item, now));
  due.sort((a, b) => {
    const aTime = Date.parse(a.dueAt);
    const bTime = Date.parse(b.dueAt);
    const aDue = Number.isNaN(aTime) ? 0 : aTime;
    const bDue = Number.isNaN(bTime) ? 0 : bTime;
    if (aDue !== bDue) return aDue - bDue;
    return clampBox(a.box) - clampBox(b.box);
  });
  return due.slice(0, Math.max(0, limit));
}

/** Outcome promotions for a batch of hits: new box + due date per exercise. */
export function hitUpdates(
  hits: readonly { exerciseId: string; box: number }[],
  now: Date,
): { exerciseId: string; box: number; dueAt: string }[] {
  return hits.map((hit) => {
    const box = nextBox(hit.box, true);
    return { exerciseId: hit.exerciseId, box, dueAt: dueAtFor(box, now) };
  });
}
