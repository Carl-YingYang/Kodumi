#!/usr/bin/env node
/**
 * Patch: budgeting-saving (v1 spec course).
 *
 * 1. Appends interactive game questions to every existing lesson:
 *    - pilot lessons bs-l01..l03 keep id convention qN (q11../q12..), xp 5-15,
 *      pilot word limits enforced.
 *    - non-pilot lessons bs-l04..l08 use POSITIONAL ids i3..i11, xp 10-20,
 *      appended types restricted to INTERACTIVE_APPEND_TYPES.
 * 2. Adds modules m3 "Spending Smarter" (bs-l09..l11) and m4 "Big Moments,
 *    Shared Money" (bs-l12..l14), 16 questions each (q1..q5 + i1..i11).
 */
import { readFileSync, writeFileSync } from 'node:fs';

const path = new URL('../data/courses/budgeting-saving.json', import.meta.url);
const course = JSON.parse(readFileSync(path, 'utf8'));

const COURSE = 'budgeting-saving';
const TOPIC = 't-budgeting';
const wc = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
const PILOT = new Set(['bs-l01-why-budgeting-matters', 'bs-l02-tracking-expenses', 'bs-l03-simple-monthly-budget']);

function base(qid, lesson, type, lo, prompt, explanation, xp, diff, cardIndex) {
  return {
    id: qid,
    courseId: COURSE,
    moduleId: lesson.moduleId,
    lessonId: lesson.id,
    topicId: TOPIC,
    learningObjective: lo,
    type,
    difficulty: diff,
    prompt,
    explanation,
    xp,
    cardIndex,
  };
}

const mk = (lesson) => ({
  mc(qid, lo, prompt, answers, correct, expl, o = {}) {
    return {
      ...base(qid, lesson, 'multiple_choice', lo, prompt, expl, o.xp ?? 10, o.diff ?? 1, o.ci ?? 0),
      answers: answers.map((text, k) => ({ id: `${qid}-a${k}`, text })),
      correctAnswerId: `${qid}-a${correct}`,
    };
  },
  tf(qid, lo, prompt, correctAnswer, expl, o = {}) {
    return { ...base(qid, lesson, 'true_false', lo, prompt, expl, o.xp ?? 10, o.diff ?? 1, o.ci ?? 1), correctAnswer };
  },
  pairs(qid, lo, prompt, lefts, rights, expl, o = {}) {
    return {
      ...base(qid, lesson, 'match_pairs', lo, prompt, expl, o.xp ?? 12, o.diff ?? 2, o.ci ?? 0),
      left: lefts.map((text, k) => ({ id: `${qid}-l${k + 1}`, text })),
      right: rights.map((text, k) => ({ id: `${qid}-r${k + 1}`, text })),
      correctPairs: lefts.map((_, k) => ({ leftId: `${qid}-l${k + 1}`, rightId: `${qid}-r${k + 1}` })),
    };
  },
  bank(qid, lo, sentence, bank, correctIdx, expl, o = {}) {
    return {
      ...base(qid, lesson, 'word_bank', lo, o.prompt ?? 'Fill the blank.', expl, o.xp ?? 10, o.diff ?? 1, o.ci ?? 1),
      sentence,
      bank: bank.map((text, k) => ({ id: `${qid}-w${k + 1}`, text })),
      correctWordIds: [`${qid}-w${correctIdx + 1}`],
    };
  },
  flash(qid, lo, emoji, caption, scene, answers, correct, expl, o = {}) {
    return {
      ...base(qid, lesson, 'picture_flashcard', lo, 'Which term matches the picture?', expl, o.xp ?? 10, o.diff ?? 1, o.ci ?? 0),
      emoji, caption, scene,
      answers: answers.map((text, k) => ({ id: `${qid}-a${k}`, text })),
      correctAnswerId: `${qid}-a${correct}`,
    };
  },
  sort(qid, lo, prompt, buckets, items, expl, o = {}) {
    const b = buckets.map((label, k) => ({ id: `${qid}-b${k + 1}`, label }));
    return {
      ...base(qid, lesson, 'sort_buckets', lo, prompt, expl, o.xp ?? 12, o.diff ?? 2, o.ci ?? 2),
      buckets: b,
      items: items.map(([text, bk], k) => ({ id: `${qid}-i${k + 1}`, text, bucketId: b[bk].id })),
    };
  },
  steps(qid, lo, prompt, texts, expl, o = {}) {
    return {
      ...base(qid, lesson, 'order_steps', lo, prompt, expl, o.xp ?? 12, o.diff ?? 2, o.ci ?? 3),
      steps: texts.map((text, k) => ({ id: `${qid}-s${k + 1}`, text })),
      correctOrder: texts.map((_, k) => `${qid}-s${k + 1}`),
    };
  },
  scen(qid, lo, scenario, role, answers, correct, cons, expl, o = {}) {
    return {
      ...base(qid, lesson, 'scenario_choice', lo, scenario, expl, o.xp ?? 12, o.diff ?? 2, o.ci ?? 2),
      scenario, role,
      answers: answers.map((text, k) => ({ id: `${qid}-a${k}`, text })),
      correctAnswerId: `${qid}-a${correct}`,
      consequences: Object.fromEntries(answers.map((_, k) => [`${qid}-a${k}`, cons[k]])),
    };
  },
  chat(qid, lo, prompt, messages, options, correct, cons, expl, o = {}) {
    return {
      ...base(qid, lesson, 'chat_reply', lo, prompt, expl, o.xp ?? 12, o.diff ?? 2, o.ci ?? 2),
      messages,
      options: options.map((text, k) => ({ id: `${qid}-o${k + 1}`, text })),
      correctAnswerId: `${qid}-o${correct + 1}`,
      consequences: Object.fromEntries(options.map((_, k) => [`${qid}-o${k + 1}`, cons[k]])),
    };
  },
  swipe(qid, lo, prompt, leftLabel, rightLabel, cards, expl, o = {}) {
    return {
      ...base(qid, lesson, 'swipe_cards', lo, prompt, expl, o.xp ?? 12, o.diff ?? 1, o.ci ?? 2),
      leftLabel, rightLabel,
      cards: cards.map(([text, correct], k) => ({ id: `${qid}-c${k + 1}`, text, correct })),
    };
  },
  spot(qid, lo, prompt, chunks, expl, o = {}) {
    return {
      ...base(qid, lesson, 'spot_the_issue', lo, prompt, expl, o.xp ?? 12, o.diff ?? 2, o.ci ?? 3),
      chunks: chunks.map(([text, isIssue], k) => ({ id: `${qid}-ch${k + 1}`, text, isIssue })),
    };
  },
  alloc(qid, lo, prompt, total, tolerance, cats, expl, o = {}) {
    return {
      ...base(qid, lesson, 'allocate_budget', lo, prompt, expl, o.xp ?? 15, o.diff ?? 2, o.ci ?? 0),
      currencyLabel: '₱', total, tolerance,
      categories: cats.map(([label, min, max], k) => ({ id: `${qid}-cat${k + 1}`, label, min, max })),
      target: Object.fromEntries(cats.map(([label, , , lo2, hi2], k) => [`${qid}-cat${k + 1}`, [lo2, hi2]])),
    };
  },
});

