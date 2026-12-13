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
  ChatReplyQuestion,
  MatchPairsQuestion,
  OrderStepsQuestion,
  ScenarioChoiceQuestion,
  SortBucketsQuestion,
  SpotTheIssueQuestion,
  TrueFalseQuestion,
  VisualCompareQuestion,
  WordBankQuestion,
  SwipeCardsQuestion,
} from '@/types';
import {
  allocationIsCorrect,
  checkAnswer,
  correctAnswerText,
  pairsAreCorrect,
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

/** Match-pairs fixture (3 pairs). */
function fixtureMatchPairs(): MatchPairsQuestion {
  return {
    id: 'mp-1', courseId: 'c', moduleId: 'm', lessonId: 'l', topicId: 't-syntax',
    type: 'match_pairs', difficulty: 1,
    prompt: 'Match each situation to the best response.',
    explanation: 'Each situation has one best response.',
    xp: 8,
    left: [
      { id: 'l1', text: 'Program prints nothing' },
      { id: 'l2', text: 'NameError on a variable' },
      { id: 'l3', text: 'Loop never ends' },
    ],
    right: [
      { id: 'r2', text: 'Declare it before use' },
      { id: 'r3', text: 'Change the condition so it can fail' },
      { id: 'r1', text: 'Add a print call' },
    ],
    correctPairs: [
      { leftId: 'l1', rightId: 'r1' },
      { leftId: 'l2', rightId: 'r2' },
      { leftId: 'l3', rightId: 'r3' },
    ],
  };
}

/** Sort-buckets fixture (2 buckets, 4 items). */
function fixtureSortBuckets(): SortBucketsQuestion {
  return {
    id: 'sb-1', courseId: 'c', moduleId: 'm', lessonId: 'l', topicId: 't-syntax',
    type: 'sort_buckets', difficulty: 1,
    prompt: 'Sort each habit into its bucket.',
    explanation: 'Good habits keep code clear; the rest cause bugs.',
    xp: 8,
    buckets: [
      { id: 'good', label: 'Good habit' },
      { id: 'avoid', label: 'Avoid it' },
    ],
    items: [
      { id: 'i1', text: 'Descriptive variable names', bucketId: 'good' },
      { id: 'i2', text: 'Copy-pasting without reading', bucketId: 'avoid' },
      { id: 'i3', text: 'Testing as you go', bucketId: 'good' },
      { id: 'i4', text: 'Ignoring error messages', bucketId: 'avoid' },
    ],
  };
}

function fixtureTrueFalse(correct: boolean): TrueFalseQuestion {
  return {
    id: 'tf1',
    courseId: 'demo',
    moduleId: 'm1',
    lessonId: 'l1',
    topicId: 't-personal-finance',
    learningObjective: 'Judge a money statement.',
    type: 'true_false',
    difficulty: 1,
    prompt: 'A budget is a plan for your money.',
    explanation: 'A budget plans income and expenses before they happen.',
    xp: 10,
    correctAnswer: correct,
  };
}

function fixtureWordBank(): WordBankQuestion {
  return {
    id: 'wb1',
    courseId: 'demo',
    moduleId: 'm1',
    lessonId: 'l1',
    topicId: 't-personal-finance',
    learningObjective: 'Complete the savings sentence.',
    type: 'word_bank',
    difficulty: 1,
    prompt: 'Complete the sentence.',
    explanation: 'Pay yourself first means saving before spending.',
    xp: 10,
    sentence: 'Save ___ before you spend on wants.',
    bank: [
      { id: 'w-first', text: 'first' },
      { id: 'w-some', text: 'some' },
      { id: 'w-last', text: 'last' },
      { id: 'w-never', text: 'never' },
    ],
    correctWordIds: ['w-first'],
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

  // --- match_pairs -----------------------------------------------------------
  const mp = fixtureMatchPairs();
  eq(
    checkAnswer(mp, { pairs: mp.correctPairs }).correct,
    true,
    'match_pairs exact correct pairing',
  );
  eq(
    checkAnswer(mp, { pairs: [...mp.correctPairs.slice(0, 2), { leftId: 'l3', rightId: 'r1' }] }).correct,
    false,
    'match_pairs one wrong pair fails',
  );
  eq(checkAnswer(mp, { pairs: [] }).correct, false, 'match_pairs empty submission fails');
  eq(checkAnswer(mp, {}).correct, false, 'match_pairs missing payload fails');
  eq(
    checkAnswer(mp, { pairs: [...mp.correctPairs, { leftId: 'l1', rightId: 'r1' }] }).correct,
    false,
    'match_pairs duplicate left id fails',
  );
  eq(
    checkAnswer(mp, { pairs: [{ leftId: 'l1', rightId: 'r1' }] }).correct,
    false,
    'match_pairs incomplete pairing fails',
  );
  eq(
    pairsAreCorrect(mp, [{ leftId: 'l2', rightId: 'r2' }, { leftId: 'l1', rightId: 'r1' }, { leftId: 'l3', rightId: 'r3' }]),
    true,
    'match_pairs order of submission does not matter',
  );
  eq(checkAnswer(mp, { pairs: mp.correctPairs }).correctAnswerText.includes('->'), true, 'match_pairs feedback lists pairings');

  // --- sort_buckets ------------------------------------------------------------
  const sb = fixtureSortBuckets();
  eq(
    checkAnswer(sb, { placement: Object.fromEntries(sb.items.map((i) => [i.id, i.bucketId])) }).correct,
    true,
    'sort_buckets all items in their buckets',
  );
  eq(
    checkAnswer(sb, { placement: { i1: 'good', i2: 'good', i3: 'good', i4: 'avoid' } }).correct,
    false,
    'sort_buckets one misplaced item fails',
  );
  eq(
    checkAnswer(sb, { placement: { i1: 'good', i3: 'good' } }).correct,
    false,
    'sort_buckets missing placements fail (no silent skip)',
  );
  eq(checkAnswer(sb, {}).correct, false, 'sort_buckets empty payload fails');
  eq(
    checkAnswer(sb, { placement: Object.fromEntries(sb.items.map((i) => [i.id, i.bucketId])) }).correctAnswerText.includes('Good habit:'),
    true,
    'sort_buckets feedback lists bucket contents',
  );

  // --- true_false -----------------------------------------------------------
  eq(checkAnswer(fixtureTrueFalse(true), { booleanAnswer: true }).correct, true, 'true_false correct True passes');
  eq(checkAnswer(fixtureTrueFalse(true), { booleanAnswer: false }).correct, false, 'true_false wrong verdict fails');
  eq(checkAnswer(fixtureTrueFalse(false), { booleanAnswer: false }).correct, true, 'true_false correct False passes');
  eq(checkAnswer(fixtureTrueFalse(false), { booleanAnswer: true }).correct, false, 'true_false wrong False verdict fails');
  eq(checkAnswer(fixtureTrueFalse(true), {}).correct, false, 'true_false missing verdict fails (never passes by default)');
  eq(
    checkAnswer(fixtureTrueFalse(true), { booleanAnswer: 'true' as unknown as boolean }).correct,
    false,
    'true_false non-boolean verdict fails',
  );
  eq(checkAnswer(fixtureTrueFalse(false), {}).correctAnswerText, 'False', 'true_false feedback text False');
  eq(checkAnswer(fixtureTrueFalse(true), {}).correctAnswerText, 'True', 'true_false feedback text True');
  eq(correctAnswerText(fixtureTrueFalse(true)), 'True', 'true_false correctAnswerText helper');

  // --- word_bank --------------------------------------------------------------
  eq(checkAnswer(fixtureWordBank(), { wordIds: ['w-first'] }).correct, true, 'word_bank exact word passes');
  eq(checkAnswer(fixtureWordBank(), { wordIds: ['w-some'] }).correct, false, 'word_bank wrong word fails');
  eq(checkAnswer(fixtureWordBank(), { wordIds: [] }).correct, false, 'word_bank empty fails');
  eq(checkAnswer(fixtureWordBank(), {}).correct, false, 'word_bank missing wordIds fails');
  eq(checkAnswer(fixtureWordBank(), { wordIds: ['w-first', 'w-first'] }).correct, false, 'word_bank duplicate chip fails (length mismatch)');
  eq(
    checkAnswer(fixtureWordBank(), { wordIds: ['w-ghost'] }).correct,
    false,
    'word_bank unknown chip id fails',
  );
  eq(
    checkAnswer(fixtureWordBank(), { wordIds: ['w-first'] }).correctAnswerText,
    'Save first before you spend on wants.',
    'word_bank feedback shows the filled sentence',
  );
  eq(correctAnswerText(fixtureWordBank()), 'Save first before you spend on wants.', 'word_bank correctAnswerText helper');

  // --- chat_reply ------------------------------------------------------------
  const chat = fixtureChatReply();
  eq(checkAnswer(chat, { answerId: 'cr-good' }).correct, true, 'chat_reply single-turn correct');
  eq(checkAnswer(chat, { answerId: 'cr-rude' }).correct, false, 'chat_reply single-turn wrong');
  eq(checkAnswer(chat, {}).correct, false, 'chat_reply missing answer fails');
  eq(checkAnswer(chat, { answerId: 'cr-good' }).correctAnswerText, 'Apologize and offer a replacement.', 'chat_reply feedback text');
  const chatTwo = fixtureChatReplyWithFollowUp();
  eq(
    checkAnswer(chatTwo, { answerId: 'cr-good', followUpAnswerId: 'ct2-good' }).correct,
    true,
    'chat_reply both turns correct',
  );
  eq(
    checkAnswer(chatTwo, { answerId: 'cr-good', followUpAnswerId: 'ct2-bad' }).correct,
    false,
    'chat_reply wrong follow-up fails the question',
  );
  eq(
    checkAnswer(chatTwo, { answerId: 'cr-good' }).correct,
    false,
    'chat_reply missing follow-up answer fails (unfinished conversation)',
  );
  eq(
    checkAnswer(chatTwo, { answerId: 'cr-bad', followUpAnswerId: 'ct2-good' }).correct,
    false,
    'chat_reply wrong first turn fails',
  );
  eq(correctAnswerText(chatTwo), '1. Apologize and offer a replacement.\n2. Send the new one today with a free shipping code.', 'chat_reply model conversation text');

  // --- swipe_cards -------------------------------------------------------------
  const cards = fixtureSwipeCards();
  eq(
    checkAnswer(cards, {
      cardVerdicts: [
        { cardId: 'sc-1', verdict: true },
        { cardId: 'sc-2', verdict: false },
      ],
    }).correct,
    true,
    'swipe_cards all verdicts correct',
  );
  eq(
    checkAnswer(cards, {
      cardVerdicts: [
        { cardId: 'sc-1', verdict: false },
        { cardId: 'sc-2', verdict: false },
      ],
    }).correct,
    false,
    'swipe_cards one wrong verdict fails',
  );
  eq(
    checkAnswer(cards, { cardVerdicts: [{ cardId: 'sc-1', verdict: true }] }).correct,
    false,
    'swipe_cards missing verdict fails (unclassified card never passes)',
  );
  eq(
    checkAnswer(cards, {
      cardVerdicts: [
        { cardId: 'sc-1', verdict: true },
        { cardId: 'sc-1', verdict: false },
        { cardId: 'sc-2', verdict: false },
      ],
    }).correct,
    false,
    'swipe_cards duplicate card id fails',
  );
  eq(
    checkAnswer(cards, {
      cardVerdicts: [
        { cardId: 'sc-1', verdict: true },
        { cardId: 'sc-ghost', verdict: false },
      ],
    }).correct,
    false,
    'swipe_cards unknown card id fails',
  );
  eq(checkAnswer(cards, {}).correct, false, 'swipe_cards empty verdicts fail');
  eq(
    checkAnswer(cards, {
      cardVerdicts: [
        { cardId: 'sc-1', verdict: true },
        { cardId: 'sc-2', verdict: false },
      ],
    }).correctAnswerText,
    'True: A budget tells your money where to go.\nFalse: Saving is only for adults with jobs.',
    'swipe_cards feedback lists the correct side per card',
  );

  // --- spot_the_issue -----------------------------------------------------------
  const spot = fixtureSpotTheIssue();
  eq(
    checkAnswer(spot, { chunkIds: ['sp-2'] }).correct,
    true,
    'spot_the_issue exact issue set passes',
  );
  eq(
    checkAnswer(spot, { chunkIds: ['sp-2', 'sp-3'] }).correct,
    false,
    'spot_the_issue false accusation fails',
  );
  eq(
    checkAnswer(spot, { chunkIds: ['sp-1', 'sp-2'] }).correct,
    false,
    'spot_the_issue tapping a non-issue chunk fails (set must be exact)',
  );
  eq(
    checkAnswer(spot, { chunkIds: [] }).correct,
    false,
    'spot_the_issue empty selection fails',
  );
  eq(
    checkAnswer(spot, { chunkIds: ['sp-2', 'sp-2'] }).correct,
    false,
    'spot_the_issue duplicate selection fails',
  );
  eq(
    checkAnswer(spot, { chunkIds: ['sp-ghost'] }).correct,
    false,
    'spot_the_issue unknown chunk id fails',
  );
  eq(
    checkAnswer(spot, { chunkIds: ['sp-2'] }).correctAnswerText,
    '"50% off EVERYTHING today only!!"',
    'spot_the_issue feedback quotes the problem chunks',
  );
  eq(
    correctAnswerText(spot),
    '"50% off EVERYTHING today only!!"',
    'spot_the_issue correctAnswerText helper',
  );

  return failures;
}

function fixtureChatReply(): ChatReplyQuestion {
  return {
    id: 'chat-1',
    courseId: 'c',
    moduleId: 'm',
    lessonId: 'l',
    topicId: 't-customer-service',
    learningObjective: 'handle complaints',
    type: 'chat_reply',
    difficulty: 1,
    prompt: 'A customer got the wrong order. Reply.',
    explanation: 'Fix it fast and keep the customer calm.',
    xp: 10,
    messages: [{ from: 'Ana', text: 'I ordered chicken but got fish.' }],
    options: [
      { id: 'cr-rude', text: 'You probably clicked wrong.' },
      { id: 'cr-good', text: 'Apologize and offer a replacement.' },
      { id: 'cr-slow', text: 'Wait for my manager tomorrow.' },
    ],
    correctAnswerId: 'cr-good',
  };
}

function fixtureChatReplyWithFollowUp(): ChatReplyQuestion {
  return {
    ...fixtureChatReply(),
    id: 'chat-2',
    followUp: {
      options: [
        { id: 'ct2-bad', text: 'Delivery takes 5 days.' },
        { id: 'ct2-good', text: 'Send the new one today with a free shipping code.' },
        { id: 'ct2-slow', text: 'Check back next week.' },
      ],
      correctAnswerId: 'ct2-good',
    },
  };
}

function fixtureSwipeCards(): SwipeCardsQuestion {
  return {
    id: 'cards-1',
    courseId: 'c',
    moduleId: 'm',
    lessonId: 'l',
    topicId: 't-budgeting',
    learningObjective: 'spot real budget advice',
    type: 'swipe_cards',
    difficulty: 1,
    prompt: 'True or false?',
    explanation: 'A budget is just a plan for your money.',
    xp: 10,
    leftLabel: 'False',
    rightLabel: 'True',
    cards: [
      { id: 'sc-1', text: 'A budget tells your money where to go.', correct: true },
      { id: 'sc-2', text: 'Saving is only for adults with jobs.', correct: false },
    ],
  };
}

function fixtureSpotTheIssue(): SpotTheIssueQuestion {
  return {
    id: 'spot-1',
    courseId: 'c',
    moduleId: 'm',
    lessonId: 'l',
    topicId: 't-marketing',
    learningObjective: 'spot scam ad wording',
    type: 'spot_the_issue',
    difficulty: 1,
    prompt: 'Tap the scam warning signs.',
    explanation: 'Fake urgency and blanket discounts are classic scam signs.',
    xp: 10,
    chunks: [
      { id: 'sp-1', text: 'Shop sale', isIssue: false },
      { id: 'sp-2', text: '50% off EVERYTHING today only!!', isIssue: true },
      { id: 'sp-3', text: 'Visit our page', isIssue: false },
    ],
  };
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
