#!/usr/bin/env node
/**
 * investing-fundamentals expansion patch (Task 1b-F).
 *
 * - Appends 8 interactive questions (i3..i10) to each of the 10 existing
 *   lessons (existing questions are never touched or reordered).
 * - Adds modules m3 + m4 with 8 new lessons (15-16 questions each).
 *
 * Run from /home/z/Kodumi:  node task-content/investing-fundamentals.patch.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, 'data', 'courses', 'investing-fundamentals.json');
const course = JSON.parse(readFileSync(file, 'utf8'));

const COURSE = 'investing-fundamentals';
const TOPIC = 't-investing';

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
//    Existing questions are NEVER modified or reordered.
// ---------------------------------------------------------------------------
const APPENDS = {
  'iv-l01-what-is-investing': [
    pc('Recognize investing in a picture.', 1, '🌱', 'Money planted to grow later', 'mint',
      'A seedling stands for growth that takes time — the heart of investing.', ['Investing', 'Lottery ticket', 'Instant cash', 'Borrowing'], 0),
    tf('Recall that investing never guarantees growth.', 1, 'Investing guarantees that your money will grow.', 'Nothing in investing is guaranteed: values depend on future results that nobody controls. Guaranteed-growth promises are red flags.', false),
    os('Sequence a beginner’s investing routine.', 2, 'Arrange a beginner’s first investing steps.', 'Set aside money you will not need soon, pick a simple diversified fund, accept the swings, then review calmly each year.',
      ['Set aside money you will not need soon', 'Choose a simple, diversified fund', 'Accept that value can rise or fall', 'Review progress calmly every year']),
    cr('Explain how investing differs from gambling.', 2,
      'Investing? That is just gambling with extra steps, bunso.',
      'Kuya Jun',
      ['Both take risk, but investing owns something productive', 'You are right, I will stop investing', 'Then I will just bet bigger to win faster'], 0,
      ['Owning a share of a productive venture is the difference gambling lacks.', 'Quitting keeps every peso idle forever.', 'Bigger bets make losses bigger, not smarter.']),
    sw('Classify everyday money moves.', 1, 'Spending or investing? Sort them.', 'Spending consumes value today; investing commits money for possible growth later.',
      'Spending', 'Investing',
      [['Buying milk tea after class', false], ['Buying fund shares monthly', true], ['Buying raffle tickets', false], ['Buying a share of a sari-sari store', true], ['Buying concert tickets tonight', false]]),
    sc('Identify investing in a money decision.', 2, 'Which choice is actual investing?',
      'Co-owning a productive business for a share of profits is investing; the rest either gamble, stall, or add risk.',
      'Carlo saved â±5,000. He could co-own a friend’s carinderia for a share of profits, buy raffle tickets, or leave the cash in a drawer.',
      ['Co-owning the carinderia for a share of profits', 'Buying raffle tickets for the jackpot', 'Leaving the cash in a drawer forever', 'Lending it with no paperwork'], 0,
      ['Owning a productive share is exactly what investing means.', 'Raffles are a pure gamble with negative expected value.', 'Idle cash never grows and quietly loses to inflation.', 'Informal lending risks both the money and the friendship.']),
    wb('Recall that investing is patient, not instant.', 1, 'Complete the lesson’s reminder.',
      'Real investing grows slowly over years; anything promising instant riches is a warning sign, not an opportunity.',
      'Real investing is patient and never promises ___ riches.', ['instant', 'huge', 'legal', 'safe'], 0),
    si('Spot money that should not be invested yet.', 2, 'Bianca’s money plan: tap the risky part.',
      'Money needed within weeks stays in savings. Investing rent money risks a forced loss-sale exactly when the bill arrives.',
      [['Keeps one month of expenses in savings', false], ['Invests the money meant for rent next week', true], ['Invests a small amount every payday', false], ['Reads about funds before buying', false]]),
  ],
  'iv-l02-saving-vs-investing': [
    wb('Match money to its container by timeframe.', 2, 'Complete the split.',
      'Savings keep short-term money safe and reachable; investing is for money that can wait out the swings.',
      'Short-term money belongs in savings; money that can wait for years can be ___.', ['invested', 'donated', 'gamble-bet', 'frozen'], 0),
    pc('Match the piggy-bank picture to saving.', 1, '🐷', 'Reachable money for near-term goals', 'yellow',
      'The piggy bank is the classic picture of saving: safe, steady, and there when you need it.', ['Saving', 'Investing', 'Borrowing', 'Insurance'], 0),
    sb('Sort goals by savings versus investing.', 1, 'Sort each goal into its bucket.', 'Goals within a year stay in savings; goals years away can accept investment risk.',
      ['Keep in savings', 'Invest for years'],
      [['Emergency fund for surprises', 0], ['Tuition due next semester', 0], ['Retirement money for age 60', 1], ['College fund for a newborn', 1]]),
    os('Order the money priorities.', 2, 'Arrange the priority order.', 'Safety first: a buffer for surprises, then expensive debt gone, then long-term money can invest.',
      ['Build an emergency fund in savings', 'Pay off expensive debt', 'Invest money you will not need for years', 'Review the plan each year']),
    tf('Keep near-term money out of the market.', 1, 'Tuition money due next month belongs in the stock market.', 'Next month’s tuition needs certainty. Markets can be down exactly when the bill is due.', false),
    cr('Explain why short-term money stays in savings.', 2,
      'I put next week’s fare money in a stock! Ang bilis daw kumita.',
      'Besh Liza',
      ['Short-term money should stay in savings', 'Great — stocks are always safe', 'Withdraw more every week to ride the wins'], 0,
      ['Fare money is for Friday, not for a market that can dip any day.', 'Stocks are never always-safe; they fall too.', 'Trading in and out adds fees and risk to money you need now.']),
    sc('Apply the save-versus-invest split.', 2, 'What is the smartest split?',
      'The ₱1,500 due soon stays safe in savings; only the spare ₱500 is money that can wait out risk.',
      'Rico has ₱2,000. A school project costing ₱1,500 is due in three weeks; the rest is spare money.',
      ['Keep ₱1,500 in savings; invest only the spare ₱500', 'Invest all ₱2,000 in a hot stock', 'Spend ₱2,000 on a sale gadget', 'Lend all ₱2,000 to a classmate'], 0,
      ['Near-term money stays safe; only spare money takes risk.', 'If the stock dips, the project money goes with it.', 'A gadget is spending, not saving or investing.', 'Informal loans often lose both money and friends.']),
    sw('Route each goal to savings or investing.', 1, 'Savings or investing? Sort them.', 'Goals arriving soon need savings; goals years away can grow through investing.',
      'Savings', 'Investing',
      [['Emergency fund', true], ['Retirement fund', false], ['Fare money for this week', true], ['Money for age 60', false], ['Money free for ten years', false]]),
  ],
  'iv-l03-risk-and-return': [
    wb('Link higher returns to higher risk.', 2, 'Complete the trade-off.',
      'Risk and return travel together: chasing bigger gains means accepting bigger possible losses.',
      'Chasing bigger returns usually means accepting ___ risk.', ['higher', 'zero', 'hidden', 'seasonal'], 0),
    pc('Match the falling chart to market risk.', 1, '📉', 'Values can fall, not only rise', 'coral',
      'A falling line is the honest picture of market risk: drops are part of the deal.', ['Market drop', 'Free bonus', 'Fixed interest', 'Tax refund'], 0),
    sb('Sort choices by risk level.', 2, 'Lower risk or higher risk? Sort them.', 'Insured deposits and government bonds are lower risk; single startups and hype coins are higher risk.',
      ['Lower risk', 'Higher risk'],
      [['Savings account', 0], ['Government retail treasury bond', 0], ['One startup company’s stock', 1], ['Trending meme coin', 1]]),
    sc('Choose a fund that matches risk tolerance.', 2, 'Which fund fits a long-term investor who can hold through drops?',
      'Fund B’s higher average comes with deep dips; it fits only investors who can hold years without panic. Fund A is not guaranteed either â just slower.',
      'Two funds: Fund A grew about 3% a year with small wiggles. Fund B averaged 8% a year but fell 20% in some years.',
      ['Fund B, if they can hold through drops', 'Fund A, because its growth is guaranteed', 'Neither — investing always loses', 'Whichever paid best last month'], 0,
      ['The higher average is real â but only for holders who survive the dips.', 'Fund A’s steadiness still offers no guarantee.', 'Avoiding all risk also avoids all growth.', 'Last month is noise; averages over years matter.']),
    tf('Recall the risk-return trade-off.', 1, 'Safer choices usually grow more slowly.', 'Lower risk means less chance of loss and also less expected reward — the trade-off at the heart of investing.', true),
    cr('Flag a guaranteed-return pitch politely.', 2,
      'I found one! Sure na 50% a month, guaranteed daw!',
      'Tita Baby',
      ['Guaranteed huge returns are a scam signal', 'Send everything today, Tita', 'Ask her to borrow more to invest'], 0,
      ['No honest investment can guarantee 50% a month — that promise is the scam itself.', 'Sending money into a guaranteed-return scheme is how scams cash out.', 'Borrowing to invest doubles the damage when it collapses.']),
    sw('Separate red flags from normal market behavior.', 1, 'Red flag or normal? Sort them.', 'Swings and slow compounding are normal; guarantees, hype pressure, and recruiting bonuses are not.',
      'Red flag', 'Normal',
      [['"Guaranteed 100% in one week"', true], ['Prices that rise and fall', false], ['"No risk, high reward, always"', true], ['Long-term growth with swings', false], ['"Invite 5 friends for a bonus"', true]]),
    si('Spot the danger inside an opportunity.', 2, 'Nadine is choosing an "opportunity". Tap the danger.',
      'Registration and plain explanations are good signs; guaranteed monthly returns and recruitment pressure are classic scam markers.',
      [['Registered with the SEC', false], ['Promises 40% every month, guaranteed', true], ['Explains where the money actually goes', false], ['Pressures her to recruit friends fast', true]]),
  ],
  'iv-l04-power-of-compounding': [
    wb('Define compounding in one sentence.', 1, 'Complete the definition.',
      'Compounding is growth on growth: earnings join the base and start producing their own earnings.',
      'With compounding, your earnings start ___ their own earnings.', ['earning', 'hiding', 'borrowing', 'ignoring'], 0),
    pc('Match the seedling picture to compounding.', 1, '🌱', 'Growth growing on growth', 'mint',
      'The seedling shows compounding: small gains, reinvested, stack into growth on growth.', ['Compounding', 'Gambling', 'Depreciation', 'Taxation'], 0),
    os('Sequence the compounding loop.', 2, 'Arrange the compounding loop.', 'Earn, reinvest, and the bigger base earns more next time — each loop bigger than the last.',
      ['Earn interest or dividends', 'Reinvest them into the same fund', 'The bigger base earns more', 'Next year’s growth is larger']),
    sc('Compare early versus late compounding.', 2, 'Who likely ends with more, and why?',
      'Ten extra years of compounding beats the same contributions started later. Time in the market does the heavy lifting.',
      'Ana invests ₱1,000 yearly starting at age 20. Marco invests ₱1,000 yearly starting at age 30. Both stop at 60.',
      ['Ana — her money compounds ten more years', 'Marco — later money grows faster', 'They end exactly equal', 'Neither grows without lucky picks'], 0,
      ['Extra years mean extra compounding loops on top of the same contributions.', 'Starting later cannot outrun starting earlier.', 'Equal inputs are not equal outcomes when time differs.', 'Compounding works on any diversified holding, no genius required.']),
    tf('Connect withdrawals to slower compounding.', 1, 'Withdrawing your gains every year slows compounding down.', 'Gains pulled out never join the base, so future growth is computed on a smaller amount.', true),
    cr('Defend small steady contributions.', 2,
      '₱100 a month? Wala namang mangyayari diyan.',
      'Kuya Paolo',
      ['Small amounts still compound for years', 'You are right, I will stop saving', 'Better to bet it all on one stock'], 0,
      ['₱100 monthly for 20 years is ₱24,000 contributed before any growth.', 'Stopping keeps the balance flat forever.', 'All-in bets concentrate risk; small steady investing spreads it.']),
    sw('Classify habits that help or hurt compounding.', 1, 'Helps or hurts compounding? Sort them.', 'Reinvesting, starting early, and staying invested feed the loop; withdrawals and breaks starve it.',
      'Hurts it', 'Helps it',
      [['Reinvesting dividends', false], ['Withdrawing gains monthly for gadgets', true], ['Starting to invest early', false], ['Pausing contributions for a year', true], ['Staying invested for decades', false]]),
    si('Find what breaks a compounding plan.', 2, 'Marco’s plan: tap what breaks it.',
      'The monthly pull-out keeps the base small, so compounding has nothing to compound.',
      [['Invests ₱500 every payday', false], ['Pulls out all gains each month for gadgets', true], ['Leaves the rest untouched for years', false], ['Automates the monthly investment', false]]),
  ],
  'iv-l05-diversification': [
    wb('Recall what diversification spreads across.', 1, 'Complete the definition.',
      'Diversification means many different holdings, so one bad result cannot sink the whole plan.',
      'Diversification spreads your money across ___ kinds of investments.', ['different', 'identical', 'borrowed', 'secret'], 0),
    pc('Match the basket picture to diversification.', 1, '🧺', 'Many kinds, one basket', 'lavender',
      'The basket of mixed holdings pictures diversification — eggs in more than one basket.', ['Diversification', 'Gambling', 'Loan sharking', 'Panic selling'], 0),
    sb('Classify concentrated versus diversified holdings.', 2, 'Concentrated or diversified? Sort them.', 'Concentrated means one bet carries everything; diversified means many holdings share the load.',
      ['Concentrated', 'Diversified'],
      [['All savings in one mining stock', 0], ['A fund holding 30 companies', 1], ['One friend’s startup promise', 0], ['An index fund plus a bond fund', 1]]),
    sc('Pick the diversified choice.', 1, 'Which is the diversified choice?',
      'A fund holding many companies limits the damage any single one can do; one hot stock is a single point of failure.',
      'Liza has ₱10,000. Option A: all in one hot stock her officemate tipped. Option B: a fund holding many companies.',
      ['Option B — one bad company cannot sink it', 'Option A — tips always work out', 'Both are equally safe', 'Neither — diversification is a myth'], 0,
      ['Spreading across many holdings is exactly what diversification means.', 'Tips fail often enough that single-stock risk is real.', 'Single-stock bets and funds are not equally safe.', 'Diversification is the oldest risk tool in investing.']),
    tf('Recall the limit of diversification.', 2, 'Diversification removes every kind of risk.', 'It lowers single-company risk, but market-wide swings still touch every diversified portfolio.', false),
    cr('Answer an all-in tip with diversification.', 2,
      'All-in ako sa isang stock — sure winner daw sa group chat!',
      'Kuya Rei',
      ['Spread the money instead — no stock is sure', 'All-in is smart, Kuya', 'Sell everything and buy raffle tickets'], 0,
      ['One holding means one bad headline can erase years.', 'No stock is a sure winner; all-in concentrates everything.', 'Raffles are pure gambling, the opposite of diversifying.']),
    sw('Rate each portfolio as concentrated or diversified.', 1, 'Concentrated or diversified?', 'One of anything is concentration; funds and mixes spread the risk.',
      'Concentrated', 'Diversified',
      [['One hot stock', true], ['An index fund', false], ['One crypto coin', true], ['A fund of many companies', false], ['A stocks-plus-bonds mix', false]]),
    os('Sequence building a simple spread.', 2, 'Arrange the steps to diversify.', 'Buffer first, then a broad core fund, a bond layer for balance, and a yearly check of the mix.',
      ['Keep your emergency fund in savings', 'Put most investing money in a broad fund', 'Add bonds for balance', 'Check the mix once a year']),
  ],
  'iv-l06-time-horizons': [
    wb('Park near-term money in safe choices.', 1, 'Complete the rule.', 'The shorter the horizon, the safer the parking spot — swings need years to smooth out.',
      'Money you need within a year should stay in ___ choices.', ['safe', 'risky', 'trendy', 'leveraged'], 0),
    pc('Match the calendar picture to time horizon.', 1, '📅', 'How long money can stay invested', 'sky',
      'The calendar is the picture of a time horizon: the length of time money can stay invested.', ['Time horizon', 'Interest rate', 'Dividend', 'Commission'], 0),
    sb('Sort goals by horizon.', 1, 'Short horizon or long horizon?', 'Months-scale needs stay in savings; years-scale goals can ride the market.',
      ['Short horizon', 'Long horizon'],
      [['Fare and food money', 0], ['Tuition due in four months', 0], ['Retirement at 60', 1], ['House down payment in eight years', 1]]),
    sc('Protect a short-horizon goal.', 1, 'What should Belle do?',
      'Five months is too short for stocks: a dip at due-time would hurt. Savings keep the ₱8,000 certain.',
      'Belle needs ₱8,000 tuition in five months. Her classmate says invest it in stocks for a quick profit.',
      ['Keep it in savings — five months is too short', 'Invest it in the hottest stock', 'Bet it on a basketball game', 'Borrow at 10% monthly instead'], 0,
      ['Short horizons need certainty, which savings provide.', 'The market has no deadline courtesy — it can dip in month five.', 'Betting is gambling, not investing.', '10% monthly borrowing multiplies the problem.']),
    tf('Match longer horizons to more risk capacity.', 1, 'A longer horizon lets you accept more ups and downs.', 'Years give dips time to recover, so long-horizon money can hold riskier, higher-expectation choices.', true),
    cr('Refuse a quick-profit pitch for tuition money.', 2,
      'Invest your tuition! I doubled mine last month, bro.',
      'Classmate Gab',
      ['Tuition is near-term money — savings only', 'Great idea, sending my tuition now', 'I will borrow more to invest even bigger'], 0,
      ['His lucky month is not a system; your tuition has a deadline.', 'Sending deadline-money into stocks risks the semester itself.', 'Borrowing at high rates to gamble on markets stacks loss on loss.']),
    os('Sequence matching goals to horizons.', 2, 'Arrange the matching steps.', 'List, date, park, invest: near-term goals to savings, long-term goals to investments.',
      ['List each goal and its amount', 'Write the year you will need it', 'Park near-term goals in savings', 'Invest goals five or more years away']),
    sw('Route money by horizon.', 1, 'Keep in savings or invest long-term?', 'Months matter: bills and dues stay safe; decade-scale money can invest.',
      'Keep in savings', 'Invest long-term',
      [['Rent money', true], ['Retirement fund', false], ['Tuition due in three months', true], ['Money for age 60', false], ['Wedding fund for 2035', false]]),
  ],
  'iv-l07-inflation-purchasing-power': [
    wb('Recall what inflation does to pesos.', 1, 'Complete the effect.', 'Inflation raises prices, so the same peso buys less than it used to.',
      'As prices rise, each peso buys ___ than before.', ['less', 'more', 'exactly', 'double'], 0),
    pc('Match the grocery basket to inflation.', 1, '🛒', 'Same basket, higher prices', 'yellow',
      'The fuller-priced basket is inflation in one picture: the same goods cost more pesos.', ['Inflation', 'Discount', 'Dividend', 'Salary raise'], 0),
    sc('Reason about idle cash and rising prices.', 2, 'What happened to the drawer money?',
      'The bills are unchanged, but prices rose — so the same ₱10,000 buys fewer goods. Idle cash quietly shrinks in real value.',
      'Lolo kept ₱10,000 in a drawer for ten years. The rice that cost ₱40 a kilo now costs ₱60.',
      ['It still exists but buys less rice', 'It grew even faster than prices', 'It became immune to prices', 'It doubled by itself'], 0,
      ['Unchanged bills plus higher prices equals smaller buying power.', 'A drawer pays zero; it cannot outgrow prices.', 'No cash is immune to inflation.', 'Nothing doubles without earning something.']),
    tf('State the real-value cost of idle cash.', 1, 'Cash sitting still loses buying power when prices rise.', 'With prices rising every year, zero-interest cash buys less each year — the quiet tax of inflation.', true),
    sb('Sort holdings by their usual fight with inflation.', 2, 'Usually beats inflation, or often loses?', 'Over long periods, diversified growth assets have historically outpaced prices; idle cash rarely does.',
      ['Usually beats inflation over years', 'Often loses to inflation'],
      [['A diversified stock fund', 0], ['Cash under the mattress', 1], ['A plain savings account at 1%', 1], ['A broad index fund held long-term', 0]]),
    cr('Respect elders while teaching real value.', 2,
      'Huwag mag-invest. Cash is safest, iha.',
      'Lolo Ben',
      ['Cash suits near-term needs; long-term money needs growth', 'You are right, everything stays cash forever', 'I will put everything in one meme coin instead'], 0,
      ['Cash is right for bills and buffers; decades-scale money needs growth to keep up with prices.', 'All-cash-forever quietly loses buying power.', 'Swinging from extreme caution to hype coins is not a plan.']),
    sw('Rate each holding against inflation.', 2, 'Loses to inflation or fights it?', 'Zero-growth cash loses; long-term diversified holdings have historically kept up and ahead.',
      'Loses to inflation', 'Fights it',
      [['Drawer cash for 20 years', true], ['A long-term index fund', false], ['A 1% savings account for decades', true], ['A diversified fund held for years', false], ['Interest stuck below inflation forever', true]]),
    si('Find the money quietly losing value.', 2, 'Nina’s plan: tap the part that quietly loses.',
      'Tuition cash for this semester is fine in savings; retirement-scale money parked for 30 years is the part inflation eats.',
      [['Keeps tuition money in savings for this semester', false], ['Keeps retirement money in a drawer for 30 years', true], ['Invests long-term money in a diversified fund', false], ['Keeps a small emergency fund', false]]),
  ],
  'iv-l08-stocks-bonds-funds': [
    wb('Recall what a bond pays.', 1, 'Complete the bond definition.', 'A bond is a loan: the borrower pays you interest for the use of your money.',
      'A bond is a loan: you lend money and receive ___ payments.', ['interest', 'dividend', 'rental', 'lottery'], 0),
    pc('Match the building picture to a stock.', 1, '🏢', 'A slice of one company', 'sky',
      'The building stands for one listed company — and a stock is a slice of owning it.', ['Stock', 'Bond', 'Time deposit', 'Insurance'], 0),
    mp('Match each instrument to what it really is.', 2, 'Match each term to its meaning.',
      'Ownership, lending, and pooling are the three building blocks behind stocks, bonds, and funds.',
      [['Stock', 'A small slice of ownership in a company'], ['Bond', 'A loan that pays you interest'], ['Mutual fund', 'A pooled basket managed for many investors']]),
    sb('Separate owning from lending.', 2, 'Do you own it or lend money?', 'Stocks and fund shares are ownership slices; bonds and deposits are money lent for interest.',
      ['You own a share', 'You lend money'],
      [['Company stock', 0], ['Mutual fund shares', 0], ['Government bond', 1], ['Corporate bond', 1]]),
    tf('Recall bond interest versus stock dividends.', 1, 'A bond pays interest; a stock may pay dividends.', 'Bonds promise interest on a loan; stocks share profits when the company chooses to pay dividends.', true),
    sc('Choose the right first instrument.', 1, 'Which fits Kim best?',
      'A broad index fund spreads Kim’s money across many companies â market-average growth without stock-picking stress.',
      'First-timer Kim wants the market’s average growth but has no time to study single companies.',
      ['A broad index fund', 'One meme stock', 'One lottery ticket', 'Cash in a drawer'], 0,
      ['Index funds deliver the market’s average with built-in diversification.', 'Single hot stocks are concentration risk for beginners.', 'Lotteries are gambling, not investing.', 'A drawer pays nothing and loses to inflation.']),
    cr('Answer fund skepticism honestly.', 2,
      'Funds are a scam — managers just eat your money!',
      'Officemate Droi',
      ['Fees are real, so compare them — but diversification still helps', 'You are right, all funds are useless', 'Then I will borrow to buy one hot stock instead'], 0,
      ['Fund fees are real costs to compare, but pooled baskets still solve beginner diversification.', 'Sweeping "useless" ignores decades of pooled-fund results.', 'Borrowing to concentrate in one stock stacks risk on risk.']),
    sw('Classify instruments as lending or owning.', 1, 'Lending or owning? Sort them.', 'Bonds and deposits lend money for interest; stocks and fund shares own slices of companies.',
      'Lending', 'Owning',
      [['Government bond', true], ['Company stock', false], ['Corporate bond', true], ['Index fund shares', false], ['Time deposit', true]]),
  ],
  'iv-l09-fees-and-scams': [
    wb('Name the loudest scam red flag.', 1, 'Complete the red-flag rule.', 'Nothing honest is guaranteed â the word "guaranteed" attached to big returns is the scam’s own megaphone.',
      'A ___ return promise is the loudest scam red flag.', ['guaranteed', 'modest', 'yearly', 'average'], 0),
    pc('Match the warning picture to a scam signal.', 1, '🚩', 'Too good to be true', 'coral',
      'The red flag marks the classic scam pitch: outsized returns with zero risk and lots of urgency.', ['Scam warning', 'Bonus rate', 'Market trend', 'Bank offer'], 0),
    sb('Separate trustworthy signs from red flags.', 1, 'Trustworthy sign or red flag?', 'Verifiable registration and plain explanations build trust; guarantees and recruitment bonuses end careers.',
      ['Trustworthy sign', 'Red flag'],
      [['Registered with the SEC', 0], ['Guarantees 40% monthly', 1], ['Explains the strategy plainly', 0], ['Pays bonuses for recruiting friends', 1]]),
    tf('Weigh the long-run cost of fees.', 2, 'A 2% yearly fee barely matters over twenty years.', 'Fees compound against you: 2% a year quietly hands decades of growth to someone else.', false),
    sc('Walk away from a pyramid-style pitch.', 2, 'What should Lei do?',
      'Guaranteed monthly returns plus recruitment bonuses is the pyramid playbook — the polite move is decline and report.',
      'Kuya invites Lei to a "crypto pool": 30% monthly, guaranteed, plus bonuses for every friend she recruits.',
      ['Politely decline and report it', 'Invest her savings immediately', 'Borrow to invest more', 'Recruit friends to lower her fee'], 0,
      ['Declining protects her money; regulators want these reports.', 'Putting savings in means losing savings.', 'Borrowing to invest in a scam doubles the hole.', 'Recruiting spreads the harm and makes her liable.']),
    cr('Refuse pressure and guarantee promises.', 2,
      'Guaranteed 100% in one week! Limited slot, decide now!',
      'Recruiter Migs',
      ['Guaranteed plus pressure to hurry equals scam; I am out', 'Send my ₱5,000 right now', 'Can I borrow more so I can join bigger?'], 0,
      ['Real investments never guarantee weeks of 100% or rush your decision.', 'Sending money funds the scammer’s exit, not your growth.', 'Borrowing to join a scam multiplies the loss.']),
    sw('Separate scam signs from legit signs.', 1, 'Red flag or legit sign?', 'Impossible numbers, recruiting bonuses, and frozen withdrawals are flags; verifiable registration and boring realism are legit.',
      'Red flag', 'Legit sign',
      [['"Double your money in 7 days"', true], ['SEC registration you can verify', false], ['"Invite 10 friends for triple bonus"', true], ['Clear, boring, realistic returns', false], ['Withdrawals "temporarily paused"', true]]),
    si('Spot the scam signs in a pitch.', 2, 'This "opportunity" message: tap the scam signs.',
      'A license number and honest withdrawal terms are fine; guaranteed monthly percentages and recruit-boosted bonuses are the scam.',
      [['Licensed adviser with a registration number', false], ['Guaranteed 50% monthly, zero risk', true], ['Bonuses grow by recruiting new members', true], ['Withdraw anytime, with terms stated in writing', false]]),
  ],
  'iv-l10-investment-knowledge-plan': [
    wb('Recall what comes first in a plan.', 1, 'Complete the plan order.', 'The emergency fund is step one; investing comes after the safety net exists.',
      'A solid plan starts with an ___ fund, then long-term investing.', ['emergency', 'expensive', 'imaginary', 'optional'], 0),
    pc('Match the target picture to an investment goal.', 1, '🎯', 'Know your goal and year', 'mint',
      'The target is the picture of a goal: what the money is for and when you need it.', ['Investment goal', 'Lottery plan', 'Hot tip', 'Margin loan'], 0),
    os('Sequence a one-page investing plan.', 2, 'Arrange the plan in order.', 'Goal first, buffer second, a diversified fund third, a fixed monthly habit, and a yearly review.',
      ['Write your goal and target year', 'Secure the emergency fund', 'Choose a diversified fund', 'Invest a fixed amount monthly', 'Review once a year']),
    tf('Keep the plan personal, not copied.', 1, 'Your plan should fit your income and timeline, not a vlogger’s portfolio.', 'Plans work when they match the money, goals, and timeline you actually have â not someone else’s highlights.', true),
    cr('Answer portfolio-copying with self-knowledge.', 2,
      'I copied a vlogger’s whole portfolio. Copy na rin kita?',
      'Bestie Kai',
      ['Our goals and horizons differ — let us write our own plans', 'Yes, copy it exactly for both of us', 'Let us skip planning entirely'], 0,
      ['A portfolio is an answer to a personal question; copying skips the question.', 'The vlogger’s timeline and risk are not yours.', 'Skipping plans means following noise by default.']),
    sb('Sort plan actions by their phase.', 1, 'Before investing or while investing?', 'Buffers and debt come before the first peso goes in; habits and reviews keep the plan alive.',
      ['Before investing', 'While investing'],
      [['Build the emergency fund', 0], ['Clear expensive debt', 0], ['Invest a fixed amount monthly', 1], ['Review the plan yearly', 1]]),
    sc('Pick the sensible next step after readiness.', 2, 'What is the sensible next step?',
      'With the buffer done and years of horizon, a fixed monthly amount into a diversified fund is the textbook next move.',
      'Ben has a 3-month emergency fund, no expensive debt, and ₱3,000 spare monthly for a goal ten years away.',
      ['Auto-invest ₱3,000 monthly in a diversified fund', 'Buy 50 raffle tickets weekly', 'Keep the ₱3,000 in a drawer', 'Lend it all with no agreement'], 0,
      ['Readiness plus horizon plus automation is the classic setup.', 'Raffles are gambling with negative expected value.', 'A drawer loses to inflation for a decade.', 'Informal lending risks everything for nothing.']),
    sw('Grade plan lines as weak or solid.', 1, 'Weak plan or solid plan?', 'Real amounts, dates, and diversified funds are solid; vibes, copying, and deadline-money are weak.',
      'Weak plan', 'Solid plan',
      [['"Get rich by December"', true], ['"₱2,500 monthly into a diversified fund"', false], ['"Whatever vloggers buy"', true], ['"Goal: tuition fund by 2032"', false], ['"Invest money needed next week"', true]]),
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
  newLesson('iv-l11-ready-to-invest-checklist', 'Are You Ready to Invest?', 'Checklist before your first peso.',
    'Before your first peso enters any investment, three checks decide whether you are actually ready. First, an emergency fund: three to six months of expenses sitting safe in savings, so a hospital bill or a lost job never forces you to sell investments at the worst moment. Second, expensive debt: a credit card charging 3% monthly is a guaranteed loss that no realistic fund can out-earn. Third, the horizon: only money you will not need for five or more years belongs in investments. If all three checks pass, a small fixed monthly amount into a diversified fund is the classic beginning. If any check fails, fixing it first is the investing move.',
    [['cash', 'An emergency fund comes first: three to six months of expenses in savings.'], ['calculator', 'Clear expensive debt, like a credit card charging 3% monthly, before investing.'], ['trending-up', 'Invest only money you will not need for at least five years.', '₱5,000 monthly, free for eight years.']],
    ['Check readiness before investing money', 'Explain why expensive debt is paid first', 'Match money to a safe horizon'],
    [
      mc('Check investing readiness.', 1, 'What should exist before your first investment?', 'The emergency fund absorbs surprises so a market dip never forces you to sell at a loss.',
        ['An emergency fund covering surprises', 'A hot stock tip', 'A margin loan', 'A viral coin'], 0),
      tf('Weigh debt payoff against investing.', 2, 'Paying off a credit card that charges 3% monthly works like a guaranteed return.', 'Every peso paid kills a certain 3% monthly charge — a guaranteed saving no realistic fund can promise.', true),
      mc('Park near-term money safely.', 1, 'Tuition worth ₱12,000 is due in four months. Where does it belong?', 'Near-term money needs certainty; markets can be down exactly when the bill arrives.',
        ['In savings, untouched by market risk', 'In a single hot stock', 'In a trending crypto coin', 'In a leveraged fund'], 0),
      sc('Apply the readiness checklist.', 2, 'Is Nico ready to invest?',
        'Buffer done, debt clear, horizon long: the checklist is green, so a fixed monthly amount can start.',
        'Nico has a 3-month emergency fund, zero credit-card debt, and ₱2,000 free every month for a goal eight years away.',
        ['Yes — the checklist is green, so invest monthly', 'No — nobody should ever invest', 'Only after borrowing extra money first', 'Yes — but rent money should be invested too'], 0,
        ['Buffer plus horizon plus surplus is exactly the ready setup.', 'A frozen state helps nobody; starting small is the fix.', 'Borrowing adds risk before any return exists.', 'Rent money is near-term and belongs in savings.']),
      mc('Explain why horizon protects results.', 2, 'Why does "invest only money you will not need soon" matter?', 'Selling during a dip turns a paper loss into a real one; a long horizon prevents panic selling.',
        ['So a dip never forces a loss-sale', 'So banks can track you better', 'Because investing fees rise monthly', 'So the money doubles faster'], 0),
      wb('Recall step one of readiness.', 1, 'Complete the checklist.',
        'The emergency fund is the base layer every investing plan stands on.',
        'Before investing, build an ___ fund for surprises.', ['emergency', 'imaginary', 'entertainment', 'optional'], 0),
      mp('Match readiness terms to meanings.', 2, 'Match each term to what it means.',
        'The buffer absorbs shocks, the debt bleeds you monthly, and the horizon decides how much risk fits.',
        [['Emergency fund', 'Savings that absorbs life’s surprises'], ['High-interest debt', 'A guaranteed monthly loss to interest'], ['Time horizon', 'How long the money can stay invested']]),
      pc('Match the bank picture to an emergency fund.', 1, '🏦', 'Money kept for emergencies', 'mint',
        'The bank vault pictures the emergency fund: boring, reachable, and there when life happens.', ['Emergency fund', 'Vacation fund', 'Lottery pot', 'Margin loan'], 0),
      sb('Sort items into fix-first versus ready-to-invest.', 2, 'Fix first or ready to invest?', 'High-interest debt and missing buffers block investing; income stability and long horizons unlock it.',
        ['Fix first', 'Ready to invest'],
        [['Credit card charging 3% monthly', 0], ['No emergency fund at all', 0], ['Stable income plus a 3-month buffer', 1], ['₱2,000 free monthly for eight years', 1]]),
      os('Order the readiness sequence.', 2, 'Arrange the readiness steps.', 'Buffer, debt, goal, then automated monthly investing — in that order.',
        ['Build a 3-month emergency fund', 'Pay off expensive debt', 'Write the goal and its year', 'Auto-invest a fixed amount monthly']),
      cr('Defend the emergency fund to a skeptic.', 2,
        'Skip the emergency fund and invest it all — faster growth!',
        'Kuya Tonio',
        ['A buffer prevents forced selling in a dip', 'You are right, I will invest my rent too', 'I will borrow to invest even more'], 0,
        ['Without a buffer, the first emergency sells your fund at whatever price that day sets.', 'Rent money in stocks is near-term money taking market risk.', 'Borrowing to invest adds guaranteed interest cost before any return.']),
      sw('Rate each situation as not-ready or ready.', 1, 'Not ready or ready?', 'Buffers and long horizons signal readiness; card interest and deadline-money do not.',
        'Not ready', 'Ready',
        [['Emergency fund done', true], ['Paying 3% card interest', false], ['Goal eight years away', true], ['Investing rent money', false], ['₱2,000 free monthly', true]]),
      sc('Choose between debt payoff and investing.', 3, 'Which move is mathematically best?',
        'Killing a 3.5% monthly charge is a certain, immediate return — better than any realistic fund expectation.',
        'Marco owes ₱8,000 on a credit card charging 3.5% monthly and has ₱10,000 saved.',
        ['Pay the card first — it is a certain 3.5% monthly saving', 'Invest the ₱10,000 in stocks now', 'Split evenly and ignore the card', 'Buy a new phone on installment'], 0,
        ['Paying the card converts a guaranteed loss into a guaranteed gain.', 'Stocks must overcome the card’s 3.5% monthly bleed first.', 'Ignoring the card keeps the most expensive debt alive.', 'An installment gadget is new debt on top of old debt.']),
      si('Find the mistake in a readiness list.', 2, 'Rico’s checklist: tap the mistake.',
        'Buffer, full card payments, and scheduled investing are all correct; rent money is the one item that should never be invested.',
        [['Keeps three months of expenses saved', false], ['Invests the money set aside for rent', true], ['Pays his card in full monthly', false], ['Invests ₱1,000 every payday', false]]),
      vc('Compare buffered and unbuffered plans.', 2, 'Which plan survives a bad month?',
        'Plan A has nothing to absorb surprises, so emergencies force sales. Plan B’s buffer keeps investments invested.',
        [
          { id: 'o0', label: 'Plan A', spec: { layout: 'poster', title: 'Plan A: All-in', body: 'No buffer. Invests everything, sells in dips.', bg: DARK, fg: LIGHT, accent: 'd9534f' } },
          { id: 'o1', label: 'Plan B', spec: { layout: 'poster', title: 'Plan B: Buffered', body: '3-month fund, then monthly investing, stays calm.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
        ], 1),
    ],
    'm3'),
  newLesson('iv-l12-pse-stocks-index-funds', 'The Market and Index Funds', 'Owning slices without guessing.',
    'The Philippine Stock Exchange is the marketplace where shares of listed Philippine companies are bought and sold every trading day. Owning a stock makes you a part-owner of one company, which is powerful and risky at once: that single company can grow brilliantly or stumble badly. An index fund takes the guessing out â it simply buys the basket of companies that make up a market index, so your money tracks the whole market instead of one bet. Blue chips, the large established names, still fall; no company is guaranteed anything. For most beginners, a low-cost index fund held for years captures the market’s long-term growth while keeping any single company’s bad news from sinking the plan.',
    [['stats-chart', 'The PSE is where shares of listed Philippine companies are bought and sold.'], ['pie-chart', 'An index fund buys the whole market basket instead of picking one winner.'], ['shield-checkmark', 'Spreading across many companies lowers single-company risk.']],
    ['Explain what the PSE and stocks are', 'Describe how an index fund works', 'Choose index funds over single-stock bets'],
    [
      mc('Define the stock exchange.', 1, 'What is the Philippine Stock Exchange (PSE)?', 'The PSE is the marketplace where shares of listed companies trade daily.',
        ['A marketplace for shares of listed companies', 'A government savings program', 'A bank that pays dividends', 'An insurance regulator'], 0),
      tf('Define index funds.', 1, 'An index fund copies a whole market basket instead of picking one stock.', 'That is exactly its design: hold the index’s companies in proportion and track the market.', true),
      mc('Define blue chips.', 1, '"Blue chip" usually describes companies that are…', 'Blue chips are the big, established, widely known listed firms — still not guaranteed to rise.',
        ['Large, established, and well-known', 'Brand-new and unlisted', 'Guaranteed by the PSE to rise', 'Run by your relatives'], 0),
      sc('Pick the right instrument for a passive goal.', 1, 'Which fits Ella?',
        'She wants market growth without stock-picking work — an index fund is built exactly for that.',
        'Ella wants the Philippine market’s long-term growth but has no time to study single companies.',
        ['A broad PSE index fund', 'One hot tip from a group chat', 'A trending meme coin', 'A stack of raffle tickets'], 0,
        ['Index funds track the market without requiring stock research.', 'Tips are guesses wearing confidence.', 'Meme coins are speculation with no earnings behind them.', 'Raffles are pure gambling.']),
      mc('Explain single-stock risk.', 2, 'Why is one stock riskier than an index fund?', 'One company can fail outright; an index spreads the bet across hundreds.',
        ['One company can fail; the index spreads the risk', 'Stocks are illegal', 'Index funds never fall', 'Single stocks pay better guaranteed'], 0),
      wb('Recall what a stock grants.', 1, 'Complete the ownership line.',
        'A stock is an ownership slice: you share in the company’s results, good and bad.',
        'Stocks give you a small ___ of ownership in a company.', ['share', 'loan', 'coupon', 'ticket'], 0),
      pc('Match the chart basket to an index fund.', 1, '📊', 'Tracks the whole market basket', 'lavender',
        'The wide chart stands for an index fund: the whole market basket, not one name.', ['Index fund', 'Single stock', 'Raffle ticket', 'Pawnshop loan'], 0),
      mp('Match market terms to meanings.', 2, 'Match each term to its meaning.',
        'One company, the whole basket, and the biggest names are three different ways to hold the market.',
        [['Stock', 'A slice of one company'], ['Index fund', 'A basket copying the whole market'], ['Blue chip', 'A large, established listed company']]),
      sb('Classify bets versus spreads.', 2, 'Single company bet or spread across the market?', 'One name is one point of failure; baskets share the load across many firms.',
        ['Single company bet', 'Spread across the market'],
        [['Your uncle’s one mining stock', 0], ['One trending IPO bought on hype', 0], ['A PSE index fund', 1], ['A fund of 30 listed companies', 1]]),
      os('Sequence how index investing works.', 2, 'Arrange how an index fund works.', 'You buy the fund, the fund holds the basket, your money tracks it, and no single failure sinks you.',
        ['Pick a low-cost index fund', 'The fund buys the market basket', 'Your pesos track the basket', 'One company’s fall barely moves the whole']),
      cr('Answer hype with a calm standard.', 2,
        'Buy ACRU now!! Guaranteed 3x!!',
        'Group chat',
        ['Guaranteed-multiplier hype is a red flag', 'Sending my tuition now', 'Borrowing to buy more'], 0,
        ['Nothing on any exchange is guaranteed to triple; hype plus guarantee equals scam grammar.', 'Tuition in a hype trade risks the semester.', 'Borrowing converts a bad tip into a lasting debt.']),
      sw('Attribute each fact to single stock or index fund.', 1, 'Single stock or index fund?', 'One name lives and dies alone; the basket spreads every story out.',
        'Single stock', 'Index fund',
        [['Moves with one company’s fate', true], ['Owns hundreds of companies', false], ['One scandal can sink it', true], ['Tracks the market basket', false], ['Depends on one CEO’s health', true]]),
      tf('Compare single-stock and index safety.', 2, 'Owning one company’s stock is safer than owning an index fund.', 'It is the opposite: one company is concentrated risk, the index is spread risk.', false),
      si('Find the risk inside a portfolio.', 2, 'Jonas’s portfolio: tap the risk.',
        'Fees, schedules, and annual reading are all healthy; a 90% single-stock bet is the concentration risk.',
        [['Studies the fund’s fees', false], ['Puts 90% into one stock from a tip', true], ['Invests monthly on schedule', false], ['Reads the annual report once a year', false]]),
      sc('Choose the simplest fit for a small steady budget.', 1, 'What is the simplest fit?',
        'A fixed monthly amount into a broad index fund matches the budget, the goal, and the ten-year horizon.',
        'Raf has â±1,000 monthly to invest, wants the Philippine market’s average, and plans to hold ten years.',
        ['₱1,000 monthly into a PSE index fund', '₱1,000 monthly into one meme coin', 'In a drawer for ten years', 'Bet it all on one boxing match'], 0,
        ['Index-fund investing matches average-seeking, small, steady money.', 'Meme coins are speculation, not market-average investing.', 'A drawer loses to inflation for a decade.', 'Sports betting is gambling, not investing.']),
    ],
    'm3'),
  newLesson('iv-l13-mutual-funds-uitf-etf', 'Pooled Funds 101', 'Many investors, one managed basket.',
    'Buying and watching many investments alone is hard, so pooled funds do the basket-building for you. A mutual fund, run by an investment company, a Unit Investment Trust Fund (UITF), usually offered by banks, and an exchange-traded fund (ETF), which trades on the stock exchange like a stock, all share one idea: many investors’ money becomes one managed basket of stocks, bonds, or both. A fund manager decides what the basket holds and rebalances it, while you own shares of the whole pool. Pooled funds charge fees, so comparing them matters, and none of them guarantee profit. For beginners, what matters most is matching the fund to your horizon, checking the fee schedule, and reading the track record over years, not days.',
    [['people', 'Pooled funds combine money from many investors into one managed basket.'], ['business', 'Mutual funds come from investment companies; UITFs usually come from banks.'], ['swap-horizontal', 'ETFs trade on the stock exchange like a stock.']],
    ['Explain what pooled funds share', 'Tell mutual funds, UITFs and ETFs apart', 'Compare funds by fees and record'],
    [
      mc('Define the shared idea of pooled funds.', 1, 'What do mutual funds, UITFs and ETFs have in common?', 'All three pool money into one managed basket; none guarantees anything.',
        ['They pool many investors’ money into one managed basket', 'They all guarantee profits', 'They are all government bonds', 'They all have zero fees'], 0),
      tf('Distinguish UITF from mutual fund by provider.', 2, 'A UITF is typically offered by banks, while a mutual fund comes from an investment company.', 'That is the usual split: banks sell UITFs through trust departments; investment companies run mutual funds.', true),
      mc('Describe the fund manager’s job.', 1, 'What does a fund manager actually do?', 'The manager chooses the basket’s contents and trades for the pool â within the fund’s stated strategy.',
        ['Decides the basket and trades for the investors', 'Guarantees the fund never falls', 'Sets the PSE’s trading rules', 'Prints the fund’s money'], 0),
      sc('Match the product to the provider.', 2, 'Which pairing is correct?',
        'Bank channel means UITF; investment company channel means mutual fund. The label follows the seller.',
        'Kai wants a pooled fund through his banking app; Dess wants one from an investment company she has researched.',
        ['Kai — UITF; Dess — mutual fund', 'Kai — mutual fund; Dess — UITF', 'Both should buy meme coins instead', 'Both need raffle tickets'], 0,
        ['Banks distribute UITFs; investment companies distribute mutual funds.', 'The labels are swapped in this choice.', 'Meme coins are not pooled funds.', 'Raffle tickets are gambling.']),
      mc('Justify comparing fees and records.', 2, 'Why compare funds’ fees and track record before choosing?', 'Fees subtract every year and consistency over years â not one hot month â tells you what to expect.',
        ['Fees and consistency shape your net result', 'Higher fees always mean higher profits', 'Track records are irrelevant', 'Only last month’s return matters'], 0),
      wb('Recall who runs a pooled fund.', 1, 'Complete the sentence.',
        'The manager is the person deciding the basket on behalf of all the pool’s investors.',
        'A fund ___ manages the pooled money and its basket.', ['manager', 'janitor', 'customer', 'courier'], 0),
      pc('Match the basket picture to a pooled fund.', 1, '🧺', 'Many investors, one basket', 'yellow',
        'The shared basket is the picture of pooling: small money, big basket, shared results.', ['Pooled fund', 'Single stock', 'Raffle pool', 'Palm reading'], 0),
      mp('Match the fund types to their traits.', 2, 'Match each fund type to its trait.',
        'Same pooling idea, different sellers and trading styles.',
        [['Mutual fund', 'Run by an investment company'], ['UITF', 'A bank’s trust product'], ['ETF', 'Trades on the exchange like a stock']]),
      sb('Sort pooled funds from going solo.', 2, 'Pooled fund or going solo?', 'Funds outsource the basket; solo methods keep every decision — and every mistake — on you.',
        ['Pooled fund', 'Going solo'],
        [['An ETF bought monthly', 0], ['A UITF via a bank', 0], ['Picking one stock yourself', 1], ['Timing the market on gut feel', 1]]),
      os('Sequence choosing a pooled fund.', 2, 'Arrange the choosing steps.', 'Horizon first, then fees and history, then a fixed amount, then a yearly review.',
        ['Check your time horizon', 'Compare fees and history', 'Invest your fixed amount', 'Review the fund yearly']),
      cr('Answer "which is best" honestly.', 2,
        'Ano ba talaga ang best — mutual fund or UITF?',
        'Cousin Wew',
        ['Neither is magic — compare fees, access, and your horizon', 'Mutual funds are always the best choice', 'UITFs double your money faster'], 0,
        ['The right fund is the one that fits your horizon at a fair fee — the wrapper matters less.', '"Always best" is a marketing sentence, not analysis.', 'Nothing doubles faster on a label; that is scam talk.']),
      sw('Rate pooled-fund statements true or false.', 1, 'False or true?', 'Guarantees and last-month worship are false; fee differences, trading, and manager roles are true.',
        'False', 'True',
        [['Pooled funds guarantee returns', true], ['ETFs trade like stocks', false], ['Fees vary between funds', false], ['Last month’s winner is forever best', true], ['Managers choose the basket', false]]),
      ab('Allocate a monthly investing budget.', 2, '₱5,000 to split: fund investing, emergency top-up, tuition savings.', 'Fund investing takes the largest share while the buffer and the tuition line keep their own funding.',
        5000, 100,
        [['Index fund monthly', 0, 5000], ['Emergency top-up', 0, 5000], ['Tuition savings', 0, 5000]],
        [[2800, 3400], [600, 1200], [600, 1200]]),
      si('Find the fund-picking mistake.', 2, 'Rex’s research: tap the mistake.',
        'Ten-year records, fee schedules, and horizon matching are all solid; picking a fund for one good month is the mistake.',
        [['Reads the ten-year record', false], ['Chooses only last month’s top fund', true], ['Compares the fee schedule', false], ['Matches the fund to his horizon', false]]),
      vc('Compare two fund fact sheets.', 2, 'Same strategy class — which fund sheet looks better for a beginner?',
        'Half the fee and a ten-year record with a plain strategy beats a pricier mystery.',
        [
          { id: 'o0', label: 'Fund A', spec: { layout: 'slide', title: 'Fund A', body: '1.5% yearly fee, thin record, mystery strategy.', bg: DARK, fg: LIGHT, accent: 'd9534f' } },
          { id: 'o1', label: 'Fund B', spec: { layout: 'slide', title: 'Fund B', body: '0.8% yearly fee, ten-year record, clear strategy.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
        ], 1),
    ],
    'm3'),
  newLesson('iv-l14-safe-peso-parking', 'Safe Peso Parking', 'Government-backed and boring — on purpose.',
    'Not every peso belongs in the stock market. For money that must survive intact, the Philippines offers calm, boring, and useful choices. Pag-IBIG MP2 is a voluntary government savings program: you save for five years, earn dividends, and withdraw after the term. Retail Treasury Bonds (RTBs) lend your money to the national government, which pays interest and returns the principal. Time deposits pay more interest than ordinary savings because the bank keeps your money for a fixed term. None of these will double your money — that is the point. They trade excitement for certainty, which is exactly what near-term goals and nervous investors need. The trade-off to remember: locked terms penalize early withdrawal, so park only money that truly can wait.',
    [['home', 'Pag-IBIG MP2 is a voluntary government savings program with a five-year term.'], ['briefcase', 'Retail Treasury Bonds lend money to the national government for interest.'], ['time', 'Time deposits pay more than savings accounts but lock money for a term.']],
    ['Describe MP2, RTBs and time deposits', 'Match safe instruments to goals', 'Respect lock-in terms before parking money'],
    [
      mc('Define Pag-IBIG MP2.', 1, 'What is Pag-IBIG MP2?', 'A voluntary government savings program with dividends and a five-year term.',
        ['A voluntary government savings program with dividends and a five-year term', 'A stock brokerage app', 'A credit card rewards program', 'A meme coin exchange'], 0),
      tf('Compare time deposits with savings accounts.', 1, 'A time deposit usually pays more interest than a regular savings account.', 'The bank pays for the certainty of holding your money for a fixed term.', true),
      mc('Define Retail Treasury Bonds.', 1, 'What is a Retail Treasury Bond (RTB)?', 'An RTB is a loan to the national government that pays interest and returns the principal.',
        ['A loan to the national government that pays interest', 'A share of a shopping mall', 'A lottery-backed bond', 'A pawnshop ticket'], 0),
      sc('Match a five-year goal to a safe instrument.', 1, 'Which fits?',
        'Five years matches MP2’s term exactly, and the government backing fits her comfort.',
        'Tita Rose has money she will not touch for five years and wants a government-backed option.',
        ['Pag-IBIG MP2', 'One meme stock', 'A bingo night', 'A 3% monthly credit card'], 0,
        ['MP2 is government-backed and built for five-year savings.', 'Meme stocks are market risk, not government backing.', 'Bingo is gambling.', 'A credit card is expensive debt, not an investment.']),
      mc('Explain why safer pays less.', 2, 'Why do these safer instruments usually pay less than stocks?', 'Less risk means less expected return — certainty has a price.',
        ['Because lower risk means lower expected return', 'Because the government keeps all profit', 'Because they are illegal', 'Because bankers dislike investors'], 0),
      wb('Recall the MP2 term.', 1, 'Complete the lock-in line.', 'MP2 savings are committed for five years; early withdrawal has penalties and rules.',
        'MP2 savings are locked in for ___ years.', ['five', 'one', 'ten', 'fifty'], 0),
      pc('Match the bank picture to a government bond.', 1, '🏦', 'Lend money to the government', 'sky',
        'The government institution pictures a bond: you lend, it pays interest, it repays.', ['Government bond', 'Meme coin', 'Raffle ticket', 'Jeepney fare'], 0),
      mp('Match safe instruments to their shape.', 2, 'Match each safe instrument to its shape.',
        'Five-year savings, a loan to the nation, and a fixed-term bank deposit cover the safe menu.',
        [['MP2', 'Five-year voluntary Pag-IBIG savings with dividends'], ['Retail Treasury Bond', 'A loan to the national government'], ['Time deposit', 'A bank deposit with a fixed term and higher interest']]),
      sb('Sort low-risk parking from market investing.', 1, 'Low-risk parking or market investing?', 'Government-backed savings and deposits protect principal; funds and single stocks ride markets.',
        ['Low-risk parking', 'Market investing'],
        [['MP2 savings', 0], ['Retail Treasury Bonds', 0], ['A PSE index fund', 1], ['A single tech stock', 1]]),
      os('Sequence the MP2 cycle.', 2, 'Arrange the MP2 cycle.', 'Open, save through the year, dividends credited, and withdrawal after the five-year term.',
        ['Open an MP2 account', 'Save during the year', 'Dividends are credited', 'Withdraw after five years']),
      tf('Recall the MP2 lock-in.', 1, 'MP2 lets you withdraw anytime without any penalty.', 'MP2 is built around a five-year term; early withdrawal carries penalties and conditions.', false),
      cr('Answer "which is better" by horizon.', 2,
        'MP2 or stocks, iha — which one is better?',
        'Tita Joy',
        ['Depends on your horizon — MP2 suits a fixed five-year term', 'Stocks are always better than everything', 'MP2 doubles your money yearly'], 0,
        ['A fixed term with government backing fits five-year money; longer horizons can add market risk.', '"Always" answers ignore the question’s timeframe.', 'Nothing doubles yearly with a guarantee; that is scam talk.']),
      sc('Keep near-term money liquid.', 2, 'Where should it NOT go?',
        'A five-year lock-in is the one place next-month money cannot afford: penalties apply when it is needed early.',
        'Jem might need his ₱20,000 next month for a family emergency.',
        ['A five-year MP2 lock-in', 'A regular savings account', 'An accessible e-wallet', 'A plain savings account'], 0,
        ['Locking near-term money forces penalties or hardship at withdrawal.', 'Savings stays reachable.', 'E-wallets stay reachable.', 'Savings stays reachable.']),
      sw('Classify instruments by backing versus market risk.', 1, 'Government-backed or market risk?', 'MP2, RTBs, and deposits sit on government or bank promises; funds and single stocks ride markets.',
        'Government-backed', 'Market risk',
        [['Retail Treasury Bond', true], ['PSE index fund', false], ['MP2 savings', true], ['Single mining stock', false], ['Time deposit', true]]),
      si('Find the term mismatch.', 2, 'Nita’s plan: tap the mismatch.',
        'Five-year money in MP2, a funded buffer, and long-term fund investing all fit; tuition due next month does not belong in a five-year lock.',
        [['Parks five-year money in MP2', false], ['Puts next month’s tuition in MP2', true], ['Keeps an emergency fund in savings', false], ['Invests long-term money in a fund', false]]),
    ],
    'm3'),
];

const M4_LESSONS = [
  newLesson('iv-l15-peso-cost-averaging', 'Peso-Cost Averaging', 'Same amount, same day, every month.',
    'Peso-cost averaging is the habit of investing the same fixed amount on the same schedule — every payday, say ₱2,000 — no matter what prices did yesterday. Its quiet power is that timing stops mattering: when prices are high, your fixed pesos buy fewer shares; when prices dip, the same pesos buy more. Over years, the dips you never tried to predict end up working for you. The habit survives because it is automatic — an auto-invest on payday removes the monthly decision where willpower usually fails. What peso-cost averaging is not: a way to get rich in a year, and not an excuse to stop during scary headlines. The investors it rewards are the ones who keep the schedule for years and let time do the compounding.',
    [['repeat', 'Peso-cost averaging invests a fixed amount on a schedule, whatever prices do.'], ['calendar', 'Dips are fine: the same pesos buy more shares when prices fall.'], ['timer', 'The engine is consistency kept for years, not clever timing.']],
    ['Define peso-cost averaging', 'Explain why dips help fixed schedules', 'Keep the schedule through volatility'],
    [
      mc('Define peso-cost averaging.', 1, 'What is peso-cost averaging?', 'A fixed amount on a set schedule regardless of price — timing stops being a decision.',
        ['Investing a fixed amount on a set schedule regardless of price', 'Buying only at the lowest price of the year', 'Selling before every dip', 'Betting your whole bonus once a year'], 0),
      tf('Connect DCA to market timing.', 1, 'Peso-cost averaging removes the need to time the market.', 'The schedule replaces the timing decision — you invest whatever the calendar says.', true),
      mc('Reason about dips under DCA.', 2, 'When prices drop on your schedule day, your fixed amount buys…', 'A fixed peso amount stretches further at lower prices — dips become your discount.',
        ['More shares than last month', 'Fewer shares than last month', 'Exactly the same shares', 'Nothing at all'], 0),
      sc('Recognize DCA in behavior.', 1, 'Who follows peso-cost averaging?',
        'Ana’s fixed amount on a fixed day is the definition; Ben’s waiting game is market timing that usually misses.',
        'Ana sets ₱2,000 to auto-invest every payday. Ben waits for the "perfect dip" each month and often misses it.',
        ['Ana — fixed amount, fixed schedule', 'Ben — dips are predictable', 'Both equally', 'Neither — investing is random'], 0,
        ['Fixed amount plus fixed schedule is exactly peso-cost averaging.', 'Dips look predictable only in hindsight.', 'Only Ana is actually running the system.', 'The randomness argument confuses noise with the plan.']),
      mc('Name what makes DCA work.', 1, 'What actually makes peso-cost averaging work?', 'Years of consistency let cheap and expensive purchases average out.',
        ['Years of consistency', 'Perfect predictions', 'Secret tips', 'Doubling monthly'], 0),
      wb('Recall the fixed-amount rule.', 1, 'Complete the DCA rule.', 'The schedule stays the same in good months and bad — that is the whole method.',
        'Invest the ___ amount every month, whatever the market does.', ['same', 'lucky', 'doubled', 'borrowed'], 0),
      pc('Match the repeat icon to peso-cost averaging.', 1, '🔁', 'Same amount, every month', 'sky',
        'The repeating loop pictures the schedule: fixed amount, fixed day, every month.', ['Peso-cost averaging', 'Market timing', 'Panic selling', 'Lottery system'], 0),
      os('Sequence the DCA loop.', 2, 'Arrange the DCA loop.', 'Set it, automate it, ignore the noise, keep it running for years.',
        ['Set a fixed monthly amount', 'Auto-invest every payday', 'Ignore the daily noise', 'Continue for years']),
      mp('Match DCA terms to their roles.', 2, 'Match each term to its role.',
        'The schedule sets the pesos, dips stretch them, and consistency compounds the results.',
        [['Fixed schedule', 'The same pesos every payday'], ['Market dip', 'Your amount buys more shares'], ['Consistency', 'The engine of long-term results']]),
      tf('Test the pause-after-loss excuse.', 2, 'Stopping contributions after one bad month helps your recovery.', 'Pausing just removes your future buys — including the cheap ones a dip provides.', false),
      sc('Handle a bonus without breaking the habit.', 2, 'Which keeps the habit strongest?',
        'Add the bonus to the plan and keep the monthly schedule — the habit, not the windfall, is the asset.',
        'Paolo gets a ₱20,000 bonus while running his monthly ₱2,000 plan.',
        ['Invest part of the bonus and keep the ₱2,000 monthly', 'Stop the monthly plan forever', 'Move everything to one meme coin', 'Wait for a perfect dip before restarting'], 0,
        ['The bonus accelerates the plan; the schedule stays untouched.', 'Stopping ends the averaging that was working.', 'A coin swap abandons diversification.', 'Waiting is timing again — the thing DCA replaced.']),
      cr('Answer dip panic with the method.', 2,
        'Market dropped 5%! Should I pause my auto-invest?',
        'Officemate Ivy',
        ['Dips are when fixed pesos buy more — keep going', 'Yes, pause it forever', 'Sell everything now'], 0,
        ['A 5% dip makes this month’s fixed amount cheaper; the schedule is doing its job.', 'Pausing forever abandons the plan at the first test.', 'Selling at a dip is the classic way to lock losses.']),
      sw('Sort timing habits from DCA habits.', 1, 'Timing habit or DCA habit?', 'Waiting for perfect moments is timing; automation and fixed schedules are DCA.',
        'Timing habit', 'DCA habit',
        [['Buys only at the lowest point', true], ['Auto-invests every payday', false], ['Waits for the perfect dip', true], ['Fixed amount, fixed day', false], ['Checks prices hourly to pounce', true]]),
      sb('Sort DCA behavior from market-timing behavior.', 1, 'Peso-cost averaging or market timing?', 'Automation is DCA; reacting to news and waiting for dips is timing.',
        ['Peso-cost averaging', 'Market timing'],
        [['Auto-invest ₱1,500 every payday', 0], ['A fixed amount through dips', 0], ['Waits for the perfect dip', 1], ['Sells on every red headline', 1]]),
      si('Find what breaks the DCA plan.', 2, 'Dana’s plan: tap what breaks it.',
        'Auto-investing and steady contributions are the method; pausing after one red month breaks the averaging.',
        [['Auto-invests ₱2,000 monthly', false], ['Pauses the plan after one red month', true], ['Keeps contributions through dips', false], ['Reviews the fund yearly', false]]),
    ],
    'm4'),
  newLesson('iv-l16-rebalancing-basics', 'Rebalancing Basics', 'Keep your mix on target.',
    'A portfolio mix — say 70% stock funds and 30% bonds — is a risk decision you make on purpose. But markets move: after a strong stock rally, that 70% can quietly become 85%, and your money is now riskier than you chose. Rebalancing is the reset: selling or redirecting money so the mix returns to target, which also means trimming winners and adding to laggards. It feels backwards, which is exactly why it works as discipline. You can rebalance gently by directing new monthly contributions to the underweight side instead of selling anything, and for simple long-term portfolios a yearly check is usually enough. The goal is not maximum returns this year; it is keeping the risk you signed up for through every market mood.',
    [['scale', 'Rebalancing restores your target mix, like 70% funds and 30% bonds.'], ['trending-up', 'Winners grow past their share — that drift is called drift.'], ['swap-horizontal', 'You can rebalance by redirecting new money, not only by selling.']],
    ['Define rebalancing and drift', 'Choose a gentle rebalancing method', 'Keep portfolio risk on target'],
    [
      mc('Define rebalancing.', 1, 'What is rebalancing?', 'Restoring your target mix by moving money between assets — trimming winners, adding to laggards.',
        ['Restoring your target mix by moving money between assets', 'Selling everything in a panic', 'Doubling your bet on winners', 'Switching brokers every month'], 0),
      tf('Explain how drift happens.', 1, 'After a stock rally, stocks often hold a bigger share of your portfolio than you planned.', 'Winners grow faster than the rest, so their share of the total rises past the target.', true),
      mc('State the purpose of a yearly rebalance.', 1, 'Why rebalance about once a year?', 'Drift changes your risk without asking; rebalancing restores the risk level you chose.',
        ['To keep your risk level near what you chose', 'To dodge all taxes', 'To guarantee profits', 'To impress the group chat'], 0),
      sc('Compute a rebalancing response.', 2, 'What is the rebalancing move?',
        'Shifting some fund gains into bonds restores 70/30 — back to the risk she actually chose.',
        'Pia’s target is 70% stock funds / 30% bonds. After a rally it sits at 85/15.',
        ['Shift some fund gains into bonds to return to 70/30', 'Go 100% funds — momentum is king', 'Sell everything and quit investing', 'Ignore it forever'], 0,
        ['Selling the excess and adding to the laggard is the textbook reset.', '100% funds abandons the risk decision entirely.', 'Quitting turns a routine chore into a defeat.', 'Ignoring drift lets risk creep forever.']),
      mc('Pick the gentlest method.', 2, 'Which is the gentlest rebalancing method?', 'New contributions buy the underweight asset — no selling, no tax events, mix heals over months.',
        ['Direct new contributions to the underweight asset', 'Sell the whole portfolio and restart', 'Borrow money to buy more stocks', 'Ignore drift until it fixes itself'], 0),
      wb('Recall what rebalancing steadies.', 1, 'Complete the purpose line.', 'The mix you chose was a risk decision; rebalancing keeps that promise to yourself.',
        'Rebalancing keeps your ___ level close to the mix you chose.', ['risk', 'hype', 'luck', 'snack'], 0),
      pc('Match the balance picture to rebalancing.', 1, '⚖️', 'Back to your target mix', 'lavender',
        'The balanced scale pictures rebalancing: both sides returned to the weights you chose.', ['Rebalancing', 'Panic selling', 'All-in betting', 'Margin trading'], 0),
      mp('Match rebalancing terms to meanings.', 2, 'Match each term to its meaning.',
        'Target, drift, and reset: the three words that keep a mix honest.',
        [['Target mix', 'The allocation you chose'], ['Drift', 'When winners outgrow their share'], ['Rebalance', 'The reset that restores the mix']]),
      os('Sequence a yearly rebalance.', 2, 'Arrange the yearly rebalance.', 'Look, compare, adjust, and keep the monthly habit running.',
        ['Check your current mix', 'Compare it to your target', 'Move or redirect money', 'Keep investing monthly']),
      tf('Separate rebalancing from starting over.', 1, 'Rebalancing means selling everything and starting from zero.', 'Rebalancing only shifts the excess back to target — the portfolio itself continues.', false),
      sc('Choose a method that fits a seller-averse investor.', 2, 'Which rebalancing style fits Leo?',
        'Redirecting new monthly money to the laggard rebalances without a single sale.',
        'Leo hates selling assets and wants to rebalance anyway.',
        ['Redirect new monthly money to the underweight side', 'Force himself to sell something weekly', 'Never rebalance at all', 'Borrow money to fix the mix'], 0,
        ['Contribution-steering is the classic no-sell method.', 'Weekly selling adds costs and stress.', 'Never rebalancing lets risk drift forever.', 'Borrowing adds risk to fix a risk problem.']),
      cr('Explain trimming winners.', 2,
        'My funds grew! Bakit ko ibebenta ang winners ko?',
        'Kuya Domz',
        ['Trimming winners back to target keeps your risk on plan', 'Never touch winners, ever', 'Winners mean go 100% stocks'], 0,
        ['Winners overgrowing their share is drift; trimming restores the chosen risk.', 'Never trimming is how risk creeps past every target.', 'One rally is not a mandate to abandon the mix.']),
      sw('Rate rebalancing ideas as nonsense or sense.', 1, 'Nonsense or rebalance sense?', 'Full resets and borrowing are nonsense; steering new money and yearly checks are sense.',
        'Nonsense', 'Rebalance sense',
        [['Sell everything and restart', true], ['Redirect new money to the laggard', false], ['Ignore drift forever', true], ['Yearly check against target', false], ['Borrow to double the winners', true]]),
      sb('Sort actions that steady risk from actions that let it wander.', 2, 'Keeps risk on target or lets it wander?', 'Checks and steering hold the line; blind riding and ignoring let drift decide your risk.',
        ['Keeps risk on target', 'Quietly changes risk'],
        [['A yearly mix check', 0], ['Redirecting new money to laggards', 0], ['Riding 100% winners blindly', 1], ['Never looking at the mix', 1]]),
      vc('Compare a drifted portfolio to a balanced one.', 2, 'Which portfolio matches its owner’s chosen risk?',
        'Portfolio B sits at the target mix the owner chose; Portfolio A drifted into riskier territory without a decision.',
        [
          { id: 'o0', label: 'Portfolio A', spec: { layout: 'palette', title: 'Portfolio A', body: '85% funds / 15% bonds after the rally — drift.', bg: DARK, fg: LIGHT, accent: 'e8833a' } },
          { id: 'o1', label: 'Portfolio B', spec: { layout: 'palette', title: 'Portfolio B', body: '70% funds / 30% bonds — back on target.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
        ], 1),
    ],
    'm4'),
  newLesson('iv-l17-investor-behavior-traps', 'Investor Behavior Traps', 'Your own thumbs are the biggest risk.',
    'Markets do not beat beginners as reliably as beginners beat themselves. Four traps do most of the damage. FOMO: buying whatever is hot because everyone is posting about it — usually at the worst price. Panic selling: dumping everything during a downturn, which converts a temporary dip into a permanent loss. Anchoring: judging every price against the price you paid, as if your entry price owes you anything. And the quiet one: checking prices hourly, which turns every wiggle into an urge to act. The defense is unglamorous and effective — a written plan with a goal, a schedule, and a review date, followed even when the group chat screams. Discipline is not the absence of feelings; it is feelings that do not get to drive.',
    [['alert-circle', 'FOMO buys what is hot; panic selling locks losses at the bottom.'], ['information-circle', 'Anchoring judges every price against the price you paid.'], ['clipboard', 'A written plan followed on schedule beats willpower.']],
    ['Recognize FOMO, panic selling and anchoring', 'Judge investments by their future, not entry price', 'Use a written plan against impulses'],
    [
      mc('Define FOMO investing.', 1, 'What is FOMO investing?', 'Buying what is hot because everyone else is buying — usually at the worst price.',
        ['Buying what is hot because everyone else is', 'Following a written monthly plan', 'Rebalancing once a year', 'Reading annual reports'], 0),
      tf('Price the cost of panic selling.', 1, 'Panic selling during a downturn often locks in losses at the bottom.', 'Selling in a dip converts a temporary fall into a permanent one.', true),
      mc('Define anchoring.', 2, 'What is anchoring in investing?', 'Judging every price against the price you paid instead of the asset’s actual future.',
        ['Judging every price against the price you paid', 'Setting a monthly budget', 'Diversifying a fund', 'Comparing fund fees'], 0),
      sc('Apply future-focused thinking to a losing position.', 2, 'What is the disciplined move?',
        'The entry price is history; the decision belongs to the company’s prospects from today.',
        'Jun bought a stock at â±100; it is â±70 now, and real news has worsened the company’s prospects.',
        ['Decide from the company’s future, not from his â±100 entry', 'Wait to break even no matter what', 'Double down out of pride', 'Sell and never invest again'], 0,
        ['Prospects, not purchase price, decide whether holding still makes sense.', '"Break-even" is anchoring wearing a disguise.', 'Pride-driven doubling magnifies a thesis that weakened.', 'One bad position is not a verdict on investing itself.']),
      mc('Name the best anti-trap defense.', 1, 'What is the best defense against behavior traps?', 'A written plan followed on schedule outlives every impulse.',
        ['A written plan followed on schedule', 'Checking prices hourly', 'Hype group chats', 'Bigger bets'], 0),
      wb('Recall the steadying tool.', 1, 'Complete the defense line.', 'The plan is pre-decided behavior: you act by schedule, not by adrenaline.',
        'A written ___ keeps your hands steady when prices swing.', ['plan', 'rumor', 'horoscope', 'tip'], 0),
      pc('Match the target picture to plan discipline.', 1, '🎯', 'Discipline beats daily drama', 'mint',
        'The target pictures plan discipline: decisions aimed at goals, not at headlines.', ['Plan discipline', 'Lucky timing', 'Hot tips', 'Daily panic'], 0),
      mp('Match the traps to their tells.', 2, 'Match each trap to its tell.',
        'Hot-money buying, bottom-selling, and entry-price obsession are the three tells to watch in yourself.',
        [['FOMO', 'Buying just because it is hot'], ['Panic selling', 'Dumping in a downturn out of fear'], ['Anchoring', 'Judging everything by your entry price']]),
      sb('Sort plan followers from trap fallers.', 1, 'Plan follower or trap faller?', 'Schedules and reread plans are follower behavior; hourly trends and headline dumps are traps.',
        ['Plan follower', 'Trap faller'],
        [['Invests on payday schedule', 0], ['Rereads the plan in a dip', 0], ['Buys whatever trends hourly', 1], ['Sells everything on red headlines', 1]]),
      tf('Test the hourly-checking habit.', 1, 'Checking your portfolio every hour improves your returns.', 'Hourly checks add urges, not information — long-term results are built by schedules.', false),
      sc('Refuse hype while keeping the plan.', 2, 'What should Migs do?',
        'If he cannot explain what the coin does, it is outside the plan — hype is not a thesis.',
        'A group chat is hyping a coin that rose 200% this week; Migs has a written plan.',
        ['Stick to the plan; skip what he cannot explain', 'Go all-in on the coin', 'Borrow money to buy more', 'Sell his funds to fund the hype'], 0,
        ['The plan exists precisely to outvote the crowd.', 'All-in on hype is FOMO at maximum.', 'Borrowing adds a guaranteed cost to a gamble.', 'Selling a working plan for a tip is double damage.']),
      cr('Talk a friend off the bottom-selling ledge.', 2,
        'Red everywhere!! I am selling EVERYTHING today!!',
        'Besh Rara',
        ['Downturns are part of the plan — breathe first', 'Yes, sell it all at the bottom', 'Double every bet right now'], 0,
        ['Dips are the plan’s normal weather, not an alarm to exit.', 'Bottom-selling locks the loss the plan said to wait out.', 'Doubling bets mid-panic is fear wearing confidence.']),
      sw('Label each move as trap or calm habit.', 1, 'Trap or calm habit?', 'Hype, bottom-selling, and hourly checks are traps; automation and yearly reviews are calm.',
        'Trap', 'Calm habit',
        [['All-in on hype coins', true], ['Monthly auto-invest', false], ['Selling at the bottom', true], ['A yearly review', false], ['Hourly price checks', true]]),
      os('Sequence the dip protocol.', 2, 'Arrange the dip protocol.', 'Pause, reread, check for real changes, then continue the schedule.',
        ['Pause before acting', 'Reread your written plan', 'Check whether goals actually changed', 'Continue the schedule']),
      si('Find the trap inside a routine.', 2, 'Mia’s routine: tap the trap.',
        'Schedules, annual reports, and yearly reviews are all plan behavior; buying whatever vloggers hype is FOMO.',
        [['Keeps her monthly schedule', false], ['Buys whatever vloggers hype', true], ['Reads her fund’s annual report', false], ['Reviews the plan each year', false]]),
    ],
    'm4'),
  newLesson('iv-l18-my-investing-roadmap', 'My Investing Roadmap', 'One page: goal, year, monthly amount.',
    'Everything in this course compresses into one page you can reread on your worst market day. Line one: the goal and its year — "tuition fund by 2032" beats "get rich soon" because it can be planned, measured, and kept. Line two: the monthly amount, fixed and automatic, feeding a diversified fund matched to that horizon. Line three: the order of operations — emergency fund first, expensive debt gone second, investing third. Line four: the review date, once a year, where you adjust the plan for real life changes, not for headlines. That single page is what stands between you and every hype coin, every panic day, and every "guaranteed" pitch: when the market roars or crashes, the roadmap answers first, and your thumbs stay calm.',
    [['map', 'A roadmap states the goal, the target year, and the monthly amount.'], ['flag', 'Order matters: emergency fund, then debt, then investing.'], ['trophy', 'Review once a year and adjust the plan, not the panic.']],
    ['Draft a one-page investing roadmap', 'Order the roadmap steps correctly', 'Keep the roadmap alive through market swings'],
    [
      mc('State what a roadmap starts with.', 1, 'What does a personal investing roadmap start with?', 'A goal, its target year, and a monthly amount — plannable and checkable.',
        ['A goal, its target year, and a monthly amount', 'A hot coin list', 'A broker’s cold calls', 'Yesterday’s prices'], 0),
      tf('Keep the roadmap personal.', 1, 'Your roadmap should fit your income and timeline, not a celebrity’s portfolio.', 'Roadmaps only work when they answer your actual money, goals, and years.', true),
      mc('Order the roadmap’s first lines.', 1, 'Which order is right for the roadmap’s first lines?', 'Buffer first, expensive debt second, investing third â safety before growth.',
        ['Emergency fund, then expensive debt, then investing', 'Investing first, buffer later', 'Borrow first, plan later', 'Lottery first, funds second'], 0),
      sc('Write the right roadmap line.', 2, 'Which roadmap line fits?',
        'A dated goal, a fixed amount, a diversified fund, and a horizon that matches — that is a real line.',
        'Rhea wants a house down payment in eight years; her buffer and debt are handled.',
        ['₱3,000 monthly into a diversified fund until 2033', 'All salary into one meme coin', 'Nothing — goals are luck', '₱3,000 monthly into raffle tickets'], 0,
        ['Amount, instrument, and horizon all agree with the goal.', 'A coin bet is not a housing plan.', 'Lucky goals are not plans.', 'Raffles are gambling with negative returns.']),
      mc('Name what keeps a roadmap alive.', 1, 'What makes a roadmap stick for years?', 'An automatic monthly schedule plus a yearly review keeps it alive without willpower.',
        ['An automatic monthly schedule plus a yearly review', 'Daily price obsession', 'Copying whoever is trending', 'Waiting for perfect news'], 0),
      wb('Recall the roadmap’s middle line.', 1, 'Complete the roadmap line.', 'Goal, time, amount: the three numbers that make a plan checkable.',
        'My roadmap states the goal, the ___ line, and the monthly amount.', ['time', 'hype', 'gossip', 'snack'], 0),
      pc('Match the compass picture to a personal roadmap.', 1, '🧭', 'Goal, year, monthly amount', 'sky',
        'The compass pictures the roadmap: direction fixed before the weather turns.', ['Personal roadmap', 'Stock tip', 'Raffle plan', 'Loan offer'], 0),
      mp('Match roadmap parts to their jobs.', 2, 'Match each roadmap part to its job.',
        'The goal names it, the horizon dates it, the schedule funds it.',
        [['Goal', 'What the money is for'], ['Horizon', 'The year you will need it'], ['Schedule', 'The same day every month']]),
      os('Sequence building the roadmap.', 2, 'Arrange the roadmap build.', 'Goal and year, buffer, fund choice, automation, and the yearly review.',
        ['Write the goal and target year', 'Secure the emergency fund', 'Choose a diversified fund', 'Auto-invest the fixed amount', 'Review once a year']),
      sb('Separate roadmap items from noise.', 1, 'Roadmap item or noise?', 'Dated goals and fixed amounts belong on the page; hype coins and celebrity portfolios do not.',
        ['Roadmap item', 'Noise'],
        [['Target year 2033', 0], ['â±2,500 monthly', 0], ['This week’s hype coin', 1], ['A celebrity’s portfolio', 1]]),
      ab('Allocate a monthly plan budget.', 2, 'Rhea’s â±6,000 monthly: fund investing, emergency top-up, tuition fund.', 'The investing line carries the goal while the buffer and tuition lines keep their own funding.',
        6000, 150,
        [['Investment fund', 0, 6000], ['Emergency top-up', 0, 6000], ['Tuition fund', 0, 6000]],
        [[3200, 3800], [500, 1000], [1400, 2200]]),
      tf('Set the review cadence.', 1, 'For a simple long-term plan, reviewing once a year is enough.', 'Annual reviews catch real-life changes without turning into hourly anxiety.', true),
      cr('Give a friend the first line.', 2,
        'Making a plan is so hard! Where do I even start?',
        'Barkada Den',
        ['Start with one line: goal, year, monthly amount', 'Start by buying a hot coin', 'Start by borrowing money'], 0,
        ['One written line turns a vague wish into a checkable plan.', 'Coins first is noise wearing a helmet.', 'Borrowing to invest starts the plan in a hole.']),
      sw('Rate page items as noise or roadmap quality.', 1, 'Noise or roadmap quality?', 'Dates and amounts are quality; blind copying and weekly hype are noise.',
        'Noise', 'Roadmap quality',
        [['Copying a vlogger blindly', true], ['A goal with a target year', false], ['A fixed monthly amount', false], ['A yearly review date', false], ['Hype coins of the week', true]]),
      sc('Follow the roadmap on a red day.', 2, 'What does the roadmap say to do?',
        'The schedule survives red days by design; reviews happen on their own date, not in panic.',
        'Migs finishes his roadmap; next month his fund drops 10%.',
        ['Follow the monthly schedule and review calmly', 'Cancel the roadmap forever', 'All-in on a rebound coin', 'Sell everything at the bottom'], 0,
        ['The plan anticipated red days; the schedule continues.', 'Cancelling over a dip defeats the page’s purpose.', 'Revenge-trading a rebound is a trap.', 'Bottom-selling locks the dip in as a loss.']),
      si('Find the weak line on a roadmap.', 2, 'Dan’s roadmap: tap the weak line.',
        'Dated goals, automated amounts, review dates, and buffers are all solid; "get rich fast, no number" is a wish, not a line.',
        [['Goal: tuition fund by 2032', false], ['Goal: "get rich fast, no number"', true], ['Auto-invest ₱1,500 monthly', false], ['Review every January', false]]),
      vc('Compare two roadmap pages.', 2, 'Which roadmap page can actually be kept?',
        'Roadmap B has a number, a year, and a monthly amount — the parts a plan needs to be checked and kept.',
        [
          { id: 'o0', label: 'Roadmap A', spec: { layout: 'poster', title: 'Roadmap A', body: '"Get rich soon!" — no amount, no year.', bg: DARK, fg: LIGHT, accent: 'd9534f' } },
          { id: 'o1', label: 'Roadmap B', spec: { layout: 'poster', title: 'Roadmap B', body: '₱300k tuition fund by 2032 — ₱2,500 monthly.', bg: DARK, fg: LIGHT, accent: '6aa84f' } },
        ], 1),
      xm('Draft a personal investing roadmap.', 3, 'Mini challenge: write your one-line roadmap with a goal, a target year, and a monthly peso amount.', 'A roadmap you can reread in a crash is the plan that survives — goal, year, amount, schedule.',
        '# goal, target year, monthly amount\n',
        [['Names a goal or fund', '[A-Za-z]{3,}'], ['Has a peso amount', '₱\\s?\\d'], ['Has a target year 20xx', '20\\d{2}'], ['Has a monthly schedule', '[Mm]onthly|every month']],
        'Tuition fund ₱300,000 by 2032 — ₱2,500 monthly.'),
    ],
    'm4'),
];

course.modules.push({
  id: 'm3',
  title: 'Building Your First Portfolio',
  description: 'From ready-to-invest checklist to real instruments: the PSE and index funds, pooled funds like mutual funds, UITFs and ETFs, and safe peso parking like MP2 and time deposits.',
  accent: 'mint',
  lessons: M3_LESSONS.map((l) => l.id),
  objectives: [
    'Check readiness before investing money',
    'Compare index funds, pooled funds and safe parking options',
    'Match instruments to goals and time horizons',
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
  title: 'Investing for the Long Run',
  description: 'Habits that carry a portfolio: peso-cost averaging, yearly rebalancing, dodging behavior traps, and a one-page roadmap you can keep for years.',
  accent: 'blue',
  lessons: M4_LESSONS.map((l) => l.id),
  objectives: [
    'Build a consistent monthly investing habit',
    'Keep portfolio risk near its target',
    'Follow a written roadmap through market swings',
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
console.log(`investing-fundamentals patched: ${course.lessons.length} lessons, ${course.modules.length} modules`);