// ------------------------------------------------------------- appends ----
const APPENDS = {
  'bs-l01-why-budgeting-matters': (q) => [
    q.flash('q11', 'Recognize savings in a picture.', '🐷💰', 'A peso set aside weekly', 'mint',
      ['Savings', 'Expense', 'Budget', 'Debt'], 0,
      'Savings is money kept for later, not spent today.', { xp: 6 }),
    q.bank('q12', 'Recall the jobs-of-money idea.', 'A budget gives every peso a ___ before spending.',
      ['job', 'color', 'friend', 'ticket'], 0,
      'Every peso gets a job: needs, wants, savings.', { xp: 6 }),
    q.sort('q13', 'Rate money habits.', 'Budget habit or budget breaker?',
      ['Habit', 'Breaker'],
      [['Plan before the week starts', 0], ['Borrow for milk tea', 1], ['Track every purchase', 0], ['Spend first, save if may tira', 1]],
      'Habits plan and track; breakers borrow and hope.', { xp: 6 }),
    q.tf('q14', 'Budget small money.', 'A small allowance can still be budgeted.', true,
      'Small money needs planning most - habits scale up later.', { xp: 6 }),
    q.chat('q15', 'Defend budgeting to a skeptic.', "Tita: 'Budgeting is for the rich lang!'",
      [{ from: 'Tita Gigi', text: 'Budgeting? Pang-mayaman lang yan!' }],
      ['Small money needs a plan most', 'Rich lang talaga', 'Save na lang later'],
      0,
      ['Exactly - small budgets feel leaks fastest.', 'Every peso plans, rich or not.', "'Later' never arrives without a plan."],
      'Budgeting scales down; small allowances gain the most.', { xp: 6 }),
    q.pairs('q16', 'Name the basic money words.', 'Match each money word.',
      ['Budget', 'Expense', 'Savings', 'Leak'],
      ['Plan made before spending', 'Money that goes out', 'Money kept for later', 'Small unnoticed spending'],
      'Four words every budget conversation uses.', { xp: 6 }),
  ],

  'bs-l02-tracking-expenses': (q) => [
    q.flash('q11', 'Name the tracking tool.', '🧾', 'Small buys written same day', 'sky',
      ['Expense tracker', 'Wish list', 'Report card', 'Photo album'], 0,
      'A tracker lists each purchase: amount and purpose.', { xp: 6 }),
    q.tf('q12', 'Count the small buys.', 'A ₱20 candy is too small to track.', false,
      'Tiny buys are the leaks that add up fastest.', { xp: 6 }),
    q.steps('q13', 'Order the tracking habit.', 'Order the tracking habit.',
      ['Buy something', 'Write amount and purpose', 'Total the week', 'Spot the leaks'],
      'Track same day, total weekly, then cut leaks.', { xp: 6 }),
    q.bank('q14', 'Compute a small leak.', '₱40 a day on snacks is about ₱1,200 a ___.',
      ['month', 'week', 'year', 'hour'], 0,
      '₱40 x 30 days is ₱1,200 - small leaks get big.', { xp: 6 }),
    q.scen('q15', 'Turn data into a cap.', 'Tracked: ₱150 weekly load, mostly video apps. You want the leak gone.',
      'You set the fix',
      ['Set a ₱60 load cap and track it', 'Promise to spend less, no plan', 'Stop tracking to avoid guilt'],
      0,
      ['A cap turns the leak into a line.', 'Promises without caps leak again.', 'Quitting tracking hides every leak.'],
      'Caps make tracked leaks into budget lines.', { xp: 6 }),
    q.chat('q16', 'Sell tracking briefly.', "Friend: 'Tracking is maarte - ang haba!'",
      [{ from: 'Bea', text: 'Maarte yan, ang haba pa ng listahan!' }],
      ['3 lines a day shows your leaks', 'Oo nga, skip it', 'Track only big buys'],
      0,
      ['Three lines catch the daily ₱25s.', 'Skipping keeps the mystery alive.', 'Small buys are the real leaks.'],
      'Short daily tracking beats perfect tracking.', { xp: 6 }),
  ],

  'bs-l03-simple-monthly-budget': (q) => [
    q.flash('q12', 'Classify first-priority spending.', '🍚🚌', 'Food and fare come first', 'yellow',
      ['Needs', 'Wants', 'Savings', 'Debt'], 0,
      'Needs keep life running; they get money first.', { xp: 6 }),
    q.tf('q13', 'Place savings in the plan.', 'Savings is a budget line, not what is left over.', true,
      'Savings gets assigned like rent - before wants.', { xp: 6 }),
    q.pairs('q14', 'Recall the 50-30-20 shares.', 'Match each slice to its share.',
      ['50%', '30%', '20%', '100%'],
      ['Needs', 'Wants', 'Savings', 'Whole allowance'],
      '50-30-20 splits the whole allowance every month.', { xp: 6 }),
    q.bank('q15', 'Define a balanced budget.', 'Income minus expenses should be ___ at month-end.',
      ['zero or positive', 'negative', 'forgotten', 'mysterious'], 0,
      'Balanced budgets end at zero or above.', { xp: 6 }),
    q.sort('q16', 'Audit a draft budget.', 'Keeps it balanced or breaks it?',
      ['Balances', 'Breaks'],
      [['Savings line included first', 0], ['Wants bigger than needs', 1], ['Total equals income', 0], ['No savings line at all', 1]],
      'Balanced: income covers needs, wants and savings.', { xp: 6 }),
  ],

  'bs-l04-fixed-variable-expenses': (q) => [
    q.flash('i3', 'Classify a set bill.', '📱💳', 'Same ₱300 data plan monthly', 'sky',
      ['Fixed expense', 'Variable expense', 'Savings', 'Windfall'], 0,
      'Same price every period, used or not - that is fixed.'),
    q.tf('i4', 'Classify daily costs.', 'Rice and fares are usually variable costs.', true,
      'They change with trips and cravings - classic variables.'),
    q.bank('i5', 'Explain fixed commitment.', 'A fixed plan costs ₱300 whether you use it or ___.',
      ['not', 'fully', 'twice', 'late'], 0,
      'Fixed bills ignore usage - they are commitments.'),
    q.pairs('i6', 'Sort real expenses.', 'Match each expense to its type.',
      ['Monthly data plan', 'Jeepney fare', 'Boarding house rent', 'Milk tea runs'],
      ['Fixed', 'Variable', 'Fixed', 'Variable'],
      'Set bills are fixed; usage bills flex.'),
    q.steps('i7', 'Order a variable trim.', 'Order tightening a variable cost.',
      ['Check the week totals', 'Spot the biggest variable', 'Set a weekly cap', 'Track against the cap'],
      'Measure, pick, cap, track.'),
    q.scen('i8', 'Trim in a tight month.', 'Allowance ₱2,000: data plan ₱300 fixed; food swings ₱600-₱900. A tight month hits.',
      'You adjust the plan',
      ['Cap food at ₱650 this month', 'Skip the data plan payment', 'Hope food gets cheaper'],
      0,
      ['Variables flex - that is their job.', 'Fixed bills are contracts; skipping breaks trust.', 'Hoping is not a plan.'],
      'Trim where money flexes; honor what is fixed.'),
    q.swipe('i9', 'Classify at speed.', 'Fixed or variable?', 'Variable', 'Fixed',
      [['₱300 monthly data', false], ['Snacks', true], ['Room rent share', false], ['Load top-ups', true], ['Water share ₱200', false]],
      'Same every period = fixed; changes with use = variable.'),
    q.spot('i10', 'Audit a draft budget.', 'Tap what breaks this budget.',
      [['Data plan ₱300 (fixed)', false], ['Food: bahala na', true], ['Fares ₱150 capped', false], ['Savings: none planned', true]],
      "'Bahala na' lines and missing savings break budgets."),
    q.alloc('i11', 'Build the ₱2,000 month.', 'Plan Carla\u2019s ₱2,000 month. Fixed bills must stay covered.',
      2000, 20,
      [['Fixed bills', 450, 550, 480, 520], ['Food', 700, 1000, 800, 950], ['Everything else', 350, 700, 450, 650]],
      'Fixed bills first, then food, then flexible wants.'),
  ],

  'bs-l05-realistic-savings-goals': (q) => [
    q.flash('i3', 'Picture a paced goal.', '🎯🗓️', '₱900 in six weeks, ₱150 weekly', 'coral',
      ['Realistic goal', 'Dream', 'Debt', 'Windfall'], 0,
      'A realistic goal fits both the math and the allowance.'),
    q.bank('i4', 'Compute the weekly pace.', 'Target ₱900 ÷ 6 weeks = ₱150 every ___.',
      ['week', 'day', 'month', 'quarter'], 0,
      'Goal divided by weeks left gives the weekly pace.'),
    q.tf('i5', 'Test goal realism.', 'A goal needing ₱300 a week from a ₱500 allowance is realistic.', false,
      'It leaves ₱200 for all needs and wants - it will collapse.'),
    q.pairs('i6', 'Connect goals to math.', 'Match each goal to its weekly pace.',
      ['₱400 shoes, 4 weeks', '₱900 project, 6 weeks', '₱600 bike, 12 weeks', '₱240 gift, 8 weeks'],
      ['₱100 weekly', '₱150 weekly', '₱50 weekly', '₱30 weekly'],
      'Target divided by weeks - always check it against capacity.'),
    q.steps('i7', 'Fix an unrealistic goal.', 'Order the goal repair.',
      ['Compute the weekly need', 'Compare with real capacity', 'Cut the target or extend weeks', 'Restart the weekly pace'],
      'Math, compare, adjust, restart.'),
    q.scen('i8', 'Adjust a goal to reality.', 'Prom is in 10 weeks; the dress costs ₱800; you can save ₱60 weekly (need ₱80).',
      'You set the plan',
      ['Trim the dress budget to ₱600', 'Borrow ₱200 from a loan app', 'Skip saving, buy on credit later'],
      0,
      ['Targets flex before habits break.', 'Loan apps charge brutal interest.', 'Credit buying costs more than price.'],
      'Adjust the target or the date - keep the pace honest.'),
    q.swipe('i9', 'Rate goals fast.', 'Unrealistic or realistic?', 'Unrealistic', 'Realistic',
      [['₱1,000 weekly from a ₱500 allowance', false], ['₱100 weekly for 6 weeks', true], ["Goal date 'someday'", false], ['₱600 in 8 weeks at ₱75', true], ["Save 'whatever is left'", false]],
      'Realistic goals carry a number, a date and a fitting pace.'),
    q.spot('i10', 'Audit a goal plan.', 'Tap what makes this goal fail.',
      [['Goal: ₱900 school project', false], ['Deadline: 6 weeks', false], ['Pace: save when may tira', true], ['Weekly check: none', true]],
      "Leftover saving and no check-ins sink goals."),
    q.chat('i11', 'Coach an overpaced goal.', "Friend: 'I'll save ₱250 a week from my ₱300 allowance for shoes!'",
      [{ from: 'Dino', text: '₱250 kada week from ₱300! Kaya ko!' }],
      ['That leaves ₱50 - check fare and food first', 'Sikat! Push mo yan!', 'Buy the shoes now, save later'],
      0,
      ['Goals must fit inside needs, not fight them.', 'Heroic paces collapse by week two.', 'Buying first is how goals die.'],
      'A goal fits when needs stay whole after the pace.'),
  ],

  'bs-l06-paying-yourself-first': (q) => [
    q.flash('i3', 'Picture the habit.', '🐷➡️💳', 'Savings out on Monday morning', 'mint',
      ['Pay yourself first', 'Leftover saving', 'Utang', 'Splurge'], 0,
      'Savings moves out the day money arrives - before any spending.'),
    q.tf('i4', 'State the order.', 'Save first, then spend what remains.', true,
      'Savings first is the whole habit in one sentence.'),
    q.bank('i5', 'Time the move.', 'Move savings out the day money ___.',
      ['arrives', 'dries', 'grows', 'sleeps'], 0,
      'Arrival day is the only day leftovers cannot eat.'),
    q.pairs('i6', 'Sort saving habits.', 'Match each move to its method.',
      ['₱120 out Monday, live on ₱480', "Save whatever's left Sunday", '₱50 auto-move every allowance day', 'Save only when may bonus'],
      ['Pay yourself first', 'Leftover method', 'Pay yourself first', 'Leftover method'],
      'First means first - arrival day, before spending.'),
    q.steps('i7', 'Order Monday.', 'Order the Monday routine.',
      ['Allowance arrives', 'Set aside the savings line', 'Envelope it or bank it', 'Plan the rest'],
      'Arrive, save, store, plan.'),
    q.scen('i8', 'Run the habit live.', 'Monday: ₱600 allowance lands. Your savings line is ₱120.',
      'You run the week',
      ['Move ₱120 to the savings envelope now', 'Buy the milk tea now, save Sunday', 'Lend it all to a friend'],
      0,
      ['First move wins the week.', 'Sunday leftovers are famously ₱0.', 'Lending everything leaves you borrowing.'],
      'The day money arrives is savings day.'),
    q.swipe('i9', 'Spot the trap.', 'Leftover trap or pay-first habit?', 'Leftover trap', 'Pay-first habit',
      [["Save kung may matira", false], ['₱100 out every Monday', true], ['Spend first, regret Friday', false], ['₱50 auto-moved on allowance day', true], ['Wait for the mood to save', false]],
      'If savings waits for leftovers or moods, it waits forever.'),
    q.spot('i10', 'Audit the week plan.', 'Tap what breaks the habit.',
      [['Allowance ₱600 Monday', false], ['Savings ₱120 moved out', false], ['Spend freely, save what is left', true], ['No record of spending', true]],
      'Leftover saving and invisible spending kill the habit.'),
    q.alloc('i11', 'Split the ₱600 week.', '₱600 week: savings first, then the rest.',
      600, 10,
      [['Savings', 100, 140, 110, 130], ['Needs', 330, 420, 350, 410], ['Wants', 50, 140, 60, 120]],
      '₱120 savings, needs next, wants get the planned remainder.'),
  ],

  'bs-l07-emergency-savings-fund': (q) => [
    q.flash('i3', 'Picture the fund.', '🚑🐷', 'Medicine money, not milk tea', 'coral',
      ['Emergency fund', 'Goal savings', 'Allowance', 'Utang'], 0,
      'The emergency fund waits for surprises you cannot schedule.'),
    q.tf('i4', 'Guard the fund.', 'Concert tickets are an emergency-fund withdrawal.', false,
      'Fun is a want; emergencies are urgent and necessary.'),
    q.bank('i5', 'Define the trigger.', 'The emergency fund is for surprises you cannot ___.',
      ['schedule', 'escape', 'eat', 'return'], 0,
      'Unschedulable, necessary, urgent - the three tests.'),
    q.pairs('i6', 'Route the withdrawal.', 'Match each need to its fund.',
      ['Urgent medicine', 'New sneakers on sale', 'School requirement tomorrow', 'Birthday gift for a friend'],
      ['Emergency fund', 'Goal savings', 'Emergency fund', 'Goal savings'],
      'Named goals take named savings; surprises take the fund.'),
    q.steps('i7', 'Order the rebuild.', 'Order rebuilding after a withdrawal.',
      ['Spend for the real emergency', 'Note what remains', 'Set a small weekly rebuild line', 'Refill to the target'],
      'Use it, face it, rebuild it.'),
    q.scen('i8', 'Protect the fund.', 'Fund has ₱800. Brother needs ₱300 medicine; a ₱300 concert lands the same week.',
      'You decide',
      ['Fund the medicine; skip the concert', 'Fund the concert; IOU the medicine', 'Fund both; refill never'],
      0,
      ['Medicine is the emergency; the concert is a want.', 'Concerts never outrank health.', 'Empty funds fail the next real emergency.'],
      'Real emergencies take the money; wants wait.'),
    q.swipe('i9', 'Test emergencies fast.', 'Not an emergency or emergency?', 'Not emergency', 'Emergency',
      [['Load promo 50% off', false], ['Dengue test kit', true], ['Concert on Sunday', false], ['Tuition shortfall tomorrow', true], ['New phone launch day', false]],
      'Urgent + necessary + unscheduled = emergency.'),
    q.spot('i10', 'Audit fund rules.', 'Tap what weakens the fund.',
      [['Envelope labeled EMERGENCY', false], ['Target ₱1,000 first', false], ['Dip in for sales, replace someday', true], ['₱60 weekly rebuild line', false]],
      "Sales dips with 'someday' refills drain funds."),
    q.chat('i11', 'Defend the sleeping fund.', "Friend: 'Your emergency fund is dead money - spend it!'",
      [{ from: 'Mara', text: 'Dead money yan! Gastusan mo na!' }],
      ['It sleeps so surprises cannot borrow from my future', 'Tama, spend it!', 'Only rich people need funds'],
      0,
      ['Sleeping money is standing protection.', 'Spent funds abandon the next emergency.', 'Small weekly lines build funds for anyone.'],
      'The fund buys peace of mind, not interest.'),
  ],

  'bs-l08-reviewing-your-budget': (q) => [
    q.flash('i3', 'Picture the review.', '🔍📊', 'Planned ₱200, spent ₱280', 'lavender',
      ['Budget review', 'Budget ban', 'Windfall', 'Utang'], 0,
      'A review compares planned against actual, line by line.'),
    q.bank('i4', 'Name the comparison.', 'Review compares planned amounts with ___ spending.',
      ['actual', 'imaginary', "yesterday's", 'influencer\u2019s'], 0,
      'Planned versus actual is the whole review.'),
    q.tf('i5', 'Keep perspective.', 'An ₱80 overage means the whole budget failed.', false,
      'One line missed by ₱80 is one line to adjust.'),
    q.pairs('i6', 'Pair findings with fixes.', 'Match each finding to its fix.',
      ['Snacks over ₱80', 'Load under ₱50', 'Fare steady', 'No tracking this month'],
      ['Cap snacks next week', 'Reallocate toward savings', 'Keep the plan', 'Restart the daily log'],
      'Reviews end in one or two small adjustments.'),
    q.steps('i7', 'Order the review.', 'Order the monthly review.',
      ['List planned per category', 'Total actual spending', 'Compare line by line', 'Adjust one or two lines'],
      'Plan, actual, compare, adjust.'),
    q.scen('i8', 'Adjust after a change.', 'Month 2: needs ran ₱100 over because fares rose; wants stayed on target. Income is fixed.',
      'You rebalance',
      ['Raise needs line, trim wants ₱100', 'Cut savings to zero forever', 'Keep numbers, pretend fares dropped'],
      0,
      ['Reallocate from flexible lines to changed ones.', 'Savings is a permanent line, not a buffer.', 'Fake numbers fail the next review.'],
      'Real changes move real lines at review time.'),
    q.swipe('i9', 'Rate review habits.', 'Review failure or review win?', 'Failure', 'Win',
      [['Adjust one line and continue', false], ['Quit budgeting after one overage', true], ['Compare plan vs actual weekly', false], ['Blame the calculator', true], ['Keep the Sunday ten minutes', false]],
      'Reviews are maintenance, not judgment day.'),
    q.spot('i10', 'Audit review notes.', 'Tap the review mistakes.',
      [['Snacks: planned 200, actual 280', false], ['Fix: cap 250 next week', false], ['Conclusion: budgets never work', true], ['Next review: first Sunday', false]],
      'Overages get adjustments, not surrender notes.'),
    q.sort('i11', 'Sort flex from protected.', 'Flex it or protect it?',
      ['Flex (adjust)', 'Protect (do not touch)'],
      [['Snacks', 0], ['Emergency fund line', 1], ['Milk tea runs', 0], ['Fare to school', 1]],
      'Wants flex; savings and needs stay protected.'),
  ],
};

