#!/usr/bin/env node
/**
 * personal-finance-foundations expansion patch (Task 1b-F).
 *
 * - Appends 8 interactive questions (i3..i10) to each of the 10 existing
 *   lessons (existing questions are never touched or reordered).
 * - Adds modules m3 + m4 with 8 new lessons (15-16 questions each).
 *
 * Run from /home/z/Kodumi:  node task-content/personal-finance-foundations.patch.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, 'data', 'courses', 'personal-finance-foundations.json');
const course = JSON.parse(readFileSync(file, 'utf8'));

const COURSE = 'personal-finance-foundations';
const TOPIC = 't-personal-finance';

// ---------------------------------------------------------------------------
// Question definition builders (ids assigned at materialize time)
// ---------------------------------------------------------------------------
const mc = (lo, d, p, e, a, c) => ({ t: 'multiple_choice', lo, d, p, e, xp: 12, a, c });
const tf = (lo, d, p, e, correct) => ({ t: 'true_false', lo, d, p, e, xp: 10, correct });
const sc = (lo, d, p, e, scenario, a, c, cons, role) =>
  ({ t: 'scenario_choice', lo, d, p, e, xp: 15, scenario, a, c, cons, role });
const mp = (lo, d, p, e, pairs) => ({ t: 'match_pairs', lo, d, p, e, xp: 12, pairs });
const wb = (lo, d, p, e, sentence, bank, ci) => ({ t: 'word_bank', lo, d, p, e, xp: 10, sentence, bank, ci });
const pc = (lo, d, emoji, caption, scene, e, a, c) =>
  ({ t: 'picture_flashcard', lo, d, p: 'Which term matches the picture?', e, xp: 10, emoji, caption, scene, a, c });
const os = (lo, d, p, e, steps) => ({ t: 'order_steps', lo, d, p, e, xp: 12, steps });
const sb = (lo, d, p, e, buckets, items) => ({ t: 'sort_buckets', lo, d, p, e, xp: 12, buckets, items });
const cr = (lo, d, p, from, options, ci, cons) =>
  ({ t: 'chat_reply', lo, d, p, e: cons[ci], xp: 12, messages: [[from, p]], options, ci, cons });
const sw = (lo, d, p, e, leftLabel, rightLabel, cards) =>
  ({ t: 'swipe_cards', lo, d, p, e, xp: 12, leftLabel, rightLabel, cards });
const si = (lo, d, p, e, chunks) => ({ t: 'spot_the_issue', lo, d, p, e, xp: 12, chunks });
const vc = (lo, d, p, e, options, ci) => ({ t: 'visual_compare', lo, d, p, e, xp: 12, options, ci });
const ab = (lo, d, p, e, total, tolerance, cats, targets) =>
  ({ t: 'allocate_budget', lo, d, p, e, xp: 15, total, tolerance, cats, targets });
const xm = (lo, d, p, e, starter, checks, sample) =>
  ({ t: 'mini_challenge', lo, d, p, e, xp: 15, starter, checks, sample });

const DARK = '1f1a2e';
const LIGHT = 'f2dcb3';

function materialize(def, qid, moduleId, lessonId) {
  const base = {
    id: qid,
    courseId: COURSE,
    moduleId,
    lessonId,
    topicId: TOPIC,
    learningObjective: def.lo,
    type: def.t,
    difficulty: def.d,
    prompt: def.p,
    explanation: def.e,
    xp: def.xp,
  };
  const A = (arr) => arr.map((text, k) => ({ id: `${qid}-a${k}`, text }));
  switch (def.t) {
    case 'multiple_choice':
      base.answers = A(def.a);
      base.correctAnswerId = `${qid}-a${def.c}`;
      break;
    case 'true_false':
      base.correctAnswer = def.correct;
      break;
    case 'scenario_choice': {
      if (def.role) base.role = def.role;
      base.scenario = def.scenario;
      base.answers = A(def.a);
      base.correctAnswerId = `${qid}-a${def.c}`;
      base.consequences = {};
      def.a.forEach((_, k) => { base.consequences[`${qid}-a${k}`] = def.cons[k]; });
      break;
    }
    case 'match_pairs':
      base.left = def.pairs.map(([term], k) => ({ id: `${qid}-l${k}`, text: term }));
      base.right = def.pairs.map(([, defn], k) => ({ id: `${qid}-r${k}`, text: defn }));
      base.correctPairs = def.pairs.map((_, k) => ({ leftId: `${qid}-l${k}`, rightId: `${qid}-r${k}` }));
      break;
    case 'word_bank':
      base.sentence = def.sentence;
      base.bank = def.bank.map((text, k) => ({ id: `${qid}-w${k}`, text }));
      base.correctWordIds = [`${qid}-w${def.ci}`];
      break;
    case 'picture_flashcard':
      base.emoji = def.emoji;
      if (def.caption) base.caption = def.caption;
      base.scene = def.scene;
      base.answers = A(def.a);
      base.correctAnswerId = `${qid}-a${def.c}`;
      break;
    case 'order_steps':
      base.steps = def.steps.map((text, k) => ({ id: `${qid}-s${k}`, text }));
      base.correctOrder = base.steps.map((s) => s.id);
      break;
    case 'sort_buckets':
      base.buckets = def.buckets.map((label, k) => ({ id: `${qid}-b${k}`, label }));
      base.items = def.items.map(([text, bi], k) => ({ id: `${qid}-it${k}`, text, bucketId: `${qid}-b${bi}` }));
      break;
    case 'chat_reply':
      base.messages = def.messages.map(([from, text]) => ({ from, text }));
      base.options = def.options.map((text, k) => ({ id: `${qid}-o${k + 1}`, text }));
      base.correctAnswerId = `${qid}-o${def.ci + 1}`;
      base.consequences = {};
      def.options.forEach((_, k) => { base.consequences[`${qid}-o${k + 1}`] = def.cons[k]; });
      break;
    case 'swipe_cards':
      base.leftLabel = def.leftLabel;
      base.rightLabel = def.rightLabel;
      base.cards = def.cards.map(([text, correct], k) => ({ id: `${qid}-c${k + 1}`, text, correct }));
      break;
    case 'spot_the_issue':
      base.chunks = def.chunks.map(([text, isIssue], k) => ({ id: `${qid}-ch${k + 1}`, text, isIssue }));
      break;
    case 'visual_compare':
      base.options = def.options.map((o, k) => ({ id: `${qid}-o${k}`, label: o.label, spec: o.spec }));
      base.correctAnswerId = `${qid}-o${def.ci}`;
      break;
    case 'allocate_budget':
      base.currencyLabel = '₱';
      base.total = def.total;
      base.tolerance = def.tolerance;
      base.categories = def.cats.map(([label, min, max], k) => ({ id: `${qid}-c${k}`, label, min, max }));
      base.target = {};
      def.targets.forEach(([lo, hi], k) => { base.target[`${qid}-c${k}`] = [lo, hi]; });
      break;
    case 'mini_challenge':
      base.starter = def.starter;
      base.checks = def.checks.map(([label, pattern], k) => ({ id: `${qid}-k${k + 1}`, label, pattern, regex: true }));
      base.sampleSolution = def.sample;
      break;
    default:
      throw new Error(`unknown def type ${def.t}`);
  }
  return base;
}

// ---------------------------------------------------------------------------
// 1. Append 8 interactive questions to each existing lesson (ids i3..i10).
// ---------------------------------------------------------------------------
const APPENDS = {
  'pf-l01-what-is-personal-finance': [
    pc('Recognize personal finance in a picture.', 1, '💰', 'Earning, saving, spending on purpose', 'mint',
      'The peso sign pictures the daily cycle personal finance manages: earning, saving, and spending on purpose.', ['Personal finance', 'Astrology', 'Weightlifting', 'Botany'], 0),
    tf('Refute the big-salary-only myth.', 1, 'Personal finance skills only matter once you have a big salary.', 'Allowances and small incomes need plans most — every peso has a job no matter the amount.', false),
    os('Sequence the basic money cycle.', 2, 'Arrange the money cycle in order.', 'Money arrives, gets tracked, a share is saved first, and the rest is spent on purpose.',
      ['Earn or receive money', 'Track where it actually goes', 'Save a share first', 'Spend the rest on purpose']),
    cr('Answer the "not for us" objection.', 2,
      'Money talk is for accountants, hindi para sa atin.',
      'Tita Nadz',
      ['Every peso decision is personal finance — basics belong to everyone', 'You are right, Tita', 'Then I will just borrow when short'], 0,
      ['Deciding between fare and snacks IS personal finance — the basics belong to everyone.', 'Agreeing leaves every peso decision to chance.', 'Borrowing by Thursday is what happens without basics.']),
    sw('Separate money leaks from money habits.', 1, 'Money leak or money habit?', 'Habits are planned and repeatable; leaks happen by default and cost more than they look.',
      'Money leak', 'Money habit',
      [['Tracking weekly expenses', true], ['Borrowing for load every Friday', false], ['Saving ₱20 per allowance', true], ['Guessing where money went', false], ['Planning before payday', true]]),
    sc('Apply personal finance to a first allowance.', 2, 'Which response is personal finance in action?',
      'Listing expenses and giving pesos jobs before spending is exactly what personal finance means at any income.',
      'Carlo receives his first weekly allowance of ₱600. He could list his usual expenses, spend freely and borrow later, or save every peso and skip meals.',
      ['Listing expenses and giving pesos jobs before spending', 'Spending freely and borrowing by Thursday', 'Saving everything and skipping meals', 'Waiting for a bigger allowance first'], 0,
      ['A planned peso does its job; a free peso disappears.', 'Borrowing by Thursday is the unplanned default.', 'Extreme saving that skips meals is not a plan either.', 'Waiting changes nothing; the amount is manageable now.']),
    wb('Recall the definition keyword.', 1, 'Complete the definition.', 'Personal finance is deliberate management: on purpose, not by accident.',
      'Personal finance is managing your own ___ on purpose.', ['money', 'gossip', 'laundry', 'horoscope'], 0),
    si('Find the leak in a money week.', 2, 'Aina’s money week: tap the leak.',
      'Notes, savings-first, and fare comparisons are all planned behavior; mood-tagged milk tea runs are the leak.',
      [['Writes down every expense', false], ['Saves ₱50 before spending', false], ['Joins every tagged milk-tea run without checking her plan', true], ['Compares jeepney fare with walking short routes', false]]),
  ],
  'pf-l02-setting-financial-goals': [
    wb('Recall the two parts every goal needs.', 1, 'Complete the goal rule.', 'An amount and a deadline turn a wish into something weekly savings can hit.',
      'A clear goal names the amount and the ___ line.', ['time', 'hype', 'gossip', 'snack'], 0),
    pc('Match the target picture to a clear goal.', 1, '🎯', 'A goal with a date and amount', 'yellow',
      'The target is a goal you can aim at: an amount, a date, and a weekly line to get there.', ['Clear goal', 'Vague wish', 'Zodiac sign', 'Lottery dream'], 0),
    sb('Separate wishes from goals.', 1, 'Vague wish or clear goal?', 'Wishes have no numbers; goals carry an amount and a date you can plan toward.',
      ['Vague wish', 'Clear goal'],
      [['"I want to be rich someday"', 0], ['"₱900 shoes by December"', 1], ['"Save some money soon"', 0], ['"₱100 weekly for nine weeks"', 1]]),
    os('Sequence writing a goal.', 2, 'Arrange the goal-writing steps.', 'Name it, price it, date it, then divide it into weekly amounts.',
      ['Name what you are saving for', 'Write the exact amount', 'Set the deadline date', 'Divide it into weekly amounts']),
    tf('Test an incomplete goal.', 1, '"Save more" is already a complete goal.', 'Without an amount and a date, "save more" cannot be measured, planned, or finished.', false),
    cr('Upgrade a wish into a goal.', 2,
      'My goal is travel somewhere someday!',
      'Besh Liza',
      ['Add an amount and a date — ₱3,000 by next summer', 'Same here, someday na lang', 'Goals are fake, just spend'], 0,
      ['₱3,000 by next summer can be divided into weekly lines; "someday" cannot.', 'Leaving it as someday keeps it a wish forever.', 'Dropping goals keeps spending unplanned.']),
    sc('Convert a goal into a monthly line.', 2, 'What is the monthly saving line?',
      '₱12,000 across five months needs about ₱2,400 monthly — a line the plan can actually carry.',
      'Mia wants a ₱12,000 phone by June, five months away.',
      ['₱2,400 monthly', '₱200 monthly', 'Nothing — wait for a bonus', 'Whatever is left each month'], 0,
      ['Dividing the price by the months gives a checkable line.', '₱200 monthly reaches only ₱1,000 by June.', 'Bonus-waiting is not a funding plan.', 'Leftovers rarely reach ₱12,000 on time.']),
    sw('Sort wish lines from goal lines.', 1, 'Wish or goal?', 'Goal lines carry numbers and dates; wishes carry vibes.',
      'Wish', 'Goal',
      [['"Sana mayaman ako"', true], ['"₱600 laptop fund by March"', false], ['"Ipon kapag may natira"', true], ['"₱50 every Friday for ten weeks"', false], ['"New phone soon-ish"', true]]),
  ],
  'pf-l03-sources-of-income': [
    wb('Recall what scheduled income is called.', 1, 'Complete the income term.', 'Scheduled income is the dependable base a plan is built on; surprises are bonuses.',
      'Income that arrives on a schedule is ___ income.', ['regular', 'imaginary', 'borrowed', 'lucky'], 0),
    pc('Match the sales basket to side income.', 1, '🧺', 'Small sales adding up weekly', 'mint',
      'The basket of goods pictures side income: small regular sales you make yourself.', ['Side income', 'Lottery win', 'Debt', 'Fare money'], 0),
    sb('Separate regular income from one-time income.', 2, 'Regular or one-time?', 'Regular income repeats on a schedule; one-time income arrives once and cannot anchor a plan.',
      ['Regular income', 'One-time income'],
      [['Weekly ₱500 allowance', 0], ['Monthly ₱200 pastillas sales', 0], ['A one-off birthday gift', 1], ['₱50 found in an old jacket', 1]]),
    tf('Test one-time income against weekly bills.', 1, 'One-time gifts can be counted on to pay weekly expenses.', 'A gift arrives once; weekly expenses need income that repeats on schedule.', false),
    sc('Plan around irregular side income.', 2, 'How should she plan spending?',
      'The dependable allowance carries the plan; unpredictable pastillas sales become bonus savings.',
      'Kim earns about ₱100 selling pastillas on some weekends — but some weekends bring nothing.',
      ['Plan on the allowance; treat pastillas sales as bonus savings', 'Plan on ₱100 every weekend as certain', 'Borrow whenever sales miss a weekend', 'Spend it all the moment it arrives'], 0,
      ['Plans stand on scheduled income; irregular income is a bonus line.', 'Counting uncertain sales as certain breaks the plan.', 'Borrowing against maybe-income digs a hole.', 'Instant spending on windfalls keeps savings at zero.']),
    cr('Refuse to count uncertain income as fixed.', 2,
      'Just count every income as fixed so the plan looks bigger!',
      'Kuya Rei',
      ['Only scheduled income goes in the fixed lines', 'Sure, count the gift as salary', 'Plans are useless anyway'], 0,
      ['Fixed lines need repeatable income; gifts and luck belong in a bonus line.', 'A one-time gift cannot act like a salary.', 'Plans fail precisely when built on maybe-money.']),
    os('Sequence organizing income sources.', 2, 'Arrange the income-sorting steps.', 'List, label, build on the regular, and treat the rest as bonus.',
      ['List every income source', 'Mark each as regular or one-time', 'Plan around the regular ones', 'Treat one-time money as bonus savings']),
    sw('Sort income sources by regularity.', 1, 'One-time or regular?', 'Regular income repeats by schedule; gifts and found money do not.',
      'One-time', 'Regular',
      [['Birthday gift ₱150', true], ['Weekly allowance', false], ['Balikbayan box once a year', true], ['Weekend tutoring pay', false], ['Monthly pastillas sales', false]]),
  ],
  'pf-l04-needs-wants-expenses': [
    wb('Recall the core split.', 1, 'Complete the needs-wants split.', 'Needs keep you functioning — fare, meals, school load; wants make life fun on purpose.',
      'Fare and meals are ___; milk tea is a want.', ['needs', 'wants', 'debts', 'taxes'], 0),
    pc('Match the grocery picture to needs.', 1, '🛒', 'Things you must pay to keep going', 'coral',
      'The grocery basket pictures needs: the spending that keeps you going week to week.', ['Needs', 'Wants', 'Savings', 'Lottery'], 0),
    sb('Classify expenses as need or want.', 1, 'Need or want? Sort them.', 'Getting to school and eating are needs; treats and game skins are wants.',
      ['Need', 'Want'],
      [['Jeepney fare to school', 0], ['Rice and eggs for meals', 0], ['Milk tea after class', 1], ['A new game skin', 1]]),
    tf('Recognize that context moves items between buckets.', 2, 'The same item can be a need for one person and a want for another.', 'Mobile data for research homework is a need; the same data for videos is a want — context decides.', true),
    sc('Identify the want inside a budget.', 1, 'Which line is the want?',
      'Fare, meals, and schoolwork load keep the week running; the milk tea is the fun line.',
      'Bella has ₱500: fare ₱100, meals ₱200, load for schoolwork ₱80, milk tea ₱120.',
      ['The ₱120 milk tea', 'The ₱100 fare', 'The ₱200 meals', 'The ₱80 schoolwork load'], 0,
      ['Milk tea is enjoyable but removable — the classic want line.', 'Fare is how she gets to school.', 'Meals keep her going.', 'Schoolwork load serves her studies.']),
    cr('Balance needs and happiness honestly.', 2,
      'Wants are bad, diba? I should cut everything fun.',
      'Classmate Gino',
      ['Wants are fine once needs and savings are covered', 'Yes, cut all happiness', 'Borrow for wants, it is fine'], 0,
      ['Planned wants are part of a healthy budget — the key is funding them last.', 'Zero-fun budgets collapse in a week.', 'Borrowed fun costs interest on top of the treat.']),
    os('Sequence sorting a week of expenses.', 2, 'Arrange the expense-sorting routine.', 'List everything, label each line, fund needs first, and give wants the leftover share.',
      ['List the week’s expenses', 'Mark each as need or want', 'Fund needs first', 'Give wants the leftover share']),
    sw('Sort items into needs and wants.', 1, 'Need or want?', 'Getting to school and staying healthy are needs; hype items are wants.',
      'Need', 'Want',
      [['School fare', true], ['Concert ticket', false], ['Medicine', true], ['Trending sneakers', false], ['Basic load for schoolwork', true]]),
  ],
  'pf-l05-understanding-net-worth': [
    wb('Recall the net worth formula.', 1, 'Complete the formula.', 'Net worth subtracts what you owe from what you own — the honest single number.',
      'Net worth equals what you own ___ what you owe.', ['minus', 'plus', 'times', 'divided'], 0),
    pc('Match the scale picture to net worth.', 1, '⚖️', 'What you own minus what you owe', 'sky',
      'The balanced scale pictures net worth: assets on one side, debts weighing the other.', ['Net worth', 'Salary', 'Allowance', 'Credit score'], 0),
    sb('Sort items into owned and owed.', 1, 'You own it or you owe it?', 'Cash and things you hold are assets; tabs and loans are what you owe.',
      ['You own it', 'You owe it'],
      [['₱400 in an e-wallet', 0], ['A bicycle worth ₱2,000', 0], ['₱150 borrowed from a cousin', 1], ['An unpaid ₱60 sari-sari store tab', 1]]),
    tf('Test debt against net worth.', 1, 'Borrowed money increases your net worth.', 'Borrowing adds to what you owe, which subtracts from net worth — it shrinks it.', false),
    sc('Compute a small net worth.', 2, 'What is her net worth?',
      'Owns ₱300 savings plus a ₱500-value phone = ₱800; minus the ₱200 tab = ₱600.',
      'Mara owns ₱300 in savings and a used phone worth about ₱500; she owes ₱200 on a store tab.',
      ['₱600', '₱800', '₱1,000', '−₱200'], 0,
      ['Own everything (₱800) minus owe everything (₱200) equals ₱600.', '₱800 forgets the debt side.', '₱1,000 double-counts and forgets the debt.', '₱200 is the debt alone, not the net.']),
    cr('Answer the "more stuff = richer" claim.', 2,
      'Owning more things always means richer, right?',
      'Cousin Wena',
      ['Only what you own minus what you owe counts', 'Yes, more stuff means richer', 'Ignore debts entirely'], 0,
      ['A pile of stuff on top of debts can still be a negative net worth.', 'Stuff financed by debt is not wealth.', 'Untracked debts are exactly what net worth exists to expose.']),
    os('Sequence a net worth check.', 2, 'Arrange the net worth check.', 'List assets, list debts, subtract, and watch the trend monthly.',
      ['List what you own and its value', 'List what you owe and to whom', 'Subtract owed from owned', 'Track the number monthly']),
    sw('Sort items into owes and owns.', 1, 'Owes or owns?', 'Loans and tabs are owed; cash and things you hold are owned.',
      'Owes', 'Owns',
      [['Store tab ₱60', true], ['E-wallet ₱400', false], ['Cousin loan ₱150', true], ['Bicycle ₱2,000', false], ['Unpaid dues ₱90', true]]),
  ],
  'pf-l06-responsible-financial-habits': [
    wb('Recall what routines run on.', 1, 'Complete the habit insight.', 'Routines beat willpower because they run on a schedule even on bad days.',
      'Small routines work because they run on schedule, not on ___.', ['willpower', 'luck', 'weather', 'hype'], 0),
    pc('Match the note picture to expense tracking.', 1, '📝', 'One minute to note every peso', 'lavender',
      'The note pictures tracking: a one-minute habit that reveals where pesos actually go.', ['Expense tracking', 'Daydreaming', 'Lottery', 'Gossip'], 0),
    sb('Separate responsible habits from leaks.', 1, 'Responsible habit or money leak?', 'Saving-first and weekend reviews are habits; sad-snacking and weekly borrowing are leaks.',
      ['Responsible habit', 'Money leak'],
      [['Saving ₱20 every school day', 0], ['Reviewing spending on weekends', 0], ['Borrowing for load weekly', 1], ['Buying snacks whenever stressed', 1]]),
    tf('Test the harmless-borrowing myth.', 1, 'Borrowing small amounts weekly is harmless if it happens often.', 'Frequent small borrowing is a leak pattern — it signals the plan is missing a line.', false),
    cr('Defend tracking small spends.', 2,
      'Tracking is overrated — small spends do not count.',
      'Kuya Dom',
      ['Small spends add up — ₱15 daily is ₱75 weekly', 'You are right, I will stop tracking', 'Only track big purchases'], 0,
      ['₱15 daily quietly becomes ₱75 weekly — exactly what tracking is for.', 'Stopping tracking re-hides the leaks.', 'Big-only tracking misses the most frequent leaks.']),
    sc('Handle an unpaid small debt responsibly.', 2, 'What is the responsible repayment move?',
      'Repaying first protects trust and creditworthiness — wants wait for the plan to finish.',
      'Bea borrowed ₱100 from a classmate on Monday; her ₱500 allowance lands on Friday.',
      ['Repay the ₱100 Friday first, before any wants', 'Ignore it, it was small', 'Borrow more to cover it', 'Repay next month'], 0,
      ['Debts get paid first from new income — that is what keeps trust.', 'Small ignored debts end friendships and habits.', 'Borrowing to repay is a debt spiral.', 'A month of delay teaches lenders to stop trusting.']),
    os('Sequence the weekly review habit.', 2, 'Arrange the weekly review.', 'Note, compare, adjust, and keep the streak going.',
      ['Note every peso spent', 'Compare spending to the plan', 'Adjust next week’s lines', 'Celebrate the savings streak']),
    sw('Sort leaks from habits.', 1, 'Leak or habit?', 'Untracked daily treats and borrowing are leaks; reviews, envelopes, and saving-first are habits.',
      'Leak', 'Habit',
      [['₱15 snack every afternoon, untracked', true], ['Weekly review every Sunday', false], ['Saving first on payday', false], ['Borrowing for milk tea weekly', true], ['An envelope for school supplies', false]]),
  ],
  'pf-l07-first-money-plan': [
    wb('Recall the plan’s core rule.', 1, 'Complete the plan rule.', 'Every peso gets assigned before the week starts — that is the plan’s whole job.',
      'A money plan gives every ___ a job.', ['peso', 'person', 'mood', 'rumor'], 0),
    pc('Match the chart picture to a money plan.', 1, '📊', 'Every peso has a job', 'mint',
      'The chart pictures a plan: pesos divided into needs, savings, and wants before spending starts.', ['Money plan', 'Horoscope', 'Lottery ticket', 'Blank wish'], 0),
    sb('Separate planned lines from impulse spends.', 1, 'Planned line or impulse spend?', 'Planned lines were written before the week; impulse spends react to the moment.',
      ['Planned line', 'Impulse spend'],
      [['₱50 weekly savings line', 0], ['₱350 needs line', 0], ['Milk tea after a hype post', 1], ['A random midnight add-to-cart', 1]]),
    tf('Test the rebuild-from-scratch reflex.', 2, 'A plan should be rebuilt from scratch every time income changes slightly.', 'Plans bend — you adjust lines; rebuilding from zero throws away working structure.', false),
    sc('Adjust a plan when needs jump.', 2, 'What is the plan-first response?',
      'Needs outrank wants: trim the wants line and protect savings — that is the plan bending, not breaking.',
      'Rosa planned ₱50 for wants this week, but a classmate’s birthday gift pushed her needs up by ₱40. Her income is fixed.',
      ['Trim wants to ₱10 and keep savings whole', 'Cancel savings for the week', 'Borrow ₱40 for wants', 'Ignore the needs increase'], 0,
      ['Wants flex first; savings stays untouchable.', 'Canceling savings teaches the worst lesson.', 'Borrowing for wants adds debt to a small gap.', 'Ignoring needs means unpaid obligations later.']),
    cr('Defend planned fun.', 2,
      'Plans kill the fun, bro. Just vibe it weekly.',
      'Barkada Ivo',
      ['The fun line is IN the plan — planned fun beats guilt', 'True, no more plans', 'Borrow when fun strikes'], 0,
      ['A budgeted ₱50 wants line is guilt-free fun; vibing is fun with regret attached.', 'No-plan weeks end with Thursday borrowing.', 'Borrowed fun costs more than the treat.']),
    os('Sequence building a weekly plan.', 2, 'Arrange the plan build.', 'Income first, needs assigned, savings its own line, wants get the rest.',
      ['Write your weekly income', 'Assign needs lines first', 'Give savings its own line', 'Fill wants with what remains']),
    ab('Allocate a weekly allowance.', 2, '₱600 weekly: needs, savings envelope, wants fund.', 'Needs carry the biggest share, savings keeps its own envelope, wants take the remainder.',
      600, 0,
      [['Needs (fare and meals)', 0, 600], ['Savings envelope', 0, 600], ['Wants fund', 0, 600]],
      [[360, 400], [80, 120], [100, 140]]),
    sw('Sort impulse spends from planned lines.', 1, 'Impulse or planned?', 'Saturday-treat runs and midnight carts are impulse; Monday savings and assigned lines are planned.',
      'Impulse', 'Planned',
      [['Saturday milk tea after a bad day', true], ['₱50 savings every Monday', false], ['₱350 needs assigned on Sunday', false], ['A flash-sale gadget at midnight', true], ['A load budget for schoolwork', false]]),
  ],
  'pf-l08-emergency-funds': [
    wb('Recall what the fund is for.', 1, 'Complete the purpose line.', 'Emergencies are unplanned needs like medicine and repairs — not sales.',
      'An emergency fund is for real ___ like medicine, not sales.', ['emergencies', 'gadgets', 'concerts', 'hauls'], 0),
    pc('Match the bank picture to an emergency fund.', 1, '🏦', 'Money for real surprises', 'yellow',
      'The vault pictures the emergency fund: set aside, reachable, and untouched until life surprises you.', ['Emergency fund', 'Shopping fund', 'Vacation fund', 'Lottery pot'], 0),
    sb('Sort emergencies from non-emergencies.', 1, 'Emergency or not?', 'Health and function are emergencies; discounts and tickets are not.',
      ['Emergency', 'Not an emergency'],
      [['Urgent medicine', 0], ['A broken sole on school shoes', 0], ['50%-off sneakers', 1], ['Concert tickets', 1]]),
    tf('Test the sale-as-emergency excuse.', 1, 'A sale so good counts as an emergency.', 'Sales are scheduled events — wants, not emergencies. The fund exists for unplanned needs.', false),
    sc('Judge a repair against the fund.', 2, 'Should the fund pay for the repair now?',
      'The phone still works: the repair is a want right now. Save up for it; the fund waits for real emergencies.',
      'Trina has ₱800 in her emergency envelope. Her phone screen cracks, but the phone still works fine.',
      ['No — the phone works; save up for the repair', 'Yes — cracks are emergencies', 'Yes — and buy a new case too', 'Borrow instead at 10% weekly'], 0,
      ['A working phone means the repair can wait for planned saving.', 'Cracks do not stop the phone from working.', 'A new case is clearly a want.', 'Borrowing adds 10% weekly to a want.']),
    cr('Protect the fund from barkada pressure.', 2,
      'Your emergency fund is just sitting there! Use it for the UAAP tickets!',
      'Barkada Kai',
      ['Tickets are wants — the fund waits for real surprises', 'Good idea, spending it now', 'Let us find more emergencies to spend it on'], 0,
      ['Once spent on tickets, the fund is empty when real medicine is needed.', 'Spending it now defeats its only purpose.', 'Manufacturing emergencies is just spending with a costume.']),
    os('Sequence building the fund.', 2, 'Arrange the fund-building loop.', 'Small target, fixed weekly add, strict use, and rebuild after every use.',
      ['Start with a small target like ₱500', 'Add a fixed amount weekly', 'Use it only for real emergencies', 'Rebuild it after every use']),
    sw('Sort wants from emergencies.', 1, 'Not an emergency or emergency?', 'Discounts and tickets never qualify; health and function do.',
      'Not an emergency', 'Emergency',
      [['50% off shoes', true], ['Urgent medicine', false], ['Concert tickets', true], ['A cracked sole on school shoes', false], ['A sudden clinic fee', false]]),
  ],
  'pf-l09-scams-and-risks': [
    wb('Recall how scams operate.', 1, 'Complete the scam insight.', 'Pressure exists to stop you from thinking — slowness is your best defense.',
      'Scammers pressure you to act ___ without thinking.', ['fast', 'slowly', 'legally', 'calmly'], 0),
    pc('Match the flag picture to phishing.', 1, '🚩', 'Hurry! Send the code now!', 'coral',
      'The red flag marks phishing: urgent messages demanding codes or payments before you can think.', ['Phishing scam', 'Marketing', 'A gift', 'Salvage'], 0),
    sb('Separate scam signs from normal transactions.', 1, 'Scam sign or normal transaction?', 'OTP requests and prepay-too-cheap deals are signs; COD and official stores are normal.',
      ['Scam sign', 'Normal transaction'],
      [["'Support' asking for your one-time pin", 0], ['Too-cheap phone with full prepay', 0], ['Cash on delivery from a known shop', 1], ['An official app-store purchase', 1]]),
    tf('Set the verification habit.', 1, 'A copied account of your friend asking for urgent money should be verified by calling them first.', 'Copied accounts are common; a quick call to the real person exposes the fake.', true),
    sc('Verify before sending.', 1, 'What is the safe response?',
      'A call to the real friend takes one minute and exposes the copied account.',
      'A groupmate’s copied account messages you, begging ₱300 for an "urgent family need" right now.',
      ['Call the real friend to verify first', 'Send ₱300 immediately', 'Send half now, half later', 'Share your OTP to check'], 0,
      ['Voice-verify before sending — copied accounts cannot answer a real call.', 'Sending funds a scammer.', 'Half now still funds a scammer.', 'Your OTP is the scammer’s actual target.']),
    cr('Walk away from prepay pressure.', 2,
      'Last unit! ₱3,000 phone, pay now, no meet-up!',
      'Seller DM',
      ['Full prepay with no meet-up is a red flag — walk away', 'Sending payment now', 'Sharing my OTP to reserve it'], 0,
      ['Below-market price plus full prepay plus no meet-up is the classic losing combo.', 'Prepaying is how the scam completes.', 'The OTP gives away the account itself.']),
    os('Sequence the scam-response routine.', 2, 'Arrange the safe-response routine.', 'Pause, verify elsewhere, compare with real prices, then report and block.',
      ['Pause before paying anything', 'Verify through a second channel', 'Check the offer against real prices', 'Report and block if it is fake']),
    sw('Sort red flags from safe signs.', 1, 'Red flag or safe sign?', 'OTP demands, countdowns, and call-refusers are flags; COD and market prices are safe.',
      'Red flag', 'Safe sign',
      [['"Send your OTP to verify"', true], ['Cash on delivery', false], ['"Pay now or lose the slot!"', true], ['Prices matching the market', false], ['A "friend" refusing voice calls', true]]),
  ],
  'pf-l10-your-finance-plan': [
    wb('Recall the plan’s complete parts.', 1, 'Complete the plan checklist.', 'A full plan covers money in, money out, the fun line, savings, and a review.',
      'A complete plan covers income, needs, wants, ___ and review.', ['savings', 'gossip', 'luck', 'vibes'], 0),
    pc('Match the clipboard picture to a finance plan.', 1, '📋', 'One page for the whole month', 'mint',
      'The clipboard pictures the one-page plan: income, lines, goals, and a review date.', ['Finance plan', 'Bucket list', 'Wishboard', 'Horoscope'], 0),
    sb('Separate plan lines from random leaks.', 1, 'Plan line or random leak?', 'Written lines are the plan; mood spends and untracked top-ups are leaks.',
      ['Plan line', 'Random leak'],
      [['Weekly ₱50 savings', 0], ['₱350 needs line', 0], ['Whatever-the-mood shopping', 1], ['Untracked e-wallet top-ups', 1]]),
    tf('Set the review rhythm.', 1, 'Reviewing your plan monthly helps catch leaks early.', 'A monthly review catches drift while it is still small.', true),
    cr('Answer the "plans never survive" defeatism.', 2,
      'Plans never survive real life anyway!',
      'Kuya Jun',
      ['Real life is why plans get reviewed and adjusted', 'You are right, no plans', 'Plans are only for rich people'], 0,
      ['The review step exists precisely so real life bends the plan instead of breaking it.', 'No plan means defaulting to leaks.', 'Every income level needs a plan — small ones most of all.']),
    sc('Absorb a surprise inside the plan.', 2, 'How does the plan absorb it?',
      'Wants flex, savings stays — the plan absorbs the surprise without debt.',
      'Ben’s ₱600 week: needs ₱400, savings ₱100, wants ₱100. A classmate’s ₱50 gift pushes needs to ₱450.',
      ['Trim wants to ₱50; savings untouched', 'Cancel savings this week', 'Borrow ₱50 for wants', 'Skip part of the needs'], 0,
      ['Wants are the flexible line by design.', 'Savings is the line the plan protects.', 'Borrowing converts a small gap into debt.', 'Unpaid needs become bigger problems later.']),
    os('Sequence the one-page plan build.', 2, 'Arrange the plan build.', 'Income, needs, savings, wants, review — the whole course in order.',
      ['Write your income', 'Set needs lines', 'Give savings a fixed line', 'Budget wants with leftovers', 'Review at month’s end']),
    sw('Sort leaks from plan lines.', 1, 'Leak or plan line?', 'Midnight carts and surprise hauls leak; envelopes, savings, and reviews are lines.',
      'Leak', 'Plan line',
      [['A random checkout at midnight', true], ['₱50 savings every week', false], ['A ₱350 needs envelope', false], ['A surprise flash-sale haul', true], ['A Sunday ten-minute review', false]]),
  ],
};

for (const lesson of course.lessons) {
  const defs = APPENDS[lesson.id];
  if (!defs) continue;
  const base = lesson.questions.length; // 0-based index the first append lands on
  defs.forEach((def, k) => {
    const idx = base + k;
    const qid = def.t === 'mini_challenge' ? `${lesson.id}-xm1` : `${lesson.id}-i${idx - 4}`;
    lesson.questions.push(materialize(def, qid, lesson.moduleId, lesson.id));
  });
}

// ---------------------------------------------------------------------------
// 2. New modules m3 + m4 with 8 new lessons (15-16 questions each).
// ---------------------------------------------------------------------------
function newLesson(id, title, subtitle, body, cards, objectives, qDefs, moduleId) {
  const lesson = {
    id,
    moduleId,
    title,
    subtitle,
    intro: {
      body,
      cards: cards.map(([icon, text, example]) => (example ? { icon, text, example } : { icon, text })),
    },
    objectives,
    questions: [],
  };
  qDefs.forEach((def, idx) => {
    const qid = idx < 5 ? `${id}-q${idx + 1}` : (def.t === 'mini_challenge' ? `${id}-xm1` : `${id}-i${idx - 4}`);
    lesson.questions.push(materialize(def, qid, moduleId, id));
  });
  return lesson;
}

const M3_LESSONS = [
  newLesson('pf-l11-side-hustle-basics', 'Side Hustle Basics', 'Extra income without burning out.',
    'A side hustle is extra work you do beyond school or your main job — tutoring on weekends, selling pastillas between classes, helping at a Sunday market. Two ideas keep it healthy. First, honest math: a ₱150 gig with an hour of preparation pays about ₱75 for the real hour you worked, and knowing that helps you price fairly and say no to unfair offers. Second, protect the base asset: school and health come first, because burning out to earn ₱300 usually costs more than it pays. Real hustles pay modest, steady amounts and grow slowly. Anything promising huge money for no skills is not a hustle — it is a trap wearing a hustle costume.',
    [['business', 'A side hustle is extra work beyond school — tutoring, selling snacks, weekend help.'], ['calculator', 'Honest math: a ₱150 gig with an hour of prep pays about ₱75 per real hour.'], ['school', 'School and health are the base assets — the hustle bends around them.']],
    ['Define a side hustle realistically', 'Price hustle time honestly', 'Keep school and health protected'],
    [
      mc('Pick a realistic student hustle.', 1, 'Which is a realistic side hustle for a student with free weekends?', 'Modest pay for a real skill, on hours you actually have — that is a real hustle.',
        ['Weekend tutoring for ₱150 per session', 'A guaranteed ₱5,000-daily online task', 'Betting on e-sports matches', 'Buying followers to resell'], 0),
      tf('Test the pay-first hustle myth.', 1, 'A side hustle should cost money before it earns anything.', 'Skill-based hustles start with what you already have; pay-to-join "opportunities" are red flags.', false),
      mc('Compute honest hustle math.', 2, 'What is the honest hourly rate for a ₱150 tutoring gig with one hour of prep?', 'Two real hours for ₱150 is about ₱75 per hour — the number that keeps pricing fair.',
        ['About ₱75 per real hour', '₱150 per hour flat', '₱300 per hour', 'Impossible to compute'], 0),
      sc('Match the hustle to the schedule.', 2, 'Which fits his weekday-heavy schedule?',
        'Daily selling fits school days; weekend tutoring would collide with the very hours he lacks.',
        'Paolo is busy on weekends with family duties but has short free windows on school days.',
        ['Selling pastillas at school daily', 'Weekend tutoring sessions', 'Both at maximum burnout', 'Neither — wait for luck'], 0,
        ['The hustle bends around his real free time — daily selling fits.', 'Weekend work collides with family duties.', 'Maximum burnout costs more than it earns.', 'Waiting earns nothing and learns nothing.']),
      mc('Name what a beginner hustle protects.', 1, 'What should a beginner side hustle protect first?', 'The hustle exists to help school and health, never to consume them.',
        ['School and health', 'Hype', 'Borrowed capital', 'Follower counts'], 0),
      wb('Define the side hustle.', 1, 'Complete the definition.', 'Extra work beyond the main commitment — sized to fit, not to consume.',
        'A side hustle is ___ work beyond your main studies or job.', ['extra', 'magic', 'borrowed', 'secret'], 0),
      mp('Match hustle types to their shape.', 2, 'Match each hustle to how it earns.',
        'Knowledge for pay, margin for goods, and small paid tasks are the three honest shapes.',
        [['Tutoring', 'Trades knowledge for pay'], ['Selling snacks', 'Buys low, sells a little higher'], ['Online tasks', 'Small paid jobs with real deadlines']]),
      pc('Match the cookie basket to a side hustle.', 1, '🍪', 'Sell small, earn small, repeat', 'yellow',
        'The basket of goods pictures the classic student hustle: small sales, repeated weekly.', ['Side hustle', 'Charity', 'Gambling', 'Allowance'], 0),
      sb('Sort real hustles from too-good promises.', 1, 'Real hustle or too-good promise?', 'Modest pay for real work is real; huge pay for no skills is a promise.',
        ['Realistic hustle', 'Too-good promise'],
        [['Weekend tutoring at ₱150', 0], ['Sunday market help at ₱300', 0], ['"₱5,000 daily, no skills needed"', 1], ['"Double your load instantly"', 1]]),
      os('Sequence starting a safe hustle.', 2, 'Arrange the hustle setup.', 'Hours, skill, fair price, and a protected school schedule.',
        ['List your free hours', 'Pick a skill you can sell', 'Set a fair price', 'Keep school protected']),
      cr('Refuse the skip-class hustle.', 2,
        'Skip classes na for the hustle — money now!',
        'Classmate Ynah',
        ['School is the base asset — hustle around it', 'Yes, skip everything', 'Borrow money to quit school'], 0,
        ['Dropping classes to earn ₱150 trades a future for a snack.', 'Skipping everything loses the semester for pocket money.', 'Borrowing to leave school is the worst trade on the menu.']),
      sw('Sort hype offers from real hustles.', 1, 'Hype or real hustle?', 'Real hustles pay modestly for real work; hype promises big money for nothing.',
        'Hype', 'Real hustle',
        [['"Earn ₱10k daily from home!"', true], ['Weekend tutoring', false], ['Selling pastillas to classmates', false], ['"No work, big pay"', true], ['Market help on Sundays', false]]),
      sc('Compute real hustle profit.', 2, 'What is her real weekly profit?',
        'Revenue minus costs: ₱100 sales minus ₱40 ingredients = ₱60 actual profit.',
        'Kim’s pastillas stand earns ₱100 weekly, but ingredients cost her ₱40.',
        ['₱60', '₱100', '₱140', '₱0'], 0,
        ['Costs come off the top: ₱100 − ₱40 = ₱60.', '₱100 forgets the ingredients.', '₱140 adds instead of subtracts.', 'She does profit — just not the full sales amount.']),
      si('Find the schedule mistake.', 2, 'Kim’s hustle plan: tap the mistake.',
        'Fair rates, family time, and earnings tracking are all healthy; booking sessions during exam week sacrifices the base asset.',
        [['Sets tutoring rates at a fair price', false], ['Books sessions during exam week', true], ['Keeps Sunday free for family', false], ['Tracks earnings in a notebook', false]]),
      vc('Compare two hustle offers.', 2, 'Which offer is the real hustle?',
        'Offer A pays modestly for real, specified work; Offer B demands payment and promises certainty — the trap shape.',
        [
          { id: 'o0', label: 'Offer A', spec: { layout: 'poster', title: 'Hustle A', body: 'Tutoring ₱150 — 1 hour prep, fits weekends.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
          { id: 'o1', label: 'Offer B', spec: { layout: 'poster', title: 'Hustle B', body: '"₱5,000 daily" — pays to join, promises certain.', bg: DARK, fg: LIGHT, accent: 'd9534f' } },
        ], 0),
    ],
    'm3'),
  newLesson('pf-l12-spending-triggers', 'Spending Triggers', 'Catch the urge before the checkout.',
    'Impulse spending rarely starts with the item — it starts with a trigger. Boredom scrolling through shopping apps, stress after a hard exam, a group chat saying "last item!", a bad day that "deserves" milk tea: these situations push the buy before the plan can speak. Two defenses work. The 24-hour rule: when an unplanned want appears, wait a full day — real needs survive the wait, and most impulses dissolve overnight. And naming the trigger: "I am stressed, not hungry" separates the feeling from the purchase. Discounts push urgency, not savings; a ₱1,200 "70% off" price is only a deal if you actually needed the item. Triggers never disappear — the skill is noticing them before the checkout screen does.',
    [['cart', 'Spending triggers are situations that push unplanned buys: boredom, stress, urgency, pressure.'], ['timer', 'The 24-hour rule: real needs survive the wait; impulses dissolve overnight.'], ['flash', '"Last day!" countdowns push urgency, not savings.']],
    ['Recognize common spending triggers', 'Apply the 24-hour wait rule', 'Judge discounts honestly'],
    [
      mc('Define a spending trigger.', 1, 'What is a spending trigger?', 'A situation or feeling that pushes an unplanned purchase.',
        ['A situation that pushes you to buy unplanned', 'A bank fee', 'A tax rule', 'A savings bonus'], 0),
      tf('Name a classic trigger.', 1, 'Scrolling shopping apps when bored is a spending trigger.', 'Boredom-plus-apps is one of the most common unplanned-buying setups.', true),
      mc('Identify what urgency ads push.', 1, '"50% OFF — LAST DAY!" mostly pushes which button?', 'Countdowns create fear of missing out, which is exactly what unplanned checkout runs on.',
        ['Urgency', 'Charity', 'Patience', 'Math skill'], 0),
      sc('Defuse a stress-trigger.', 2, 'What is the smart move?',
        'The 24-hour rule converts the impulse into a decision — most stressed buys dissolve by tomorrow.',
        'Dana feels stressed after exams and opens a shopping app "just to look".',
        ['Close the app; list the item for a 24-hour wait', 'Buy now — she deserves it', 'Borrow via e-wallet credit', 'Buy two for the discount'], 0,
        ['Waiting names the feeling and lets the plan decide.', 'Stress-buying is the trigger winning.', 'Credit turns a mood into debt.', 'Buying two doubles the impulse.']),
      mc('Pick the best trigger defense.', 1, 'Which habit defuses a trigger best?', 'Waiting a day puts the decision back with the plan, not the urge.',
        ['A 24-hour wait rule', 'Bigger credit limits', 'Deleting your savings', 'One-click checkout'], 0),
      wb('Recall the wait rule.', 1, 'Complete the rule.', 'Twenty-four hours separates an urge from a decision.',
        'The ___-hour wait rule turns impulse into decision.', ['24', 'zero', 'five', 'sixty'], 0),
      pc('Match the bags picture to impulse buying.', 1, '🛍️', 'Bought it before thinking', 'coral',
        'The shopping bags picture impulse buying: the item arrived before the decision did.', ['Impulse buying', 'Budgeting', 'Saving', 'Earning'], 0),
      mp('Match trigger types to their tells.', 2, 'Match each trigger to its tell.',
        'Countdown pressure, mood buying, and barkada copying are the three tells.',
        [['Urgency timers', '"Last day!" pressure'], ['Emotional spending', 'Buying to feel better'], ['Social pressure', 'Buying because the barkada bought']]),
      sb('Sort triggers from planned buys.', 1, 'Trigger or planned buy?', 'Flash sales and sad-day runs are triggered; list-based and budgeted buys are planned.',
        ['Trigger', 'Planned buy'],
        [['A midnight flash sale', 0], ['A sad-day milk tea run', 0], ['The weekly grocery list', 1], ['Budgeted school shoes', 1]]),
      os('Sequence the urge protocol.', 2, 'Arrange the urge protocol.', 'Notice, name, wait, decide — the trigger loses at every step.',
        ['Notice the urge', 'Name the trigger', 'Wait 24 hours', 'Decide with your plan']),
      cr('Resist the countdown push.', 2,
        'Check out now! Last item daw!!',
        'Barkada Riri',
        ['Urgency is a pressure tactic — wait one day', 'Buying right now', 'Borrowing to buy two'], 0,
        ['"Last item" pressure is designed to skip your thinking — the wait costs nothing.', 'Buying on countdown is the trap working.', 'Borrowing doubles the cost of an impulse.']),
      sw('Sort pressure tactics from plan moves.', 1, 'Trigger or plan move?', 'Countdowns, mood buys, and one-click are triggers; waiting and listing are plan moves.',
        'Trigger', 'Plan move',
        [['"Only 2 left!"', true], ['A 24-hour wait', false], ['Sad-day shopping', true], ['Listing before buying', false], ['One-click checkout', true]]),
      sc('Judge a discount honestly.', 2, 'What is the honest check?',
        'A discount is only a deal against the real market price — never against a sticker the seller invented.',
        'Milo sees ₱1,200 shoes at "70% off" from a base price he never saw anywhere.',
        ['Compare against real market prices', 'Trust the sticker', 'Buy before it ends', 'Borrow to grab it'], 0,
        ['Fake base prices make ordinary prices look like deals.', 'Stickers are written by the seller, not audited.', 'Urgency is the pressure, not the proof.', 'Borrowing for a maybe-deal stacks cost on cost.']),
      si('Find the trigger habit.', 2, 'Milo’s week: tap the trigger habit.',
        'Wants budgets, unfollowing promo accounts, and waiting a day are all defenses; shopping while angry is the trigger.',
        [['Keeps a weekly wants budget', false], ['Shops when angry every Friday', true], ['Unfollows one-click promo accounts', false], ['Waits a day before buying', false]]),
      vc('Compare two sale ads.', 2, 'Which ad plays fair with your wallet?',
        'Ad B states a fair price and real specs without countdown pressure; Ad A sells urgency instead of value.',
        [
          { id: 'o0', label: 'Ad A', spec: { layout: 'poster', title: 'Ad A', body: '"LAST DAY 70% OFF!!" — countdown pressure.', bg: DARK, fg: LIGHT, accent: 'd9534f' } },
          { id: 'o1', label: 'Ad B', spec: { layout: 'poster', title: 'Ad B', body: 'Fair price, clear specs, no countdown.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
        ], 1),
    ],
    'm3'),
  newLesson('pf-l13-family-money-sharing', 'Family Money Sharing', 'Helping at home without emptying yourself.',
    'In many Filipino families, money is a shared project: a student’s small contribution, a worker’s monthly padala, a household budget with many hands. Sharing works when it is planned, not when it is squeezed out of guilt. Three habits make it sustainable. First, a fixed household line: an agreed amount every week or month, so helping never depends on mood or pressure. Second, keep your own savings line alive even while giving — a helper with an empty emergency fund soon becomes a borrower. Third, review together: when income or needs change, the agreed share changes too, discussed openly. Planned generosity can last for years; pressured giving burns out in a month and damages both the wallet and the relationship.',
    [['people', 'Family money is a shared project — planned lines keep it sustainable.'], ['hand-left', 'A fixed household share means helping never depends on mood or pressure.'], ['wallet', 'Keep your own savings line alive even while giving.']],
    ['Set a fixed household line', 'Keep personal savings while giving', 'Review family money openly'],
    [
      mc('Recognize the family-money norm.', 1, 'In many Filipino families, extra income is often…', 'Sharing household costs is a common, healthy norm — when it is planned.',
        ['Shared with household needs', 'Hidden completely forever', 'Placed into hype coins', 'Never discussed at all'], 0),
      tf('Classify contributions as plan lines.', 1, 'Contributing to family needs counts as a plan line, not a leak.', 'A planned household share is a chosen line — the opposite of a leak.', true),
      mc('Identify what eases family money talks.', 1, 'What makes family money talks easier?', 'Open, kind numbers turn tense guessing into teamwork.',
        ['Sharing numbers openly and kindly', 'Avoiding the topic forever', 'Guessing silently', 'Bragging only'], 0),
      sc('Set a sustainable household share.', 2, 'What is the plan-friendly response?',
        'A fixed ₱200 weekly line is generous and sustainable — giving everything empties the helper.',
        'Aila earns ₱800 weekly from tutoring; her mother asks for a small share toward groceries.',
        ['Set a fixed ₱200 household line weekly', 'Give everything, keep nothing', 'Refuse and hide the income', 'Give only when guilt strikes'], 0,
        ['A fixed agreed line plans the help instead of mood-funding it.', 'An empty helper becomes a borrower fast.', 'Hiding income corrodes family trust.', 'Guilt-giving is unpredictable for everyone.']),
      mc('Name what giving must protect.', 1, 'What should a family money line protect?', 'The helper needs their own buffer, or the next emergency turns them into a borrower.',
        ['Your own savings line too', 'Nothing else', 'Only wants', 'Hype investments'], 0),
      wb('Recall how sharing stays sustainable.', 1, 'Complete the sharing rule.', 'Fixed and planned sharing outlasts mood-based giving.',
        'Sharing with family works best as a fixed, ___ line.', ['planned', 'random', 'guilty', 'hidden'], 0),
      pc('Match the family picture to family budgeting.', 1, '👨‍👩‍👧', 'One budget, many hands', 'sky',
        'The family pictures shared budgeting: several hands, one agreed plan.', ['Family budgeting', 'Gambling', 'Hoarding', 'Lottery'], 0),
      mp('Match family-money terms to meanings.', 2, 'Match each term to its meaning.',
        'Money sent home, a fixed share, and saving ahead for known costs — the family trio.',
        [['Padala', 'Money sent home by a worker'], ['Household line', 'A fixed weekly share for home needs'], ['Sinking fund', 'Saving monthly for a known big cost']]),
      sb('Sort planned sharing from pressured giving.', 1, 'Planned sharing or pressured giving?', 'Agreed lines are planned; on-demand everything and borrow-to-give are pressure.',
        ['Planned sharing', 'Pressured giving'],
        [['₱200 weekly grocery line', 0], ['₱100 monthly utility help', 0], ['Lending your whole savings on demand', 1], ['Borrowing so you can give', 1]]),
      os('Sequence setting up the share.', 2, 'Arrange the share setup.', 'Know your income, agree the line, protect your savings, review together.',
        ['List your income', 'Agree on a fair household line', 'Keep your own savings line', 'Review together monthly']),
      cr('Answer the give-everything demand.', 2,
        'If you have extra, you should give everything!',
        'Cousin Jo',
        ['A fixed fair share keeps help sustainable', 'Giving everything always', 'Hiding income from family'], 0,
        ['Sustainable help is a share you can repeat — everything given means nothing next month.', 'Giving everything today ends the help tomorrow.', 'Hiding income damages the trust the help depends on.']),
      sw('Sort pressured from planned sharing.', 1, 'Pressured or planned?', 'On-demand and borrow-to-give are pressure; agreed lines reviewed monthly are plans.',
        'Pressured', 'Planned',
        [['Give everything on demand', true], ['A fixed weekly household line', false], ['Borrow to give more', true], ['An agreed share reviewed monthly', false], ['Guilt-triggered giving', true]]),
      sc('Size a padala sustainably.', 2, 'Which makes it sustainable?',
        '₱1,000 from ₱6,000 with savings intact is a share that can repeat for years.',
        'Marco sends ₱1,000 padala monthly from his ₱6,000 salary.',
        ['A fixed line that still leaves savings', 'Send all ₱6,000', 'Send nothing but feel bad', 'Borrow monthly to send more'], 0,
        ['A fixed line plus savings means next month is just as safe.', 'Sending everything wipes out his own buffer.', 'Guilt without a line helps nobody.', 'Borrowing to give creates debt on both ends.']),
      si('Find the giving mistake.', 2, 'Aila’s setup: tap the mistake.',
        'Agreed lines, personal buffers, and reviews are healthy; surrendering savings on the spot is the mistake.',
        [['Agrees on a ₱200 weekly household line', false], ['Hands over her entire savings when asked on the spot', true], ['Keeps ₱50 weekly for her own emergency fund', false], ['Reviews the share with her mother monthly', false]]),
      vc('Compare two sharing plans.', 2, 'Which plan can still help next month?',
        'Plan A funds the household and keeps a buffer, so the help repeats; Plan B exhausts the helper by Thursday.',
        [
          { id: 'o0', label: 'Plan A', spec: { layout: 'poster', title: 'Plan A', body: 'Fixed ₱200 share + own ₱50 savings line.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
          { id: 'o1', label: 'Plan B', spec: { layout: 'poster', title: 'Plan B', body: 'Gives everything, borrows by Thursday.', bg: DARK, fg: LIGHT, accent: 'd9534f' } },
        ], 0),
    ],
    'm3'),
  newLesson('pf-l14-digital-money-tracking', 'Digital Money Tracking', 'Ten minutes a week beats guessing forever.',
    'Money now moves through screens: e-wallet top-ups, GCash sends, Maya payments, cash mixed in between. Tracking is what turns all of it from fog into facts. The system is small: one list — a notes app or spreadsheet — where every spend gets logged the same day, e-wallet or cash alike. The apps already help: your e-wallet history is a receipt trail you can review. Ten minutes every Sunday, comparing the list against your plan, reveals the leaks no feeling ever caught: the ₱120 weekly late-night snacks quietly becoming ₱480 a month. When the numbers and the plan disagree, the numbers win, and next week’s lines get adjusted. Tracking is not about guilt; it is about seeing clearly enough to choose on purpose.',
    [['phone-portrait' , ''], ['list', 'One list covers every peso — e-wallet and cash alike.'], ['eye', 'The Sunday review catches the leaks feelings never noticed.']],
    ['Track e-wallet and cash in one list', 'Use e-wallet history in weekly reviews', 'Adjust the plan from real numbers'],
    [
      mc('Pick the simplest tracking method.', 1, 'What is the simplest digital way to track expenses?', 'One list, updated weekly — the tool matters less than the habit.',
        ['A notes app or sheet updated weekly', 'Memory only', 'Assuming balances are right', 'Ignoring receipts'], 0),
      tf('Use app history as a receipt trail.', 1, 'E-wallet apps show a history you can review weekly.', 'Transaction history is a built-in receipt trail — the raw material of the Sunday review.', true),
      mc('Reconcile a balance surprise.', 2, 'Your e-wallet shows ₱380 but you expected ₱500. First step?', 'Balances disagree because of transactions — the history tells you which.',
        ['Open the history and find the difference', 'Delete the app', 'Assume the app is broken', 'Top up and forget'], 0),
      sc('Track mixed money.', 2, 'How does she track both?',
        'One weekly list covering wallet AND cash keeps the whole picture in one place.',
        'Nica spends partly through her e-wallet and partly in cash.',
        ['One weekly list covering wallet and cash', 'Track the wallet only', 'Track the cash only', 'Track nothing — vibes'], 0,
        ['One combined list means no blind spots.', 'Wallet-only tracking hides cash leaks.', 'Cash-only tracking hides app drains.', 'Vibes are how leaks survived this long.']),
      mc('Justify tracking over guessing.', 1, 'Why does tracking beat guessing?', 'Written numbers expose leaks that feelings never notice.',
        ['Numbers reveal leaks you never felt', 'It looks busy', 'Apps require it', 'Banks demand it'], 0),
      wb('Recall what tracking produces.', 1, 'Complete the tracking line.', 'Feelings lie kindly; numbers do not.',
        'Tracking turns feelings into ___ you can fix.', ['numbers', 'rumors', 'vibes', 'snacks'], 0),
      pc('Match the phone picture to e-wallet history.', 1, '📱', 'Your money history in one screen', 'sky',
        'The phone pictures the e-wallet history: every send and top-up already written down.', ['E-wallet history', 'Horoscope', 'Game scoreboard', 'Camera roll'], 0),
      mp('Match tracking terms to meanings.', 2, 'Match each tracking term to its meaning.',
        'The receipt trail, the weekly ritual, and the label that makes numbers meaningful.',
        [['Transaction history', 'The app’s receipt trail'], ['Weekly review', 'Ten minutes to spot leaks'], ['Category note', 'Labeling each spend by type']]),
      sb('Sort tracked from untracked money.', 1, 'Tracked or untracked?', 'Logged top-ups and listed snacks are tracked; "I think?" and forgotten checkouts are not.',
        ['Tracked', 'Untracked'],
        [['A logged wallet top-up', 0], ['Cash snacks written down', 0], ['"I think I spent ₱200?"', 1], ['A forgotten midnight checkout', 1]]),
      os('Sequence the tracking loop.', 2, 'Arrange the tracking loop.', 'Pick the tool, log same day, review Sunday, adjust the plan.',
        ['Pick one tracking tool', 'Log every spend the same day', 'Review every Sunday', 'Adjust next week’s plan']),
      cr('Answer the anti-tracking shrug.', 2,
        'Tracking is overrated. Salary, spend, ok na!',
        'Kuya Dom',
        ['Ten weekly minutes finds leaks willpower cannot', 'You are right, no tracking', 'Track only birthdays'], 0,
        ['Ten minutes on Sunday is the whole price of seeing your money clearly.', 'No tracking means leaks run unopposed.', 'Birthday-only tracking is tracking theater.']),
      sw('Sort guessing from tracking.', 1, 'Guessing or tracking?', 'Feelings and "malamang" are guessing; Sunday reviews and same-day logs are tracking.',
        'Guessing', 'Tracking',
        [['"Malamang ₱500 lang nagastos ko"', true], ['A Sunday history review', false], ['Same-day expense notes', false], ['"Feels like I spent little"', true], ['One list for cash and wallet', false]]),
      sc('Read what tracking reveals.', 2, 'What does tracking reveal?',
        '₱120 weekly is ₱480 monthly — a leak big enough to fund a goal line.',
        'Rex tracked his spending for two weeks and found ₱120 weekly going to 11pm snacks he never noticed.',
        ['A leak worth ₱480 monthly', 'Nothing useful', 'That snacks are free', 'That tracking is useless'], 0,
        ['₱120 × 4 weeks = ₱480 — the leak the feeling never caught.', 'Finding a leak is exactly the useful outcome.', 'Snacks cost real money.', 'Tracking found the leak — that is it working.']),
      si('Find the logging gap.', 2, 'Rex’s tracking: tap the gap.',
        'Same-day logs, Sunday reviews, and plan adjustments are the loop; skipping "small" sends is the blind spot.',
        [['Logs spends the same day', false], ['Reviews history every Sunday', false], ['Skips logging "small" e-wallet sends', true], ['Adjusts next week’s plan', false]]),
      ab('Allocate a tracked weekly allowance.', 2, '₱500 weekly allowance: needs, wants, savings.', 'Needs lead, savings keeps its line, wants take the remainder — all visible on the weekly list.',
        500, 0,
        [['Needs', 0, 500], ['Wants', 0, 500], ['Savings', 0, 500]],
        [[300, 340], [80, 100], [80, 100]]),
    ],
    'm3'),
];

const M4_LESSONS = [
  newLesson('pf-l15-saving-for-big-purchases', 'Saving for Big Purchases', 'Fund the price before the purchase.',
    'A big purchase — a phone, a bike, tuition — does not need debt; it needs a date and a division. A sinking fund saves a fixed amount monthly toward a known item: a ₱6,000 laptop due in eight months is simply ₱750 a month, kept in a labeled envelope or separate savings. Compare that with installments: the same laptop at ₱900 monthly for eight months costs ₱7,200 — ₱1,200 paid for the privilege of impatience. The rules are plain. Save on schedule, keep the fund somewhere safe and separate, buy in cash when it is full, and do not raid it halfway for milk tea. If a genuinely better deal appears early, compare it honestly — the plan can bend, but the borrowing never has to start.',
    [['wallet', 'A sinking fund is a labeled, separate, steady monthly deposit.'], ['calendar', 'A ₱6,000 laptop in eight months is just ₱750 monthly.'], ['cash', 'Buy in cash when the fund is full — no installment interest ever.']],
    ['Define a sinking fund', 'Compare saving with installment costs', 'Protect the fund until it is full'],
    [
      mc('Define a sinking fund.', 1, 'What is a sinking fund?', 'A fixed monthly saving toward a known purchase — the price divided by the months.',
        ['Saving a fixed amount monthly toward a known purchase', 'Spending first, saving backwards', 'Borrowing for gadgets', 'Ignoring goals'], 0),
      tf('Compare cash saving with installments.', 2, 'A ₱9,000 phone saved for six months beats ₱1,500 monthly installments.', 'Six installments of ₱1,500 is ₱9,000 plus interest — the cash route pays the price only.', true),
      mc('Compute a monthly fund line.', 2, 'For a ₱6,000 laptop contribution due in eight months, the monthly saving is about…', '₱6,000 ÷ 8 = ₱750 monthly — the fund line.',
        ['₱750', '₱100', '₱2,000', '₱0'], 0),
      sc('Fund a goal without debt.', 2, 'Which plan funds it without debt?',
        '₱500 × 6 = ₱3,000, funded monthly and bought in cash — no interest anywhere.',
        'Mira wants ₱3,000 headphones in six months.',
        ['₱500 monthly into a labeled envelope', 'Installment at 2.5% monthly', 'Hoping a relative gifts it', 'Borrowing from three friends'], 0,
        ['Divide the price by the months and save on schedule.', 'Installments add interest to the same item.', 'Hoping is not a funding plan.', 'Three friends is debt with friendship risk.']),
      mc('Place the fund safely.', 1, 'Where should a sinking fund live?', 'Safe and separate — so daily spending cannot reach it by accident.',
        ['Somewhere safe and separate, like savings', 'Inside the daily spending wallet', 'In a hype coin', 'In a school desk drawer'], 0),
      wb('Recall how big prices get smaller.', 1, 'Complete the sinking-fund line.', 'Divide the price by the months and the mountain becomes steps.',
        'A sinking fund turns a big price into ___ monthly bits.', ['small', 'scary', 'lucky', 'borrowed'], 0),
      pc('Match the piggy picture to a sinking fund.', 1, '🐷', 'Growing toward one known purchase', 'yellow',
        'The piggy bank pictures a sinking fund: steady deposits aimed at one known price.', ['Sinking fund', 'Emergency fund', 'Lottery pot', 'Credit limit'], 0),
      mp('Match purchase-funding terms.', 2, 'Match each term to its meaning.',
        'The planned route, the interest route, and the surprises-only fund.',
        [['Sinking fund', 'Planned saving for a known purchase'], ['Installment', 'Debt paid monthly with interest'], ['Emergency fund', 'For surprises, not gadgets']]),
      sb('Sort funded-by-plan from funded-by-debt.', 1, 'Funded by plan or funded by debt?', 'Envelopes and cash purchases are plan-funded; installments and borrowed money are debt-funded.',
        ['Funded by plan', 'Funded by debt'],
        [['₱500 monthly envelope for a phone', 0], ['Cash saved for school shoes', 0], ['A 24%-yearly installment gadget', 1], ['Borrowed concert money', 1]]),
      os('Sequence the sinking-fund plan.', 2, 'Arrange the fund plan.', 'Item and price, date, division, then save and buy in cash.',
        ['Pick the item and price', 'Set the target date', 'Divide into monthly amounts', 'Save on schedule and buy in cash']),
      cr('Answer the installment shortcut.', 2,
        'Installment na lang! Mas madali — ₱1,500 kada buwan!',
        'Kuya Rei',
        ['₱1,500 monthly is a 12-month debt costing more than cash', 'Sure, install everything', 'Borrow more for the warranty'], 0,
        ['"Easier" monthly payments quietly add interest to every purchase.', 'Installing everything makes interest a lifestyle.', 'Borrowing more deepens the same trap.']),
      sw('Sort debt routes from saving routes.', 1, 'Debt route or saving route?', 'Interest-bearing monthly plans are debt; envelopes and cash buys are saving.',
        'Debt route', 'Saving route',
        [['A 24%-yearly installment', true], ['A six-month cash plan', false], ['Borrowed gadget money', true], ['A labeled monthly envelope', false], ['A one-click credit purchase', true]]),
      sc('Handle an early deal honestly.', 2, 'What is the plan-smart option?',
        'Compare the deal against the plan; never top up a fund with debt to grab a discount.',
        'Jem saves ₱400 monthly for a ₱4,800 bike — twelve months. In month four, a ₱3,900 sale appears.',
        ['Wait and compare — the plan completes safely', 'Empty the fund and top up with debt', 'Cancel the goal', 'Borrow ₱3,500 instantly'], 0,
        ['The plan can bend after honest comparison — debt is never the required topping.', 'Debt-topping defeats the whole point of the fund.', 'Canceling a nearly funded goal wastes four months.', 'Instant borrowing is the interest trap.']),
      si('Find the fund raid.', 2, 'Jem’s fund: tap the raid.',
        'Monthly deposits, safe keeping, and cash purchase are the plan; mid-way milk-tea raids are the leak.',
        [['Sets ₱500 monthly for headphones', false], ['Spends the fund on milk tea mid-way', true], ['Keeps the fund in savings', false], ['Buys in cash when funded', false]]),
      vc('Compare cash and installment totals.', 2, 'Which route pays less for the same laptop?',
        'Cash totals ₱6,000; installments total ₱7,200 — ₱1,200 paid for impatience.',
        [
          { id: 'o0', label: 'Cash route', spec: { layout: 'slide', title: 'Cash route', body: '₱750 × 8 months → ₱6,000 laptop, zero interest.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
          { id: 'o1', label: 'Installment', spec: { layout: 'slide', title: 'Installment', body: '₱900 × 8 months → ₱7,200 total, same laptop.', bg: DARK, fg: LIGHT, accent: 'd9534f' } },
        ], 0),
    ],
    'm4'),
  newLesson('pf-l16-protection-basics', 'Protection Basics', 'Cover the disaster before chasing growth.',
    'Before any investment deserves a peso, protection deserves one first. Protection is money arranged so one disaster cannot erase years of work: an emergency fund for surprises, health coverage for hospital bills. In the Philippines, PhilHealth provides basic national health coverage, many employers add HMOs, and private health insurance fills larger gaps. The order matters: emergency fund first, basic coverage second, and only then growth investing. Why? Because one uninsured hospital stay can wipe out a whole portfolio — protection is the floor the growth stands on. Insurance is not an investment: it pays when things go wrong, which is a different job from growing money. Anyone selling "insurance with guaranteed returns" is mixing two products; check each job separately.',
    [['shield-checkmark', 'Protection means one disaster cannot erase your progress.'], ['heart', 'PhilHealth, an HMO or a small health plan covers the big bills.'], ['git-branch', 'Insurance and investing are different jobs — never mix their promises.']],
    ['Explain what protection does', 'Order protection before growth', 'Spot mixed-product pitches'],
    [
      mc('Define what insurance does.', 1, 'What does insurance mainly do?', 'It pays for big losses you could not cover alone — the disaster floor.',
        ['Pays for big losses you cannot cover alone', 'Guarantees investment returns', 'Doubles your savings', 'Replaces budgeting'], 0),
      tf('Order protection before growth.', 1, 'Protection comes before investing in the money-order checklist.', 'Emergency fund, then coverage, then growth — one hospital bill can erase an unprotected portfolio.', true),
      mc('Spot a protection product.', 1, 'Which is a protection product?', 'Health insurance pays for medical costs — the classic protection product.',
        ['Health insurance', 'A meme coin', 'A raffle ticket', 'A group-buy gadget'], 0),
      sc('Close a coverage gap.', 2, 'What closes that gap?',
        'Coverage sized to real hospital costs protects the ₱20,000 — lottery and hype do not pay bills.',
        'Lolo has no health coverage and ₱20,000 savings; a hospital stay could cost ₱80,000.',
        ['Health insurance sized to real hospital costs', 'More lottery tickets', 'A hype investment', 'Skipping checkups'], 0,
        ['Insurance covers the gap savings cannot.', 'Lotteries pay once in a lifetime — bills come weekly.', 'Hype investments add risk to risk.', 'Skipping checkups makes the bill bigger.']),
      mc('Pick the first affordable protection.', 1, 'What is the first protection most young earners can afford?', 'Basic health coverage — PhilHealth, an HMO through work, or a small private plan.',
        ['Basic health coverage through PhilHealth or an HMO', 'Yacht insurance', 'Five credit cards', 'Nothing at all'], 0),
      wb('Recall what keeps coverage alive.', 1, 'Complete the insurance term.', 'The premium is the regular payment that keeps the coverage standing.',
        'Insurance is a ___ you pay so a disaster cannot wipe you out.', ['premium', 'prize', 'gift', 'coupon'], 0),
      pc('Match the shield picture to insurance.', 1, '🛡️', 'Shield against big losses', 'lavender',
        'The shield pictures insurance: standing between you and the one disaster you could not afford.', ['Insurance', 'Lottery', 'Installment', 'Vlogging'], 0),
      mp('Match protection terms to meanings.', 2, 'Match each term to its meaning.',
        'What you pay, what they cover, and the national program most Filipinos start with.',
        [['Premium', 'The regular payment that keeps coverage alive'], ['Coverage', 'What the insurer will pay for'], ['PhilHealth', 'The national health insurance program']]),
      sb('Sort protection from growth tools.', 1, 'Protection or growth tool?', 'Insurance and buffers protect; funds and savings accounts grow.',
        ['Protection', 'Growth tool'],
        [['Health insurance', 0], ['An emergency fund', 0], ['An index fund', 1], ['A savings account', 1]]),
      os('Sequence the protection-first order.', 2, 'Arrange the protection-first order.', 'Buffer, coverage, growth, yearly review — the floor before the ladder.',
        ['Build the emergency fund', 'Get basic health coverage', 'Then invest for growth', 'Review coverage yearly']),
      cr('Untangle the "insurance = investment" pitch.', 2,
        'They say insurance is investment — look at the guarantee!',
        'Tita Joy',
        ['Protection and investing are different jobs — keep them separate', 'Buy everything they sell', 'Insurance doubles money yearly'], 0,
        ['Insurance pays when things go wrong; investments grow when things go right — different jobs.', 'Buying unparsed bundles is how mixed pitches win.', 'Nothing doubles yearly with a guarantee.']),
      sw('Sort protection tools from growth tools.', 1, 'Protection or growth tool?', 'Insurance, buffers, and PhilHealth protect; funds and schedules grow.',
        'Protection', 'Growth tool',
        [['Health insurance', true], ['An index fund', false], ['An emergency fund', true], ['Peso-cost averaging', false], ['PhilHealth', true]]),
      sc('Order a young earner\'s first moves.', 2, 'What comes before his first fund investment?',
        'Buffer plus coverage first: then the investments stand on a floor instead of a wish.',
        'Ben is 22, healthy, and wants to start investing.',
        ['A small emergency fund and basic health coverage', 'Leverage', 'A meme-coin portfolio', 'Five insurance policies at once'], 0,
        ['The floor comes first — then growth has something to stand on.', 'Leverage multiplies losses, not floors.', 'Meme coins are the opposite of a floor.', 'Five policies at once is overbuying before basics.']),
      si('Find the mixed-product trap.', 2, 'Ben’s setup: tap the trap.',
        'Buffers, PhilHealth, and investing after coverage are sound; the "guaranteed double" insurance-investment hybrid is the mixed pitch.',
        [['Keeps an emergency fund first', false], ['Buys a "guaranteed double" insurance-investment hybrid', true], ['Enrolls in PhilHealth', false], ['Invests monthly after coverage', false]]),
      vc('Compare two money orders.', 2, 'Which order protects first?',
        'Order A builds the floor before the ladder; Order B puts growth on top of nothing.',
        [
          { id: 'o0', label: 'Order A', spec: { layout: 'poster', title: 'Order A', body: 'Emergency fund → health coverage → investing.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
          { id: 'o1', label: 'Order B', spec: { layout: 'poster', title: 'Order B', body: 'Investing first → insurance someday → hope.', bg: DARK, fg: LIGHT, accent: 'd9534f' } },
        ], 0),
    ],
    'm4'),
  newLesson('pf-l17-money-life-stages', 'Money Across Life Stages', 'Your plan grows up with you.',
    'Money plans are not one-size-fits-all because life is not one-size-fits-all. The student stage runs on allowance: goals are modest and reachable — a ₱500 emergency cushion, a snack envelope, a small weekly savings line. The first-job stage brings a salary, and with it new lines: a bigger savings share, a household contribution, maybe a first insurance. The family stage shares the plan with more people and bigger needs. Two habits carry across every stage. First, save a fixed share of whatever comes in — 10% of an allowance and 20% of a salary are the same discipline at different sizes. Second, when life shifts, rebuild the plan for the new stage instead of stretching an old one. A stage-fit plan feels small but works; a copied executive budget on student money just fails.',
    [['school', 'Student stage: allowance-sized goals — a cushion, an envelope, a small line.'], ['briefcase', 'First-job stage: salary lines, household share, first insurance.'], ['repeat', 'Save a fixed share at every stage — the discipline stays, the size changes.']],
    ['Match goals to life stages', 'Rebuild plans when life shifts', 'Keep the fixed-share habit across stages'],
    [
      mc('Name what changes between stages.', 1, 'What changes most between student life and first-job life?', 'The income size and the goals it can realistically fund.',
        ['Income size and the goals it can fund', 'The rules of arithmetic', 'The existence of money', 'Nothing at all'], 0),
      tf('Include family lines at first job.', 1, 'A first-salary plan should include help for family and your own savings.', 'The first-job plan typically carries both: a household line and a personal savings share.', true),
      mc('Pick a stage-fit student goal.', 1, 'Which goal fits the student stage best?', 'Allowance-sized goals: a small cushion, a snack envelope, a weekly line.',
        ['A ₱500 emergency cushion', 'A retirement condo fund', 'Business franchising', 'Yacht savings'], 0),
      sc('Upgrade the plan at graduation.', 2, 'What should her plan do?',
        'Scale the lines to the new income — same discipline, bigger numbers, stage-fit goals.',
        'Ria graduates next year; her allowance becomes a salary.',
        ['Scale every line up, keeping savings as a fixed share', 'Spend it all — she earned it', 'Keep the student plan frozen forever', 'Lend it all out'], 0,
        ['The share stays, the pesos grow, the goals graduate with her.', 'Spending it all restarts the leak at a bigger size.', 'Frozen plans underserve the new stage.', 'Lending everything is not a plan.']),
      mc('Name the constant across stages.', 1, 'Which habit carries across every life stage?', 'A fixed share saved from whatever comes in — the one discipline that scales.',
        ['Saving a fixed share of whatever comes in', 'Borrowing weekly', 'Zero tracking', 'Hype chasing'], 0),
      wb('Recall what shifts the plan.', 1, 'Complete the stage line.', 'Income, needs, and goals all move when the stage moves.',
        'Each life ___ changes your income and your goals.', ['stage', 'mood', 'horoscope', 'outfit'], 0),
      pc('Match the graduation picture to the student stage.', 1, '🎓', 'Student money, small but planned', 'sky',
        'The graduation cap pictures the student stage: allowance-sized money, planned seriously.', ['Student budget', 'Executive plan', 'Retirement fund', 'Business loan'], 0),
      mp('Match stages to their money shape.', 2, 'Match each stage to its money shape.',
        'Allowance, salary with family lines, and shared household planning.',
        [['Student stage', 'Allowance-sized goals'], ['First-job stage', 'Salary lines plus family share'], ['Family stage', 'Shared household planning']]),
      sb('Sort goals by stage.', 1, 'Student-stage or first-job goal?', 'Cushions and snack envelopes fit allowance money; coverage and household lines fit salaries.',
        ['Student-stage goal', 'First-job goal'],
        [['A ₱500 emergency cushion', 0], ['A weekend snack budget', 0], ['PhilHealth plus a first insurance', 1], ['A salary share for family', 1]]),
      os('Sequence adapting to a new stage.', 2, 'Arrange the stage shift.', 'Notice, list, size, rebuild — the plan grows up with you.',
        ['Notice your life stage', 'List its real income', 'Set stage-sized goals', 'Rebuild the plan when life shifts']),
      cr('Answer the spend-it-all celebration.', 2,
        'First salary! Spend it all, save next year!',
        'Kuya Marco',
        ['Set the saving share on day one — raises follow habits', 'Spend everything forever', 'Borrow to celebrate bigger'], 0,
        ['The first salary sets the habit the raises will multiply — start the share immediately.', 'Spending-it-all forever is just the leak at scale.', 'Borrowed celebration is debt with confetti.']),
      sw('Sort goals by stage.', 1, 'Student stage or first-job stage?', 'Allowance items are student-stage; salary lines and coverage are first-job.',
        'Student stage', 'First-job stage',
        [['A ₱500 cushion goal', true], ['A fixed salary savings share', false], ['A weekly allowance plan', true], ['A household contribution line', false], ['A snack envelope', true]]),
      sc('Scale the savings share.', 2, 'What happens to the 20% savings share?',
        'The share stays 20%; the pesos double with the income — discipline scales, amounts grow.',
        'Jun’s income doubles when his student gigs become a first salary.',
        ['It doubles in pesos, same in share', 'It disappears', 'It becomes a want line', 'It gets replaced by debt'], 0,
        ['20% of double is double the pesos — the habit untouched.', 'A raise is the worst day to drop saving.', 'Savings is never a want line.', 'Debt replacing savings is the leak speaking.']),
      si('Find the stage mismatch.', 2, 'Jun’s plan: tap the mismatch.',
        'Fixed shares, family lines, and rebuilt plans fit the stage; celebrity portfolios do not fit student money.',
        [['Keeps a fixed savings share', false], ['Copies a celebrity’s portfolio at stage one', true], ['Adds a family line at first job', false], ['Rebuilds the plan after graduation', false]]),
      vc('Compare stage-fit and copy-paste plans.', 2, 'Which plan actually works on ₱2,000 income?',
        'Stage-fit plans size every line to real income; copy-paste executive budgets just fail.',
        [
          { id: 'o0', label: 'Stage-fit plan', spec: { layout: 'poster', title: 'Stage-fit plan', body: '₱500 cushion, snack envelope, ₱20 weekly savings.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
          { id: 'o1', label: 'Copy-paste plan', spec: { layout: 'poster', title: 'Copy-paste plan', body: 'Executive budget with ₱20,000 lines on ₱2,000 income.', bg: DARK, fg: LIGHT, accent: 'd9534f' } },
        ], 0),
    ],
    'm4'),
  newLesson('pf-l18-your-money-system', 'Your Money System', 'Plan, track, review — then repeat.',
    'Everything in this course fits into one small system you can run in ten minutes a week. The plan: income written down, every peso assigned a line — needs first, savings with its own line, wants with the remainder, goals with amounts and dates. The tracking: every spend logged the same day, one list covering e-wallet and cash. The review: ten minutes every Sunday — compare the plan to what actually happened, adjust the lines, and repeat. When income changes, the plan scales; when life changes, the plan is rebuilt. The system is boring on purpose, and that is its strength: boring, repeated actions are what compound into cushions, funded goals, and debt-free purchases. Missing a week is normal; the system survives because the next Sunday is always waiting.',
    [['clipboard', 'The system: a plan, same-day tracking, and a ten-minute Sunday review.'], ['calendar', 'Missing a week is normal — the next Sunday is always waiting.'], ['trophy', 'Boring, repeated actions are what fund cushions and goals.']],
    ['Assemble the full money system', 'Run the weekly review loop', 'Recover the system after a missed week'],
    [
      mc('Name the system parts.', 1, 'What are the parts of a complete money system?', 'Plan, tracking, review, goals — the loop that repeats weekly.',
        ['Plan, tracking, review, and goals', 'Luck and vibes', 'Apps only', 'Credit lines'], 0),
      tf('Explain why systems beat moods.', 1, 'A system works because it runs on schedule, not on mood.', 'Schedules run on bad days too; moods only run on good ones.', true),
      mc('Place a raise inside the system.', 2, 'Where do new income raises go first?', 'Raises flow into the existing lines first — savings included — before wants expand.',
        ['Into the existing plan’s lines, savings included', 'Straight to wants', 'Into hype coins', 'Nowhere — ignore it'], 0),
      sc('Keep the system alive.', 2, 'What keeps it alive after month two?',
        'The Sunday review is the heartbeat — ten minutes that keeps every other part honest.',
        'Aila’s system: a weekly plan, same-day logging, a Sunday review.',
        ['The Sunday ten-minute review habit', 'Deleting the tracker', 'Waiting for year-end', 'Borrowing to feel rich'], 0,
        ['Reviews catch drift while it is small — that is the whole trick.', 'Deleting the tracker blinds the system.', 'Year-end reviews meet year-long leaks.', 'Borrowing is the opposite of a system.']),
      mc('Define a stickable goal.', 1, 'What makes a goal stick in a system?', 'An amount, a date, and a weekly line feeding it.',
        ['An amount, a date, and a weekly line', 'A wish', 'A vibe', 'A rumor'], 0),
      wb('Recall the weekly ritual.', 1, 'Complete the system line.', 'Ten minutes, once a week — the smallest part with the biggest effect.',
        'My system runs on a weekly ___ that takes ten minutes.', ['review', 'rumor', 'gamble', 'nap'], 0),
      pc('Match the clipboard picture to a money system.', 1, '📋', 'One page, ten minutes weekly', 'mint',
        'The clipboard pictures the whole system on one page, run in ten weekly minutes.', ['Money system', 'Zodiac chart', 'Lottery card', 'Wish list'], 0),
      mp('Match system parts to jobs.', 2, 'Match each part to its job.',
        'The plan assigns, tracking reveals, review adjusts.',
        [['The plan', 'Gives every peso a job'], ['Tracking', 'Shows where pesos actually went'], ['Review', 'Adjusts the plan to real life']]),
      os('Sequence the weekly loop.', 2, 'Arrange the weekly loop.', 'Plan, log, review, adjust — then repeat next week.',
        ['Write income and lines', 'Log spends the same day', 'Review every Sunday', 'Adjust and repeat weekly']),
      sb('Sort system parts from noise.', 1, 'System part or random noise?', 'Plans and reviews are parts; midnight hype buys and unopened apps are noise.',
        ['System part', 'Random noise'],
        [['The weekly plan', 0], ['The Sunday review', 0], ['Midnight hype buys', 1], ['An unopened banking app', 1]]),
      ab('Run the system on ₱800.', 2, 'Aila’s ₱800 weekly system: needs, savings and goals, wants.', 'Needs lead, savings and goals hold their share, wants take the visible remainder.',
        800, 50,
        [['Needs', 0, 800], ['Savings and goals', 0, 800], ['Wants', 0, 800]],
        [[400, 480], [160, 200], [120, 200]]),
      tf('Normalize mid-system adjustments.', 1, 'Adjusting a line after a real-life change is part of the system, not failure.', 'Plans bend so they do not break — the review exists to adjust, not to shame.', true),
      cr('Coach the maintenance wobble.', 2,
        'Maintaining a system is so hard!',
        'Barkada Den',
        ['Ten minutes on Sunday carries the whole week', 'Then abandon everything', 'Systems are for robots'], 0,
        ['The weekly ten minutes is the maintenance cost of the whole system — and it is tiny.', 'Abandoning resets every gain to zero.', 'Systems free humans from daily mood-decisions.']),
      sw('Sort broken systems from working ones.', 1, 'Broken system or working system?', 'No reviews and mood spending break systems; logging, lines, and adjustments keep them working.',
        'Broken system', 'Working system',
        [['No weekly review', true], ['Same-day logging', false], ['A fixed savings line', false], ['Mood-based spending', true], ['Adjusts lines after real changes', false]]),
      sc('Route a windfall through the system.', 2, 'Where does the system send it?',
        'Windfalls follow the plan: savings first, then the planned lines — never the mood.',
        'Migs earns an extra ₱500 from tutoring this week.',
        ['Split per plan: savings first, then planned lines', 'Straight to milk tea', 'All to hype coins', 'Hide it under the mattress'], 0,
        ['The system treats windfalls as plan fuel, not mood fuel.', 'Milk-tea routing is the leak celebrating.', 'Hype coins are the anti-system.', 'Hiding money from your own plan is just untracked money.']),
      si('Find the system break.', 2, 'Migs’s week: tap the break.',
        'Reviews, logs, and adjustments are the loop; two silent weeks without catch-up is the break.',
        [['Keeps the Sunday review', false], ['Logs spends the same day', false], ['Skips tracking for two weeks with no catch-up', true], ['Adjusts lines after tuition changed', false]]),
      vc('Compare a system page with a vibe page.', 2, 'Which page runs a real system?',
        'Page A has parts you can run: lines, dated goals, a review slot. Page B has vibes.',
        [
          { id: 'o0', label: 'System page', spec: { layout: 'poster', title: 'System page', body: 'Income, lines, goals with dates, Sunday review.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
          { id: 'o1', label: 'Vibe page', spec: { layout: 'poster', title: 'Vibe page', body: 'Whatever remains, wherever it lands.', bg: DARK, fg: LIGHT, accent: 'd9534f' } },
        ], 0),
      xm('Write your one-line money system.', 3, 'Mini challenge: write your one-line money system with your income, a savings line, and a weekly review day.', 'Income, savings line, review day — the whole system in one sentence you can reread weekly.',
        '# income, savings line, review day\n',
        [['Has an income amount', '₱\\s?\\d'], ['Has a savings line', '[Ss]av(e|ings)'], ['Has a review day', '[Ss]unday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|[Ww]eekly']],
        '₱600 weekly income — ₱100 savings line, needs first, review every Sunday.'),
    ],
    'm4'),
];

course.modules.push({
  id: 'm3',
  title: 'Earning More, Spending Smart',
  description: 'Grow and guard the money you have: realistic side hustles, spending triggers and the 24-hour rule, planned family sharing, and digital tracking that catches leaks.',
  accent: 'blue',
  lessons: M3_LESSONS.map((l) => l.id),
  objectives: [
    'Start a realistic side hustle around school or work',
    'Recognize spending triggers and defuse them',
    'Track e-wallet and cash spending in one weekly list',
  ],
  exam: {
    questionCount: 10,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 40,
    blueprint: [{ topicId: TOPIC, count: 10 }],
  },
});
course.modules.push({
  id: 'm4',
  title: 'Planning for Bigger Goals',
  description: 'Level up the plan: sinking funds for big purchases, protection before growth, money across life stages, and one repeatable weekly money system.',
  accent: 'mint',
  lessons: M4_LESSONS.map((l) => l.id),
  objectives: [
    'Fund big purchases with sinking funds instead of debt',
    'Put protection before growth investing',
    'Run a weekly plan-track-review money system',
  ],
  exam: {
    questionCount: 10,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 40,
    blueprint: [{ topicId: TOPIC, count: 10 }],
  },
});
course.lessons.push(...M3_LESSONS, ...M4_LESSONS);

writeFileSync(file, JSON.stringify(course, null, 2) + '\n');
console.log(`personal-finance-foundations patched: ${course.lessons.length} lessons, ${course.modules.length} modules`);
