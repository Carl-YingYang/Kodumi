/**
 * Lesson interleave plan tests - PURE assertions, no framework, no app/UI
 * imports. Run standalone:
 *   `bun run src/features/learning/lessonPlan.test.ts`
 * Exits non-zero on any failure.
 */
import {
  buildLessonPlan,
  comboAfter,
  comboChipLabel,
  distributeQuestionsAcrossCards,
  isComboMilestone,
  planPosAfterCard,
  resolvePlanPos,
  type LessonPlanStep,
} from './lessonPlan';

let passed = 0;
let failed = 0;

function ok(name: string, condition: boolean, detail?: unknown) {
  if (condition) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${name}`, detail ?? '');
  }
}

function eq(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${name}\n  actual:   ${a}\n  expected: ${e}`);
  }
}

// ---------------------------------------------------------------------------
// distributeQuestionsAcrossCards
// ---------------------------------------------------------------------------

eq('10 questions / 4 cards -> 3,3,2,2', distributeQuestionsAcrossCards(4, 10), [0, 0, 0, 1, 1, 1, 2, 2, 3, 3]);
eq('12 questions / 4 cards -> 3,3,3,3', distributeQuestionsAcrossCards(4, 12), [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
eq('10 questions / 3 cards -> 4,3,3', distributeQuestionsAcrossCards(3, 10), [0, 0, 0, 0, 1, 1, 1, 2, 2, 2]);
eq('more cards than questions never crashes', distributeQuestionsAcrossCards(5, 2), [0, 1]);
eq('zero cards -> all zeros', distributeQuestionsAcrossCards(0, 3), [0, 0, 0]);
eq('zero questions -> empty', distributeQuestionsAcrossCards(4, 0), []);

// Sizes differ by at most one for arbitrary inputs.
{
  let sizeSafe = true;
  for (let c = 1; c <= 6; c++) {
    for (let n = 0; n <= 20; n++) {
      const dist = distributeQuestionsAcrossCards(c, n);
      const counts = new Array(c).fill(0);
      for (const card of dist) counts[card]++;
      const min = Math.min(...counts);
      const max = Math.max(...counts);
      if (max - min > 1) sizeSafe = false;
    }
  }
  ok('group sizes differ by at most 1 for all c<=6, n<=20', sizeSafe);
}

// ---------------------------------------------------------------------------
// buildLessonPlan
// ---------------------------------------------------------------------------

// No cards: exercise-only plan, order preserved.
{
  const plan = buildLessonPlan(0, [{}, {}, {}]);
  eq('no cards -> exercise-only plan', plan, [
    { kind: 'exercise', questionIndex: 0 },
    { kind: 'exercise', questionIndex: 1 },
    { kind: 'exercise', questionIndex: 2 },
  ]);
}

// Even distribution: 12 questions / 4 cards.
{
  const questions = Array.from({ length: 12 }, () => ({}));
  const plan = buildLessonPlan(4, questions);
  eq('card steps interleave with their exercises', plan[0], { kind: 'card', cardIndex: 0 });
  eq('card 0 owns questions 0-2', plan.slice(1, 4), [
    { kind: 'exercise', questionIndex: 0 },
    { kind: 'exercise', questionIndex: 1 },
    { kind: 'exercise', questionIndex: 2 },
  ]);
  eq('card 3 closes the plan', plan[plan.length - 4], { kind: 'card', cardIndex: 3 });
  eq('plan length = cards + questions', plan.length, 16);
}

// Explicit cardIndex is honored; implicit ones fill the rest evenly.
{
  const questions = [
    { cardIndex: 2 },
    { cardIndex: 2 },
    {}, {}, {},
    { cardIndex: 0 },
    {}, {}, {},
    {},
  ];
  const plan = buildLessonPlan(3, questions);
  const cardOf = (qi: number): number => {
    let card = -1;
    for (const step of plan) {
      if (step.kind === 'card') card = step.cardIndex;
      else if (step.questionIndex === qi) return card;
    }
    return -1;
  };
  eq('explicit index wins (q0 -> card 2)', cardOf(0), 2);
  eq('explicit index wins (q1 -> card 2)', cardOf(1), 2);
  eq('explicit index wins (q5 -> card 0)', cardOf(5), 0);
  // 6 implicit questions across 3 cards -> 2 per card: q2,q3 -> card 0;
  // q4,q6 -> card 1; q7,q8... wait: implicit order is q2,q3,q4,q6,q7,q8 (q9 is implicit too? no, q9 = {})
  // implicit = q2,q3,q4,q6,q7,q8,q9 (7 items) -> 3,2,2.
  eq('implicit q2 -> card 0', cardOf(2), 0);
  eq('implicit q3 -> card 0', cardOf(3), 0);
  eq('implicit q4 -> card 0', cardOf(4), 0);
  eq('implicit q6 -> card 1', cardOf(6), 1);
  eq('implicit q7 -> card 1', cardOf(7), 1);
  eq('implicit q8 -> card 2', cardOf(8), 2);
  eq('implicit q9 -> card 2', cardOf(9), 2);
  // Question order preserved within a card group.
  const orderOfCard2 = plan
    .filter((s): s is Extract<LessonPlanStep, { kind: 'exercise' }> => s.kind === 'exercise')
    .filter((s) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].includes(s.questionIndex))
    .filter((s) => cardOf(s.questionIndex) === 2)
    .map((s) => s.questionIndex);
  eq('card 2 keeps question order', orderOfCard2, [0, 1, 8, 9]);
}

// Out-of-range explicit indices degrade to the even distribution.
{
  const questions = [{ cardIndex: 9 }, {}, {}, {}];
  const plan = buildLessonPlan(2, questions);
  const cards: number[] = [];
  let card = -1;
  for (const step of plan) {
    if (step.kind === 'card') card = step.cardIndex;
    else cards.push(card);
  }
  // The invalid question counts as implicit: 4 implicit -> distribute(2,4) = [0,0,1,1].
  eq('invalid explicit index falls back to auto', cards, [0, 0, 1, 1]);
}

// ---------------------------------------------------------------------------
// planPosAfterCard / resolvePlanPos
// ---------------------------------------------------------------------------

{
  const plan = buildLessonPlan(3, Array.from({ length: 9 }, () => ({})));
  eq('after card 0 = start of its exercises', planPosAfterCard(plan, 0), 1);
  // Plan: [card0, e0,e1,e2, card1, e3,e4,e5, card2, e6,e7,e8].
  eq('after card 1 skips card 0 group', planPosAfterCard(plan, 1), 5);
  eq('after card 2', planPosAfterCard(plan, 2), 9);
}

{
  const plan = buildLessonPlan(3, Array.from({ length: 9 }, () => ({})));
  eq('stored planPos wins', resolvePlanPos(plan, { planPos: 5, index: 0 }), 5);
  eq('legacy session derives from question index', resolvePlanPos(plan, { index: 4 }), 6);
  eq('unknown legacy index falls back to first exercise', resolvePlanPos(plan, { index: 99 }), 1);
  eq('negative planPos ignored', resolvePlanPos(plan, { planPos: -1, index: 2 }), 3);
  eq('oversized planPos ignored', resolvePlanPos(plan, { planPos: 99, index: 2 }), 3);
}

// ---------------------------------------------------------------------------
// Combo helpers
// ---------------------------------------------------------------------------

eq('combo increments on correct', comboAfter(2, true), 3);
eq('combo resets on wrong', comboAfter(7, false), 0);
eq('milestones are 5/8/10', [isComboMilestone(4), isComboMilestone(5), isComboMilestone(8), isComboMilestone(10), isComboMilestone(11)], [false, true, true, true, false]);
eq('chip silent below 3', comboChipLabel(2), null);
eq('chip starts at 3', comboChipLabel(3), '3 in a row!');
eq('chip escalates at 10', comboChipLabel(10), '10 in a row on fire!');

console.log(`lessonPlan tests: ${passed} assertions passed, ${failed} failed`);
if (failed > 0) process.exit(1);