// --------------------------------------------------------- new lessons ----
const L09 = {
  id: 'bs-l09-smart-spending-habits',
  title: 'Spending Smart Every Day',
  subtitle: 'Buy on purpose, not on impulse.',
  body: 'Spending smart is a set of small habits that keep wants from eating the budget. The shopping list is the cheapest defense: decide at home what you will buy, then buy only the list. Prices get compared before buying, not after, because two stores can differ by ₱50 on the same school supplies. A sale is only a saving if the item was already planned; everything else is spending that found an excuse. For wants that appear suddenly, the 24-hour rule works: write it down, wait a day, and most urges disappear. None of these rules ban fun - they make sure fun is chosen, not accidental.',
  cards: [
    { text: 'Shop from a list; the list decides, not the shelf.', icon: 'cart' },
    { text: 'A sale saves money only on planned items.', icon: 'pricetag', example: 'Skipped ₱50-off snacks? Saved ₱50.' },
    { text: 'Compare prices before buying, not after.', icon: 'search' },
    { text: 'The 24-hour rule cools sudden wants.', icon: 'timer' },
  ],
  objectives: ['Use lists and price checks to spend on purpose', 'Apply the 24-hour rule to impulse wants'],
  questions: (q) => [
    q.mc('q1', 'Identify what decides a purchase.', 'What decides a smart purchase?',
      ['The written list', 'The shelf display', 'The loudest ad', 'The mood today'], 0,
      'Decide at home; the list defends the budget.'),
    q.mc('q2', 'Time the price check.', 'When do you compare prices?',
      ['Before buying', 'After paying', 'Never - waste of time', 'Only for phones'], 0,
      'Checking two stores first can save ₱50 in minutes.'),
    q.tf('q3', 'Judge sale savings.', 'A sale on unplanned items still saves money.', false,
      'Unplanned sale buys are spending with a discount tag.'),
    q.mc('q4', 'Price the unplanned sale.', 'A ₱300 game drops to ₱200. You never planned it. Buying it means…',
      ['Spending ₱200 you did not plan', 'Saving ₱100', 'Both saving and spending', 'Nothing changes'], 0,
      'Sales cut prices, not the decision to spend.', { diff: 2, xp: 12 }),
    q.mc('q5', 'Explain the 24-hour rule.', 'What does the 24-hour rule do?',
      ['Cools sudden wants', 'Doubles your money', 'Bans all wants', 'Speeds up buying'], 0,
      'Most impulses fade after a day on paper.'),
    q.flash('i1', 'Name the defense tool.', '🛒📝', 'List first, shelf second', 'mint',
      ['Shopping list', 'Birthdays', 'Report card', 'Menu'], 0,
      'The list is decided at home, not at the shelf.'),
    q.tf('i2', 'Test the rule live.', 'Writing a want down and waiting a day kills most urges.', true,
      'The 24-hour rule lets the urge expire on paper.'),
    q.bank('i3', 'Compare like a pro.', 'Compare two stores before buying to find the better ___.',
      ['price', 'vibe', 'queue', 'song'], 0,
      'Five minutes of comparing is ₱50 found.'),
    q.pairs('i4', 'Name spending-smart terms.', 'Match each term.',
      ['Shopping list', 'Unit price', 'Impulse buy', 'Sale'],
      ['Planned buys only', 'Cost per piece or gram', 'Unplanned shelf decision', 'Discount on a price'],
      'Four terms that separate purpose from impulse.'),
    q.steps('i5', 'Order the 24-hour rule.', 'Order the 24-hour rule.',
      ['See the want', 'Write it and the price', 'Wait one day', 'Buy only if it still fits the budget'],
      'See, write, wait, decide.'),
    q.scen('i6', 'Hold the list line.', 'Market day: your ₱150 list is done, but a ₱120 shirt shouts SALE.',
      'You are shopping',
      ['Walk away - it was not on the list', 'Buy it, sale na eh', 'Borrow ₱120 for it'],
      0,
      ['The list holds; ₱120 stays for savings.', 'Unplanned spend now, thinner week later.', 'Debt for a want costs twice.'],
      'Lists decide; sales serve planned items.'),
    q.swipe('i7', 'Classify buys fast.', 'Planned buy or impulse buy?', 'Impulse', 'Planned',
      [['Load promo seen at the counter', false], ['School supplies from the list', true], ['Milk tea after seeing an ad', false], ['Fare card refill on the list', true], ['Shirt because it was ₱50 off', false]],
      'On the list: planned. Everything else: impulse.'),
    q.spot('i8', 'Spot the traps.', 'Tap the spending traps.',
      [['List written before the market', false], ['Compared two stores for supplies', false], ['Bought the shirt kasi SALE', true], ['₱60 load cap for the week', false]],
      'Sale-excited, unplanned buys are the classic trap.'),
    q.sort('i9', 'Sort plan from trap.', 'Fits the plan or a trap?',
      ['Fits the plan', 'A trap'],
      [['Snacks listed at ₱50', 0], ['Buy 1 take 1 on unlisted chips', 1], ['Listed school shoes on sale', 0], ['New phone kasi 0% installment', 1]],
      'Planned items on sale fit; unlisted deals trap.'),
    q.chat('i10', 'Coach a friend mid-impulse.', "Friend: 'Ang ganda ng bagong earphones, 20% off today!'",
      [{ from: 'Bianca', text: 'Bilisan mo, 20% off lang today!!' }],
      ['Was it on your list this month?', 'Buy na! Sale eh', 'Ipa-utang mo na lang'],
      0,
      ['The list question filters the impulse.', '20% off still spends 80% unplanned.', 'Debt for wants is a trap.'],
      'One question - planned or not - beats any discount.'),
    q.bank('i11', 'Anchor the rule.', 'A sale saves money only on ___ items.',
      ['planned', 'expensive', 'cute', 'limited'], 0,
      'Planned items turn sales into real savings.'),
  ],
};

