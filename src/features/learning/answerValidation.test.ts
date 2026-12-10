/**
 * Answer validation test suite — PURE assertions on the pure validator, no
 * framework (the repo has no test runner) and no app/UI imports, so this
 * file runs standalone:
 *   `bun run src/features/learning/answerValidation.test.ts`
 * Covers the interactive life-skills exercise types (scenario_choice,
 * order_steps, allocate_budget, visual_compare) end to end: correct /
 * incorrect choice semantics, exact-sequence step ordering (incl. wrong
 * order + wrong length), budget ranges + sum + tolerance edges, and the
 * feedback-text helpers. Exits non-zero on any failure.
 */
import type {
  AllocateBudgetQuestion,
  OrderStepsQuestion,
  ScenarioChoiceQuestion,
  VisualCompareQuestion,
} from '@/types';
import {
  allocationIsCorrect,
  checkAnswer,
  correctAnswerText,
} from './answerValidation';

// ---------------------------------------------------------------------------
// Tiny assertion harness (same style as careEngine.test.ts)
// ---------------------------------------------------------------------------

const failures: string[] = [];
let passed = 0;

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed += 1;
  } else {
    failures.push(`${label} — expected ${e}, got ${a}`);
  }
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** A COMPLETE ScenarioChoiceQuestion fixture (never rely on partial objects). */
function fixtureScenario(patch: Partial<ScenarioChoiceQuestion> = {}): ScenarioChoiceQuestion {
  return {
    id: 'sc-1',
    courseId: 'c',
    moduleId: 'm',
    lessonId: 'l',
    topicId: 't-budgeting',
    learningObjective: 'decide',
    type: 'scenario_choice',
    difficulty: 1,
    prompt: 'What do you do?',
    explanation: 'because',
    xp: 10,
    scenario: 'Your friend offers a shortcut.',
    role: 'You are the treasurer',
    answers: [
      { id: 'a', text: 'Take the shortcut' },
      { id: 'b', text: 'Follow the plan' },
    ],
    correctAnswerId: 'b',
    consequences: {
      a: 'The shortcut fails.',
      b: 'The plan holds.',
    },
    ...patch,
  };
}

/** A COMPLETE OrderStepsQuestion fixture. */
function fixtureSteps(patch: Partial<OrderStepsQuestion> = {}): OrderStepsQuestion {
  return {
    id: 'os-1',
    courseId: 'c',
    moduleId: 'm',
    lessonId: 'l',
    topicId: 't-budgeting',
    learningObjective: 'sequence',
    type: 'order_steps',
    difficulty: 2,
    prompt: 'Order the steps.',
    explanation: 'because',
    xp: 15,
    steps: [
      { id: 's1', text: 'Track spending' },
      { id: 's2', text: 'Set a goal' },
      { id: 's3', text: 'Build the budget' },
    ],
    correctOrder: ['s1', 's2', 's3'],
    ...patch,
  };
}

/** A COMPLETE AllocateBudgetQuestion fixture (total 100, tolerance 0). */
function fixtureBudget(patch: Partial<AllocateBudgetQuestion> = {}): AllocateBudgetQuestion {
  return {
    id: 'ab-1',
    courseId: 'c',
    moduleId: 'm',
    lessonId: 'l',
    topicId: 't-budgeting',
    learningObjective: 'allocate',
    type: 'allocate_budget',
    difficulty: 2,
    prompt: 'Allocate 100.',
    explanation: 'because',
    xp: 15,
    currencyLabel: '\u20b1',
    total: 100,
    tolerance: 0,
    categories: [
      { id: 'food', label: 'Food' },
      { id: 'save', label: 'Savings' },
      { id: 'fun', label: 'Fun' },
    ],
    target: {
      food: [40, 50],
      save: [30, 40],
      fun: [10, 20],
    },
    ...patch,
  };
}

