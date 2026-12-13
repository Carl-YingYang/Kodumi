/**
 * "Teach one, test one" interleaving plan (pure, tested).
 *
 * A lesson that carries learn cards plays as: card 1 -> its 2-3 exercises ->
 * card 2 -> its exercises, and so on. The plan is a pure function of the
 * lesson content, so a resumed session (which stores only its position)
 * always reconstructs the exact same sequence.
 *
 * Additive schema: an optional 0-based `cardIndex` on each question pins it to
 * a card. Questions WITHOUT an explicit index are distributed evenly across
 * the cards automatically (`distributeQuestionsAcrossCards`): group sizes
 * differ by at most one, and question order is preserved.
 *
 * Lessons without cards produce a plan of exercise steps only (the classic
 * all-exercises flow, unchanged).
 */

export type LessonPlanStep =
  | { kind: 'card'; cardIndex: number }
  | { kind: 'exercise'; questionIndex: number };

/** Shape of a question needed to build the plan (id for debugging only). */
export interface PlanQuestion {
  cardIndex?: number;
}

/**
 * Even distribution of `questionCount` questions across `cardCount` cards:
 * earlier cards get the remainder first, so sizes differ by at most one and
 * card order is preserved. With `cardCount <= 0` every question maps to 0
 * (the caller produces an exercise-only plan in that case, so the value is
 * never used).
 */
export function distributeQuestionsAcrossCards(cardCount: number, questionCount: number): number[] {
  const out: number[] = new Array(Math.max(0, questionCount)).fill(0);
  if (cardCount <= 0 || questionCount <= 0) return out;
  let remaining = questionCount;
  let at = 0;
  for (let card = 0; card < cardCount; card++) {
    const cardsLeft = cardCount - card;
    // ceil keeps the tail from hoarding everything on the last card.
    const take = Math.ceil(remaining / cardsLeft);
    for (let i = 0; i < take && at < questionCount; i++) {
      out[at++] = card;
    }
    remaining -= Math.min(take, remaining);
    if (remaining <= 0) break;
  }
  return out;
}

/**
 * Builds the interleaved step list.
 *
 * `cardCount` = number of learn cards (0 = exercise-only plan). Questions with
 * a valid explicit `cardIndex` are pinned to that card; the rest are slotted
 * evenly (in order) across the cards. Every card step is immediately followed
 * by the exercises that teach through it.
 */
export function buildLessonPlan(cardCount: number, questions: PlanQuestion[]): LessonPlanStep[] {
  if (cardCount <= 0) {
    return questions.map((_, questionIndex) => ({ kind: 'exercise', questionIndex }));
  }
  const implicitTotal = questions.filter(
    (q) => typeof q.cardIndex !== 'number' || !Number.isInteger(q.cardIndex) || q.cardIndex < 0 || q.cardIndex >= cardCount,
  ).length;
  const auto = distributeQuestionsAcrossCards(cardCount, implicitTotal);

  const byCard: number[][] = Array.from({ length: cardCount }, () => []);
  let autoAt = 0;
  questions.forEach((q, questionIndex) => {
    const idx = q.cardIndex;
    const explicit =
      typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 && idx < cardCount ? idx : null;
    const card = explicit ?? auto[autoAt++];
    byCard[card].push(questionIndex);
  });

  const plan: LessonPlanStep[] = [];
  for (let card = 0; card < cardCount; card++) {
    plan.push({ kind: 'card', cardIndex: card });
    for (const questionIndex of byCard[card]) {
      plan.push({ kind: 'exercise', questionIndex });
    }
  }
  return plan;
}

/** First plan position that sits AFTER the given card's step (start of its exercises). */
export function planPosAfterCard(plan: LessonPlanStep[], cardIndex: number): number {
  const pos = plan.findIndex((s) => s.kind === 'card' && s.cardIndex === cardIndex);
  if (pos < 0) return Math.min(plan.length, Math.max(0, cardIndex));
  return pos + 1;
}

/**
 * Resolves the live plan position for a session.
 *
 * Sessions saved by this build carry an additive `planPos`. Legacy sessions
 * (pre-interleaving) store only the next question `index`; those resume onto
 * the exercise step of that question (re-reading one card is skipped - landing
 * mid-flow is the least surprising restore). Unknown positions clamp safely.
 */
export function resolvePlanPos(
  plan: LessonPlanStep[],
  session: { planPos?: number; index: number }
): number {
  if (
    typeof session.planPos === 'number' &&
    Number.isInteger(session.planPos) &&
    session.planPos >= 0 &&
    session.planPos < plan.length
  ) {
    return session.planPos;
  }
  const exercisePos = plan.findIndex(
    (s) => s.kind === 'exercise' && s.questionIndex === session.index,
  );
  if (exercisePos >= 0) return exercisePos;
  // Fall back to the first exercise step (or the last step when the plan has
  // no exercises at all, which cannot happen for playable lessons).
  const firstExercise = plan.findIndex((s) => s.kind === 'exercise');
  return firstExercise >= 0 ? firstExercise : Math.max(0, plan.length - 1);
}

// ---------------------------------------------------------------------------
// In-lesson combo (visuals only - never affects rewards)
// ---------------------------------------------------------------------------

/** The chip appears from this many correct first-tries in a row. */
export const COMBO_START = 3;
/** Escalation points: mascot celebrates + a small particle burst. */
export const COMBO_MILESTONES = [5, 8, 10] as const;

/** Combo counter after one submission (consecutive correct first-tries). */
export function comboAfter(current: number, correct: boolean): number {
  return correct ? current + 1 : 0;
}

/** True exactly when `combo` is one of the escalation milestones. */
export function isComboMilestone(combo: number): boolean {
  return (COMBO_MILESTONES as readonly number[]).includes(combo);
}

/** Chip label from 3 correct in a row; null while the combo is not active. */
export function comboChipLabel(combo: number): string | null {
  if (combo < COMBO_START) return null;
  return combo >= 10 ? '10 in a row on fire!' : `${combo} in a row!`;
}
