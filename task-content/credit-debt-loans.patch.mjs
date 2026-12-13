#!/usr/bin/env node
/**
 * Expansion patch: credit-debt-loans
 *
 * 1. Sets contentVersion: 2 (required so the spec course may grow past 9
 *    lessons; the "expected at least 4 units" gate is unconditional for new
 *    courses). Two pre-existing questions carried xp 20 which v2 caps at 15 —
 *    those are clamped to 15 and logged (numeric-only deviation).
 * 2. Appends 8 interactive questions (i3..i10) to each of the 9 existing
 *    lessons (never touching the base five or their order).
 * 3. Adds 2 new units:
 *      m3 "Credit Scores and Records" (cd-l10..cd-l13)
 *      m4 "Borrowing for Life Goals"  (cd-l14..cd-l17)
 *    4 lessons each (4 x 3 multiple_choice keeps the 10-question module exam
 *    blueprint feasible under the v2 "max 3 mc per lesson" cap), 15 questions
 *    per lesson (q1..q5 + i1..i10), fully game-varied.
 * Existing questions are never modified (except the 2 xp clamps), reordered
 * or removed; courseExam is untouched.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const courseId = 'credit-debt-loans';
const TOPIC = 't-credit-debt';
const FILE = join(ROOT, 'data', 'courses', `${courseId}.json`);
const course = JSON.parse(readFileSync(FILE, 'utf8'));
const XP = { 1: 10, 2: 12, 3: 15 };

// ---------------------------------------------------------------- guards
if (course.contentVersion === 2) throw new Error('course already expanded — aborting');
if (course.modules.length !== 2) throw new Error(`expected 2 modules, found ${course.modules.length}`);
if (course.lessons.length !== 9) throw new Error(`expected 9 lessons, found ${course.lessons.length}`);
for (const l of course.lessons) {
  if (l.questions.length !== 7) throw new Error(`${l.id}: expected 7 questions, found ${l.questions.length}`);
}

course.contentVersion = 2;

// v2 caps xp at 5-15; two pre-existing questions carry 20. Numeric-only clamp,
// logged as a deviation. Content, ids and order are untouched.
const xpClamped = [];
for (const l of course.lessons) {
  for (const q of l.questions) {
    if (q.xp > 15) { xpClamped.push(`${q.id}: ${q.xp}->15`); q.xp = 15; }
  }
}

// ---------------------------------------------------------------- builders
const ans = (lid, slug, texts) => texts.map((text, k) => ({ id: `${lid}-${slug}-a${k}`, text }));
function base(lid, m, slug, lo, d, type, prompt, explanation, extra) {
  const q = {
    id: `${lid}-${slug}`, courseId, moduleId: m, lessonId: lid, topicId: TOPIC,
    learningObjective: lo, type, difficulty: d, prompt, explanation, xp: XP[d],
  };
  return Object.assign(q, extra);
}
const mc = (lid, m, slug, d, lo, _d, prompt, expl, texts, correct) => {
  const answers = ans(lid, slug, texts);
  return base(lid, m, slug, lo, d, 'multiple_choice', prompt, expl, { answers, correctAnswerId: answers[correct].id });
};
const tf = (lid, m, slug, d, lo, _d, prompt, expl, correct) =>
  base(lid, m, slug, lo, d, 'true_false', prompt, expl, { correctAnswer: correct });
const sc = (lid, m, slug, d, lo, scenario, prompt, expl, opts, correct) => {
  const answers = ans(lid, slug, opts.map((o) => o.t));
  const consequences = {};
  opts.forEach((o, k) => { consequences[answers[k].id] = o.con; });
  return base(lid, m, slug, lo, d, 'scenario_choice', prompt, expl, { scenario, answers, correctAnswerId: answers[correct].id, consequences });
};
const pf = (lid, m, slug, d, lo, _d, emoji, caption, scene, texts, correct) => {
  const answers = ans(lid, slug, texts);
  return base(lid, m, slug, lo, d, 'picture_flashcard', 'Which term matches the picture?',
    'The picture stands for the term — a visual anchor you can recall when the real thing sits in front of you.',
    { emoji, caption, scene, answers, correctAnswerId: answers[correct].id });
};
const pairs = (lid, m, slug, d, lo, _d, prompt, expl, list) => {
  const left = list.map(([t], k) => ({ id: `${lid}-${slug}-l${k}`, text: t }));
  const right = list.map(([, t], k) => ({ id: `${lid}-${slug}-r${k}`, text: t }));
  const correctPairs = list.map((_, k) => ({ leftId: left[k].id, rightId: right[k].id }));
  return base(lid, m, slug, lo, d, 'match_pairs', prompt, expl, { left, right, correctPairs });
};
const wb = (lid, m, slug, d, lo, expl, sentence, chips, correct) => {
  const bank = chips.map((text, k) => ({ id: `${lid}-${slug}-w${k}`, text }));
  return base(lid, m, slug, lo, d, 'word_bank', 'Tap the word that completes the sentence.', expl, { sentence, bank, correctWordIds: [bank[correct].id] });
};
const osq = (lid, m, slug, d, lo, prompt, expl, texts) => {
  const steps = texts.map((text, k) => ({ id: `${lid}-${slug}-s${k}`, text }));
  return base(lid, m, slug, lo, d, 'order_steps', prompt, expl, { steps, correctOrder: steps.map((s) => s.id) });
};
const sb = (lid, m, slug, d, lo, _d, prompt, expl, labels, items) => {
  const buckets = labels.map((label, k) => ({ id: `${lid}-${slug}-b${k}`, label }));
  const its = items.map(([text, b], k) => ({ id: `${lid}-${slug}-t${k}`, text, bucketId: buckets[b].id }));
  return base(lid, m, slug, lo, d, 'sort_buckets', prompt, expl, { buckets, items: its });
};
const swipe = (lid, m, slug, d, lo, leftLabel, rightLabel, _d, expl, cards) =>
  base(lid, m, slug, lo, d, 'swipe_cards', `Swipe each card: ${leftLabel.toLowerCase()} or ${rightLabel.toLowerCase()}?`, expl,
    { leftLabel, rightLabel, cards: cards.map(([text, correct], k) => ({ id: `${lid}-${slug}-c${k}`, text, correct })) });
const chat = (lid, m, slug, d, lo, expl, messages, opts, correct) => {
  const options = opts.map((o, k) => ({ id: `${lid}-${slug}-o${k}`, text: o.t }));
  const consequences = {};
  opts.forEach((o, k) => { consequences[options[k].id] = o.con; });
  return base(lid, m, slug, lo, d, 'chat_reply', 'Reply to the message. Pick the response that handles it best.', expl,
    { messages: messages.map(([from, text]) => ({ from, text })), options, correctAnswerId: options[correct].id, consequences });
};
const spot = (lid, m, slug, d, lo, prompt, expl, chunks) =>
  base(lid, m, slug, lo, d, 'spot_the_issue', prompt, expl,
    { chunks: chunks.map(([text, isIssue], k) => ({ id: `${lid}-${slug}-h${k}`, text, isIssue })) });
const mini = (lid, m, slug, lo, prompt, expl, starter, checks, sample) =>
  base(lid, m, slug, lo, 3, 'mini_challenge', prompt, expl, { xp: 15, starter, checks, sampleSolution: sample });

// =================================================================
// PART 1 — append 8 interactive questions (i3..i10) to existing lessons
// =================================================================
const findLesson = (id) => {
  const l = course.lessons.find((x) => x.id === id);
  if (!l) throw new Error(`missing lesson ${id}`);
  if (l.questions.length !== 7) throw new Error(`${id}: expected 7 existing questions, found ${l.questions.length}`);
  return l;
};

// ---------- cd-l01-what-is-credit ----------
findLesson('cd-l01-what-is-credit').questions.push(
  pf('cd-l01-what-is-credit', 'm1', 'i3', 1, 'Recognize credit in a picture.', 1, '💳', 'Swipe now, pay monthly', 'mint',
    ['Installment credit', 'Free grocery', 'Lottery win', 'Fare refund'], 0),
  tf('cd-l01-what-is-credit', 'm1', 'i4', 1, 'Classify installment buying as credit.', 1,
    'Using an installment plan for a rice cooker is still a form of credit.', 'Goods now, payments later — that is credit even without a bank loan.', true),
  pairs('cd-l01-what-is-credit', 'm1', 'i5', 1, 'Tell credit situations from cash ones.', 1, 'Match each situation to the idea it shows. Tap a card, then its match.', 'Taking goods now and paying over time is credit; money paid on the spot is cash.', [
    ['₱8,000 appliance paid over six months', 'Credit with interest'],
    ['Fishballs bought with pocket coins', 'Cash purchase'],
    ['₱500 from a cousin, returned as ₱550', 'Informal credit'],
  ]),
  sc('cd-l01-what-is-credit', 'm1', 'i6', 2, 'Choose the credit response that fits an urgent need.',
    "Lola Emma's freezer dies the night before market day. Savings cover only half of a replacement.",
    'What is the most sensible use of credit here?', 'Choose the borrowing that fits the need and the budget.', [
      { t: 'A small written installment that fits next month\u2019s budget', con: 'Right — credit serves urgent, budgeted needs without piling on risky charges.' },
      { t: 'Borrowing from three loan apps at once', con: 'Stacking lenders multiplies charges and due dates — that invites overborrowing.' },
      { t: 'Waiting a month while the stock spoils', con: 'Delaying a genuine income need can cost more than a small, well-chosen installment.' },
      { t: 'Accepting an offer with no written terms', con: 'Unwritten terms hide the true cost — the lesson on predatory lending starts there.' },
    ], 0),
  osq('cd-l01-what-is-credit', 'm1', 'i7', 2, 'Sequence a smart installment purchase.', 'Arrange the smart installment purchase in order.', 'Budget first, read everything, compare once more, then set the reminder before you sign.', [
    'Check the monthly payment fits the budget',
    'Read the full terms and total cost',
    'Compare one more offer before deciding',
    'Set the due-date reminder before signing',
  ]),
  pf('cd-l01-what-is-credit', 'm1', 'i8', 1, 'Name what borrowing adds over time.', 1, '🌡️', 'What borrowing adds over time', 'coral',
    ['Interest', 'Discount', 'Rebate', 'Tip'], 0),
  swipe('cd-l01-what-is-credit', 'm1', 'i9', 1, 'Classify everyday moves as credit or cash.', 'Credit move', 'Cash move', 1, 'Credit takes goods or money now against a promise to pay; cash settles on the spot.', [
    ['Phone taken home on an installment plan', true],
    ['Jeepney fare paid from coins', false],
    ['Groceries paid from a wallet balance', false],
    ['Appliance bought with monthly payments', true],
    ['Load purchased with a GCash balance', false],
  ]),
  spot('cd-l01-what-is-credit', 'm1', 'i10', 2, 'Spot the credit mistake in a plan.', 'Which line hides a credit mistake?', 'Credit works when one plan stays inside one budget — a second plan "just in case" doubles the promise.', [
    ['Jay-R budgets ₱900 monthly for the phone plan.', false],
    ['He keeps a ₱900 cushion untouched for emergencies.', false],
    ['He signs a second identical plan "just in case".', true],
    ['He tracks the due date on his calendar.', false],
  ]),
);

// ---------- cd-l02-how-interest-works ----------
findLesson('cd-l02-how-interest-works').questions.push(
  pf('cd-l02-how-interest-works', 'm1', 'i3', 1, 'Name the price of borrowing.', 1, '🌡️', 'The price of borrowing, in percent', 'lavender',
    ['Interest', 'Discount', 'Salary', 'Change'], 0),
  wb('cd-l02-how-interest-works', 'm1', 'i4', 1, 'Recall what simple interest computes on.', 'Simple interest always computes on the amount you originally borrowed.', 'Simple interest is computed on the ___ amount every period.',
    ['original', 'smallest', 'newest', 'average'], 0),
  sc('cd-l02-how-interest-works', 'm1', 'i5', 2, 'Show how time changes simple-interest cost.',
    'Mang Tony borrows ₱2,000 at 5 percent simple interest per month.',
    'Which choice shows he understands how time raises cost?', 'Every extra month adds another charge on the original amount.', [
      { t: 'He repays early because every extra month adds 5 percent', con: 'Right — with simple interest, time is money: each month adds another charge on the original.' },
      { t: 'He stretches the term to feel affordable monthly', con: 'A longer term shrinks the monthly peso but grows the total interest paid.' },
      { t: 'He assumes interest is charged once, ever', con: 'Simple interest repeats every period until the loan is settled.' },
      { t: 'He ignores the rate and checks only the app rating', con: 'The rate is the price tag of borrowing — ignoring it hides the true cost.' },
    ], 0),
  tf('cd-l02-how-interest-works', 'm1', 'i6', 1, 'State how simple interest is computed.', 1,
    'With simple interest, the charge is computed on the original amount each period.', 'That steady base is why the charge grows in equal steps as time passes.', true),
  pairs('cd-l02-how-interest-works', 'm1', 'i7', 1, 'Match each loan part to its meaning.', 1, 'Match each part of a loan to what it means. Tap a card, then its match.', 'Principal, rate and time are the three levers of simple interest.', [
    ['₱1,000 principal', 'The original amount owed'],
    ['5 percent per month', 'The price of borrowing'],
    ['Borrowing for a longer time', 'Total interest grows'],
  ]),
  osq('cd-l02-how-interest-works', 'm1', 'i8', 2, 'Sequence the simple-interest computation.', 'Arrange the simple-interest computation in order.', 'Principal first, then rate, then months, then add them up for the total.', [
    'Write the principal, say ₱1,000',
    'Multiply it by the 5 percent monthly rate',
    'Multiply that charge by the number of months',
    'Add the interest to the principal for the total',
  ]),
  swipe('cd-l02-how-interest-works', 'm1', 'i9', 2, 'Sort cost factors by direction.', 'Costs more', 'Costs less', 1, 'Longer time, higher rates and late payments raise cost; early payment and smaller principal lower it.', [
    ['Borrowing twice as long', true],
    ['A higher monthly rate', true],
    ['Paying off the loan early', false],
    ['A smaller principal', false],
    ['Skipping a payment month', true],
  ]),
  spot('cd-l02-how-interest-works', 'm1', 'i10', 3, 'Spot the misread of simple interest.', 'Which line misreads simple interest?', 'Simple interest never moves its base: the charge is always computed on the original amount.', [
    ['Liza borrowed ₱4,000 in sample terms.', false],
    ['She pays 5 percent monthly on the original amount.', false],
    ['After paying half, she says interest now applies only to the rest.', true],
    ['She totals her repayments to see the full cost.', false],
  ]),
);

// ---------- cd-l03-types-of-loans ----------
findLesson('cd-l03-types-of-loans').questions.push(
  pf('cd-l03-types-of-loans', 'm1', 'i3', 1, 'Recognize the cash loan type.', 1, '💸', 'Cash released, repaid monthly', 'yellow',
    ['Personal loan', 'Raffle prize', 'Salary bonus', 'Tax refund'], 0),
  sc('cd-l03-types-of-loans', 'm1', 'i4', 2, 'Match a borrowing need to its loan type.',
    'Ramon must choose how to fund four different needs this quarter.',
    'Which pairing of need and loan type is matched correctly?', 'The purpose points to the loan type: general cash, items, enterprise.', [
      { t: 'New stove for his eatery — business loan', con: 'Right — equipment for an enterprise is exactly what a business loan funds.' },
      { t: 'Market groceries this week — housing loan', con: 'Housing loans fund property, not weekly food runs.' },
      { t: 'Tuition gap — appliance installment plan', con: 'Installment plans attach to items like appliances, not school fees.' },
      { t: 'Phone on launch day — salary loan', con: 'A want dressed as a need; no loan type rescues an impulse.' },
    ], 0),
  tf('cd-l03-types-of-loans', 'm1', 'i5', 1, 'Recall how purchase financing works.', 1,
    'Purchase financing ties the loan directly to the item being bought.', 'The phone or appliance is the loan — you repay for the item while using it.', true),
  wb('cd-l03-types-of-loans', 'm1', 'i6', 1, 'Name the loan built for enterprises.', 'A loan for stock or equipment is called a business loan.', 'A loan for stock or equipment is called a ___ loan.',
    ['business', 'birthday', 'traffic', 'weather'], 0),
  pairs('cd-l03-types-of-loans', 'm1', 'i7', 2, 'Match each loan type to what fits it.', 2, 'Match each loan type to the need it serves best. Tap a card, then its match.', 'Size, purpose and repayment period differ across loan types.', [
    ['Personal or salary loan', 'General cash need'],
    ['Installment plan', 'The item itself'],
    ['Business loan', 'Stock or equipment'],
    ['Borrowing from family', 'Trust, not papers'],
  ]),
  osq('cd-l03-types-of-loans', 'm1', 'i8', 2, 'Sequence the loan-type selection.', 'Arrange the loan-type selection in order.', 'Name the purpose, match the type, check size and period, then compare cost.', [
    'Write down the exact purpose',
    'Match the purpose to a loan type',
    'Check the size and repayment period',
    'Compare the cost before signing',
  ]),
  swipe('cd-l03-types-of-loans', 'm1', 'i9', 1, 'Classify borrowing as formal or informal.', 'Formal loan', 'Informal borrowing', 1, 'Formal loans carry written terms; informal borrowing runs on personal trust.', [
    ['Bank salary loan with printed terms', true],
    ['Store installment plan for a TV', true],
    ['Co-op loan approved at the meeting', true],
    ['₱500 from a cousin, no note', false],
    ['Sari-sari store lista to settle Friday', false],
  ]),
  spot('cd-l03-types-of-loans', 'm1', 'i10', 2, 'Spot the misuse of a loan type.', 'Which line misuses a loan type?', 'Loan types exist for purposes — using one against its purpose wastes its advantage.', [
    ['Grace notes her salary loan repayments start next month.', false],
    ['The appliance installment is tied to the TV itself.', false],
    ['She plans to use the business loan for a birthday feast.', true],
    ['She knows informal borrowing leans on trust.', false],
  ]),
);

// ---------- cd-l04-comparing-loan-costs ----------
findLesson('cd-l04-comparing-loan-costs').questions.push(
  pf('cd-l04-comparing-loan-costs', 'm1', 'i3', 1, 'Find where the true total shows.', 1, '🧾', 'Where the full cost shows', 'sky',
    ['Loan statement', 'Store receipt', 'Payroll slip', 'Fare ticket'], 0),
  wb('cd-l04-comparing-loan-costs', 'm1', 'i4', 1, 'Recall the figure that compares offers truly.', 'The truest comparison adds everything into one figure: the total repayment.', 'Compare offers by adding principal, interest and fees into the ___ repayment.',
    ['total', 'monthly', 'smallest', 'teaser'], 0),
  sc('cd-l04-comparing-loan-costs', 'm1', 'i5', 2, 'Compare two offers using true totals.',
    'Two offers each release ₱5,000. Offer A repays ₱5,750 total. Offer B repays ₱5,400 plus a ₱600 "service fee".',
    'Which comparison approach is smarter?', 'Fees belong in the total — a teaser monthly hides them.', [
      { t: 'Add every fee, then compare the true totals', con: 'Right — A costs ₱5,750, B costs ₱6,000. The fee flips the winner.' },
      { t: 'Pick the smaller advertised monthly', con: 'The teaser monthly hides fees and the total — that is how offers trap borrowers.' },
      { t: 'Pick whichever text message arrives first', con: 'Speed is not a cost figure; the totals decide.' },
      { t: 'Trust the lender who sounds friendlier', con: 'Friendliness is not arithmetic — totals are.' },
    ], 0),
  tf('cd-l04-comparing-loan-costs', 'm1', 'i6', 2, 'Test the smaller-monthly assumption.', 2,
    'A smaller monthly payment always means a cheaper loan.', 'Longer terms shrink the monthly peso while stretching interest — totals can grow.', false),
  pairs('cd-l04-comparing-loan-costs', 'm1', 'i7', 2, 'Match each comparison idea to its meaning.', 2, 'Match each comparison idea to what it really tells you. Tap a card, then its match.', 'Look past the teaser: totals and budgets decide.', [
    ['Longer term', 'Lower monthly, higher total'],
    ['Total repayment', 'The truest cost figure'],
    ['Teaser monthly', 'Can hide fees and add-ons'],
  ]),
  osq('cd-l04-comparing-loan-costs', 'm1', 'i8', 2, 'Sequence an offer comparison.', 'Arrange the offer comparison in order.', 'List the principal, add the extras, compare totals, then test the monthly against the budget.', [
    'List each offer\u2019s principal',
    'Add every interest charge and fee',
    'Compare the total repayments',
    'Check the monthly fits the real budget',
  ]),
  swipe('cd-l04-comparing-loan-costs', 'm1', 'i9', 2, 'Separate smart checks from trap checks.', 'Smart check', 'Trap check', 2, 'Smart checks total everything; trap checks trust teasers and pressure.', [
    ['Comparing total repayments', true],
    ['Choosing by the teaser monthly alone', false],
    ['Asking exactly which fees apply', true],
    ['Signing before reading the terms', false],
    ['Testing the monthly against a bad week', true],
  ]),
  spot('cd-l04-comparing-loan-costs', 'm1', 'i10', 2, 'Spot the missing comparison check.', 'Which line skips a needed check?', 'A cheaper total still fails if the monthly does not fit a slow week of income.', [
    ['Kuya Ronnie writes Offer A: ₱700 × 8 = ₱5,600.', false],
    ['He writes Offer B: ₱950 × 6 = ₱5,700.', false],
    ['He picks A without testing ₱700 against his weekly income.', true],
    ['He adds every fee before deciding.', false],
  ]),
);

// ---------- cd-l05-borrowing-risks ----------
findLesson('cd-l05-borrowing-risks').questions.push(
  pf('cd-l05-borrowing-risks', 'm1', 'i3', 1, 'Name what happens when payments stop.', 1, '💸', 'When debt starts to grow', 'coral',
    ['Default', 'Dividend', 'Deposit', 'Refund'], 0),
  wb('cd-l05-borrowing-risks', 'm1', 'i4', 1, 'Name what a lender can take on default.', 'Collateral is the item a lender can take when repayments fail.', 'If repayments fail, the lender can take the pledged ___.',
    ['collateral', 'celebration', 'screen saver', 'changelog'], 0),
  sc('cd-l05-borrowing-risks', 'm1', 'i5', 2, 'Choose the best response to income risk.',
    'Rey\u2019s delivery income drops for a month and the motorcycle payment will be tight.',
    'What is the best risk response?', 'Act early — missed payments grow debt while quiet hope does not.', [
      { t: 'Contact the lender early and adjust before missing', con: 'Right — early talks can restructure terms before penalties and the record suffer.' },
      { t: 'Skip quietly and hope deliveries recover', con: 'Silence lets penalties stack and the record sour while the debt grows.' },
      { t: 'Borrow from another app to cover it', con: 'New debt for old dues is the overborrowing spiral from the next unit.' },
      { t: 'Sell the motorcycle at panic prices at once', con: 'Panic selling may not even clear the balance — talk to the lender first.' },
    ], 0),
  tf('cd-l05-borrowing-risks', 'm1', 'i6', 1, 'Recall the income test.', 1,
    'Passing the income test means the payment still fits even in a bad week.', 'Loans sized for good weeks only are loans built to fail.', true),
  pairs('cd-l05-borrowing-risks', 'm1', 'i7', 2, 'Match each risk term to its meaning.', 2, 'Match each term to what it means for a borrower. Tap a card, then its match.', 'Naming risks before signing is the cheapest protection there is.', [
    ['Default', 'Payments stop, debt grows'],
    ['Collateral', 'Item the lender can take'],
    ['Income test', 'Payment survives a slow week'],
  ]),
  osq('cd-l05-borrowing-risks', 'm1', 'i8', 2, 'Sequence an income stress test.', 'Arrange the income stress test in order.', 'Take the payment, shrink the income, check survival, shrink the loan if it fails.', [
    'Write down the monthly payment',
    'Picture income cut to a bad month',
    'Check whether the payment still fits',
    'Shrink the loan if it does not',
  ]),
  swipe('cd-l05-borrowing-risks', 'm1', 'i9', 2, 'Classify loan outcomes as risk or benefit.', 'Risk', 'Benefit', 2, 'The same loan can bring both — name which side each outcome sits on.', [
    ['Losing collateral after default', true],
    ['Easier future credit after on-time repayment', false],
    ['Growing penalties when payments stop', true],
    ['Funding an urgent repair today', false],
    ['Stress squeezing the family budget', true],
  ]),
  spot('cd-l05-borrowing-risks', 'm1', 'i10', 1, 'Spot the skipped risk naming.', 'Which line skips risk naming?', 'Risks named before signing are manageable; risks ignored arrive with penalties attached.', [
    ['Tito Louie checks this month\u2019s income is steady.', false],
    ['He never once pictures a slow delivery month.', true],
    ['He knows the motorcycle itself is collateral.', false],
    ['He tested the payment against a bad week.', false],
  ]),
);

// ---------- cd-l06-recognizing-overborrowing ----------
findLesson('cd-l06-recognizing-overborrowing').questions.push(
  pf('cd-l06-recognizing-overborrowing', 'm2', 'i3', 1, 'Name the pattern many lenders create.', 1, '💸', 'Many lenders, one thin wallet', 'lavender',
    ['Overborrowing', 'Overtime', 'Overflow', 'Overdraft'], 0),
  wb('cd-l06-recognizing-overborrowing', 'm2', 'i4', 1, 'Name the loudest overborrowing warning sign.', 'Borrowing to repay borrowing is the loudest warning sign there is.', 'Borrowing from one lender to repay another is a warning ___.',
    ['sign', 'song', 'gift', 'medal'], 0),
  sc('cd-l06-recognizing-overborrowing', 'm2', 'i5', 2, 'Choose the honest first step against overborrowing.',
    'Mila juggles three lenders on different dates and last week borrowed from a fourth app to pay the first.',
    'What is her honest first step?', 'The spiral feeds on vagueness — one list breaks the fog.', [
      { t: 'List every debt, payment and due date in one place', con: 'Right — one honest list turns a spiral into numbers you can attack.' },
      { t: 'Apply to a fifth app for breathing room', con: 'More lenders multiply dues and charges — the spiral tightens.' },
      { t: 'Ignore the smallest lender and hope', con: 'Hope without a list lets penalties grow in the dark.' },
      { t: 'Hide it from the household to avoid worry', con: 'Hidden debt grows faster than shared debt — budgets need the truth.' },
    ], 0),
  tf('cd-l06-recognizing-overborrowing', 'm2', 'i6', 2, 'Recall the debt share rule of thumb.', 2,
    'Debt payments above one third of monthly income is a common warning line.', 'Past that line, essentials start losing to lenders — the crowding signal.', true),
  pairs('cd-l06-recognizing-overborrowing', 'm2', 'i7', 2, 'Match each warning sign to its pattern.', 2, 'Match each sign to the pattern it names. Tap a card, then its match.', 'Warning signs cluster before trouble arrives — learn them while they are quiet.', [
    ['One third of income', 'Debt share warning line'],
    ['New loan for old dues', 'Robbing Peter to pay Paul'],
    ['Essentials bought with debt', 'Budget crowded out'],
  ]),
  osq('cd-l06-recognizing-overborrowing', 'm2', 'i8', 2, 'Sequence the weekly debt share check.', 'Arrange the weekly debt share check in order.', 'List, total, divide, compare — four taps that catch a spiral early.', [
    'List every lender and due date',
    'Total the month\u2019s debt payments',
    'Divide the total by monthly income',
    'Compare the share against one third',
  ]),
  swipe('cd-l06-recognizing-overborrowing', 'm2', 'i9', 1, 'Classify signals as warning or healthy.', 'Warning sign', 'Healthy sign', 1, 'Sort the signals before they sort your budget for you.', [
    ['Food covered by a new loan', true],
    ['Payments fit inside one third of income', false],
    ['Borrowing to repay another lender', true],
    ['One written plan for all dues', false],
    ['Five loan apps open at once', true],
  ]),
  spot('cd-l06-recognizing-overborrowing', 'm2', 'i10', 2, 'Spot the tightening borrowing spiral.', 'Which line shows the spiral tightening?', 'The spiral always announces itself: a new lender appears to serve an old one.', [
    ['Wanda\u2019s salary of ₱12,000 arrives on the 5th.', false],
    ['Her debt payments total ₱4,800 monthly.', false],
    ['She applies to a fourth app to cover the third.', true],
    ['She keeps every due date on one calendar.', false],
  ]),
);

// ---------- cd-l07-debt-repayment-plan ----------
findLesson('cd-l07-debt-repayment-plan').questions.push(
  pf('cd-l07-debt-repayment-plan', 'm2', 'i3', 1, 'Name the date kept like an appointment.', 1, '📅', 'Treated like a fixed appointment', 'mint',
    ['Due date', 'Birthday', 'Rest day', 'Sale day'], 0),
  sc('cd-l07-debt-repayment-plan', 'm2', 'i4', 2, 'Aim an extra payment with the avalanche rule.',
    'Wanda has covered every minimum and has one extra ₱1,000. Debt A charges 10 percent monthly; Debt B charges 3 percent.',
    'Where should the extra ₱1,000 go?', 'Highest rate first — that is the avalanche order from the lesson.', [
      { t: 'Debt A, the 10 percent one', con: 'Right — the extra peso saves the most interest where the rate is highest.' },
      { t: 'Debt B, because it is older', con: 'Age is not a rate — the extra peso saves more at 10 percent than at 3.' },
      { t: 'Split evenly without checking rates', con: 'Even splitting feels fair but saves less than attacking the highest rate.' },
      { t: 'Into a new loan application', con: 'The extra peso already has a job: shrinking the most expensive debt.' },
    ], 0),
  tf('cd-l07-debt-repayment-plan', 'm2', 'i5', 2, 'Weigh the two ordering strategies.', 2,
    'Paying the smallest balance first can keep motivation up even if interest costs more overall.', 'That is the snowball trade-off: quick wins versus maximum interest saved.', true),
  pairs('cd-l07-debt-repayment-plan', 'm2', 'i6', 2, 'Match each plan idea to its meaning.', 2, 'Match each repayment idea to what it does. Tap a card, then its match.', 'One list, one order, one habit — the whole plan in nine words.', [
    ['Highest interest first', 'Avalanche order'],
    ['Smallest balance first', 'Snowball order'],
    ['Every debt listed', 'The first plan step'],
  ]),
  osq('cd-l07-debt-repayment-plan', 'm2', 'i7', 2, 'Sequence the plan-building steps.', 'Arrange the plan-building steps in order.', 'List, cover essentials, choose the order, then lock the dates.', [
    'List every debt with rate and due date',
    'Confirm essentials are covered first',
    'Order the attack: rate or balance',
    'Set every payment date and reminder',
  ]),
  swipe('cd-l07-debt-repayment-plan', 'm2', 'i8', 1, 'Classify moves as plan moves or breakers.', 'Plan move', 'Plan breaker', 1, 'The plan survives on small kept promises.', [
    ['Listing all debts in one place', true],
    ['Paying the minimum on every debt', true],
    ['Skipping a due date quietly', false],
    ['Sending the extra peso to the highest rate', true],
    ['Taking a new loan for an old due', false],
  ]),
  chat('cd-l07-debt-repayment-plan', 'm2', 'i9', 2, 'Direct an extra payment by rate.', 'Extra pesos belong to the plan, not to the loudest ask.', [
    ['Ate Nena', 'May extra ₱800 ka raw this payday — saang utang ko ikakadena?'],
  ], [
    { t: 'Sa 10-percent monthly ko — doon pinakamahal ang interest', con: 'Right — the extra attacks the highest rate and the total falls fastest.' },
    { t: 'Sa pinakalumang utang, kahit mababa ang rate', con: 'Age is not cost — the 10 percent debt burns more pesos every month.' },
    { t: 'Sa bagong loan application para may buffer', con: 'A new loan adds a new due date — the opposite of finishing the list.' },
  ], 0),
  spot('cd-l07-debt-repayment-plan', 'm2', 'i10', 2, 'Spot the step that breaks the plan.', 'Which line breaks the plan?', 'A plan without dates is a wish — the calendar is the plan.', [
    ['Karla listed three debts with rates and dates.', false],
    ['She confirmed essentials are covered first.', false],
    ['She skipped setting any due-date reminders.', true],
    ['Her extra peso goes to the highest rate.', false],
  ]),
);

// ---------- cd-l08-predatory-lending-scams ----------
findLesson('cd-l08-predatory-lending-scams').questions.push(
  pf('cd-l08-predatory-lending-scams', 'm2', 'i3', 1, 'Recognize the predator in the picture.', 1, '🕵️', 'Fees first, money never', 'coral',
    ['Loan shark', 'Insurance agent', 'Bank teller', 'Market vendor'], 0),
  wb('cd-l08-predatory-lending-scams', 'm2', 'i4', 1, 'Name the classic pre-release fee scam.', 'Any fee demanded before release is the signature of the advance-fee scam.', 'Sending money before release marks the classic ___-fee loan scam.',
    ['advance', 'evening', 'monthly', 'season'], 0),
  sc('cd-l08-predatory-lending-scams', 'm2', 'i5', 1, 'Respond to an advance-fee loan text.',
    'A text arrives: "Guaranteed approval! Send ₱500 processing fee to release your ₱10,000 today."',
    'What is the right response?', 'Legitimate lenders never charge before release — this is the advance-fee pattern.', [
      { t: 'Stop replying and report the number', con: 'Right — no legitimate lender charges before release; the money would vanish.' },
      { t: 'Send the fee to unlock the bigger amount', con: 'The fee disappears and the promised loan never arrives — the scam is the fee.' },
      { t: 'Ask them to deduct the fee from the release', con: 'Scammers insist fees come first — deducting is what real lenders can do.' },
      { t: 'Forward your ID so they can "verify" faster', con: 'IDs sent to strangers become loans taken in your name.' },
    ], 0),
  tf('cd-l08-predatory-lending-scams', 'm2', 'i6', 1, 'Recall the legitimate-lender baseline.', 1,
    'A legitimate lender states terms in writing and never demands upfront approval fees.', 'Written terms and zero upfront fees are the baseline you can demand anywhere.', true),
  pairs('cd-l08-predatory-lending-scams', 'm2', 'i7', 2, 'Match each predatory pattern to its example.', 2, 'Match each pattern to the example that exposes it. Tap a card, then its match.', 'Patterns repeat because they work — learn them once, spot them forever.', [
    ['Fee before release', 'Advance-fee scam'],
    ['Charges never explained', 'Hidden cost pattern'],
    ['Keeps your ID or phone', 'Control tactic'],
  ]),
  osq('cd-l08-predatory-lending-scams', 'm2', 'i8', 2, 'Sequence the response to a suspicious offer.', 'Arrange the response to a suspicious offer.', 'Stop, verify, never pay first, report — in that order.', [
    'Stop replying to the sender',
    'Check the lender is registered',
    'Never send any fee first',
    'Report the offer to authorities',
  ]),
  swipe('cd-l08-predatory-lending-scams', 'm2', 'i9', 1, 'Classify lender signals as legit or red flag.', 'Legit', 'Red flag', 1, 'Five minutes of pattern-spotting can save a year of payments.', [
    ['Written terms before signing', true],
    ['Guaranteed approval for a fee', false],
    ['Pressure to sign in five minutes', false],
    ['Published rates and fees', true],
    ['Keeping your phone as security', false],
  ]),
  spot('cd-l08-predatory-lending-scams', 'm2', 'i10', 2, 'Spot the trap line in an offer.', 'Which line is the trap?', 'Real lenders earn approval with records, not with ratings and shares.', [
    ['Ben screenshots a lender registered with the SEC.', false],
    ['The app states its monthly rate in writing.', false],
    ['It guarantees approval if he rates, shares and recruits friends first.', true],
    ['No fee is demanded before release.', false],
  ]),
);

// ---------- cd-l09-responsible-credit-habits ----------
findLesson('cd-l09-responsible-credit-habits').questions.push(
  pf('cd-l09-responsible-credit-habits', 'm2', 'i3', 1, 'Name what on-time payments build.', 1, '💳', 'Repaid on time, every time', 'mint',
    ['Credit history', 'Loyalty points', 'Air miles', 'Streak bonus'], 0),
  sc('cd-l09-responsible-credit-habits', 'm2', 'i4', 2, 'Plan how to earn lender trust first.',
    'Ben wants a bigger loan next year and asks how to earn lender trust first.',
    'Which plan builds real trust?', 'Trust is built in small, perfectly kept installments.', [
      { t: 'Borrow small and repay exactly on schedule', con: 'Right — a perfectly kept small loan is the cheapest trust there is.' },
      { t: 'Borrow big now to show confidence', con: 'Big bets on an untested budget build penalties, not trust.' },
      { t: 'Apply to many lenders to look active', con: 'Application blitzes signal stress — the opposite of reliability.' },
      { t: 'Wait silently for lenders to notice him', con: 'Records move when payments move; silence builds no history.' },
    ], 0),
  tf('cd-l09-responsible-credit-habits', 'm2', 'i5', 1, 'State what on-time repayment earns.', 1,
    'On-time payments build a record that can make future credit easier and cheaper.', 'Lenders reward demonstrated reliability — that is the whole trade.', true),
  pairs('cd-l09-responsible-credit-habits', 'm2', 'i6', 2, 'Match each habit to its effect.', 2, 'Match each habit to the effect it protects. Tap a card, then its match.', 'Habits are cheap; their effects compound for years.', [
    ['Borrow rarely', 'Debt stays light'],
    ['Due dates as appointments', 'Record stays clean'],
    ['Small emergency fund', 'Fewer forced loans'],
  ]),
  osq('cd-l09-responsible-credit-habits', 'm2', 'i7', 1, 'Sequence the monthly credit habit check.', 'Arrange the monthly credit habit check in order.', 'Confirm, pay early, record, look ahead — four steps that keep the record clean.', [
    'Confirm every due date this month',
    'Pay each one two days early',
    'Record what was paid and when',
    'Review next month\u2019s dues',
  ]),
  swipe('cd-l09-responsible-credit-habits', 'm2', 'i8', 1, 'Classify behaviors as habit or slip.', 'Habit', 'Slip', 1, 'Two days early is a habit; paying only when chased is a slip.', [
    ['Paying two days early', true],
    ['Reading every term before signing', true],
    ['Borrowing for a sale splurge', false],
    ['Keeping dues on one calendar', true],
    ['Missing a payment quietly', false],
  ]),
  chat('cd-l09-responsible-credit-habits', 'm2', 'i9', 2, 'Answer a want dressed as a sale.', 'A sale is a want test: the budget answers first.', [
    ['Karla\u2019s cousin', 'Pwede ba akong mag-installment ng bagong phone? Sale lang kasi eh.'],
  ], [
    { t: 'Compute the monthly against your budget first — sale or not', con: 'Right — the discount shrinks the price, not the promise; the budget decides.' },
    { t: 'Yes — sales come once a year, grab it now', con: 'Urgency is the oldest sales trick; a want on credit outlives the sale.' },
    { t: 'Skip reading terms — installment apps are simple', con: '"Simple" screens hide totals; reading terms is the habit that protects.' },
  ], 0),
  spot('cd-l09-responsible-credit-habits', 'm2', 'i10', 2, 'Spot the missing payment habit.', 'Which line shows the missing habit?', 'Chased payments arrive late and cost more — the habit is paying before the chase.', [
    ['Mila borrows only what fits her budget.', false],
    ['She reads every term before signing.', false],
    ['She pays only when the app sends angry reminders.', true],
    ['She keeps a small emergency fund.', false],
  ]),
);

// =================================================================
// PART 2 — two new units: m3 + m4, four lessons each, 15 questions per lesson
// =================================================================
function lesson({ id, moduleId, title, subtitle, objectives, body, cards, questions }) {
  return {
    id, moduleId, title, subtitle,
    objectives,
    intro: { body, cards: cards.map(([text, icon]) => ({ text, icon })) },
    questions,
  };
}

// ---------- m3 lesson 1: cd-l10-your-credit-record ----------
const l10 = lesson({
  id: 'cd-l10-your-credit-record', moduleId: 'm3',
  title: 'Your Credit Record', subtitle: 'What lenders see before they say yes.',
  objectives: ['Explain what a credit record shows', 'Name who keeps credit records in the Philippines'],
  body: 'Your record is the payoff of every habit from the last unit. A credit record is the written history of money you borrowed and how you repaid it: on time, late or never. In the Philippines, the Credit Information Corporation and accredited bureaus keep formal records that banks, co-ops and licensed lenders can check, and digital lending apps report too. Before approving, a lender reads this record for payment history, existing debts and how long you have handled credit. A clean record works like a good reputation: it makes the next loan easier and often cheaper. For example, Karla\u2019s on-time ₱2,000 sample loan appears on her record, so her restocking loan later meets less doubt.',
  cards: [
    ['A credit record is the written history of money you borrowed and how you repaid it — on time, late or never.', 'cash'],
    ['The Credit Information Corporation and accredited bureaus keep the formal records lenders can check.', 'clipboard'],
    ['Before approving, a lender reads payment history, existing debts and how long you have handled credit.', 'search'],
    ['A clean record works like a good reputation: the next loan gets easier and often cheaper.', 'checkmark-circle'],
  ],
  questions: [
    mc('cd-l10-your-credit-record', 'm3', 'q1', 1, 'Define a credit record.', 1, 'What does a credit record show?',
      'It is the written history of what you borrowed and how you repaid it.', [
        'The history of money you borrowed and repaid',
        'Your monthly grocery receipt',
        'Your school report card',
        'A list of your favorite stores',
      ], 0),
    mc('cd-l10-your-credit-record', 'm3', 'q2', 1, 'Name the Philippine credit bureau.', 1, 'Which agency keeps formal credit records in the Philippines?',
      'The Credit Information Corporation (CIC) and its accredited bureaus hold the formal records.', [
        'Department of Tourism',
        'Bureau of Internal Revenue',
        'Credit Information Corporation',
        'Barangay treasurer',
      ], 2),
    pairs('cd-l10-your-credit-record', 'm3', 'q3', 1, 'Connect payment behavior to the record.', 1, 'Match each behavior to what it writes on the record. Tap a card, then its match.', 'Every payment writes a line on your record — good or bad.', [
      ['Borrowed and repaid on time', 'Builds a good record'],
      ['Missed payments', 'Marks the record'],
      ['Never borrowed at all yet', 'Thin record'],
    ]),
    mc('cd-l10-your-credit-record', 'm3', 'q4', 2, 'Explain why lenders check records.', 2, 'Why do lenders read your credit record before approving a loan?',
      'Past repayment is the best predictor of future repayment — the record shows it.', [
        'To see how you actually repaid past debts',
        'To learn your favorite food',
        'To count your family members',
        'To check your hobbies',
      ], 0),
    wb('cd-l10-your-credit-record', 'm3', 'q5', 1, 'Explain the reputation value of a record.', 'Records work like reputations.', 'Loans repaid on time work like a good ___ with lenders.',
      ['reputation', 'recipe', 'reservation', 'raincoat'], 0),
    pf('cd-l10-your-credit-record', 'm3', 'i1', 1, 'Recognize the record in a picture.', 1, '📊', 'The history lenders read', 'mint',
      ['Credit record', 'School card', 'Grocery list', 'Weather log'], 0),
    tf('cd-l10-your-credit-record', 'm3', 'i2', 1, 'Recall who reports credit data.', 1,
      'Only banks keep credit records; lending apps and co-ops do not.',
      'Licensed digital lenders and co-ops report too — the record is wider than banks.', false),
    sc('cd-l10-your-credit-record', 'm3', 'i3', 2, 'Respond sensibly to a thin record.',
      'Liza applies for her first salary loan. The officer says her record is "thin" because she has never formally borrowed.',
      'What is the sensible way to build the record?', 'A thin record is not a bad one — start small and keep it perfect.', [
        { t: 'Start with a small loan repaid exactly on time', con: 'Right — small, perfectly kept loans write the first good lines on a thin record.' },
        { t: 'Borrow big at once to make the record loud', con: 'Loud first loans on an untested budget usually write late lines instead.' },
        { t: 'Apply to five lenders in one afternoon', con: 'Application blitzes look like stress, not strength, on a record.' },
        { t: 'Ask a relative to borrow under her name', con: 'Loans in someone else\u2019s name are misrepresentation, not history.' },
      ], 0),
    sb('cd-l10-your-credit-record', 'm3', 'i4', 1, 'Sort what a record captures.', 1, 'Sort each item: on your credit record or never on it?', 'Money behavior lands on the record; everyday favorites do not.',
      ['On your record', 'Never on it'], [
        ['On-time loan payments', 0],
        ['Missed app dues', 0],
        ['Existing loan balances', 0],
        ['Recent loan applications', 0],
        ['Favorite merienda', 1],
        ['Weekend basketball score', 1],
      ]),
    osq('cd-l10-your-credit-record', 'm3', 'i5', 2, 'Sequence a lender record check.', 'Arrange the lender\u2019s record check in order.', 'Application, record pull, reading, decision — the path every formal loan walks.', [
      'Lender receives your application',
      'Pulls your credit record',
      'Reads payment history and debts',
      'Decides approval and terms',
    ]),
    tf('cd-l10-your-credit-record', 'm3', 'i6', 2, 'Recall the record\u2019s coverage.', 2,
      'A credit record can include loans from co-ops and digital lending apps, not just banks.',
      'All licensed lenders feed the record — one ecosystem, one history.', true),
    pairs('cd-l10-your-credit-record', 'm3', 'i7', 2, 'Match record lines to lender reactions.', 2, 'Match each record line to how a lender reads it. Tap a card, then its match.', 'Lenders read patterns, not stories — the lines speak first.', [
      ['On-time history', 'Trust grows'],
      ['Defaults listed', 'Trust breaks'],
      ['Many active loans', 'Lender hesitates'],
    ]),
    chat('cd-l10-your-credit-record', 'm3', 'i8', 2, 'Discuss a record honestly with an officer.', 'Honest context beats excuses — and beats silence.', [
      ['Loan officer', 'Your record shows two late payments last year. Any explanation before we decide?'],
    ], [
      { t: 'Yes — a hospital month, then I caught up and stayed current since', con: 'Right — honest context plus a clean recovery line reads as maturity, not risk.' },
      { t: 'Please delete those payments, they are embarrassing', con: 'Records are corrected through disputes with proof — never by asking officers to erase truth.' },
      { t: 'That must be someone else\u2019s record entirely', con: 'Denying real lines wastes the one chance to add context; check and dispute if it is truly wrong.' },
    ], 0),
    swipe('cd-l10-your-credit-record', 'm3', 'i9', 1, 'Read record lines the way lenders do.', 'Good record', 'Poor record', 1, 'Swipe the way a lender would read each line.', [
      ['Paid every installment on time', true],
      ['Skipped three app dues', false],
      ['Kept the loan count low', true],
      ['Ignored collection letters', false],
      ['Repaid the co-op loan fully', true],
    ]),
    spot('cd-l10-your-credit-record', 'm3', 'i10', 2, 'Spot the wrong belief about records.', 'Which belief about records is wrong?', 'Records do not fade when ignored — they wait, they compound, and lenders read them.', [
      ['Ramon knows his record lists the co-op loan.', false],
      ['He knows it shows two late payments.', false],
      ['He believes the record erases itself if he ignores it.', true],
      ['He knows lenders check it before approval.', false],
    ]),
  ],
});

// ---------- m3 lesson 2: cd-l11-credit-score-factors ----------
const l11 = lesson({
  id: 'cd-l11-credit-score-factors', moduleId: 'm3',
  title: 'What Moves Your Score', subtitle: 'Five levers, one number.',
  objectives: ['Name the factors behind a credit score', 'Explain why payment history weighs most'],
  body: 'A credit score is a number that summarizes your record — higher usually means lenders trust you more. Several levers move it. Payment history is the heaviest: on-time payments lift the score while late ones drag it down. Amounts owed comes next, because balances pressed against every limit signal stress even when you pay. Length of history rewards borrowers who have handled credit steadily for years. New applications matter too: many in a short window look like scrambling. Finally, a healthy mix of loan types can help slightly. For example, Mila pays two days early every month and keeps her card balance small — two levers, one rising number.',
  cards: [
    ['A credit score is a number that summarizes your record — higher usually means lenders trust you more.', 'stats-chart'],
    ['Payment history is the heaviest factor: on-time payments lift the score, late ones drag it down.', 'checkmark-circle'],
    ['Amounts owed matters too: balances pressed against every limit signal stress even if you pay.', 'pie-chart'],
    ['A longer, steadier history and fewer new applications also help your score.', 'time'],
  ],
  questions: [
    mc('cd-l11-credit-score-factors', 'm3', 'q1', 1, 'Define a credit score.', 1, 'What is a credit score?',
      'A number that summarizes how you have handled credit — higher means more trust.', [
        'A number summarizing how you handled credit',
        'Your monthly savings total',
        'The price of your phone',
        'A raffle ticket number',
      ], 0),
    mc('cd-l11-credit-score-factors', 'm3', 'q2', 1, 'Name the heaviest score factor.', 1, 'Which factor usually weighs the most in a credit score?',
      'Payment history leads — late and missed payments hurt the most.', [
        'Payment history',
        'Favorite store',
        'Phone model',
        'Height and weight',
      ], 0),
    pairs('cd-l11-credit-score-factors', 'm3', 'q3', 1, 'Connect actions to score moves.', 1, 'Match each action to how the score moves. Tap a card, then its match.', 'Every lever pushes the number up or down — nothing is neutral for long.', [
      ['On-time payments', 'Score rises'],
      ['Maxed-out limits', 'Score strains'],
      ['Many new applications', 'Score dips'],
    ]),
    mc('cd-l11-credit-score-factors', 'm3', 'q4', 2, 'Read utilization on a sample limit.', 2, 'You owe ₱9,000 on a ₱10,000 card limit. What does that signal to lenders?',
      'Using 90 percent of a limit signals reliance — low balances read as control.', [
        'Heavy reliance close to the limit',
        'Comfortable spare credit',
        'No credit activity at all',
        'That the card is already cancelled',
      ], 0),
    wb('cd-l11-credit-score-factors', 'm3', 'q5', 2, 'Explain healthy credit utilization.', 'Low utilization keeps the number healthy.', 'Using a small part of your credit ___ keeps the score healthier.',
      ['limit', 'ladder', 'lesson', 'legend'], 0),
    pf('cd-l11-credit-score-factors', 'm3', 'i1', 1, 'Anchor the term in a picture.', 1, '📊', 'The number lenders trust', 'sky',
      ['Credit score', 'Cellphone load', 'Traffic number', 'Jersey number'], 0),
    tf('cd-l11-credit-score-factors', 'm3', 'i2', 1, 'Rank the payment habit.', 1,
      'Paying every due date on time is the strongest habit for a healthy score.',
      'History is the heaviest lever — punctual payments are its fuel.', true),
    sc('cd-l11-credit-score-factors', 'm3', 'i3', 2, 'Choose a plan that lifts the score.',
      'Karla wants a visibly better score within six months and asks which plan to follow.',
      'Which plan actually moves the number?', 'The two heaviest levers: punctual dues and smaller balances.', [
        { t: 'Pay every due early and shrink the balances', con: 'Right — payment history plus low utilization are the two heaviest levers.' },
        { t: 'Apply to several lenders to prove activity', con: 'Applications add a stress signal; activity is shown by payments, not requests.' },
        { t: 'Buy a paid "score booster" online', con: 'Scores move through months of behavior — paid boosters are scams.' },
        { t: 'Close all accounts for a clean slate', con: 'Closing accounts shortens history and can drop the score further.' },
      ], 0),
    sb('cd-l11-credit-score-factors', 'm3', 'i4', 1, 'Sort the score moves.', 1, 'Sort each habit: raises the score or lowers it?',
      'The levers are simple; the sorting is the practice.', ['Raises the score', 'Lowers the score'], [
        ['Paying dues two days early', 0],
        ['Applying to five apps in a week', 1],
        ['Keeping balances low', 0],
        ['Paying only when chased', 1],
      ]),
    osq('cd-l11-credit-score-factors', 'm3', 'i5', 2, 'Sequence a score review routine.', 'Arrange the score review routine.', 'Pull, list, fix the biggest drag, recheck — one cycle at a time.', [
      'Pull your credit record',
      'List late payments and balances',
      'Fix the biggest drag first',
      'Recheck after a full payment cycle',
    ]),
    tf('cd-l11-credit-score-factors', 'm3', 'i6', 2, 'Weigh new applications.', 2,
      'Applying to many lenders in one week barely affects your score.',
      'Each application leaves a mark; a burst of them reads as scrambling for cash.', false),
    pairs('cd-l11-credit-score-factors', 'm3', 'i7', 2, 'Map the factors to their meanings.', 2, 'Match each score factor to what it measures. Tap a card, then its match.', 'Five levers, plainly named — knowing them is half the score.', [
      ['Payment history', 'The heaviest factor'],
      ['Credit mix', 'Variety of loan types'],
      ['Length of history', 'Years of handling credit'],
    ]),
    chat('cd-l11-credit-score-factors', 'm3', 'i8', 2, 'Reply to a friend about late payments.', 'Late is late — the record cannot read intentions, only dates.', [
      ['Grace', 'Score mo mababa daw? Lage ka naman nagbabayad — late lang ng ilang araw kada sweldo 😅'],
    ], [
      { t: 'Late is still late — history weighs most, so I will pay before the date', con: 'Right — the record sees dates, not effort; paying before the due date fixes the lever.' },
      { t: 'A few days late should not count at all', con: 'Days late count — the heaviest factor reads punctuality, not good intentions.' },
      { t: 'I will fix it by applying to more lenders', con: 'More applications add another drag while the real lever stays untouched.' },
    ], 0),
    swipe('cd-l11-credit-score-factors', 'm3', 'i9', 2, 'Classify habits as score help or harm.', 'Helps', 'Hurts', 2, 'Swipe each habit the way the score would grade it.', [
      ['On-time repayments', true],
      ['Maxing every card', false],
      ['Old accounts in good standing', true],
      ['Application blitz every payday', false],
      ['Small balances paid fully', true],
    ]),
    spot('cd-l11-credit-score-factors', 'm3', 'i10', 2, 'Spot the plan line that backfires.', 'Which plan line backfires?', 'A balance kept near the limit looks active to a person — and stressed to the score.', [
      ['Paulo will pay before every due date.', false],
      ['He will keep his card balance near the limit to look active.', true],
      ['He will check his record for errors.', false],
      ['He will avoid new applications this quarter.', false],
    ]),
  ],
});

// ---------- m3 lesson 3: cd-l12-building-your-score ----------
const l12 = lesson({
  id: 'cd-l12-building-your-score', moduleId: 'm3',
  title: 'Building Your Score Up', subtitle: 'Small habits, compounding trust.',
  objectives: ['Adopt habits that lift a score over months', 'Run a simple score-building routine'],
  body: 'A score climbs through repetition, not luck. Pay every due date early, month after month, and let automation be the safety net: reminders, auto-debits, or paying the day the salary lands. Keep balances far below limits so the numbers say control, not stress. Keep old accounts open when you can, because age strengthens history. Space new applications apart — one only when a real need fits the budget. Then recheck your record every few months for errors, and correct them in writing. For example, Andrea set three reminders, paid before each date for six months, and watched her next sample loan come back cheaper.',
  cards: [
    ['Scores climb through repetition: pay every due date early, month after month.', 'trending-up'],
    ['Keep balances far below limits — small owed amounts signal control, not stress.', 'wallet'],
    ['Keep old accounts open when you can; account age strengthens your history.', 'time'],
    ['Space new applications apart and recheck your record every few months for errors.', 'calendar'],
  ],
  questions: [
    mc('cd-l12-building-your-score', 'm3', 'q1', 1, 'Pick the top score habit.', 1, 'Which habit lifts a score fastest?',
      'Punctual payment feeds the heaviest factor — nothing else moves the number as fast.', [
        'Paying every due date on time',
        'Changing SIM cards often',
        'Joining more group chats',
        'Collecting store points',
      ], 0),
    mc('cd-l12-building-your-score', 'm3', 'q2', 2, 'Explain why account age helps.', 2, 'Why does keeping an old account open help your score?',
      'Long, steady history reads as proven reliability over years.', [
        'A longer history shows reliability over time',
        'Old accounts pay interest to you',
        'Lenders forget about old accounts',
        'Closed accounts earn bonuses',
      ], 0),
    pairs('cd-l12-building-your-score', 'm3', 'q3', 1, 'Link habits to the signals they send.', 1, 'Match each habit to the signal it sends lenders. Tap a card, then its match.', 'Lenders read signals; you choose which ones to send.', [
      ['Pay two days early', 'Builds history'],
      ['Balance far below limit', 'Signals control'],
      ['Application after application', 'Signals stress'],
    ]),
    mc('cd-l12-building-your-score', 'm3', 'q4', 2, 'Plan a recovery from missed dues.', 2, 'Liza\u2019s score dropped after missed app dues. What rebuilds it?',
      'Months of on-time payments slowly outweigh the missed ones.', [
        'Months of on-time payments',
        'One very large instant payment',
        'A paid score-booster service',
        'Applying to new lenders weekly',
      ], 0),
    wb('cd-l12-building-your-score', 'm3', 'q5', 1, 'Recall the auto-pay safety net.', 'Automation is the never-miss net.', 'Set auto-pay a few days before every due ___.',
      ['date', 'dish', 'dress', 'device'], 0),
    pf('cd-l12-building-your-score', 'm3', 'i1', 1, 'Anchor the habit in a picture.', 1, '📅', 'The appointment that builds trust', 'yellow',
      ['Due date', 'Party date', 'Holiday', 'Sale day'], 0),
    tf('cd-l12-building-your-score', 'm3', 'i2', 1, 'State the payoff of a better score.', 1,
      'A higher score can mean easier approval and better loan terms later.',
      'The score is trust made visible — trust buys easier, cheaper credit.', true),
    sc('cd-l12-building-your-score', 'm3', 'i3', 2, 'Apply rules to a pre-approved offer.',
      'Ben gets a raise, and every lending app starts sending "pre-approved" offers with his new income listed.',
      'What does his rules card say?', 'A raise funds goals and funds, not applications — borrow only on real needs.', [
        { t: 'Decline unless a budgeted genuine need exists', con: 'Right — the raise improves the budget, not the need; rules answer offers.' },
        { t: 'Accept all offers to celebrate the raise', con: 'Pre-approved is not pre-paid — every acceptance adds a due date.' },
        { t: 'Accept the largest offer as an emergency fund', con: 'Loans are not funds; borrowed money must be repaid with interest.' },
        { t: 'Apply monthly to keep the offers coming', con: 'Monthly applications pile stress signals onto a rising record.' },
      ], 0),
    sb('cd-l12-building-your-score', 'm3', 'i4', 1, 'Sort the actions: do now or skip it.', 1, 'Sort each action: do now or skip it?',
      'Score building is a short list of dos and a shorter list of don\u2019ts.', ['Do now', 'Skip it'], [
        ['Enroll in auto-pay reminders', 0],
        ['Pay the minimum late', 1],
        ['Check the record for errors', 0],
        ['Apply to three apps for fun', 1],
      ]),
    osq('cd-l12-building-your-score', 'm3', 'i5', 2, 'Sequence a 90-day score routine.', 'Arrange the 90-day score routine.', 'Reminders, early payments, low balances, then a recheck at day ninety.', [
      'Set every due-date reminder',
      'Pay before each date',
      'Keep balances low',
      'Recheck the record at day 90',
    ]),
    tf('cd-l12-building-your-score', 'm3', 'i6', 2, 'Test the closure myth.', 2,
      'Closing your oldest account always helps your score.',
      'Closing the oldest account shortens history — often the opposite of helping.', false),
    pairs('cd-l12-building-your-score', 'm3', 'i7', 2, 'Map the tools to their effects.', 2, 'Match each tool to the effect it produces. Tap a card, then its match.', 'Each tool defends one lever of the score.', [
      ['Auto-pay', 'Never-miss net'],
      ['Low balances', 'Room to breathe'],
      ['Spaced applications', 'Calm, not desperate'],
    ]),
    chat('cd-l12-building-your-score', 'm3', 'i8', 2, 'Refuse a paid score booster.', 'Scores are earned in months, never bought in minutes.', [
      ['Kuya Ronnie', 'Boss, may score "booster" online — ₱1,500, instant 720 daw bukas.'],
    ], [
      { t: 'No — scores move through months of on-time payments, not paid boosts', con: 'Right — instant score boosts are scams; the only real lever is behavior over months.' },
      { t: 'Sure — instant beats slow every time', con: 'The ₱1,500 buys nothing; only the record behind the number moves it.' },
      { t: 'Pay half now, half after it works', con: 'Any payment to a booster is a loss — the "after" never comes.' },
    ], 0),
    swipe('cd-l12-building-your-score', 'm3', 'i9', 1, 'Classify moves as score lift or dip.', 'Score lift', 'Score dip', 1, 'Swipe each move the way the score would grade it.', [
      ['On-time auto-pay', true],
      ['Balance kept under a third of the limit', true],
      ['A new app application every week', false],
      ['Oldest card closed on a whim', false],
      ['An error corrected on the record', true],
    ]),
    spot('cd-l12-building-your-score', 'm3', 'i10', 2, 'Spot the slip in a score tracker.', 'Which tracker line is the slip?', 'One careless application can undo a careful quarter.', [
      ['Andrea paid all dues before the date.', false],
      ['Her balance is ₱1,200 of a ₱10,000 limit.', false],
      ['She applied to four lenders to "compare scores".', true],
      ['She booked a record recheck next month.', false],
    ]),
  ],
});

// ---------- m3 lesson 4: cd-l13-protecting-your-record ----------
const l13 = lesson({
  id: 'cd-l13-protecting-your-record', moduleId: 'm3',
  title: 'Protecting Your Record', subtitle: 'Guard the name behind the number.',
  objectives: ['Spot threats that damage a record without borrowing', 'Respond to errors and fraud quickly and for free'],
  body: 'A record can be damaged without you ever borrowing. Identity thieves take loans in your name; phishing texts and fake links harvest logins, OTPs and ID photos. Protecting the record starts with habits: keep IDs out of group chats, never send OTPs, use official apps only. Check your record yearly and after any strange letter, call or denied application. When you find a wrong entry, dispute it in writing with the lender and the bureau — legitimate corrections are free, and anyone charging to "fix" your record is selling the scam from the last unit. For example, Grace found a loan she never took, reported it in writing, and had it removed within weeks.',
  cards: [
    ['Your record can be damaged without you borrowing: identity thieves take loans in your name.', 'shield-checkmark'],
    ['Phishing texts and fake links steal logins and IDs — never send OTPs or ID photos.', 'alert-circle'],
    ['Check your record yearly and after any strange letter, call or denied application.', 'search'],
    ['Dispute errors in writing with the lender and bureau — real corrections are free.', 'checkmark-circle'],
  ],
  questions: [
    mc('cd-l13-protecting-your-record', 'm3', 'q1', 1, 'Name a threat that needs no borrowing.', 1, 'How can a credit record be damaged without you borrowing?',
      'Someone else borrowing in your name writes their mess on your record.', [
        'Someone borrowing using your identity',
        'Eating too much rice',
        'Changing your haircut',
        'Lending a friend your umbrella',
      ], 0),
    mc('cd-l13-protecting-your-record', 'm3', 'q2', 2, 'Recognize the phishing pattern.', 2, 'A text says your loan is overdue and asks you to tap a link and enter your OTP. What is this?',
      'Urgency plus a link plus an OTP request is the classic phishing combo.', [
        'Phishing',
        'A birthday greeting',
        'A legitimate statement',
        'A barangay announcement',
      ], 0),
    pairs('cd-l13-protecting-your-record', 'm3', 'q3', 1, 'Match each problem to its response.', 1, 'Match each record problem to the right response. Tap a card, then its match.', 'Right problem, right door — that is the whole skill.', [
      ['A strange loan on your record', 'Possible identity theft'],
      ['Paid but marked late', 'Possible error'],
      ['A written correction, no charge', 'The proper fix'],
    ]),
    mc('cd-l13-protecting-your-record', 'm3', 'q4', 2, 'Start a dispute the right way.', 2, 'You find a wrong late-payment entry. What is the correct first move?',
      'Dispute in writing with the lender and the bureau — proof and paper win.', [
        'Dispute it in writing with the lender and bureau',
        'Post about it on social media',
        'Pay the wrong amount quickly',
        'Ignore it until it disappears',
      ], 0),
    wb('cd-l13-protecting-your-record', 'm3', 'q5', 2, 'Name the code that must never be shared.', 'The OTP is the last lock.', 'Never share your ___ — banks and apps never ask for it.',
      ['OTP', 'outfit', 'order', 'opinion'], 0),
    pf('cd-l13-protecting-your-record', 'm3', 'i1', 1, 'Anchor the protection in a picture.', 1, '🛡️', 'Guarding the name behind the number', 'lavender',
      ['Fraud protection', 'Floor wax', 'Rain coat', 'Paint primer'], 0),
    tf('cd-l13-protecting-your-record', 'm3', 'i2', 1, 'Recall the free-correction rule.', 1,
      'Legitimate bureaus and lenders fix record errors for free.',
      'Corrections are a right, not a service — paid "fixers" are scammers.', true),
    sc('cd-l13-protecting-your-record', 'm3', 'i3', 2, 'Refuse a paid record-fixing offer.',
      'Ramon gets a call: "I am from the bureau. Pay ₱800 now and we will remove your late entry within the hour."',
      'What is the right response?', 'Bureaus do not sell instant fixes — the fee is the scam.', [
        { t: 'Refuse and dispute officially in writing, for free', con: 'Right — real corrections run on disputes and proof, never on instant fees.' },
        { t: 'Pay the ₱800 to finish it quickly', con: 'The fee buys nothing; the entry stands and the scammer profits.' },
        { t: 'Send half now and half after it clears', con: 'Partial payment is still full loss — the "clearing" never arrives.' },
        { t: 'Give the caller your OTP to process it', con: 'OTPs handed to callers open your accounts to strangers.' },
      ], 0),
    sb('cd-l13-protecting-your-record', 'm3', 'i4', 1, 'Sort the data habits.', 1, 'Sort each habit: protects the record or exposes it?',
      'Identity thieves shop where data is loose — keep the shelves shut.', ['Protects the record', 'Exposes it'], [
        ['Keep IDs out of group chats', 0],
        ['Send ID photos to a "verification" DM', 1],
        ['Shred old statements before discarding', 0],
        ['Post your card photo online', 1],
      ]),
    osq('cd-l13-protecting-your-record', 'm3', 'i5', 2, 'Sequence the fraud response.', 'Arrange the fraud response in order.', 'Freeze, report, change keys, follow through — the sequence that closes the breach.', [
      'Freeze new applications',
      'Report to the lender and bureau',
      'Change passwords and PINs',
      'Follow the written dispute until fixed',
    ]),
    tf('cd-l13-protecting-your-record', 'm3', 'i6', 2, 'Read the warning in a denial.', 2,
      'A denied application with no explanation means nothing; there is no need to check your record.',
      'Unexplained denials are exactly when a record check matters most.', false),
    pairs('cd-l13-protecting-your-record', 'm3', 'i7', 2, 'Sort the signals from the habits.', 2, 'Match each item to what it really is. Tap a card, then its match.', 'Signals demand action; habits are the action.', [
      ['A caller asking for your OTP', 'Red flag'],
      ['A yearly record check', 'Good habit'],
      ['A "paid fixer" offer', 'Scam pattern'],
    ]),
    chat('cd-l13-protecting-your-record', 'm3', 'i8', 2, 'Handle a phishing text safely.', 'Real blockers come through official apps, not through links.', [
      ['Unknown number', 'Your account will be blocked in 24 hours. Confirm your birthday and OTP now: cd-link.xyz'],
    ], [
      { t: 'Do not reply — check the official app and report the number', con: 'Right — urgency plus a link plus an OTP ask is phishing; the official app tells the truth.' },
      { t: 'Send the birthday but keep the OTP for later', con: 'Half the keys are still keys — scammers pivot fast to the next step.' },
      { t: 'Tap the link quickly before the blocking starts', con: 'The countdown is the trap; the link harvests everything it asks for.' },
    ], 0),
    swipe('cd-l13-protecting-your-record', 'm3', 'i9', 1, 'Classify behaviors as safe or risky.', 'Safe', 'Risky', 1, 'Swipe each behavior the way your record would want it.', [
      ['Checking your record yearly', true],
      ['Sharing an OTP with a caller', false],
      ['Reporting a strange entry in writing', true],
      ['Sending ID photos to a chat stranger', false],
      ['Using official apps only', true],
    ]),
    spot('cd-l13-protecting-your-record', 'm3', 'i10', 2, 'Spot the skipped record check.', 'Which line skipped a needed step?', 'A denial is a doorbell: open the record and look.', [
      ['Grace received a denied-loan notice with no reason.', false],
      ['She blamed her luck and did nothing.', true],
      ['She pulled her record and found a loan she never took.', false],
      ['She reported it to the bureau in writing.', false],
    ]),
  ],
});

// ---------- m4 lesson 1: cd-l14-borrowing-for-big-goals ----------
const l14 = lesson({
  id: 'cd-l14-borrowing-for-big-goals', moduleId: 'm4',
  title: 'Borrowing for Big Goals', subtitle: 'Match the loan to the milestone.',
  objectives: ['Match big goals to suitable loan types', 'Test a big loan against a stressed budget'],
  body: 'Big goals — education, a home, a business — use bigger loans with longer terms, and the same rules grow with them. Borrow for goals that raise income or protect the family, not for show. With long terms, small monthly rates repeat for years, so the total repayment, not the teaser monthly, is the number that decides. Compare at least two offers, add every fee, and run the bad-month test: the payment must fit even when income dips. For example, Mang Tony finances a ₱22,000 oven that raises daily bread sales; ₱4,200 monthly fits even his slowest weeks, and the five-year total still leaves profit.',
  cards: [
    ['Big goals — education, a home, a business — use bigger loans with longer terms.', 'home'],
    ['Borrow for goals that raise income or protect the family, not for show.', 'briefcase'],
    ['With long terms, small monthly rates add up — always compute the total repayment.', 'calculator'],
    ['The payment must fit a bad month too, not just a good one.', 'scale'],
  ],
  questions: [
    mc('cd-l14-borrowing-for-big-goals', 'm4', 'q1', 1, 'Match a goal to borrowing.', 1, 'Which is a sensible big-goal loan?',
      'A loan that raises future income pays for itself; a party never does.', [
        'Trade-school tuition that leads to work',
        'A birthday blowout',
        'The newest phone on launch day',
        'Party giveaways',
      ], 0),
    mc('cd-l14-borrowing-for-big-goals', 'm4', 'q2', 2, 'Explain the long-term cost.', 2, 'Why do small monthly rates cost a lot over long terms?',
      'The charge repeats every period for years — small steps, long stairway.', [
        'The charge repeats every period for years',
        'Small rates vanish after month one',
        'Long terms delete interest',
        'Banks charge only once a year',
      ], 0),
    pairs('cd-l14-borrowing-for-big-goals', 'm4', 'q3', 2, 'Map goals to their loan shapes.', 2, 'Match each big goal to the loan that fits it. Tap a card, then its match.', 'Each goal has a shape: the match keeps the cost honest.', [
      ['Education loan', 'Raises future income'],
      ['Housing loan', 'Longest terms, family asset'],
      ['Business loan', 'Funds stock or equipment'],
    ]),
    mc('cd-l14-borrowing-for-big-goals', 'm4', 'q4', 2, 'Judge productive borrowing.', 2, 'A ₱20,000 tool for a repair business brings extra paying jobs. What kind of borrowing is this?',
      'The loan is repaid by the income it creates — borrowing that works for you.', [
        'Borrowing that raises income',
        'Borrowing for show',
        'Borrowing for a party',
        'Borrowing to impress friends',
      ], 0),
    wb('cd-l14-borrowing-for-big-goals', 'm4', 'q5', 2, 'State the bad-month test.', 'The bad-month test, in one line.', 'A big loan must still fit the budget in a ___ month.',
      ['bad', 'busy', 'bonus', 'birthday'], 0),
    pf('cd-l14-borrowing-for-big-goals', 'm4', 'i1', 1, 'Anchor the term in a picture.', 1, '💸', 'Cash for a milestone, repaid for years', 'sky',
      ['Big-goal loan', 'Party fund', 'Tip jar', 'Fare money'], 0),
    tf('cd-l14-borrowing-for-big-goals', 'm4', 'i2', 1, 'Recall the term trade-off.', 1,
      'Longer terms lower the monthly payment but raise the total cost.',
      'The monthly shrinks while the years stretch — the total grows.', true),
    sc('cd-l14-borrowing-for-big-goals', 'm4', 'i3', 2, 'Weigh timing against total cost and income lift.',
      'Paulo weighs enrolling in a tech-voc course now against waiting a year while tuition rises.',
      'What is the smartest way to decide?', 'Compare totals and the income lift, then choose the budgeted plan.', [
        { t: 'Compare total costs and the income the skill adds', con: 'Right — the goal earns its loan when the income lift beats the total cost.' },
        { t: 'Enroll on credit today and hope for the best', con: 'Hope is not a comparison — the bad-month test still applies to tuition.' },
        { t: 'Wait forever; borrowing is always wrong', con: 'Course goals from Unit 1: borrowing for income-raising needs is what credit is for.' },
        { t: 'Choose whichever flyer arrived first', con: 'Flyers are teasers; totals and budgets decide.' },
      ], 0),
    sb('cd-l14-borrowing-for-big-goals', 'm4', 'i4', 1, 'Sort the purposes: worth borrowing or not.', 1, 'Sort each purpose: worth borrowing for or not?',
      'Income and protection justify loans; clout never does.', ['Worth borrowing', 'Not worth it'], [
        ['Welding course that leads to work', 0],
        ['Restocking capital before a busy season', 0],
        ['Repairing the income-earning tricycle', 0],
        ['Launch-day gadget on credit', 1],
        ['Barkada trip on installments', 1],
      ]),
    osq('cd-l14-borrowing-for-big-goals', 'm4', 'i5', 2, 'Sequence a big-goal loan plan.', 'Arrange the big-goal loan plan.', 'Define, compute, compare, stress-test — the checklist before any signature.', [
      'Define the goal and its income lift',
      'Compute the total repayment',
      'Compare at least two offers',
      'Test the payment against a bad month',
    ]),
    tf('cd-l14-borrowing-for-big-goals', 'm4', 'i6', 2, 'Apply the stress test.', 2,
      'If the payment only fits when every job pays in full, the loan is too big.',
      'Bad months are certain; loans sized for perfect months fail in them.', true),
    pairs('cd-l14-borrowing-for-big-goals', 'm4', 'i7', 2, 'Trace who repays each loan.', 2, 'Match each loan to what repays it. Tap a card, then its match.', 'Every loan has a payer — name it before signing.', [
      ['Tuition loan', 'Paid back by skills'],
      ['Tricycle repair loan', 'Paid back by fares'],
      ['Gadget for show', 'Paid back by nothing'],
    ]),
    chat('cd-l14-borrowing-for-big-goals', 'm4', 'i8', 2, 'Structure a family loan with terms.', 'Family loans stay simple when the terms stay written.', [
      ['Ate Cita', 'Pautang mo ako ₱15,000, pangpaayos ng tricycle. Sa tricycle din babayaran, promise.'],
    ], [
      { t: 'Write the terms — amount, dates, monthly — then check it fits both budgets', con: 'Right — a written note keeps family trust and makes the repayment plan real.' },
      { t: 'Lend cash with no note — we are family', con: 'No note means no dates; even family loans need a shape to stay friendly.' },
      { t: 'Say yes now and complain about it later', con: 'Quiet resentment is the interest informal loans charge — terms prevent it.' },
    ], 0),
    swipe('cd-l14-borrowing-for-big-goals', 'm4', 'i9', 2, 'Sort purchases into goals or impulses.', 'Big goal', 'Impulse', 2, 'Swipe each purchase to the pile it belongs to.', [
      ['A two-year tech-voc program', true],
      ['A delivery motorcycle for the family business', true],
      ['The newest phone on launch day', false],
      ['Appliances "on sale" bought on credit', false],
      ['Kitchen equipment for a carinderia', true],
    ]),
    spot('cd-l14-borrowing-for-big-goals', 'm4', 'i10', 2, 'Spot the missing plan step.', 'Which plan line is missing?', 'The oven plan fails on one absent step — comparison is part of the budget.', [
      ['Mang Tony notes the oven raises daily bread sales.', false],
      ['₱4,200 monthly fits even his slowest weeks.', false],
      ['He skipped comparing the second offer entirely.', true],
      ['He computed the five-year total first.', false],
    ]),
  ],
});

// ---------- m4 lesson 2: cd-l15-emergency-borrowing ----------
const l15 = lesson({
  id: 'cd-l15-emergency-borrowing', moduleId: 'm4',
  title: 'Borrowing in an Emergency', subtitle: 'Calm choices when it rains hard.',
  objectives: ['Order safer options before emergency loans', 'Avoid panic borrowing traps'],
  body: 'A real emergency is sudden, necessary and urgent: an ER bill, a funeral, storm damage. Wants love to wear emergencies as costumes — sales, launches, barkada nights. When true emergencies hit, climb the ladder before tapping any app: your own savings first, then family or co-op help with clear terms, then an employer advance, and only then one small formal loan whose terms you have read. Panic borrows expensively: three apps approved at midnight turn one emergency into five due dates, and daily-collection schemes can charge what a week should not. For example, Mila\u2019s storm night cost less because she listed the exact repair amount first and asked her co-op in the morning.',
  cards: [
    ['A real emergency is sudden, necessary and urgent — medicine, hospital, storm damage.', 'alert-circle'],
    ['Climb the ladder: savings first, then family or co-op help, then a small formal loan.', 'wallet'],
    ['Employer advances and co-op emergency funds beat app stacking at midnight.', 'people'],
    ['Panic borrows expensively: three apps at once turn one emergency into five debts.', 'funnel'],
  ],
  questions: [
    mc('cd-l15-emergency-borrowing', 'm4', 'q1', 1, 'Define a true emergency.', 1, 'Which is a true emergency worth borrowing for?',
      'Sudden, necessary, urgent — an ER bill qualifies; a phone launch never does.', [
        'An emergency room bill',
        'A phone launch day',
        'Sale-day sneakers',
        'Concert tickets',
      ], 0),
    mc('cd-l15-emergency-borrowing', 'm4', 'q2', 1, 'Start the ladder at the bottom.', 1, 'What is the first rung of the emergency ladder?',
      'Your own savings — the fund that exists so emergencies stay small.', [
        'Your own savings',
        'The loan app with the flashiest ad',
        'The pawnshop queue',
        'A stranger\u2019s online offer',
      ], 0),
    pairs('cd-l15-emergency-borrowing', 'm4', 'q3', 1, 'Match situations to responses.', 1, 'Match each situation to the response that fits it. Tap a card, then its match.', 'The right ladder rung depends on the size and speed of the need.', [
      ['A small cash gap', 'Savings or family help'],
      ['A hospital bill', 'Formal emergency loan'],
      ['Three apps at once', 'Panic stacking'],
    ]),
    mc('cd-l15-emergency-borrowing', 'm4', 'q4', 2, 'Explain why stacking hurts.', 2, 'Why avoid borrowing from several loan apps at once?',
      'Multiplied charges and due dates crush the budget you are trying to protect.', [
        'Multiplied charges and due dates crush the budget',
        'Apps share one wallet automatically',
        'One app pays the others by itself',
        'Stacking lowers every interest rate',
      ], 0),
    wb('cd-l15-emergency-borrowing', 'm4', 'q5', 1, 'Size a loan to the real need.', 'Size the loan to the need.', 'In a crisis, borrow only the amount the ___ truly requires.',
      ['emergency', 'excitement', 'entertainment', 'extravaganza'], 0),
    pf('cd-l15-emergency-borrowing', 'm4', 'i1', 1, 'Anchor the term in a picture.', 1, '💸', 'Money for the hospital, not the sale', 'coral',
      ['Emergency loan', 'Shopping fund', 'Gift budget', 'Vacation cash'], 0),
    tf('cd-l15-emergency-borrowing', 'm4', 'i2', 1, 'Recall the first ladder rung.', 1,
      'If savings can cover the emergency, borrowing is unnecessary.',
      'The fund exists precisely so this moment costs no interest.', true),
    sc('cd-l15-emergency-borrowing', 'm4', 'i3', 2, 'Pick the calmest sufficient emergency move.',
      'Midnight: a child needs ₱1,800 of medicine. Three apps promise five-minute cash; the co-op opens at 8 a.m.; family can send by lunch.',
      'What is the calmest sufficient move?', 'Match the source to the clock — cheap help that arrives in time beats instant debt.', [
        { t: 'Ask family and the co-op first; use an app only if truly last', con: 'Right — hours matter, but the ladder usually arrives in time and costs far less.' },
        { t: 'Take all three approved apps immediately', con: 'The medicine costs ₱1,800; three apps add three due dates and multiplying charges.' },
        { t: 'Take the daily-collection scheme for speed', con: 'A week of daily collection can cost more than the medicine itself.' },
        { t: 'Wait a week for the salary and skip the medicine', con: 'Genuine urgent needs justify a small, well-chosen loan — waiting harms the child.' },
      ], 0),
    sb('cd-l15-emergency-borrowing', 'm4', 'i4', 1, 'Sort the sources: safer or costly trap.', 1, 'Sort each source: safer option or costly trap?',
      'Speed is not safety — the cheapest source that arrives in time wins.', ['Safer option', 'Costly trap'], [
        ['Co-op emergency fund', 0],
        ['Employer salary advance', 0],
        ['Family help with written terms', 0],
        ['Five loan apps stacked together', 1],
        ['Daily-collection 5-6 scheme', 1],
      ]),
    osq('cd-l15-emergency-borrowing', 'm4', 'i5', 2, 'Sequence the emergency money order.', 'Arrange the emergency money order.', 'Savings, family or co-op, employer advance, one small formal loan — in that order.', [
      'Check your savings first',
      'Ask family or the co-op',
      'Request an employer advance',
      'Take one small formal loan, terms read',
    ]),
    tf('cd-l15-emergency-borrowing', 'm4', 'i6', 2, 'Recall the daily-collection trap.', 2,
      'Borrowing ₱100 and repaying ₱150 within a week is a cheap emergency fix.',
      'That is 50 percent for seven days — the predatory pattern from Unit 2.', false),
    pairs('cd-l15-emergency-borrowing', 'm4', 'i7', 2, 'Separate need from costume.', 2, 'Match each claim to what it really is. Tap a card, then its match.', 'Wears costume emergencies well — need, never.', [
      ['An ER bill', 'Genuine need'],
      ['A sale-day phone', 'Dressed-up want'],
      ['A written repayment date', 'Keeps family loans clear'],
    ]),
    chat('cd-l15-emergency-borrowing', 'm4', 'i8', 2, 'Refuse panic app stacking.', 'Approved is not affordable — take only what the emergency costs.', [
      ['Besh', 'G! Sabay-sabay approved ka sa 3 apps?! Kunin mo na lahat, baka maubos bukas!'],
    ], [
      { t: 'Take only what the emergency costs — stacking creates five due dates', con: 'Right — unused approved credit still charges; one need needs one source.' },
      { t: 'Grab all three — the extra is a buffer', con: 'Borrowed buffers charge rent; a real buffer is savings, not debt.' },
      { t: 'Take two and keep one as backup', con: 'Still stacking — two due dates are already twice the calendar risk.' },
    ], 0),
    swipe('cd-l15-emergency-borrowing', 'm4', 'i9', 1, 'Classify responses as calm or panic.', 'Calm move', 'Panic move', 1, 'Swipe each response the way a calm borrower would.', [
      ['Computing the exact amount needed', true],
      ['Reading terms before tapping Accept', true],
      ['Borrowing from every approved app', false],
      ['Skipping the ladder entirely', false],
      ['Repaying one app with another', false],
    ]),
    spot('cd-l15-emergency-borrowing', 'm4', 'i10', 2, 'Spot the panic borrowing move.', 'Which line shows panic winning?', 'Panic spends twice: the emergency cost and the stacking cost.', [
      ['Storm damage waits; the hardware store opens in the morning.', false],
      ['Mila borrowed from four apps that approved her.', true],
      ['She listed the exact repair cost first.', false],
      ['She asked her co-op the next morning.', false],
    ]),
  ],
});

// ---------- m4 lesson 3: cd-l16-getting-out-of-debt ----------
const l16 = lesson({
  id: 'cd-l16-getting-out-of-debt', moduleId: 'm4',
  title: 'Getting Out of Debt', subtitle: 'Behind? Here is the way through.',
  objectives: ['Start recovery when payments fall behind', 'Avoid escape traps that deepen debt'],
  body: 'Falling behind is a problem with a sequence, not a shame to hide. Stop the leak first: no new loans while the old ones stand. Then one list — every debt with balance, rate and due date — turns panic into arithmetic. Call lenders before you miss: restructuring or longer terms often exist for borrowers who speak up early. Send every extra peso to the highest rate so interest falls fastest, and add income or trim costs to feed that peso. Accept help only where it is real: co-ops, licensed counselors and official agencies advise free or cheap, while paid "debt elimination" miracles and lenders who keep your phone are the traps wearing rescue costumes.',
  cards: [
    ['Stop the leak first: no new loans while paying off the old ones.', 'close-circle'],
    ['Call lenders before you miss — restructuring or longer terms often exist.', 'chatbubbles'],
    ['One list of every debt — balance, rate, due date — turns panic into a plan.', 'list'],
    ['Add income or trim costs so extra pesos attack the highest rate.', 'trending-up'],
  ],
  questions: [
    mc('cd-l16-getting-out-of-debt', 'm4', 'q1', 1, 'Start recovery correctly.', 1, 'What is the first step when payments fall behind?',
      'New loans feed the hole — the leak closes before anything else.', [
        'Stop taking new loans',
        'Apply for a bigger loan',
        'Hide the bills in a drawer',
        'Wait for a lottery win',
      ], 0),
    mc('cd-l16-getting-out-of-debt', 'm4', 'q2', 2, 'Explain the early call.', 2, 'Why talk to lenders before missing payments?',
      'Early borrowers can restructure; silent ones meet penalties and collectors.', [
        'Early borrowers may restructure before penalties stack',
        'Lenders forgive debts on request',
        'Calls cancel interest automatically',
        'Collectors prefer polite voices only',
      ], 0),
    pairs('cd-l16-getting-out-of-debt', 'm4', 'q3', 2, 'Map recovery moves to outcomes.', 2, 'Match each move to the outcome it brings. Tap a card, then its match.', 'The sequence works; each shortcut re-opens the hole.', [
      ['Talking early', 'Terms may be adjusted'],
      ['New loan for old debt', 'The trap deepens'],
      ['Highest rate first', 'Interest falls fastest'],
    ]),
    mc('cd-l16-getting-out-of-debt', 'm4', 'q4', 2, 'Spot the rescue costume.', 2, 'A "debt rescue" lender arrives but keeps your phone as security. What is it?',
      'A phone kept as security is a control tactic — the trap from Unit 2.', [
        'A predatory trap',
        'A licensed rescue service',
        'A government program',
        'A family loan',
      ], 0),
    wb('cd-l16-getting-out-of-debt', 'm4', 'q5', 2, 'Name the lender that deepens the trap.', 'Name the trap lender.', 'Borrowing from a ___ to pay old debt deepens the trap.',
      ['shark', 'teacher', 'farmer', 'barber'], 0),
    pf('cd-l16-getting-out-of-debt', 'm4', 'i1', 1, 'Anchor the tool in a picture.', 1, '🧾', 'Every debt on one page', 'yellow',
      ['Debt list', 'Wish list', 'Guest list', 'Playlist'], 0),
    tf('cd-l16-getting-out-of-debt', 'm4', 'i2', 1, 'Debunk the rollover myth.', 1,
      'Paying one loan with a bigger new loan shrinks total debt.',
      'Rollovers add principal and add interest — the hole only deepens.', false),
    sc('cd-l16-getting-out-of-debt', 'm4', 'i3', 2, 'Handle a pressure payment threat safely.',
      'Wanda missed two dues. A letter threatens "legal action in 24 hours unless you pay by e-wallet now" — from a number she does not know.',
      'What is the right move?', 'Pressure plus an unverifiable wallet is a scam pattern; go through official channels.', [
        { t: 'Contact the lender through official channels and request restructuring', con: 'Right — real lenders negotiate through verified lines; restructuring exists for early talkers.' },
        { t: 'Send the e-wallet payment within the deadline', con: 'Unknown numbers with countdowns collect money, not debts — this is the scam pattern.' },
        { t: 'Ignore everything, including the real lender', con: 'Real dues grow real penalties; only the fake threat gets ignored.' },
        { t: 'Borrow from a new app to settle the threat', con: 'A new loan for a fake threat is the deepest version of the trap.' },
      ], 0),
    sb('cd-l16-getting-out-of-debt', 'm4', 'i4', 1, 'Sort the recovery moves.', 1, 'Sort each move: a way out or deeper in?',
      'The way out is boring and works; the shortcuts all charge interest.', ['A way out', 'Deeper in'], [
        ['A written list of all debts', 0],
        ['Calling lenders to restructure', 0],
        ['App borrowing to pay app dues', 1],
        ['Keeping your phone as "collateral"', 1],
      ]),
    osq('cd-l16-getting-out-of-debt', 'm4', 'i5', 2, 'Sequence the debt recovery steps.', 'Arrange the recovery sequence.', 'Stop, list, talk, attack the highest rate — the way through, in order.', [
      'Stop all new borrowing',
      'List every debt with rates and dates',
      'Call lenders about restructuring',
      'Send the extra peso to the highest rate',
    ]),
    tf('cd-l16-getting-out-of-debt', 'm4', 'i6', 2, 'Recall where help is real.', 2,
      'Legitimate credit counseling and co-op guidance are usually free or low cost.',
      'Real help explains; fake help charges for miracles.', true),
    pairs('cd-l16-getting-out-of-debt', 'm4', 'i7', 1, 'Recall the recovery vocabulary.', 1, 'Match each term to its meaning. Tap a card, then its match.', 'Words first, then the walk.', [
      ['Restructuring', 'Adjusted terms, same debt'],
      ['Avalanche order', 'Highest rate first'],
      ['Side income', 'Extra pesos for debt'],
    ]),
    chat('cd-l16-getting-out-of-debt', 'm4', 'i8', 2, 'Refuse a paid debt-elimination seminar.', 'Debts are repaid, not erased — anyone selling erasure is selling air.', [
      ['Cousin Dodoy', 'Uy, may "debt elimination" seminar — bayad ₱2,000, aalisin daw lahat ng utang mo!'],
    ], [
      { t: 'No — real guidance is free or low cost, and debts are repaid, not erased', con: 'Right — elimination seminars charge for what no one can sell; real help teaches repayment.' },
      { t: 'Book two seats while the promo lasts', con: 'The ₱2,000 is the product; the "elimination" never comes.' },
      { t: 'Pay after it works, just to test', con: 'Testers pay too — the seminar takes any amount and delivers nothing.' },
    ], 0),
    swipe('cd-l16-getting-out-of-debt', 'm4', 'i9', 1, 'Classify moves as progress or setback.', 'Progress', 'Setback', 1, 'Swipe each move the way the debt list would grade it.', [
      ['An extra peso sent to the highest rate', true],
      ['A restructured term agreed in writing', true],
      ['A new app loan for an old due', false],
      ['Side selling of baked goods', true],
      ['Ignoring collection calls', false],
    ]),
    spot('cd-l16-getting-out-of-debt', 'm4', 'i10', 2, 'Spot the trap step in recovery.', 'Which step was the trap?', 'One "rescue" loan can undo four good steps.', [
      ['Rey stopped all new applications.', false],
      ['He listed four debts with rates.', false],
      ['He borrowed from a lender who kept his phone.', true],
      ['He called his bank about restructuring.', false],
    ]),
  ],
});

// ---------- m4 lesson 4: cd-l17-your-credit-action-plan ----------
const l17 = lesson({
  id: 'cd-l17-your-credit-action-plan', moduleId: 'm4',
  title: 'Your Credit Action Plan', subtitle: 'One page, one month, one habit.',
  objectives: ['Assemble a personal borrowing rules card', 'Run a monthly credit review'],
  body: 'Everything in this course compresses into one page you keep. When I borrow: rarely, for genuine needs, inside the budget. Before signing: read every term and compute the total. Every due date: an appointment paid two days early. My emergency fund: full enough that surprises do not need loans. My monthly review: one sitting checking dues, balances and the record for errors. Review, adjust, repeat — a plan you revisit beats a plan you admire. Track wins like a paid-off debt or a clean month, and let the streak grow. For example, Karla\u2019s one page turned six units of lessons into four lines she actually follows every payday.',
  cards: [
    ['Write one page: when I borrow, what I read, when I pay, what my fund covers.', 'clipboard'],
    ['Once a month: review dues, balances and your record in a single sitting.', 'calendar'],
    ['Track wins — a paid-off debt, a clean month — and let the streak grow.', 'checkmark-circle'],
    ['Review, adjust, repeat: a plan you revisit beats a plan you admire.', 'repeat'],
  ],
  questions: [
    mc('cd-l17-your-credit-action-plan', 'm4', 'q1', 1, 'Start the rules card.', 1, 'What belongs on a borrowing rules card?',
      'Concrete limits and habits — lines you can follow on payday.', [
        'Concrete personal limits and habits',
        'Other people\u2019s secrets',
        'A list of lender apps to try',
        'Motivational quotes only',
      ], 0),
    tf('cd-l17-your-credit-action-plan', 'm4', 'q2', 1, 'Adopt the review habit.', 1,
      'A plan reviewed monthly works better than a plan written once and admired.',
      'Reviewing catches drift while it is still cheap to correct.', true),
    mc('cd-l17-your-credit-action-plan', 'm4', 'q3', 2, 'Run a monthly review.', 2, 'During a monthly credit review, which items are checked?',
      'Dues, balances and the record — one sitting, three looks.', [
        'Due dates, balances and the record for errors',
        'Only the weather forecast',
        'Neighbors\u2019 salaries',
        'Celebrity loan gossip',
      ], 0),
    sb('cd-l17-your-credit-action-plan', 'm4', 'q4', 1, 'Draft the rules.', 1, 'Sort each line: on the rules card or off it?',
      'The card carries commitments, not vibes.', ['On the card', 'Off the card'], [
        ['Borrow only for genuine needs', 0],
        ['Pay two days early', 0],
        ['Borrow whenever approved', 1],
        ['Skip reading the terms', 1],
      ]),
    mc('cd-l17-your-credit-action-plan', 'm4', 'q5', 1, 'Pick the concrete borrowing line.', 1, 'Which card line is concrete enough to follow?',
      'Names, numbers and dates — vague rules cannot be obeyed.', [
        'Borrow at most ₱2,000, only for repairs or restocking',
        'Borrow whenever vibes feel right',
        'Borrow if someone offers nicely',
        'Borrow to keep up with barkada',
      ], 0),
    mini('cd-l17-your-credit-action-plan', 'm4', 'xm1', 'Assemble your one-page credit action plan.',
      'Mini challenge: write your one-page credit action plan. Fill every line with a rule you can follow this payday.',
      'A plan with numbers and dates survives payday; a plan with feelings does not.',
      'When I borrow: \nBefore signing: \nEvery due date: \nMy emergency fund: \nMy monthly review: \n',
      [
        { id: 'c1', label: 'Every line is filled in', pattern: '^[A-Za-z].*:\\s*\\S+', regex: true, multiline: true },
        { id: 'c2', label: 'The borrowing line names a purpose or a limit', pattern: '^When I borrow:.*(₱|[0-9]|need|repair|restock|emergency)', regex: true, multiline: true },
        { id: 'c3', label: 'The due-date line names a concrete habit', pattern: '^Every due date:.*(\\d|early|reminder|appointment|calendar)', regex: true, multiline: true },
        { id: 'c4', label: 'The review line mentions dues, balances, record or score', pattern: '^My monthly review:.*(dues|balance|record|score)', regex: true, multiline: true },
      ],
      'When I borrow: Only genuine needs, at most ₱2,000, inside the budget.\nBefore signing: Read every term and compute the total repayment.\nEvery due date: Pay two days early, tracked on one calendar.\nMy emergency fund: ₱3,000 rebuilt monthly until it covers a hospital visit.\nMy monthly review: Check dues, balances and my record for errors, first Sunday.'),
    pairs('cd-l17-your-credit-action-plan', 'm4', 'i2', 2, 'Tie the course together.', 2, 'Match each rule to the outcome it protects. Tap a card, then its match.', 'Four rules, four protected outcomes — the whole course in one card.', [
      ['Borrow rarely', 'Debt stays light'],
      ['Read everything', 'No surprise charges'],
      ['Dues as appointments', 'Record stays clean'],
      ['Fund kept full', 'Emergencies stay small'],
    ]),
    sc('cd-l17-your-credit-action-plan', 'm4', 'i3', 2, 'Apply the rules card to a new offer.',
      'Six months after finishing the course, Jay-R gets a raise and an app pushes "Pre-approved ₱50,000!" with one tap.',
      'What do his rules say?', 'The rules answer offers so willpower does not have to.', [
        { t: 'Decline unless a budgeted genuine need exists; raise goes to fund and goals', con: 'Right — offers knock weekly; the card decides, and the raise builds the fund instead.' },
        { t: 'Accept — the raise proves he can afford ₱50,000', con: 'A raise is income, not a need; ₱50,000 creates a due date the budget never met.' },
        { t: 'Accept half as a test of discipline', con: 'Testing discipline with debt is how discipline fails — the card already answered.' },
        { t: 'Accept and invest it quickly for profit', con: 'Borrowed money chasing fast profits is the trap this course was built to close.' },
      ], 0),
    osq('cd-l17-your-credit-action-plan', 'm4', 'i4', 2, 'Sequence the monthly review.', 'Arrange the monthly review in order.', 'Calendar, balances, record, adjust — the loop that keeps the plan alive.', [
      'Open the dues calendar',
      'Check balances and payments made',
      'Scan the record for errors',
      'Adjust the plan and the rules',
    ]),
    tf('cd-l17-your-credit-action-plan', 'm4', 'i5', 2, 'Keep rules stable.', 2,
      'Your rules card should change every week to stay exciting.',
      'Rules are commitments, not entertainment — they change only when life genuinely does.', false),
    wb('cd-l17-your-credit-action-plan', 'm4', 'i6', 1, 'Write the genuine-need borrowing rule.', 'Write the borrowing rule.', 'Borrow only when the need is ___ and the budget fits.',
      ['genuine', 'glamorous', 'urgent-looking', 'trendy'], 0),
    swipe('cd-l17-your-credit-action-plan', 'm4', 'i7', 1, 'Curate the habits to keep or drop.', 'Keep', 'Drop', 1, 'Curate the habits: keep the keepers, drop the drifters.', [
      ['Paying before the due date', true],
      ['Reading every term', true],
      ['Borrowing for clout', false],
      ['Stacking loan apps', false],
      ['Reviewing dues monthly', true],
    ]),
    chat('cd-l17-your-credit-action-plan', 'm4', 'i8', 2, 'Script a refusal to instant offers.', 'Script the refusal once, use it forever.', [
      ['Aling Nena', 'Anong sasabihin ko kapag may nag-offer na "instant approval" sa palengke?'],
    ], [
      { t: '"I borrow only on written terms that fit my budget" — then walk away', con: 'Right — a rehearsed line ends the pitch before the pressure starts.' },
      { t: '"Send the money first, papers later"', con: 'That sentence is the advance-fee scam in the borrower\u2019s own voice.' },
      { t: '"How much is the approval fee?"', con: 'Asking the fee\u2019s price treats the scam as negotiable — it is a walk-away pattern.' },
    ], 0),
    spot('cd-l17-your-credit-action-plan', 'm4', 'i9', 2, 'Spot the weakest card line.', 'Which card line is weakest?', 'A fund-less plan borrows at the first surprise — the line fails exactly when needed.', [
      ['Borrow only for tuition, repairs or restocking.', false],
      ['Pay two days before every due date.', false],
      ['My fund covers: none — loan apps are my fund.', true],
      ['Monthly review: dues, balances, record.', false],
    ]),
    pf('cd-l17-your-credit-action-plan', 'm4', 'i10', 1, 'End where the record began.', 1, '🛡️', 'The record you guarded all course', 'mint',
      ['Credit record', 'Broken chain', 'Lost key', 'Old ticket'], 0),
  ],
});

// ---------------------------------------------------------------- wire up
course.modules.push({
  id: 'm3',
  title: 'Credit Scores and Records',
  description: 'The payoff of good habits: what a credit record shows, who keeps it in the Philippines, which factors move your score, how to build it up month by month, and how to guard it from errors, fixers and identity thieves.',
  accent: 'mint',
  lessons: ['cd-l10-your-credit-record', 'cd-l11-credit-score-factors', 'cd-l12-building-your-score', 'cd-l13-protecting-your-record'],
  objectives: [
    'Explain what a credit record and score tell lenders',
    'Adopt habits that build a score up over time',
    'Protect the record from errors, scams and identity theft',
  ],
  exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: TOPIC, count: 10 }] },
});
course.modules.push({
  id: 'm4',
  title: 'Borrowing for Life Goals',
  description: 'Loans in practice: matching big goals to the right financing, staying calm in emergencies, climbing out when debt is already heavy, and the one page that keeps it all together for life.',
  accent: 'lavender',
  lessons: ['cd-l14-borrowing-for-big-goals', 'cd-l15-emergency-borrowing', 'cd-l16-getting-out-of-debt', 'cd-l17-your-credit-action-plan'],
  objectives: [
    'Match big-goal borrowing to budgets and real benefits',
    'Handle emergencies and debt recovery without traps',
    'Keep a personal credit action plan alive',
  ],
  exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: TOPIC, count: 10 }] },
});
course.lessons.push(l10, l11, l12, l13, l14, l15, l16, l17);

// ---------------------------------------------------------------- self-check
const CHOICE = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);
const INTERACTIVE = new Set(['scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare', 'mini_challenge',
  'match_pairs', 'sort_buckets', 'true_false', 'word_bank', 'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard']);
const wc = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
const globalIds = new Set();
const problems = [];
for (const l of course.lessons) {
  const qs = l.questions;
  if (qs.length < 15 || qs.length > 20) problems.push(`${l.id}: ${qs.length} questions`);
  if (wc(l.intro.body) < 55 || wc(l.intro.body) > 140) problems.push(`${l.id}: intro body ${wc(l.intro.body)} words`);
  if (l.intro.cards.length < 3 || l.intro.cards.length > 4) problems.push(`${l.id}: ${l.intro.cards.length} cards`);
  l.intro.cards.forEach((c) => { if (wc(c.text) > 28) problems.push(`${l.id}: card text ${wc(c.text)} words`); });
  let run = 0, mcCount = 0, inter = 0;
  const types = {};
  qs.forEach((q, i) => {
    if (globalIds.has(q.id)) problems.push(`duplicate id ${q.id}`);
    globalIds.add(q.id);
    if (q.topicId !== TOPIC) problems.push(`${q.id}: topicId`);
    if (q.courseId !== courseId || q.lessonId !== l.id || q.moduleId !== l.moduleId) problems.push(`${q.id}: parent refs`);
    if (q.xp < 5 || q.xp > 15) problems.push(`${q.id}: xp ${q.xp}`);
    if (![1, 2, 3].includes(q.difficulty)) problems.push(`${q.id}: difficulty`);
    if (!q.learningObjective || !q.prompt || !q.explanation) problems.push(`${q.id}: empty field`);
    if (wc(q.prompt) > 28) problems.push(`${q.id}: prompt ${wc(q.prompt)}w`);
    if (wc(q.explanation) > 40) problems.push(`${q.id}: explanation ${wc(q.explanation)}w`);
    const expectId = i < 5 ? `${l.id}-q${i + 1}` : (q.type === 'mini_challenge' ? `${l.id}-xm1` : `${l.id}-i${i - 4}`);
    if (q.id !== expectId) problems.push(`${l.id}[${i}]: id ${q.id} != ${expectId}`);
    if (i < 5 && q.answers) q.answers.forEach((a, k) => { if (a.id !== `${l.id}-q${i + 1}-a${k}`) problems.push(`${q.id}: answer id ${a.id}`); });
    if (i >= 5 && !INTERACTIVE.has(q.type)) problems.push(`${q.id}: appended non-interactive ${q.type}`);
    if (CHOICE.has(q.type)) { run += 1; if (run > 2) problems.push(`${l.id}: ${run} choice in a row at ${q.id}`); } else run = 0;
    if (q.type === 'multiple_choice') { mcCount += 1; if (q.answers.length !== 4) problems.push(`${q.id}: mc answers`); }
    const answerTexts = q.type === 'true_false' ? [] : q.type === 'word_bank' ? (q.bank ?? []) : (q.answers ?? []);
    for (const a of answerTexts) if (wc(a.text) > 14) problems.push(`${q.id}: answer ${wc(a.text)}w`);
    if (INTERACTIVE.has(q.type)) inter += 1;
    types[q.type] = (types[q.type] || 0) + 1;
    if (q.type === 'scenario_choice') {
      if (!q.scenario) problems.push(`${q.id}: no scenario`);
      if (q.answers.length < 3 || q.answers.length > 4) problems.push(`${q.id}: sc answers`);
      for (const a of q.answers) if (!q.consequences?.[a.id]) problems.push(`${q.id}: missing consequence`);
    }
    const slug = q.id.slice(l.id.length + 1);
    const authoredByPatch = l.moduleId === 'm3' || l.moduleId === 'm4' || /^i(3|4|5|6|7|8|9|10)$/.test(slug);
    if (q.type === 'word_bank' && authoredByPatch) {
      if ((q.sentence.match(/___/g) || []).length !== 1) problems.push(`${q.id}: ___`);
      if (wc(q.sentence.replace('___', 'x')) > 12) problems.push(`${q.id}: sentence ${wc(q.sentence.replace('___', 'x'))}w`);
      if (!q.correctWordIds?.length) problems.push(`${q.id}: correctWordIds`);
    }
    if (q.type === 'match_pairs' && (q.left.length < 3 || q.left.length > 4)) problems.push(`${q.id}: pairs ${q.left.length}`);
    if (q.type === 'sort_buckets') {
      const per = {};
      for (const it of q.items) per[it.bucketId] = (per[it.bucketId] || 0) + 1;
      for (const [b, n] of Object.entries(per)) if (n < 2) problems.push(`${q.id}: bucket ${b} has ${n}`);
    }
    if (q.type === 'order_steps' && (q.steps.length < 4 || q.steps.length > 5)) problems.push(`${q.id}: steps`);
    if (q.type === 'swipe_cards') {
      if (q.cards.length < 5 || q.cards.length > 6) problems.push(`${q.id}: swipe cards`);
      if (q.cards.some((c) => typeof c.correct !== 'boolean')) problems.push(`${q.id}: swipe bool`);
      if (!q.leftLabel || !q.rightLabel) problems.push(`${q.id}: swipe labels`);
    }
    if (q.type === 'spot_the_issue') {
      const issues = q.chunks.filter((c) => c.isIssue).length;
      if (issues < 1 || issues > 2) problems.push(`${q.id}: ${issues} issues`);
      if (q.chunks.length < 3 || q.chunks.length > 6) problems.push(`${q.id}: chunks ${q.chunks.length}`);
    }
    if (q.type === 'chat_reply') {
      if (q.options.length !== 3) problems.push(`${q.id}: chat options`);
      if (!q.consequences) problems.push(`${q.id}: chat consequences`);
      for (const o of q.options) if (!q.consequences?.[o.id]) problems.push(`${q.id}: chat consequence ${o.id}`);
    }
    if (q.type === 'picture_flashcard') {
      if (q.answers.length < 3 || q.answers.length > 4) problems.push(`${q.id}: pf answers`);
      if (!['mint', 'lavender', 'yellow', 'coral', 'sky'].includes(q.scene)) problems.push(`${q.id}: scene`);
      if ([...q.emoji].length > 3) problems.push(`${q.id}: emoji len`);
      if (wc(q.caption ?? '') > 8) problems.push(`${q.id}: caption ${wc(q.caption)}w`);
      if (q.answers.some((a) => wc(a.text) > 3)) problems.push(`${q.id}: pf answer words`);
      if (q.prompt !== 'Which term matches the picture?') problems.push(`${q.id}: pf prompt`);
    }
    if (q.type === 'mini_challenge') {
      if (types.mini_challenge > 1) problems.push(`${l.id}: >1 mini_challenge`);
      if (!q.starter || !q.sampleSolution || !q.checks?.length) problems.push(`${q.id}: mini fields`);
    }
  });
  if (inter / qs.length < 0.4) problems.push(`${l.id}: interactive ${inter}/${qs.length}`);
  if (mcCount > 3) problems.push(`${l.id}: ${mcCount} mc`);
  const hasReq = types.match_pairs >= 1 && types.word_bank >= 1 && types.picture_flashcard >= 1 &&
    ((types.order_steps || 0) + (types.sort_buckets || 0) + (types.scenario_choice || 0) + (types.true_false || 0) >= 1);
  if (!hasReq) problems.push(`${l.id}: missing required type mix`);
  console.log(`${l.id}: ${qs.length}q mc=${mcCount} inter=${inter} | ${Object.entries(types).map(([t, n]) => `${t}:${n}`).join(' ')}`);
}
for (const mod of course.modules) {
  const bank = mod.lessons.flatMap((lid) => course.lessons.find((l) => l.id === lid)?.questions ?? []);
  const legal = bank.filter((q) => !INTERACTIVE.has(q.type));
  if (mod.exam.questionCount > legal.length) problems.push(`${mod.id}: exam wants ${mod.exam.questionCount}, pool ${legal.length}`);
  console.log(`${mod.id}: exam-legal pool=${legal.length} (need ${mod.exam.questionCount})`);
}
if (problems.length) { console.error('SELF-CHECK FAIL:\n' + problems.join('\n')); process.exit(1); }

writeFileSync(FILE, JSON.stringify(course, null, 2) + '\n');
console.log(`\nOK: wrote ${FILE}`);
if (xpClamped.length) console.log(`xp clamped (deviation): ${xpClamped.join(', ')}`);
console.log(`contentVersion=2 modules=${course.modules.length} lessons=${course.lessons.length} questions=${course.lessons.reduce((s, l) => s + l.questions.length, 0)}`);