const L10 = {
  id: 'bs-l10-cutting-costs',
  title: 'Cutting Costs Without Misery',
  subtitle: 'Trim the leak, keep the life.',
  body: 'Cutting costs does not mean living miserably; it means finding money that is not buying anything you truly value. Start with the biggest variable lines from your tracker: food, fares and load usually hide the easiest pesos. Swap, do not amputate - canteen lunches three times a week can become baon twice, not zero. Share costs where fair: split ride fares with classmates going the same way. Watch the sari-sari store utang list; small credits feel free today but arrive as one big bite next week. The test for every cut: does it hurt your studies, health or key relationships? If not, it is probably a good trim.',
  cards: [
    { text: 'Trim variables first; fixed costs are contracts.', icon: 'trending-down' },
    { text: 'Swap, do not amputate: baon twice, not zero.', icon: 'swap-horizontal', example: 'Canteen 3x becomes baon 2x + canteen 1x.' },
    { text: 'Share fares and data plans when fair.', icon: 'people' },
    { text: 'Utang for wants arrives as one big bite.', icon: 'alert-circle' },
  ],
  objectives: ['Find trimmable pesos in variable expenses', 'Cut costs without hurting studies, health or relationships'],
  questions: (q) => [
    q.mc('q1', 'Locate the easy cuts.', 'Where do the easiest cuts hide?',
      ['Variable expenses', 'Fixed rent', 'Savings lines', 'Emergency funds'], 0,
      'Food, fares and load flex; rent does not.'),
    q.mc('q2', 'Pick the humane cut.', 'Best way to cut canteen spending?',
      ['Baon twice, canteen once', 'Skip lunch daily', 'Borrow for lunches', 'Nothing changes'], 0,
      'Swaps keep nutrition; amputation fails by Thursday.'),
    q.tf('q3', 'Name the utang trap.', 'Utang for wants is free money.', false,
      'Store credit accumulates into one painful payment.'),
    q.mc('q4', 'Use shared costs.', 'A classmate rides the same route daily. Smart move?',
      ['Share fares and split costs', 'Each pays full, pride!', 'Stop going to school', 'Borrow fare daily'], 0,
      'Shared fares cut the biggest variable in half.'),
    q.mc('q5', 'Protect the protected.', 'Which cut is HARMFUL?',
      ['Skipping meals to save', 'Baon instead of canteen', 'A capped load plan', 'Shared rides'], 0,
      'Health and studies are protected lines, never trims.', { diff: 2, xp: 12 }),
    q.flash('i1', 'Picture the swap.', '🍱', 'Baon beats daily canteen', 'mint',
      ['Packed lunch', 'Party tray', 'Gift box', 'Late-night snack'], 0,
      'Baon is the classic swap that saves without skipping.'),
    q.tf('i2', 'Order the trims.', 'Fixed costs like rent are the first place to trim.', false,
      'Fixed costs are contracts; variable costs flex first.'),
    q.bank('i3', 'Name the store trap.', 'Sari-sari store ___ feels free today but bites next week.',
      ['utang', 'discount', 'receipt', 'playlist'], 0,
      'Utang stacks quietly into one painful week.'),
    q.pairs('i4', 'Name the trim moves.', 'Match each move.',
      ['Baon', 'Split fare', 'Utang list', 'Load cap'],
      ['Lunch from home', 'Shared ride cost', 'Store credit to repay', 'Weekly data limit'],
      'Four moves that trim without misery.'),
    q.steps('i5', 'Order a cost cut.', 'Order the cost cut.',
      ['Check the week totals', 'Pick the biggest variable', 'Swap it, do not drop it', 'Track the new total'],
      'Measure, pick, swap, track.'),
    q.scen('i6', 'Trim ₱200 humanely.', 'You spend ₱900 weekly on food. Trim ₱200 without misery.',
      'You plan the week',
      ['Baon 2 days + canteen cap', 'Skip breakfast daily', 'Cut the fare to school'],
      0,
      ['Swaps save ₱200 and keep energy up.', 'Hunger wrecks classes - protected line.', 'Fare is how you reach school.'],
      'Protect health and access; trim cravings and convenience.'),
    q.swipe('i7', 'Rate the cuts.', 'Healthy cut or harmful cut?', 'Harmful', 'Healthy',
      [['Baon twice a week', false], ['Skipping lunch to save ₱60', true], ['Splitting fares with classmates', false], ['Quitting medicine to save', true], ['Capping load at ₱60', false]],
      'Cuts that hurt body, studies or access are not cuts.'),
    q.spot('i8', 'Spot backfiring cuts.', 'Tap the cuts that backfire.',
      [['Baon 3 days, canteen 2', false], ['Split rides with 2 classmates', false], ['Skip meals until payday', true], ['Pause medicine for budget', true]],
      'Meal-skipping and medicine-pausing always backfire.'),
    q.sort('i9', 'Sort safe from protected.', 'Safe to trim or protected?',
      ['Safe to trim', 'Protected'],
      [['Milk tea runs', 0], ['Fare to school', 1], ['Unlimited game load', 0], ['Medicine', 1]],
      'Wants trim; health and access stay protected.'),
    q.chat('i10', 'Answer the household call.', 'Nanay says: "Tipid tayo this month, anak."',
      [{ from: 'Nanay', text: 'Anak, magtitipid tayo this month ha.' }],
      ["I'll cap load and baon 2 days", "I'll skip lunch all week", "I'll stop going to school"],
      0,
      ['Two swaps, zero harm - respect.', 'Skipped meals cost grades and health.', 'School is the family investment.'],
      'Offer trims that protect health and studies.'),
    q.bank('i11', 'Finish the split idea.', 'Splitting a ride makes the fare ___ per person.',
      ['cheaper', 'bigger', 'scary', 'equal-er'], 0,
      'Shared costs shrink per person when split fairly.'),
  ],
};