/** A COMPLETE VisualCompareQuestion fixture. */
function fixtureVisual(patch: Partial<VisualCompareQuestion> = {}): VisualCompareQuestion {
  return {
    id: 'vc-1',
    courseId: 'c',
    moduleId: 'm',
    lessonId: 'l',
    topicId: 't-graphic-design',
    learningObjective: 'compare',
    type: 'visual_compare',
    difficulty: 1,
    prompt: 'Which poster is readable?',
    explanation: 'because',
    xp: 10,
    options: [
      {
        id: 'good',
        label: 'Poster A',
        spec: { layout: 'poster', bg: '#ffffff', fg: '#111111', accent: '#3b82f6', title: 'Sale', body: 'Big and clear', contrast: 'high' },
      },
      {
        id: 'bad',
        label: 'Poster B',
        spec: { layout: 'poster', bg: '#d0d0d0', fg: '#c0c0c0', accent: '#d0d0d0', title: 'Sale', body: 'Low contrast', contrast: 'low' },
      },
    ],
    correctAnswerId: 'good',
    ...patch,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

export function runAnswerValidationTests(): string[] {
  failures.length = 0;
  passed = 0;

  // --- scenario_choice: identical to multiple_choice semantics -------------
  eq(checkAnswer(fixtureScenario(), { answerId: 'b' }).correct, true, 'scenario_choice correct id');
  eq(checkAnswer(fixtureScenario(), { answerId: 'a' }).correct, false, 'scenario_choice wrong id');
  eq(checkAnswer(fixtureScenario(), {}).correct, false, 'scenario_choice missing answer fails');
  eq(checkAnswer(fixtureScenario(), { answerId: 'ghost-id' }).correct, false, 'scenario_choice unknown id fails');
  eq(
    checkAnswer(fixtureScenario(), { answerId: 'b' }).correctAnswerText,
    'Follow the plan',
    'scenario_choice feedback text is the correct answer',
  );
  eq(correctAnswerText(fixtureScenario()), 'Follow the plan', 'scenario_choice correctAnswerText');

  // --- order_steps: exact sequence ------------------------------------------
  eq(checkAnswer(fixtureSteps(), { orderedIds: ['s1', 's2', 's3'] }).correct, true, 'order_steps exact sequence passes');
  eq(
    checkAnswer(fixtureSteps(), { orderedIds: ['s2', 's1', 's3'] }).correct,
    false,
    'order_steps wrong order fails (same set)',
  );
  eq(checkAnswer(fixtureSteps(), { orderedIds: ['s1', 's2'] }).correct, false, 'order_steps wrong length fails');
  eq(checkAnswer(fixtureSteps(), { orderedIds: [] }).correct, false, 'order_steps empty fails');
  eq(checkAnswer(fixtureSteps(), {}).correct, false, 'order_steps missing orderedIds fails');
  eq(
    checkAnswer(fixtureSteps(), { orderedIds: ['s1', 's2', 's1'] }).correct,
    false,
    'order_steps duplicated id never passes',
  );
  const stepsResult = checkAnswer(fixtureSteps(), { orderedIds: ['s3', 's1', 's2'] });
  eq(stepsResult.correctAnswerText, '1. Track spending\n2. Set a goal\n3. Build the budget', 'order_steps feedback lists the correct order');

  // --- allocate_budget: ranges + sum + tolerance -----------------------------
  eq(allocationIsCorrect(fixtureBudget(), { food: 45, save: 35, fun: 20 }), true, 'budget within ranges + exact sum passes');
  eq(allocationIsCorrect(fixtureBudget(), { food: 45, save: 35, fun: 19 }), false, 'budget sum off by 1 with tolerance 0 fails');
  eq(allocationIsCorrect(fixtureBudget(), { food: 55, save: 35, fun: 10 }), false, 'budget out-of-range category fails');
  eq(allocationIsCorrect(fixtureBudget(), { food: 39, save: 40, fun: 21 }), false, 'budget below-range value fails');
  eq(allocationIsCorrect(fixtureBudget(), { food: 50, save: 40, fun: 10 }), true, 'budget range boundaries are inclusive');
  eq(allocationIsCorrect(fixtureBudget(), { food: 45, save: 35 }), false, 'missing category value is INVALID (no 0 fallback)');
  eq(allocationIsCorrect(fixtureBudget(), { food: 45, save: 35, fun: 20, extra: 0 }), true, 'extra unknown keys are ignored');
  eq(checkAnswer(fixtureBudget(), { allocation: { food: 45, save: 35, fun: 20 } }).correct, true, 'checkAnswer routes allocate_budget');
  eq(checkAnswer(fixtureBudget(), { allocation: { food: 60, save: 30, fun: 10 } }).correct, false, 'checkAnswer rejects out-of-range allocation');

  // --- tolerance edges --------------------------------------------------------
  const tolerant = fixtureBudget({ tolerance: 5 });
  eq(allocationIsCorrect(tolerant, { food: 45, save: 35, fun: 20 }), true, 'tolerance: exact sum passes');
  eq(allocationIsCorrect(tolerant, { food: 45, save: 35, fun: 20 - 5 }), true, 'tolerance: sum off by exactly tolerance passes (inclusive)');
  eq(allocationIsCorrect(tolerant, { food: 45, save: 35, fun: 20 - 6 }), false, 'tolerance: sum off by tolerance+1 fails');
  eq(allocationIsCorrect(tolerant, { food: 45, save: 40, fun: 20 }), true, 'tolerance: over-sum within tolerance passes');
  eq(allocationIsCorrect(tolerant, { food: 55, save: 35, fun: 10 }), false, 'tolerance never relaxes per-category ranges');

  // --- visual_compare: identical to multiple_choice semantics ----------------
  eq(checkAnswer(fixtureVisual(), { answerId: 'good' }).correct, true, 'visual_compare correct id');
  eq(checkAnswer(fixtureVisual(), { answerId: 'bad' }).correct, false, 'visual_compare wrong id');
  eq(checkAnswer(fixtureVisual(), {}).correct, false, 'visual_compare missing answer fails');
  eq(
    checkAnswer(fixtureVisual(), { answerId: 'good' }).correctAnswerText,
    'Poster A',
    'visual_compare feedback text is the correct option label',
  );
  eq(correctAnswerText(fixtureVisual()), 'Poster A', 'visual_compare correctAnswerText');

  return failures;
}

// Standalone runner (bun / node type stripping), same pattern as the care
// engine tests: in-app runs may call runAnswerValidationTests() directly.
const isDirectRun =
  typeof process !== 'undefined' &&
  typeof (import.meta as { main?: boolean }).main === 'boolean' &&
  (import.meta as { main?: boolean }).main;

if (isDirectRun) {
  const found = runAnswerValidationTests();
  if (found.length) {
    console.error(`answer validation tests FAILED (${found.length}/${found.length + passed}):`);
    for (const f of found) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`answer validation tests: all ${passed} assertions passed`);
  }
}