const L11 = {
  id: 'bs-l11-irregular-income',
  title: 'Budgeting Irregular Money',
  subtitle: 'When income is not the same every week.',
  body: 'Allowances and sideline income do not always arrive on schedule: a good week pays ₱700, a lean week ₱300. Percent budgeting beats peso budgeting here - decide shares, not amounts: half to needs, thirty percent to wants, twenty percent to savings, applied to whatever arrives. Good weeks get smoothed into lean weeks by parking extra pesos in a waiting envelope labeled NEXT WEEK. Treat windfalls like birthday cash with the same split, maybe skewed toward savings, because windfalls feel infinite and evaporate by Monday. The rule that keeps irregular money safe: budget the money the day it arrives, even if it is small, even if it is late.',
  cards: [
    { text: 'Percent budgeting: shares stay, pesos flex.', icon: 'pie-chart', example: '₱700: ₱350 needs, ₱210 wants, ₱140 savings.' },
    { text: 'Park extra pesos in a NEXT WEEK envelope.', icon: 'wallet' },
    { text: 'Budget windfalls the day they arrive.', icon: 'gift' },
    { text: 'Lean weeks eat last; savings eats first.', icon: 'shield-checkmark' },
  ],
  objectives: ['Budget income that changes week to week using shares', 'Smooth good weeks into lean weeks deliberately'],
  questions: (q) => [
    q.mc('q1', 'Choose the irregular tool.', 'With irregular income, budget with…',
      ['Percent shares', 'Fixed peso amounts', 'Vibes', 'A calculator app only'], 0,
      'Shares scale to whatever amount actually arrives.'),
    q.mc('q2', 'Compute the share.', 'A good week pays ₱700. Your 20% savings share is…',
      ['₱140', '₱70', '₱200', '₱20'], 0,
      '0.20 x ₱700 = ₱140 - shares apply to any amount.', { diff: 2, xp: 12 }),
    q.tf('q3', 'Time the budgeting.', 'Budget the money the day it arrives.', true,
      'Unbudgeted cash evaporates; lean weeks arrive last.'),
    q.mc('q4', 'Park the surplus.', 'Where do extra pesos from a good week go?',
      ['A NEXT WEEK envelope', 'Straight to milk tea', 'Hidden forever under the bed', "A friend's wallet"], 0,
      'Smoothing means good weeks prepay lean weeks.'),
    q.mc('q5', 'Handle the windfall.', 'Birthday cash ₱1,000 arrives. Smartest first move?',
      ['Split it the same day', 'Spend it all - it is a gift', 'Lend it all to a friend', 'Hide it and forget'], 0,
      'Windfalls follow the same split, skewed to savings.'),
    q.flash('i1', 'Name the money type.', '🎂💵', 'Birthday cash, budgeted same day', 'yellow',
      ['Windfall', 'Salary', 'Debt', 'Fine'], 0,
      'A windfall is unplanned money - split it before it evaporates.'),
    q.tf('i2', 'Scope the method.', 'Percent shares only work with big salaries.', false,
      'Shares apply to ₱300 weeks and ₱1,000 windfalls alike.'),
    q.bank('i3', 'Apply the method.', 'Apply the ___ to whatever amount arrives.',
      ['split', 'mood', 'weather', 'trend'], 0,
      'One split, any amount - that is percent budgeting.'),
    q.pairs('i4', 'Name the concepts.', 'Match each concept.',
      ['Percent split', 'Smoothing', 'Windfall', 'Lean week'],
      ['Shares of any amount', 'Good weeks prepay lean ones', 'Unplanned money arriving', 'A week with little income'],
      'Four ideas that tame irregular money.'),
    q.steps('i5', 'Order arrival day.', 'Order the arrival-day routine.',
      ['Money arrives', 'Apply your percent split', 'Move savings out', 'Park extras for next week'],
      'Arrive, split, save, park.'),
    q.scen('i6', 'Cover a lean week.', 'A lean week paid ₱300; needs alone need ₱320.',
      'You decide',
      ['Take from the NEXT WEEK envelope', 'Skip needs, keep savings', 'Borrow for wants'],
      0,
      ['Smoothing exists for exactly this gap.', 'Needs stay protected before wants and savings.', 'Debt for wants deepens lean weeks.'],
      'The envelope covers the gap; needs stay whole.'),
    q.swipe('i7', 'Audit windfall moves.', 'Windfall waste or windfall move?', 'Waste', 'Move',
      [['Split ₱1,000 on arrival day', false], ['Milk tea for the barkada - all of it', true], ['Buy required school shoes', false], ['New game on launch day', true], ['Park half in NEXT WEEK', false]],
      'Split first, needs first, fun gets its share.'),
    q.spot('i8', 'Spot the mistakes.', 'Tap the irregular-income mistakes.',
      [['Split applied the day cash arrives', false], ['Percent shares, not fixed pesos', false], ['Savings only when the month ends', true], ['No plan for lean weeks', true]],
      'End-of-month saving and no lean plan both fail.'),
    q.sort('i9', 'Sort smoothing from leaking.', 'Smoothing move or leak?',
      ['Smoothing move', 'Leak'],
      [['₱200 extra parked as NEXT WEEK', 0], ['Good week spent until zero', 1], ['Envelope labeled for lean weeks', 0], ['Windfall spent before budgeting', 1]],
      'Smoothing parks surplus; leaks spend it bare.'),
    q.chat('i10', 'Slow the group down.', "Friend: 'Daming pera today! Gastusan na natin lahat!'",
      [{ from: 'Rhenz', text: 'Daming pera today! Tara, gastusan lahat!' }],
      ['Split it first, then the fun share', 'Tara! Gastusan na!', 'Hide it and never spend'],
      0,
      ['Fun gets its share AFTER the split.', 'Unbudgeted windfalls vanish by Monday.', 'Money with no job still disappears.'],
      'Windfalls get jobs the day they arrive.'),
    q.bank('i11', 'Plan the lean weeks.', 'Lean weeks are planned for during ___ weeks.',
      ['good', 'exam', 'rainy', 'past'], 0,
      'Good weeks prepay lean weeks - that is smoothing.'),
  ],
};

const L12 = {
  id: 'bs-l12-sinking-funds',
  title: 'Sinking Funds for Big Costs',
  subtitle: 'Big purchases, small monthly bites.',
  body: 'A sinking fund is savings with a name and a date: you know the big cost is coming, so you save a fixed small amount toward it every week or month. School projects, Christmas gifts, a birthday handog, annual tuition top-ups - predictable big costs stop being emergencies when a fund exists. The math is the goal amount divided by the weeks left, then rounded up to an easy weekly amount. Each fund gets its own envelope or labeled digital goal, because mixing funds is how savings get raided. When the big day arrives, the money is already there - no debt, no panic, no asking.',
  cards: [
    { text: 'Sinking fund: savings with a name and a date.', icon: 'flag', example: '₱1,200 Christmas fund: ₱100 weekly from October.' },
    { text: 'Goal ÷ weeks left = your weekly bite.', icon: 'calculator' },
    { text: 'One labeled envelope per fund - never mix.', icon: 'albums' },
    { text: 'Predictable costs stop being emergencies.', icon: 'checkmark-circle' },
  ],
  objectives: ['Create sinking funds for known big expenses', 'Compute and automate the weekly set-aside'],
  questions: (q) => [
    q.mc('q1', 'Define the fund.', 'What is a sinking fund?',
      ['Savings with a name and date', 'Debt for big buys', 'An emergency stash', 'A bank promo'], 0,
      'You know the cost and the date - you save toward it.'),
    q.mc('q2', 'Compute the bite.', '₱1,200 needed in 8 weeks. Weekly bite?',
      ['₱150', '₱100', '₱200', '₱60'], 0,
      '₱1,200 ÷ 8 = ₱150 weekly.', { diff: 2, xp: 12 }),
    q.tf('q3', 'Separate the fund types.', 'A sinking fund is for costs you cannot predict.', false,
      'Sinking funds are for KNOWN costs; emergencies are unknown.'),
    q.mc('q4', 'Spot a fundable cost.', 'Which is a sinking-fund cost?',
      ['Christmas gifts in December', 'Sudden medicine', 'A lost phone', 'A hospital day'], 0,
      'December comes every year - fund it monthly.'),
    q.mc('q5', 'Defend the label.', 'Why one envelope per fund?',
      ['Mixing funds invites raids', 'Envelopes are cute', 'Banks require it', 'To lose track easier'], 0,
      'Labeled money defends itself; mixed money disappears.'),
    q.flash('i1', 'Name the fund.', '🎄🐷', '₱100 weekly from October', 'mint',
      ['Sinking fund', 'Emergency fund', 'Utang', 'Windfall'], 0,
      'A named fund with a date turns big costs into small bites.'),
    q.tf('i2', 'Use the rounding rule.', 'Rounding your weekly bite up finishes the fund early.', true,
      'Round up for a small buffer; early beats late.'),
    q.bank('i3', 'Recall the formula.', 'Goal amount ÷ weeks left = your weekly ___.',
      ['bite', 'fever', 'salary', 'grade'], 0,
      'Goal divided by weeks is the weekly bite.'),
    q.pairs('i4', 'Match funds to paces.', 'Match each fund to its pace.',
      ['Christmas fund', 'Project fund', 'Birthday handog', 'Emergency fund'],
      ['₱100 weekly from October', '₱150 weekly for 8 weeks', '₱50 weekly all year', 'Open-ended, for surprises'],
      'Named costs get named paces; surprises stay open-ended.'),
    q.steps('i5', 'Order the fund setup.', 'Order the fund setup.',
      ['Name the cost and date', 'Divide by the weeks left', 'Round the weekly bite up', 'Label its own envelope'],
      'Name, divide, round, label.'),
    q.scen('i6', 'Fix the math.', 'December is 12 weeks away; gifts need ₱1,000; you can save ₱70 weekly (need ₱84).',
      'You set the fund',
      ['Trim the gift list to ₱840', 'Skip saving, panic in December', 'Utang the missing ₱160 later'],
      0,
      ['Adjust the target to match the pace.', 'December arrives whether you save or not.', 'Debt makes gifts cost more than price.'],
      'When math fails, adjust target or date - honestly.'),
    q.swipe('i7', 'Sort the two funds.', 'Emergency or sinking fund?', 'Emergency', 'Sinking',
      [['Annual tuition top-up', false], ['Sudden dengue test', true], ['December gift list', false], ['Typhoon damage repair', true], ['School project due in 6 weeks', false]],
      'Known dates get sinking funds; surprises get the emergency fund.'),
    q.spot('i8', 'Audit the fund plan.', 'Tap the sinking-fund mistakes.',
      [['Named: Christmas 2025', false], ['₱84 weekly, auto-move Monday', false], ['All funds in one unlabeled jar', true], ['Weekly bite rounded down to feel easier', true]],
      'Unlabeled jars and rounded-down bites raid funds.'),
    q.sort('i9', 'Route the big costs.', 'Fund it monthly or emergency it?',
      ['Sinking fund', 'Emergency fund'],
      [['Noche Buena food', 0], ['Urgent tooth extraction', 1], ['Annual tuition top-up', 0], ['Overnight hospital visit', 1]],
      'Scheduled costs get funds; surprises get the envelope.'),
    q.chat('i10', 'Start the fund early.', "Friend: 'Malayo pa ang Pasko - start December na lang!'",
      [{ from: 'Kyla', text: 'Malayo pa Pasko! December na lang tayo mag-save.' }],
      ['₱84 weekly now beats ₱500 panic later', 'Tama, later na lang', 'Utang na lang sa December'],
      0,
      ['Twelve small bites fit any allowance.', 'December is always closer than it looks.', 'Debt-funded gifts cost double.'],
      'Sinking funds work because they start early.'),
    q.bank('i11', 'Keep funds separate.', 'Each sinking fund lives in its own ___ envelope.',
      ['labeled', 'colorful', 'tiny', 'recycled'], 0,
      'Labels keep funds from raiding each other.'),
  ],
};

const L13 = {
  id: 'bs-l13-money-together',
  title: 'Money With Family and Friends',
  subtitle: 'Splitting, contributing and lending without drama.',
  body: 'Money with family and friends is where budgets get tested. Splitting group costs works best in writing: before the trip or the party, agree the total, divide per head and collect before the event, not after. Contributing at home is a budget line, not a guilt payment - a small, fixed weekly handog, like ₱100 from a ₱2,000 allowance, teaches your family you can be relied on. Lending is where boundaries matter most: lend only what you can treat as gone, and skip lending for wants entirely. Say the kind no: "Hindi kaya ng budget ko this week, pero samahan kitang mag-ipon." Written plans and kind honesty keep both money and friendships intact.',
  cards: [
    { text: 'Split group costs in writing; collect before the event.', icon: 'people' },
    { text: 'A small fixed weekly handog builds family trust.', icon: 'home', example: '₱100 weekly from a ₱2,000 allowance.' },
    { text: 'Lend only what you can treat as gone.', icon: 'hand-left' },
    { text: 'A kind no protects money and friendship.', icon: 'heart' },
  ],
  objectives: ['Handle group splits and family contributions fairly', 'Set kind boundaries when lending money'],
  questions: (q) => [
    q.mc('q1', 'Time the collection.', 'When should group costs be collected?',
      ['Before the event', 'After the event', 'Never - vibes', 'During the party'], 0,
      'Collecting first prevents the ghosting afterward.'),
    q.mc('q2', 'Size the handog.', 'A fair weekly handog from a ₱2,000 allowance is…',
      ['A fixed small line, like ₱100', 'Whatever is left', 'The whole allowance', 'Nothing, ever'], 0,
      'Fixed small lines are sustainable and trusted.'),
    q.tf('q3', 'Set the lending rule.', 'Lend only what you can treat as gone.', true,
      'If repayment would hurt you, do not lend it.'),
    q.mc('q4', 'Refuse a want-loan.', 'Friend wants ₱500 for new sneakers. Best reply?',
      ['Kind no + offer saving together', 'Lend the ₱500', 'Shame them for wanting', 'Lend ₱1,000 to be safe'], 0,
      'Wants are not lending emergencies; support the habit instead.', { diff: 2, xp: 12 }),
    q.mc('q5', 'Protect the friendship.', 'What protects a friendship when money is involved?',
      ['Written agreements and kind honesty', 'Avoiding the topic forever', 'Lending always', 'Secret records'], 0,
      'Clarity plus kindness keeps both intact.'),
    q.flash('i1', 'Picture the split.', '👥🧾', 'Total ÷ heads, collected early', 'sky',
      ['Group split', 'Family handog', 'Loan', 'Tax'], 0,
      'Written splits stop the bayaran chase after the event.'),
    q.tf('i2', 'Define the handog.', 'A handog is a guilt payment with no fixed amount.', false,
      'A handog is planned, fixed and sustainable.'),
    q.bank('i3', 'Divide fairly.', 'Agree the total and divide per ___ before the event.',
      ['head', 'mood', 'vibe', 'heart'], 0,
      'Per head, in writing, collected early.'),
    q.pairs('i4', 'Name the social money moves.', 'Match each move.',
      ['Group split', 'Handog', 'Lending rule', 'Kind no'],
      ['Total ÷ heads, in writing', 'Fixed weekly family line', 'Only what you can lose', 'No + another way to help'],
      'Four moves that keep money from hurting friendships.'),
    q.steps('i5', 'Order the clean split.', 'Order the clean group split.',
      ['Agree the total cost', 'Divide per head in writing', 'Collect before the event', 'Keep the receipt for extras'],
      'Agree, divide, collect, record.'),
    q.scen('i6', 'Collect before booking.', 'Barkada outing: total ₱2,400, 6 heads. Two say "bayad na kami next week".',
      'You organize',
      ['Collect ₱400 each before booking', 'Book first, chase later', 'Shoulder everything silently'],
      0,
      ['Paid-up barkadas are happy barkadas.', 'Chasing ₱800 after ruins the trip.', 'Silent resentment builds with every peso.'],
      'Collection first is the friendship-saving move.'),
    q.swipe('i7', 'Practice the lending rule.', 'Skip lending or lending ok?', 'Skip lending', 'Lending ok',
      [['₱200 for urgent medicine', false], ['₱500 for new sneakers', true], ['₱100 for fare home', false], ['₱300 for concert tickets', true], ['₱150 for a school project due tomorrow', false]],
      'Needs may be helped; wants are not lending emergencies.'),
    q.spot('i8', 'Spot the social traps.', 'Tap the friendship-money mistakes.',
      [['Split written in the group chat', false], ['Collected before the event', false], ['Lent grocery money for a gimik', true], ['No record of who paid what', true]],
      'Want-loans and missing records strain friendships.'),
    q.sort('i9', 'Rate the habits.', 'Sustainable or risky?',
      ['Sustainable', 'Risky'],
      [['Fixed ₱100 weekly handog', 0], ['Lending your whole allowance', 1], ['Kind no with an offer to help save', 0], ['Lending for wants', 1]],
      'Fixed lines and kind nos sustain; want-loans risk.'),
    q.chat('i10', 'Send the kind no.', 'Friend messages: "Pautang ₱300, bibili lang ako ng bagong lanyard!"',
      [{ from: 'Miko', text: 'Pautang ₱300, lanyard lang bes!' }],
      ['"Hindi kaya ng budget ko this week. Samahan kitang mag-ipon."', '"Sige... pero walang bayad ha... joke, bayad ha."', '"Ang mahal mo naman, lanyard lang!"'],
      0,
      ['Kind no + alternative: the classic boundary.', 'Joke-utang confuses the boundary.', 'Shaming hurts more than the no.'],
      'The kind no keeps the friend and the budget.'),
    q.bank('i11', 'Anchor the handog.', 'A handog is a ___ weekly line, not leftovers.',
      ['fixed', 'giant', 'secret', 'moody'], 0,
      'Fixed lines build trust; leftovers build nothing.'),
  ],
};

const L14 = {
  id: 'bs-l14-one-page-money-plan',
  title: 'Your One-Page Money Plan',
  subtitle: 'Budget, tracking, funds - on one page.',
  body: 'Everything in this course fits on one page. Your money plan has five lines: your income, written as your usual range even when it moves; your percent split; your tracking habit, a daily three-line log; your funds, the sinking funds with dates plus the emergency envelope; and your review moment, ten minutes every first Sunday. Plans work because they are short enough to reread and specific enough to check: amounts, names, dates. Post it where money decisions happen - a note on your phone, a page above your desk. Update it when life changes, and let the review, not memory, decide what adjusts. One page, read weekly, beats a perfect plan nobody opens.',
  cards: [
    { text: 'Five lines: income, split, tracking, funds, review.', icon: 'list' },
    { text: 'Specific enough to check: amounts, names, dates.', icon: 'clipboard', example: 'Load ₱60 cap; fare ₱120; savings 20%.' },
    { text: 'Post it where money decisions happen.', icon: 'location' },
    { text: 'Ten-minute review every first Sunday.', icon: 'calendar' },
  ],
  objectives: ['Assemble all course tools into a one-page plan', 'Keep the plan alive with a weekly review moment'],
  questions: (q) => [
    q.mc('q1', 'Recall the plan size.', 'How many lines fit a one-page money plan?',
      ['Five short lines', 'Fifty spreadsheet rows', 'None - memory works', 'A whole notebook'], 0,
      'Income, split, tracking, funds, review - one page.'),
    q.mc('q2', 'Place the plan.', 'Where should the plan live?',
      ['Where money decisions happen', 'In a drawer forever', 'Only in your head', "In a friend's phone"], 0,
      'Visible plans get used; hidden plans get forgotten.'),
    q.tf('q3', 'Make it checkable.', 'A plan with amounts, names and dates can be checked.', true,
      'Specific lines make the review a comparison, not a debate.'),
    q.mc('q4', 'Update without drama.', 'Life changes: allowance grew by ₱200. What updates?',
      ['The split lines, at review time', 'Nothing - plans are permanent', 'Throw the plan away', 'Only your mood'], 0,
      'Plans flex at the review, not by memory.'),
    q.mc('q5', 'Schedule the review.', 'When is the review moment?',
      ['Ten minutes, first Sunday', 'Every midnight, one hour', 'Yearly, at New Year', 'Never - it is done'], 0,
      'Short, scheduled reviews keep plans alive.'),
    q.flash('i1', 'Picture the plan.', '📋✅', 'One page, read weekly', 'lavender',
      ['Money plan', 'Wish list', 'Report card', 'Menu'], 0,
      'A money plan compresses the course into five checkable lines.'),
    q.tf('i2', 'Trust the review.', 'The review, not memory, decides what adjusts.', true,
      'Comparisons against tracked numbers beat feelings.'),
    q.bank('i3', 'Write income honestly.', 'Your plan lists your usual income as a ___.',
      ['range', 'rumor', 'wish', 'grade'], 0,
      'Ranges stay true when weeks vary.'),
    q.pairs('i4', 'Assemble the five lines.', 'Match each line to its content.',
      ['Income line', 'Split line', 'Funds line', 'Review line'],
      ['Usual range, written down', 'Percent shares per arrival', 'Named funds with dates', 'First Sunday, ten minutes'],
      'Five lines that carry the whole plan.'),
    q.steps('i5', 'Order the plan build.', 'Order building the plan.',
      ['Write income as a range', 'Set the percent split', 'List habits and funds', 'Schedule the review moment'],
      'Income, split, habits and funds, review.'),
    q.scen('i6', 'Fold in good news.', 'Your ₱2,000 allowance became ₱2,600 with a new tutorial gig.',
      'You update the plan',
      ['At Sunday review: update split lines', 'Spend the extra invisibly', 'Redo the whole plan from zero'],
      0,
      ['Small updates keep the plan honest.', 'Invisible money is how plans die.', 'Whole rewrites abandon working habits.'],
      'Update lines at the review; keep the habits.'),
    q.swipe('i7', 'Test plan lines.', 'Wish or plan line?', 'Wish', 'Plan line',
      [['"Save more soon"', false], ['"20% to savings every arrival"', true], ['"Stop buying milk tea... maybe"', false], ['"Load capped at ₱60 weekly"', true], ['"Review every first Sunday"', true]],
      'Numbers, names and dates make lines checkable.'),
    q.spot('i8', 'Audit the plan.', 'Tap what kills a money plan.',
      [['Five checkable lines', false], ['Posted above the desk', false], ['Amounts left blank on purpose', true], ['Review unscheduled', true]],
      'Blank amounts and no review moment kill plans.'),
    q.sort('i9', 'Filter the content.', 'In the plan or out of it?',
      ['In the plan', 'Out of it'],
      [['Emergency envelope target', 0], ['A celebrity net worth', 1], ['Load cap ₱60', 0], ["A classmate's allowance", 1]],
      'Plans hold your lines, not other people\u2019s lives.'),
    q.chat('i10', 'Praise the shorter plan.', "Friend: 'Plan done! Isang buong notebook! Kailan ko babasahin?'",
      [{ from: 'Josh', text: 'Tapos na plan ko - isang buong notebook!' }],
      ['One page beats a notebook - reread it Sundays', 'Congrats! 100 pages is better', 'Read it next year'],
      0,
      ['Short plans get reread; long ones get shelved.', 'Length is not discipline.', 'Yearly reading is barely reading.'],
      'The best plan is the one you actually reread.'),
    q.bank('i11', 'Place it well.', 'Post the plan where money ___ happen.',
      ['decisions', 'dreams', 'parties', 'movies'], 0,
      'Decisions happen at checkout - the plan belongs there.'),
  ],
};

// ------------------------------------------------------------- guards ------
let guardFails = [];
const NEW_MODULES = [
  {
    id: 'm3',
    title: 'Spending Smarter',
    description: 'Daily spending skills: lists, price checks, humane cost cuts and budgets for irregular income.',
    accent: 'blue',
    lessons: ['bs-l09-smart-spending-habits', 'bs-l10-cutting-costs', 'bs-l11-irregular-income'],
    objectives: [
      'Spend on purpose with lists, price checks and the 24-hour rule',
      'Trim variable costs without hurting health or studies',
      'Budget income that changes from week to week',
    ],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: TOPIC, count: 10 }] },
  },
  {
    id: 'm4',
    title: 'Big Moments, Shared Money',
    description: 'Sinking funds for known big costs, social money done fairly, and a one-page plan that holds it all.',
    accent: 'lavender',
    lessons: ['bs-l12-sinking-funds', 'bs-l13-money-together', 'bs-l14-one-page-money-plan'],
    objectives: [
      'Turn predictable big costs into sinking funds',
      'Handle group splits, handog and lending with clear boundaries',
      'Run a one-page money plan with a weekly review',
    ],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: TOPIC, count: 10 }] },
  },
];

const APPEND_INTERACTIVE = new Set([
  'scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare', 'mini_challenge',
  'match_pairs', 'sort_buckets', 'true_false', 'word_bank',
  'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard',
]);
const CHOICE = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);
const allIds = new Set(course.lessons.flatMap((l) => l.questions.map((x) => x.id)));

function checkQuestion(lesson, q, position, isNewLesson) {
  const scope = `${lesson.id}/${q.id}`;
  if (q.courseId !== COURSE) guardFails.push(`${scope}: courseId`);
  if (q.lessonId !== lesson.id) guardFails.push(`${scope}: lessonId`);
  if (q.moduleId !== lesson.moduleId) guardFails.push(`${scope}: moduleId`);
  if (allIds.has(q.id)) guardFails.push(`${scope}: duplicate id`);
  allIds.add(q.id);
  if (!q.prompt || !q.explanation || !q.learningObjective) guardFails.push(`${scope}: empty field`);
  const isPilot = PILOT.has(lesson.id);
  if (isPilot) {
    if (q.xp < 5 || q.xp > 15) guardFails.push(`${scope}: xp ${q.xp} out of 5-15`);
    const pw = wc(q.prompt);
    if (q.type === 'multiple_choice' || q.type === 'true_false') {
      if (pw > 12) guardFails.push(`${scope}: pilot MC/TF prompt ${pw}w`);
    } else if (q.type === 'scenario_choice' || q.type === 'chat_reply') {
      if (pw > 25) guardFails.push(`${scope}: pilot scenario/chat prompt ${pw}w`);
    }
    if (q.type === 'multiple_choice') for (const a of q.answers) if (wc(a.text) > 10) guardFails.push(`${scope}: pilot option ${wc(a.text)}w`);
    if (wc(q.explanation) > 25) guardFails.push(`${scope}: pilot explanation ${wc(q.explanation)}w`);
  } else {
    if (q.xp < 10 || q.xp > 20) guardFails.push(`${scope}: xp ${q.xp} out of 10-20`);
  }
  if (!isNewLesson && !isPilot) {
    const expected = `${lesson.id}-i${position - 4}`;
    if (q.id !== expected) guardFails.push(`${scope}: id should be ${expected}`);
    if (!APPEND_INTERACTIVE.has(q.type)) guardFails.push(`${scope}: type ${q.type} not interactive-append`);
  }
  if (q.type === 'picture_flashcard') {
    if (!q.emoji || !q.scene || !Array.isArray(q.answers) || q.answers.length < 3 || !q.correctAnswerId) guardFails.push(`${scope}: flashcard shape`);
    if (q.caption && wc(q.caption) > 8) guardFails.push(`${scope}: caption >8w`);
  }
  if (q.type === 'match_pairs' && q.left.length < 3) guardFails.push(`${scope}: pairs < 3`);
}

function auditLesson(lesson) {
  const qs = lesson.questions;
  if (qs.length < 15 || qs.length > 20) guardFails.push(`${lesson.id}: ${qs.length} questions (need 15-20)`);
  let run = 0;
  for (const x of qs) {
    run = CHOICE.has(x.type) ? run + 1 : 0;
    if (run > 2) guardFails.push(`${lesson.id}: >2 choice in a row at ${x.id}`);
  }
  const interactive = qs.filter((x) => APPEND_INTERACTIVE.has(x.type)).length;
  if (interactive / qs.length < 0.4) guardFails.push(`${lesson.id}: interactive share < 40%`);
  if (PILOT.has(lesson.id)) {
    for (let i = 1; i < qs.length; i += 1) if (qs[i].type === qs[i - 1].type) guardFails.push(`${lesson.id}: same type twice in a row (${qs[i].type})`);
    if (!qs.some((x) => ['chat_reply', 'swipe_cards', 'spot_the_issue'].includes(x.type))) guardFails.push(`${lesson.id}: pilot missing tap-first types`);
  } else {
    for (let i = 5; i < qs.length; i += 1) {
      if (!APPEND_INTERACTIVE.has(qs[i].type)) guardFails.push(`${lesson.id}: position ${i} type ${qs[i].type} illegal`);
    }
    if (qs.length > 5) {
      const mc = qs.filter((x) => x.type === 'multiple_choice').length;
      const baseMc = qs.slice(0, 5).filter((x) => x.type === 'multiple_choice').length;
      void mc; void baseMc;
    }
  }
}

// apply appends
for (const [lessonId, builder] of Object.entries(APPENDS)) {
  const lesson = course.lessons.find((l) => l.id === lessonId);
  if (!lesson) throw new Error(`unknown lesson ${lessonId}`);
  const q = mk(lesson);
  const isPilot = PILOT.has(lessonId);
  const startIdx = lesson.questions.length;
  let localNum = startIdx - 4; // positional iN numbering for non-pilot
  const existingLocals = new Set(lesson.questions.map((x) => x.id.slice(lessonId.length + 1)));
  let pilotN = startIdx + 1;
  const built = builder(q).map((question) => {
    if (isPilot) {
      let local;
      do { local = `q${pilotN}`; pilotN += 1; } while (existingLocals.has(local));
      return { ...question, id: `${lessonId}-${local}` };
    }
    const local = `i${localNum}`;
    localNum += 1;
    return { ...question, id: `${lessonId}-${local}` };
  });
  built.forEach((question, k) => checkQuestion(lesson, question, startIdx + k, false));
  lesson.questions.push(...built);
}

// build new modules + lessons
for (const mod of NEW_MODULES) {
  const defs = { 'bs-l09-smart-spending-habits': L09, 'bs-l10-cutting-costs': L10, 'bs-l11-irregular-income': L11, 'bs-l12-sinking-funds': L12, 'bs-l13-money-together': L13, 'bs-l14-one-page-money-plan': L14 };
  for (const lessonId of mod.lessons) {
    const def = defs[lessonId];
    const lesson = { id: def.id, moduleId: mod.id, title: def.title, subtitle: def.subtitle, intro: { body: def.body, cards: def.cards }, objectives: def.objectives, questions: [] };
    const q = mk(lesson);
    const qs = def.questions(q);
    if (qs.length !== 16) guardFails.push(`${def.id}: new lesson has ${qs.length} questions (need 16)`);
    qs.forEach((question, k) => {
      const local = k < 5 ? `q${k + 1}` : `i${k - 4}`;
      const fixed = `${def.id}-${local}`;
      let json = JSON.stringify(question);
      json = json.split(`"${question.id}`).join(`"${fixed}`);
      const out = JSON.parse(json);
      out.id = fixed;
      if (out.type === 'allocate_budget') {
        out.categories = out.categories.map((c, ci) => ({ ...c, id: `${fixed}-cat${ci + 1}` }));
        const t = {};
        out.categories.forEach((c, ci) => { t[`${fixed}-cat${ci + 1}`] = Object.values(out.target ?? {})[ci] ?? Object.values(question.target ?? {})[ci]; });
        out.target = t;
      }
      checkQuestion(lesson, out, k, true);
      lesson.questions.push(out);
    });
    auditLesson(lesson);
    // lesson-level word guards
    const bodyWords = wc(lesson.intro.body);
    if (bodyWords < 55 || bodyWords > 140) guardFails.push(`${def.id}: intro body ${bodyWords}w (target 55-140)`);
    if (lesson.intro.cards.length < 3 || lesson.intro.cards.length > 4) guardFails.push(`${def.id}: card count`);
    lesson.intro.cards.forEach((card, ci) => {
      if (wc(card.text) > 28) guardFails.push(`${def.id}: card ${ci + 1} text ${wc(card.text)}w`);
      if (card.example && wc(card.example) > 14) guardFails.push(`${def.id}: card ${ci + 1} example ${wc(card.example)}w`);
    });
    course.lessons.push(lesson);
  }
  course.modules.push(mod);
}

// course-level audits
for (const lesson of course.lessons) auditLesson(lesson);
// exam-legal pools per module
for (const mod of course.modules) {
  const bank = mod.lessons.flatMap((lid) => course.lessons.find((l) => l.id === lid)?.questions ?? []);
  const legal = bank.filter((q) => !APPEND_INTERACTIVE.has(q.type) && CHOICE.has(q.type));
  if ((mod.exam?.blueprint?.[0]?.count ?? 0) > legal.length) guardFails.push(`${mod.id}: exam wants ${mod.exam.blueprint[0].count} but only ${legal.length} choice questions`);
}

if (guardFails.length) {
  console.error('GUARD FAILURES:');
  for (const f of guardFails) console.error(' -', f);
  process.exit(1);
}

writeFileSync(path, JSON.stringify(course, null, 2) + '\n', 'utf8');
console.log(`budgeting-saving patched: ${course.lessons.length} lessons, ${allIds.size} questions, modules: ${course.modules.map((m) => m.id).join(',')}`);
