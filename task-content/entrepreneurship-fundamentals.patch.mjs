#!/usr/bin/env node
/**
 * Task 1b-R3 patch: entrepreneurship-fundamentals
 * - Appends 10 interactive questions (position ids i3..i12) to each of the 10
 *   existing lessons (7 -> 17 questions). Existing questions untouched.
 * - Adds unit m3 "Money, Records, and Cash Flow" (ent-l11..l14) and unit m4
 *   "Growing the Business" (ent-l15..l18), 16 questions per new lesson.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(root, 'data', 'courses', 'entrepreneurship-fundamentals.json');
const courseId = 'entrepreneurship-fundamentals';
const topicId = 't-entrepreneurship';
const course = JSON.parse(readFileSync(FILE, 'utf8'));
const L = (id) => {
  const l = course.lessons.find((x) => x.id === id);
  if (!l) throw new Error('missing lesson ' + id);
  return l;
};

// --------------------------------------------------------------- builders --
function Q(l, type, o) {
  const i = l.questions.length;
  const id = i < 5 ? `${l.id}-q${i + 1}` : (type === 'mini_challenge' ? `${l.id}-xm1` : `${l.id}-i${i - 4}`);
  const q = {
    id, courseId, moduleId: l.moduleId, lessonId: l.id, topicId,
    learningObjective: o.lo, type, difficulty: o.d ?? 1, prompt: o.p,
    explanation: o.ex, xp: o.xp ?? 10,
  };
  if (o.ans) {
    q.answers = o.ans.map((t, k) => ({ id: `${id}-a${k}`, text: t }));
    q.correctAnswerId = `${id}-a${o.c ?? 0}`;
  }
  Object.assign(q, typeof o.x === 'function' ? o.x(id) : (o.x ?? {}));
  l.questions.push(q);
}
// Helpers may be called with a lesson (top-level appends) or without one
// (inside newLesson question arrays) — in the second form they return a
// closure that newLesson invokes as fn(l).
const lazy = (fn) => (...args) => (args[0] && typeof args[0] === 'object' && Array.isArray(args[0].questions))
  ? fn(...args)
  : (l) => fn(l, ...args);
const mc = lazy((l, p, ans, c, lo, ex, d = 1, xp = 10) => Q(l, 'multiple_choice', { p, ans, c, lo, ex, d, xp }));
const tf = lazy((l, p, v, lo, ex, d = 1, xp = 10) => Q(l, 'true_false', { p, lo, ex, d, xp, x: { correctAnswer: v } }));
const wb = lazy((l, sentence, words, c, lo, ex, d = 1, xp = 10) => Q(l, 'word_bank', {
  p: 'Complete the sentence.', lo, ex, d, xp,
  x: (id) => ({ sentence, bank: words.map((t, k) => ({ id: `${id}-w${k}`, text: t })), correctWordIds: [`${id}-w${c}`] }),
}));
const mp = lazy((l, prompt, pairs, lo, ex, d = 1, xp = 12) => Q(l, 'match_pairs', {
  p: prompt, lo, ex, d, xp,
  x: (id) => {
    const n = pairs.length;
    const left = pairs.map(([t], k) => ({ id: `${id}-l${k}`, text: t }));
    const right = [...pairs].reverse().map(([, r], k) => ({ id: `${id}-r${k}`, text: r }));
    const correctPairs = pairs.map((_, k) => ({ leftId: `${id}-l${k}`, rightId: `${id}-r${n - 1 - k}` }));
    return { left, right, correctPairs };
  },
}));
const pf = lazy((l, emoji, caption, scene, ans, c, lo, ex, d = 1, xp = 10) => Q(l, 'picture_flashcard', {
  p: 'Which term matches the picture?', ans, c, lo, ex, d, xp, x: { emoji, caption, scene },
}));
const sc = lazy((l, scenario, p, ans, c, lo, ex, d = 2, xp = 12) => {
  if (Array.isArray(p)) { ex = lo; lo = c; c = ans; ans = p; p = scenario; }
  return Q(l, 'scenario_choice', {
    p, ans, c, lo, ex, d, xp,
    x: (id) => ({ scenario, consequences: Object.fromEntries(ans.map((t, k) => [`${id}-a${k}`, k === c ? `Right on — ${ex}` : `Choosing "${t}" sends you the wrong way. ${ex}`])) }),
  });
});
const sb = lazy((l, p, buckets, items, lo, ex, d = 2, xp = 12) => Q(l, 'sort_buckets', {
  p, lo, ex, d, xp,
  x: (id) => ({
    buckets: buckets.map((t, k) => ({ id: `${id}-b${k}`, label: t })),
    items: items.map(([t, b], k) => ({ id: `${id}-t${k}`, text: t, bucketId: `${id}-b${b}` })),
  }),
}));
const os = lazy((l, p, steps, lo, ex, d = 2, xp = 12) => Q(l, 'order_steps', {
  p, lo, ex, d, xp,
  x: (id) => ({ steps: steps.map((t, k) => ({ id: `${id}-s${k}`, text: t })), correctOrder: steps.map((_, k) => `${id}-s${k}`) }),
}));
const cr = lazy((l, from, text, p, options, c, lo, ex, d = 2, xp = 12) => Q(l, 'chat_reply', {
  p, lo, ex, d, xp,
  x: (id) => ({
    messages: [{ from, text }], options: options.map((t, k) => ({ id: `${id}-o${k}`, text: t })),
    correctAnswerId: `${id}-o${c}`,
    consequences: Object.fromEntries(options.map((t, k) => [`${id}-o${k}`, k === c ? `Right on — ${ex}` : `"${t}" would backfire. ${ex}`])),
  }),
}));
const sw = lazy((l, leftLabel, rightLabel, p, cards, lo, ex, d = 1, xp = 12) => Q(l, 'swipe_cards', {
  p, lo, ex, d, xp,
  x: (id) => ({ leftLabel, rightLabel, cards: cards.map(([t, ok], k) => ({ id: `${id}-c${k}`, text: t, correct: ok })) }),
}));
const si = lazy((l, p, chunks, lo, ex, d = 2, xp = 12) => Q(l, 'spot_the_issue', {
  p, lo, ex, d, xp,
  x: (id) => ({ chunks: chunks.map(([t, iss], k) => ({ id: `${id}-ch${k}`, text: t, isIssue: iss })) }),
}));
const ab = lazy((l, p, total, cats, targets, lo, ex, d = 2, xp = 15) => Q(l, 'allocate_budget', {
  p, lo, ex, d, xp,
  x: (id) => ({
    currencyLabel: '₱', total, tolerance: 0,
    categories: cats.map(([label, min, max], k) => ({ id: `${id}-c${k}`, label, min, max })),
    target: Object.fromEntries(cats.map((_, k) => [`${id}-c${k}`, targets[k]])),
  }),
}));
const xm = lazy((l, p, starter, checks, sample, lo, ex, d = 2, xp = 20) => Q(l, 'mini_challenge', {
  p, lo, ex, d, xp,
  x: { starter, checks: checks.map(([label, pattern], k) => ({ id: `c${k + 1}`, label, pattern, regex: true, multiline: true })), sampleSolution: sample },
}));

// ------------------------------------------ appends to the 10 existing lessons --
{
  const l = L('ent-l01-what-is-entrepreneurship');
  pf(l, '🚀', 'Turning an idea into a real offer', 'mint', ['Business launch', 'Daydreaming', 'Procrastination', 'Copy-pasting'], 0, 'Recognize entrepreneurship in a picture.', 'A launch means acting on a problem and offering a paid solution — the heart of entrepreneurship.');
  wb(l, 'An entrepreneur ___ on ideas and owns the results.', ['acts', 'waits', 'copies', 'sleeps'], 0, 'Define entrepreneurship as action plus responsibility.', 'Entrepreneurs act and own the outcome; waiting, copying and sleeping produce nothing.');
  tf(l, 'Entrepreneurship requires a big company and many employees.', false, 'Refute the big-company myth.', 'One student selling sandwiches between classes is already an entrepreneur — size is not the test.');
  sc(l, 'Jomar repairs phones skillfully but only mentions it when friends ask. He wants a real business.', 'What is the entrepreneurial first move?', ['Start acting: post a price list and tell 20 people this week', 'Keep thinking until the idea feels perfect', 'Wait for friends to keep asking', 'Copy the exact shop of a competitor'], 0, 'Apply the act-and-own definition to a real situation.', 'Entrepreneurship starts with visible action: an offer, a price, and people who know about it.');
  mp(l, 'Match each word to what it really means.', [
    ['Entrepreneur', 'Acts on ideas and owns results'],
    ['Idea', 'A possible fix for a problem'],
    ['Opportunity', 'A fix people will pay for'],
    ['Risk', 'The chance of losing money or time'],
  ], 'Separate the roles of idea, opportunity, and risk.', 'An idea is a fix, an opportunity adds paying customers, and risk is the possible loss you own.');
  sb(l, 'Sort each line: entrepreneur move or wisher move?', ['Entrepreneur move', 'Wisher move'], [
    ['Sells sandwiches between classes', 0],
    ['Waits for a perfect idea', 1],
    ['Tests a ₱500 sample batch', 0],
    ['Only complains about problems', 1],
    ['Posts products every Monday', 0],
    ['Dreams loudly but never starts', 1],
  ], 'Classify behavior as entrepreneurial or passive.', 'Entrepreneur moves create offers and test them; wisher moves only talk, wait, and complain.');
  os(l, 'Order the path from problem to small business.', ['Notice a real problem', 'Design a simple fix', 'Offer it to customers', 'Learn from results and improve'], 'Sequence the entrepreneurial cycle.', 'Every venture follows the same loop: notice, build, offer, learn — then repeat.');
  cr(l, 'Nanay Lita', 'Ano ba talaga ang entrepreneur? Basta may negosyo na?', 'Reply to Nanay Lita with the clearest definition.', [
    'An entrepreneur acts on a problem and owns the outcome — big or small',
    'Only corporation owners count as entrepreneurs',
    'Anyone who dreams about business is already one',
  ], 0, 'Explain entrepreneurship in one friendly reply.', 'The definition is action plus ownership, not company size or title.');
  si(l, 'Kiko plans his week. Tap the step that is NOT entrepreneurial.', [
    ['Prices sandwiches at ₱30 against ₱18 cost', false],
    ['Tests 10 sandwiches with classmates', false],
    ['Watches business vlogs all night but lists no product to sell', true],
    ['Keeps ₱200 aside for ingredients', false],
  ], 'Spot wishful behavior inside a busy plan.', 'Watching videos all night looks like work, but nothing is offered, tested, or priced.');
  sw(l, 'Just wishing', 'Entrepreneur move', 'Swipe each line: wish or move?', [
    ['Sells on Monday as planned', true],
    ['Only imagines the stall', false],
    ['Asks 5 classmates to taste', true],
    ['Waits for permission to dream', false],
    ['Buys ingredients with saved ₱500', true],
    ['Tells everyone about the idea, does nothing', false],
  ], 'Reinforce the act-and-own habit.', 'Entrepreneurs sell, test, and spend on the offer; wishers imagine and announce.');
}

{
  const l = L('ent-l02-problems-ideas-opportunities');
  pf(l, '🎯', 'A fix plus people who can pay', 'sky', ['Opportunity', 'Hobby', 'Accident', 'Certificate'], 0, 'Recognize opportunity in a picture.', 'An opportunity is an idea aimed at real, reachable, paying customers — like a target.');
  wb(l, 'A problem is the ___; the idea is the fix.', ['pain', 'party', 'prize', 'poster'], 0, 'Define a problem as the pain behind an idea.', 'The problem is the felt pain; the idea is only your proposed fix for it.');
  sc(l, 'Kuya Ben notices tricycle drivers queue 15 minutes every morning to break ₱500 bills.', 'What should he call this discovery?', ['A problem — frequent, painful, and worth checking', 'A finished business plan', 'An idea that needs no testing', 'A random event he should ignore'], 0, 'Name the problem-idea-opportunity chain in a scenario.', 'A repeated pain people lose time and money over is a problem — the first link to an opportunity.');
  tf(l, 'An idea becomes an opportunity when enough people will pay for the fix.', true, 'State what turns an idea into an opportunity.', 'Ideas turn into opportunities when many affected people can pay and be reached.');
  mp(l, 'Match each stage to its meaning.', [
    ['Problem', 'The pain people feel'],
    ['Idea', 'Your proposed fix'],
    ['Opportunity', 'Fix plus payers you can reach'],
    ['Validation', 'Evidence that people pay'],
  ], 'Order the stages from pain to proof.', 'Pain becomes a fix, the fix finds payers, and paying evidence validates the opportunity.');
  sb(l, 'Sort each line: problem, idea, or opportunity?', ['Problem', 'Idea', 'Opportunity'], [
    ['Vendors lose sales to exact-change arguments', 0],
    ['Sell a small change kit for ₱150', 1],
    ['40 vendors would buy kits monthly', 2],
    ['Students wait 20 minutes for printing', 0],
    ['Offer deliver-your-print service', 1],
    ['300 students print weekly near campus', 2],
  ], 'Classify market observations into the three stages.', 'Pain statements are problems, fix statements are ideas, and counted payers make opportunities.');
  cr(l, 'Blockmate', 'Pre, instant soap from ubas! Ang galing ng idea mo. Sold na yan?', 'Reply honestly about idea versus opportunity.', [
    'Idea pa lang — I still need to check who will actually pay',
    'Yes, ideas sell themselves',
    'Let us order 500 bars right now',
  ], 0, 'Distinguish an idea from a validated opportunity.', 'Ideas are not sold yet; opportunities need evidence that payers exist and can be reached.');
  os(l, 'Order the steps from annoyance to opportunity.', ['Notice the annoyance', 'Check how often it happens', 'Sketch a simple fix', 'Count who can pay and be reached'], 'Sequence idea development correctly.', 'Start from real annoyance, confirm frequency, design the fix, then size the paying crowd.');
  si(l, 'Mateo notes his campus observations. Tap the line that is an assumption, not evidence.', [
    ['Noticed: classmates hate long canteen lines', false],
    ['Idea: pre-order sandwiches at the gate', false],
    ['Everyone in school will buy five times a week forever', true],
    ['Test: took 15 paid pre-orders at ₱25', false],
  ], 'Spot assumptions pretending to be facts.', 'Counting who WILL buy forever is a guess; paid pre-orders are the actual evidence.');
  sw(l, 'Assumption', 'Evidence', 'Swipe each line: assumption or evidence?', [
    ['300 students print weekly', true],
    ['Everyone will love it', false],
    ['15 paid pre-orders collected', true],
    ['My cousin said it is brilliant', false],
    ['Vendors pay ₱150 for kits today', true],
    ['It feels like a winner', false],
  ], 'Train the evidence-over-assumption habit.', 'Numbers from real transactions are evidence; feelings and one opinions are assumptions.');
}

{
  const l = L('ent-l03-problems-worth-solving');
  pf(l, '💰', 'They already spend to avoid the pain', 'coral', ['Willing to pay', 'Window shopping', 'Free riders', 'Broken prices'], 0, 'Recognize willingness to pay.', 'People who already spend money or time avoiding a pain are the ones worth serving.');
  wb(l, 'A problem worth solving is ___ and painful.', ['frequent', 'fancy', 'funny', 'foreign'], 0, 'Recall the frequency test.', 'Frequency comes first: a pain that returns daily beats a once-a-year annoyance.');
  tf(l, 'If nobody is willing to pay for a fix, the problem may not be worth solving.', true, 'Apply the willingness-to-pay test.', 'Paying is the strongest signal a problem is real and valuable to solve.');
  sc(l, 'Aina can study only one problem this month: (1) 200 students struggle weekly with thesis printing formats, or (2) 5 vendors struggle once a year with inventory sheets.', 'Which problem passes the four tests better?', ['Thesis printing — frequent, intense, payers are reachable', 'Inventory sheets — it happens too', 'Both are equally strong', 'Neither deserves study'], 0, 'Compare two problems using the four tests.', 'Frequency, intensity, willingness to pay, and reachability all favor the weekly student pain.');
  mp(l, 'Match each test to what it checks.', [
    ['Frequent', 'Happens again and again'],
    ['Intense', 'People complain or lose money'],
    ['Willing to pay', 'They spend for the fix'],
    ['Reachable', 'You can find and talk to them'],
  ], 'Match the four problem tests.', 'A problem worth solving is frequent, intense, paid-for, and among people you can reach.');
  sb(l, 'Sort each line: worth solving, or park it for now?', ['Worth solving', 'Park it for now'], [
    ['Daily queue at the photocopier', 0],
    ['Once-a-year uniform fitting hassle', 1],
    ['Vendors lose ₱200 daily over change issues', 0],
    ['A problem only your cousin has', 1],
    ['Wet-market sellers gather every morning', 0],
    ['Rain floods the plaza every five years', 1],
  ], 'Filter problems by frequency and reachability.', 'Daily pains among reachable groups pass; rare or unreachable ones wait.');
  os(l, 'Order the weekly problem-scoring checks.', ['Count how often it happens', 'Ask how badly it hurts', 'Ask what they pay to avoid it', 'Confirm you can reach them', 'Pick the highest-scoring problem'], 'Sequence problem evaluation steps.', 'Measure frequency first, then intensity, payment, and reachability before choosing.');
  cr(l, 'Tita Baby', 'Bantay-bantay lang, yang problem na yan matagal na yan. Ituloy mo pa?', 'Reply to Tita Baby about old problems.', [
    'Old and frequent problems can still be opportunities — I will check willingness to pay',
    'You are right, old problems are worthless',
    'I will stop and find a new trend instead',
  ], 0, 'Defend testing an old, frequent problem.', 'Age is not disqualifying — frequency plus paying people make old pains great opportunities.');
  si(l, 'Mang Tony scans the wet market. Tap the line that breaks the four tests.', [
    ['Asked 12 vendors: change disputes happen daily', false],
    ['Vendors say they would pay ₱150 for a fix', false],
    ['He plans to sell only online, though vendors there have no internet', true],
    ['He visits the market every morning', false],
  ], 'Spot the reachability failure.', 'Willing payers you cannot reach are not yet an opportunity — distribution matters.');
  sw(l, 'Weak signal', 'Strong signal', 'Swipe each line: weak or strong signal?', [
    ['It happens every day', true],
    ['It happened once in 2019', false],
    ['They already pay for a workaround', true],
    ['One person said sana may gumawa nito', false],
    ['300 reachable students affected', true],
    ['Nobody complains about it', false],
  ], 'Score signals before building.', 'Frequency, existing spending, and reachability are strong; single opinions and rarity are weak.');
}

{
  const l = L('ent-l04-target-customers');
  pf(l, '🎯', 'The exact group you aim to serve', 'lavender', ['Target market', 'Random crowd', 'Everybody', 'Nobody'], 0, 'Recognize a target market.', 'A target market is the specific group whose problem you choose to serve.');
  wb(l, 'Your target customer is a specific ___ with a real problem.', ['person', 'planet', 'parade', 'printer'], 0, 'Define a target customer as a specific person.', 'Customer descriptions work when they name a specific person, not a vague crowd.');
  sc(l, 'Bea sells milk tea near a campus and wants to decide her menu and price.', 'Which target description helps her decide price and menu?', [
    'Students who stay after 6 p.m. and spend ₱50–80 on snacks',
    'Everyone who drinks liquids',
    'People who like drinks',
    'Whoever walks past the store',
  ], 0, 'Choose the most useful customer description.', 'Useful descriptions name place, habit, and budget — enough to design product and price.');
  tf(l, 'Saying "everyone in Manila" is a useful target customer description.', false, 'Reject vague customer descriptions.', 'Vague crowds hide the habits and budgets you need; specificity guides decisions.');
  mp(l, 'Match each customer detail to what it tells you.', [
    ['Target customer', 'The specific person you serve'],
    ['Routine', 'When and how they move daily'],
    ['Budget', 'What they can spend per day'],
    ['Buying habit', 'How often they purchase'],
  ], 'Connect customer research to decisions.', 'Routines set your selling hours, budgets set your price, habits set your volume.');
  sb(l, 'Sort each line: useful detail or vague claim?', ['Useful detail', 'Vague claim'], [
    ['Grade 10 students at San Isidro High', 0],
    ['Everyone loves food', 1],
    ['Jeepney drivers who start at 4 a.m.', 0],
    ['People aged 5 to 95', 1],
    ['Moms who shop at the morning wet market', 0],
  ], 'Practice spotting usable customer detail.', 'Names, places, times, and amounts are useful; "everyone" claims decide nothing.');
  os(l, 'Order the steps to build a customer picture.', ['List who feels the problem', 'Watch their daily routine', 'Check their budget', 'Match product and price to habits'], 'Sequence customer research.', 'Find the sufferers, observe routines, learn budgets, then fit product and price.');
  cr(l, 'Business partner', 'Lagyan na lang natin lahat: target natin "everyone", mas malaki market!', 'Reply about why "everyone" fails as a target.', [
    'Specific customers make price, product, and selling hours easy to decide',
    'Sure, everyone is easier to design for',
    'Let us target everyone and hope for the best',
  ], 0, 'Defend specificity in targeting.', 'Specific targets turn guessing into concrete menu, price, and schedule choices.');
  si(l, 'Leo writes his customer notes. Tap the line that is not useful detail.', [
    ['Customers: students in dorms near campus', false],
    ['They buy load and snacks every night', false],
    ['Budget: about ₱60 per day', false],
    ['Also everyone from babies to lolos', true],
  ], 'Spot the vague line in customer notes.', 'The babies-to-lolos line contradicts specificity and guides no decision.');
  sw(l, 'Vague', 'Specific', 'Swipe each line: vague or specific?', [
    ['Students who print before exams', true],
    ['Everybody', false],
    ['Night-shift tricycle drivers', true],
    ['Filipinos everywhere', false],
    ['Vendors at the morning market', true],
    ['Anyone with money', false],
  ], 'Sharpen target descriptions.', 'Specific groups include place, habit, or time — vague groups include everyone and no one.');
}

{
  const l = L('ent-l05-validating-a-business-idea');
  pf(l, '⭐', 'Real buyers leave real proof', 'yellow', ['Testimonial', 'Guesswork', 'Horoscope', 'Weather report'], 0, 'Recognize validation evidence.', 'Reviews, deposits, and repeat buys are proof; feelings and predictions are not.');
  wb(l, 'Validation collects evidence from people who actually ___.', ['pay', 'guess', 'sleep', 'scroll'], 0, 'Define validation as collecting paying evidence.', 'The strongest validation signal is money: deposits, purchases, and repeat orders.');
  tf(l, 'Ten paid pre-orders are stronger proof than one hundred friendly compliments.', true, 'Rank paying evidence above opinions.', 'Compliments cost nothing; pre-orders show real willingness to pay.');
  sc(l, 'Carlo designed an ukay-bundle subscription. Which result best validates it?', [
    '20 classmates pay ₱50 deposits today for the first box',
    'His best friend says it is brilliant',
    '1,000 likes on a mockup post',
    'A survey where everyone answers "maybe"',
  ], 0, 'Pick the strongest validation evidence.', 'Deposits are binding signals; friends, likes, and maybes cost nothing to give.');
  mp(l, 'Match each validation tool to what it proves.', [
    ['Pre-order', 'Money before the product exists'],
    ['Pilot batch', 'A small real run that sells'],
    ['Feedback', 'What buyers say after trying'],
    ['Waitlist', 'People lining up to buy'],
  ], 'Match validation tools to their proof.', 'Deposits prove payment, pilots prove delivery, feedback proves fit, waitlists prove demand.');
  sb(l, 'Sort each line: paying evidence or just opinions?', ['Paying evidence', 'Just opinions'], [
    ['₱50 deposits from 15 students', 0],
    ['Ang galing! from your cousin', 1],
    ['A vendor pays ₱150 deposit for a kit', 0],
    ['Likes and hearts on a mockup', 1],
    ['Repeat buyers in week two', 0],
  ], 'Separate paying evidence from noise.', 'Money changing hands validates; compliments, likes, and vibes do not.');
  os(l, 'Order a cheap validation week.', ['Post one simple offer', 'Collect small deposits', 'Deliver a pilot batch', 'Ask buyers what to change'], 'Sequence a low-cost validation test.', 'Announce, collect money, deliver small, then listen — all before big spending.');
  cr(l, 'Classmate', 'Grabe, 800 likes ang post mo! Ubos na yan for sure!', 'Reply about likes versus validation.', [
    'Likes are opinions — deposits and repeat buys are my evidence',
    'Yes, likes already count as sales',
    'Let us produce 500 units now',
  ], 0, 'Explain why likes are not validation.', 'Likes are free to give; only payment and repeat purchase prove real demand.');
  si(l, 'Pia logs her validation week. Tap the line that is not real evidence.', [
    ['Collected ₱40 deposits from 12 classmates', false],
    ['Sold a 10-piece pilot batch in two days', false],
    ['Assumes buyers will pay double next month without asking', true],
    ['Asked buyers what price felt fair', false],
  ], 'Spot the assumption inside a validation log.', 'Assuming future prices without asking repeats the mistake validation exists to prevent.');
  sw(l, 'Opinion', 'Evidence', 'Swipe each line: opinion or evidence?', [
    ['Three paid deposits', true],
    ['Mom thinks it will sell', false],
    ['Five repeat buyers', true],
    ['Trendy hashtag praise', false],
    ['A vendor paid in full', true],
    ['Votes from strangers online', false],
  ], 'Sort validation signals by strength.', 'Transactions are evidence; everyone else is just talking.');
}

{
  const l = L('ent-l06-value-proposition');
  pf(l, '📣', 'One promise for one customer', 'mint', ['Value proposition', 'Slogan contest', 'Price list', 'Store mascot'], 0, 'Recognize a value proposition.', 'A value proposition promises a specific benefit to a specific customer for a specific problem.');
  wb(l, 'A value proposition names the customer, the ___, and the benefit.', ['problem', 'party', 'pattern', 'pedal'], 0, 'Recall the three parts of a value proposition.', 'Customer, problem, benefit — leave any part out and the promise turns foggy.');
  tf(l, 'Best quality at the best price for everyone is a strong value proposition.', false, 'Reject vague value propositions.', 'It names no customer, no problem, and no specific benefit — nobody can act on it.');
  sc(l, 'A printing stall near campus writes its promise. Which line works?', [
    'Exam-week printing for students: ready in 10 minutes at ₱8 a page',
    'We do all kinds of services for everybody',
    'The cheapest printing in the universe',
    'Printing, like, and share!',
  ], 0, 'Choose the specific, testable promise.', 'It names the customer, the moment, the benefit, and the price — all checkable.');
  mp(l, 'Match each value-proposition part to its job.', [
    ['Customer', 'Who you serve'],
    ['Problem', 'What pains them'],
    ['Benefit', 'What improves after buying'],
    ['Proof', 'Why they should believe you'],
  ], 'Assemble a value proposition.', 'A promise only persuades when customer, problem, benefit, and proof all appear.');
  sb(l, 'Sort each line: clear promise or vague promise?', ['Clear promise', 'Vague promise'], [
    ['Warm pandesal at 5:30 a.m. for early-shift drivers', 0],
    ['Best food ever', 1],
    ['Cheap, fast, quality for all needs', 1],
    ['Load top-up in one minute, no lines', 0],
    ['Change kits for market vendors at ₱150', 0],
  ], 'Rate promises by specificity.', 'Clear promises name customer, time, and benefit; vague promises could advertise anything.');
  os(l, 'Order the steps to write a one-line value proposition.', ['Name the exact customer', 'State their problem', 'Promise one benefit', 'Add a price or proof'], 'Sequence value-proposition writing.', 'Customer first, then problem, then one benefit, then the number or proof that makes it believable.');
  cr(l, 'Friend', 'Value proposition? Diba slogan lang yan?', 'Correct the friend politely.', [
    'It is a promise naming customer, problem, and benefit — slogans come after',
    'Yes, it is just a slogan',
    'Nobody needs one anyway',
  ], 0, 'Distinguish a value proposition from a slogan.', 'Slogans decorate; value propositions commit to who is helped and how.');
  si(l, 'Nena drafts her stall promise. Tap the line that is too vague to guide anything.', [
    ['Customer: night-shift call center agents', false],
    ['Problem: no hot meals at 2 a.m.', false],
    ['Benefit: everything for everybody always', true],
    ['Price: ₱90 meal delivered by 2 a.m.', false],
  ], 'Find the vague part of a draft promise.', 'Everything-for-everybody cancels the specific promise the other lines built.');
  sw(l, 'Weak promise', 'Strong promise', 'Swipe each line: weak or strong promise?', [
    ['Breakfast for students ready by 6 a.m.', true],
    ['We sell many things', false],
    ['Change kits for vendors at ₱150', true],
    ['Number one best quality', false],
    ['Printing done in 10 minutes', true],
    ['Something for everyone', false],
  ], 'Rate promises like a customer would.', 'Customers buy promises they can picture; vague ones they scroll past.');
}

{
  const l = L('ent-l07-simple-business-models');
  pf(l, '💰', 'How the business earns, in one picture', 'sky', ['Business model', 'Lottery ticket', 'Charity raffle', 'Free trial forever'], 0, 'Recognize what a business model is.', 'A business model is the repeatable way a business turns products into earnings.');
  wb(l, 'A business model explains how the business ___ money.', ['earns', 'borrows', 'loses', 'guesses'], 0, 'Define a business model.', 'The model is the earning engine: who buys, how often, and at what price.');
  tf(l, 'Reselling means buying low and selling at a higher price.', true, 'Confirm how reselling earns.', 'Resellers earn the spread between supplier cost and selling price.');
  sc(l, 'Liza bakes cookies and wants steady weekly income without baking fresh daily. Which model fits best?', [
    'Weekly cookie subscription boxes for office buyers',
    'One giant sale once a year',
    'Free cookies, earning from likes',
    'Trading cookies for followers',
  ], 0, 'Match a business model to buying habits.', 'Subscriptions fit repeat buyers and let production be planned weekly.');
  mp(l, 'Match each simple model to how it earns.', [
    ['Direct selling', 'You sell your own product'],
    ['Reselling', 'Buy low, sell higher'],
    ['Services', 'You sell time and skill'],
    ['Subscription', 'Customers pay again and again'],
  ], 'Match models to earning logic.', 'Products earn per sale, reselling earns per spread, services earn per hour, subscriptions earn per cycle.');
  sb(l, 'Sort each business: product model or service model?', ['Product model', 'Service model'], [
    ['Selling homemade soap bars', 0],
    ['Fixing phones for a fee', 1],
    ['Selling load and SIMs', 0],
    ['Tutoring math at ₱300 per hour', 1],
    ['Baking cakes to order', 0],
    ['Editing resumes for job seekers', 1],
  ], 'Classify businesses by model.', 'Product models sell things you make or buy; service models sell your time and skill.');
  cr(l, 'Cousin', 'Bakit subscription? Mahirap yan sa probinsya, besh.', 'Reply about matching models to local habits.', [
    'Match the model to how customers already buy — weekly pre-packed boxes may fit better',
    'Subscriptions always work everywhere',
    'Then I will just give up on the idea',
  ], 0, 'Adapt the model to customer habits.', 'Models are tools, not rules: the buying habit of the niche picks the model.');
  os(l, 'Order the steps to choose a fitting model.', ['List what you can make or do', 'Check how customers already buy', 'Match the model to that habit', 'Compute expected weekly earnings'], 'Sequence model selection.', 'Skills first, habits second, model third, then run the numbers before committing.');
  sw(l, 'Model mismatch', 'Model fit', 'Swipe each line: mismatch or fit?', [
    ['Load sold where students hang out', true],
    ['Ice cream by subscription only', false],
    ['Repairs booked by text message', true],
    ['Vegetables sold in yearly bulk', false],
    ['Coffee cart near the terminal', true],
    ['Tutoring only offered at 3 a.m.', false],
  ], 'Test models against real buying habits.', 'Fitting models ride existing habits; mismatches fight them and lose.');
  si(l, 'Kuya Romy plans his taho route. Tap the line that mismatches his customers.', [
    ['Sells taho every morning to commuters', false],
    ['Charges ₱20 per cup, costs ₱8', false],
    ['Model: everyone will subscribe forever to taho', true],
    ['Adds a Sunday pre-order batch', false],
  ], 'Spot the model-customer mismatch.', 'Impulse morning buyers do not subscribe; the habit says daily selling, not contracts.');
}

{
  const l = L('ent-l08-startup-costs-and-pricing');
  pf(l, '💰', 'Counting the money needed to start', 'coral', ['Startup costs', 'Birthday budget', 'Vacation fund', 'Random tip'], 0, 'Recognize startup cost planning.', 'Starting means counting one-time costs first, then the repeating running costs.');
  wb(l, 'Price per unit must cover cost plus your ___.', ['margin', 'marvel', 'mambo', 'mural'], 0, 'Recall the pricing formula.', 'Price = cost per unit + margin; without margin, every sale works you for free.');
  tf(l, 'A food cart is a one-time startup cost; ingredients are repeating running costs.', true, 'Classify startup versus running costs.', 'One-time buys start the business; running costs repeat with every selling day.');
  sc(l, 'Each sandwich costs ₱18 to make; cart rent is ₱1,500 a month; students pay ₱30–50 for lunch. Which starting price is most sensible?', [
    '₱35 — covers ingredients and shares the rent',
    '₱15 — below cost to win fans fast',
    '₱300 — premium markup',
    'Free, earning later from tips',
  ], 0, 'Set a price that covers costs and fits buyers.', 'A workable price covers unit cost, contributes to rent, and stays inside what customers pay.');
  mp(l, 'Match each money term to its meaning.', [
    ['Startup cost', 'Paid once to begin'],
    ['Running cost', 'Repeats every week or month'],
    ['Cost per unit', 'What one product costs you'],
    ['Margin', 'Price minus cost per unit'],
  ], 'Match cost and pricing terms.', 'One-time costs start you, running costs keep you, unit cost prices you, margin feeds you.');
  sb(l, 'Sort each cost: one-time or repeating?', ['One-time', 'Repeating'], [
    ['Food cart deposit', 0],
    ['Gas for the stove every week', 1],
    ['Blender purchase', 0],
    ['Ingredient restock every three days', 1],
    ['Business permit fee', 0],
    ['Phone load for taking orders', 1],
  ], 'Separate startup costs from running costs.', 'Equipment and permits are one-time; gas, ingredients, and load repeat.');
  ab(l, 'Nena saved ₱5,000 to launch her iced-drink stand. Split it across equipment, first ingredients, and a small buffer.', 5000, [
    ['Equipment (cart and cooler)', 2800, 3200],
    ['First ingredients', 1200, 1400],
    ['Buffer for surprises', 700, 900],
  ], [[2800, 3200], [1200, 1400], [700, 900]], 'Allocate startup money across priorities.', 'Equipment leads, ingredients enable day one, and a small buffer absorbs mistakes.');
  os(l, 'Order the steps to set a safe price.', ['List one-time and running costs', 'Compute cost per unit', 'Add a fair margin', 'Check customers can pay it'], 'Sequence pricing work.', 'Costs first, unit cost second, margin third, then reality-check against customer budgets.');
  si(l, 'Ana reviews her pricing sheet. Tap the line that will sink her.', [
    ['Cup price ₱25', false],
    ['Cost per cup ₱12', false],
    ['Margin ₱13 per cup', false],
    ['Sets price ₱10 to beat everyone, even below cost', true],
  ], 'Spot the below-cost pricing mistake.', 'Prices below cost sell every cup at a loss — volume makes the loss bigger, not smaller.');
  sw(l, 'Underpriced risk', 'Healthy pricing', 'Swipe each line: risky or healthy?', [
    ['Price covers cost plus margin', true],
    ['Price below cost to win fans', false],
    ['Counts monthly rent into pricing', true],
    ['Forgets ingredient waste', false],
    ['Checks rival prices fairly', true],
    ['Rounds price down to zero profit', false],
  ], 'Reinforce cost-covering price habits.', 'Healthy pricing knows its costs and keeps a margin; risky pricing chases applause.');
}

{
  const l = L('ent-l09-operations-and-first-customers');
  pf(l, '📅', 'Same steps, same time, every day', 'mint', ['Daily routine', 'Random luck', 'Holiday nap', 'One-time wonder'], 0, 'Recognize an operations routine.', 'Reliable daily routines — supplies, steps, checks — are what customers experience as quality.');
  wb(l, 'A daily routine lists supplies, steps, and quality ___.', ['checks', 'chants', 'costumes', 'coupons'], 0, 'Recall the parts of an operations routine.', 'Supplies feed the steps; quality checks protect the result before it reaches customers.');
  tf(l, 'Asking your first customers what to improve is part of building early fans.', true, 'Value early feedback loops.', 'Early feedback fixes problems while the customer base is small and forgiving.');
  sc(l, 'Rico opens a sandwich cart Monday. How does he win his first 20 customers?', [
    'Post in the campus group and hand samples to classmates at the gate',
    'Wait for customers to smell the food from afar',
    'Print 10,000 flyers for the whole city',
    'Only tell family and stop there',
  ], 0, 'Choose direct, low-cost customer hunting.', 'Direct reach where customers already gather beats hoping or overspending.');
  mp(l, 'Match each operations term to its job.', [
    ['Supplies list', 'What to buy before opening'],
    ['Quality check', 'A test before handing over'],
    ['Direct reach', 'Talking to people face to face'],
    ['Referral', 'A customer who brings another'],
  ], 'Connect operations and first-customer tools.', 'Preparation feeds service; service earns feedback; feedback and referrals bring the next customers.');
  sb(l, 'Sort each habit: good opening routine or risky habit?', ['Good routine', 'Risky habit'], [
    ['Prep ingredients at 4 a.m.', 0],
    ['Open whenever you feel like it', 1],
    ['Taste-test every batch', 0],
    ['Guess what supplies ran out', 1],
    ['Ask buyers for one improvement', 0],
    ['Ignore complaints silently', 1],
  ], 'Audit an operations routine.', 'Consistent prep and checks keep quality; randomness and silence lose customers.');
  os(l, 'Order Rico\'s opening-day routine.', ['Check supplies and cash box', 'Prep and taste-test the batch', 'Serve and record every sale', 'Ask two customers for feedback'], 'Sequence a selling day.', 'Check, prep, serve with records, then listen — the loop that improves tomorrow.');
  cr(l, 'Customer', 'First time ko dito! Anong bestseller niyo?', 'Reply like an owner hunting early fans.', [
    'The chicken sandwich — first-timers get a taste cup, may I ask your name?',
    'Everything is best, I guess',
    'Do not talk to me, just order',
  ], 0, 'Practice warm first-customer service.', 'A recommendation plus a small taste plus a name turns a buyer into a returning fan.');
  si(l, 'Rico reviews week one. Tap the habit that will hurt him.', [
    ['Posted his offer in the campus group', false],
    ['Gave ten free taste samples', false],
    ['Never writes down who ordered or paid', true],
    ['Asked three buyers what to improve', false],
  ], 'Spot the missing operations record.', 'Without written sales, he cannot restock correctly or follow up with buyers.');
  sw(l, 'Loses customers', 'Builds fans', 'Swipe each line: loses or builds?', [
    ['Opens at the same time daily', true],
    ['Random store hours', false],
    ['Writes every sale down', true],
    ['Forgets who paid', false],
    ['Thanks buyers by name', true],
    ['Argues with complaints', false],
  ], 'Link daily habits to customer loyalty.', 'Reliability plus memory plus courtesy build fans; randomness plus rudeness empty stalls.');
}

{
  const l = L('ent-l10-presenting-a-business-plan');
  pf(l, '📣', 'The plan, pitched with real numbers', 'lavender', ['Business pitch', 'Karaoke night', 'Silent film', 'Secret diary'], 0, 'Recognize a business pitch.', 'A pitch presents the plan in five clear parts an audience can repeat.');
  wb(l, 'A pitch names the problem, customer, solution, earnings, and ___ step.', ['next', 'fancy', 'final', 'fictional'], 0, 'Recall the five pitch parts.', 'Problem, customer, solution, how it earns, next step — the listener-friendly skeleton.');
  tf(l, 'A one-minute plan with real numbers beats a vague ten-minute speech.', true, 'Value concrete numbers over vague speeches.', 'Specific prices and counts are what listeners remember, repeat, and fund.');
  sc(l, 'You present your sandwich cart plan. Which single line strengthens it most?', [
    'Each sandwich costs ₱15 and sells for ₱30',
    'We will be a market leader someday',
    'Profits will be astronomic',
    'Trust us, it works',
  ], 0, 'Choose the line that adds real evidence.', 'Cost and price show the earning logic; superlatives without numbers show nothing.');
  mp(l, 'Match each pitch part to what it answers.', [
    ['Problem', 'What pain are you solving?'],
    ['Customer', 'Who exactly buys?'],
    ['How it earns', 'Price versus cost, with numbers'],
    ['Next step', 'What happens this month?'],
  ], 'Map pitch parts to listener questions.', 'Listeners ask what, who, how it earns, and what is next — answer all four.');
  sb(l, 'Sort each line: pitch-ready number or fog?', ['Pitch-ready number', 'Fog'], [
    ['Cost ₱15, price ₱30', 0],
    ['Sobrang dami bibili', 1],
    ['₱1,000 saved for the cart deposit', 0],
    ['Maybe 100 customers, feels like it', 1],
    ['300 students print weekly', 0],
  ], 'Sort pitch content by concreteness.', 'Numbers can be checked and funded; feelings and guesses just fill airtime.');
  os(l, 'Order the five-part pitch.', ['State the problem', 'Name the customer', 'Present the solution', 'Show how it earns', 'Commit to a next step'], 'Sequence the five pitch parts.', 'Problem to customer to solution to numbers to next step — the order listeners follow best.');
  cr(l, 'Tita investor', 'Anong plano mo next month? Wag mo sabihing "grow" lang.', 'Answer with a concrete next step.', [
    'Save ₱1,000 this month for the cart deposit and first stock',
    'Grow, hopefully, somehow',
    'I will think about it eventually',
  ], 0, 'Give a dated, numbered next step.', 'Investors trust steps they can check: an amount, a purpose, and a deadline.');
  si(l, 'Jelo reviews his draft plan. Tap the line a listener will not believe.', [
    ['Problem: canteens open late', false],
    ['Customer: Grade 10 early arrivals', false],
    ['Earnings: sobra-sobrang profits, promise', true],
    ['Next step: save ₱1,000 for the deposit', false],
  ], 'Spot the foggy pitch line.', 'Promises without numbers are noise; every other line is checkable.');
  sw(l, 'Fog', 'Concrete', 'Swipe each line: fog or concrete?', [
    ['₱30 price, ₱15 cost', true],
    ['Millions of customers soon', false],
    ['₱1,000 saved this month', true],
    ['World-domination vibes', false],
    ['20 pre-orders already collected', true],
    ['It will probably work out', false],
  ], 'Reinforce concrete pitching.', 'Concrete means countable: prices, dates, deposits, and buyer counts.');
}

// ------------------------------------------------- new unit m3 (l11..l14) --
function newLesson(def, qs) {
  const l = { id: def.id, moduleId: def.moduleId, title: def.title, subtitle: def.subtitle, intro: { body: def.body, cards: def.cards }, objectives: def.objectives, questions: [] };
  for (const fn of qs) fn(l);
  course.lessons.push(l);
}

newLesson({
  id: 'ent-l11-tracking-business-money', moduleId: 'm3',
  title: 'Tracking Your Business Money',
  subtitle: 'Know your numbers day by day',
  body: 'Money slips through small businesses quietly. A stall can sell plenty every day and still have nothing left, because nobody wrote the numbers down. Tracking means recording every sale and every expense on the day it happens, in one notebook or one phone note. It also means keeping business money separate from your allowance, so groceries and load never hide your true profit. Ana records forty cups sold and ₱430 spent before closing; by Friday she knows exactly what each day earned. Ten minutes of writing buys you a business you can actually steer.',
  cards: [
    { text: 'Record every sale and expense the day it happens, in one notebook or one phone note.', icon: 'clipboard', visual: { kind: 'steps', steps: [{ label: 'Record the sale' }, { label: 'List the expenses' }, { label: 'Count the cash box' }, { label: 'Compare and note' }] } },
    { text: 'Keep business money separate from your allowance, or profit stays invisible.', icon: 'wallet' },
    { text: 'Daily records turn guessing into decisions: what sells, what leaks, what to restock.', icon: 'stats-chart' },
    { text: 'Ten minutes of writing each night is cheaper than a month of surprises.', icon: 'time' },
  ],
  objectives: ['Record daily sales and expenses in one place', 'Keep business money separate from personal money'],
}, [
  mc('Why write down sales and expenses every single day?', [
    'So you know whether the business truly earns',
    'To impress the neighbors',
    'Because records are decoration',
    'To avoid selling more',
  ], 0, 'Explain why daily records matter.', 'Without records you only feel how the business is doing; with them you can steer it.', 1),
  mp('Match each money word to its job.', [
    ['Sale', 'Money in from a customer'],
    ['Expense', 'Money out for the business'],
    ['Daily record', 'Written notes of money moves'],
    ['Cash box', 'Where the day\'s money is kept'],
  ], 'Connect daily money terms to actions.', 'Sales and expenses flow through your records; the cash box holds what physically arrived.'),
  mc('Which entry belongs in Ana\'s business record?', [
    '₱1,000 sales, ₱630 ingredient and fare expenses',
    'A feeling that the day went well',
    'Dreams of opening a second branch',
    'Rumors about a rival\'s new price',
  ], 0, 'Identify what belongs in a money record.', 'Records hold counted money events — sales and expenses — not feelings or rumors.', 2),
  tf('Mixing business money with your allowance makes profit hard to see.', true, 'Explain why separation matters.', 'When allowance dips into the till, sales and expenses blur and profit becomes a guess.'),
  mc('What is the simplest tool that works for daily records?', [
    'A notebook or phone notes updated every night',
    'Memory, reviewed once a year',
    'A calculator nobody writes on',
    'No records at all, just vibes',
  ], 0, 'Choose a practical recording tool.', 'The best tool is the one you will actually fill daily — a notebook or notes app beats memory.'),
  pf('🧾', 'Sales and expenses, written the same day', 'yellow', ['Daily record', 'Birthday card', 'Love letter', 'Random doodle'], 0, 'Recognize a daily money record.', 'A daily record lists money in and money out while the day is still fresh.'),
  wb('Write sales and expenses every ___ to see profit.', ['day', 'decade', 'dream', 'dance'], 0, 'Recall the recording habit.', 'Daily writing keeps numbers accurate; annual memory keeps nothing accurate.'),
  sc('By Friday, Ana cannot remember Wednesday\'s sales at all. Which habit fixes this for good?', [
    'Record sales and costs the same day, before closing',
    'Reconstruct the week from memory every month',
    'Ask neighbors to estimate her income',
    'Skip recording small amounts',
  ], 0, 'Fix a broken recording habit.', 'Same-day recording prevents the memory gap that makes weekly totals fiction.'),
  sb('Sort each item: record it in the business book, or personal money?', ['Business record', 'Personal money'], [
    ['₱25 cup sale', 0],
    ['Your own load allowance', 1],
    ['₱80 jeep fare for restock runs', 0],
    ['Tita\'s birthday gift to you', 1],
    ['₱15 ingredient purchase', 0],
  ], 'Separate business money events from personal ones.', 'Money the business receives or spends is recorded; your allowance and gifts are personal.'),
  os('Order the five-minute closing routine.', ['Count the cash box', 'List sales and expenses', 'Compare cash to the records', 'Note what sold out'], 'Sequence the end-of-day money check.', 'Count physical cash, match it to records, then capture one observation for tomorrow.'),
  cr('Helper', 'Ate, nakalimutan ko isulat yung ₱120 na benta kanina, okay lang?', 'Reply as the owner of the records.', [
    'Write it now — small gaps make the whole week\'s totals wrong',
    'It is fine, forget it forever',
    'Just add random numbers later',
  ], 0, 'Enforce complete records with the team.', 'Unrecorded sales look like missing cash; every gap corrupts the week\'s profit.'),
  sw('Blurs profit', 'Keeps profit clear', 'Swipe each habit: blur or clear?', [
    ['Separate business cash', true],
    ['Pay groceries from the till', false],
    ['Record sales nightly', true],
    ['Spend restock money on milk tea', false],
    ['Keep receipts in one envelope', true],
    ['Guess the week\'s earnings', false],
  ], 'Audit habits that protect or blur profit.', 'Separation and daily writing keep profit visible; till-raiding and guessing erase it.'),
  si('Ana reviews Tuesday. Tap the line that will corrupt her numbers.', [
    ['Counted the cash box at closing', false],
    ['Recorded 40 cups sold', false],
    ['Took ₱300 from the till for a movie and wrote nothing', true],
    ['Noted the ₱430 supply purchase', false],
  ], 'Spot the unrecorded withdrawal.', 'Till money taken without a note looks like lost sales — the records stop matching the box.'),
  ab('Ana budgets ₱500 to set up her record system: notebook, calculator, and a receipt envelope.', 500, [
    ['Ledger notebook and pen', 180, 220],
    ['Small calculator', 200, 240],
    ['Receipt envelope', 60, 100],
  ], [[180, 220], [200, 240], [60, 100]], 'Budget for a simple record system.', 'A ₱500 kit is enough: paper for records, a calculator for totals, an envelope for receipts.'),
  tf('Recording only the big sales is enough for a small business.', false, 'Reject selective recording.', 'Small sales and small costs add up; skipping them makes profit fictional.'),
  mp('Match each record tool to what it holds.', [
    ['Daily sales sheet', 'Every sale, listed per day'],
    ['Receipt', 'Proof a purchase happened'],
    ['Cash count', 'Money physically counted'],
    ['Personal wallet', 'Never mixed with the till'],
  ], 'Match record tools to their contents.', 'Sheets list, receipts prove, counts verify, and the personal wallet stays out of the business.'),
]);

newLesson({
  id: 'ent-l12-records-and-utang-lists', moduleId: 'm3',
  title: 'Simple Records and Utang Lists',
  subtitle: 'Track credit without losing sleep',
  body: 'Sari-sari stores and market stalls live on a little credit: buyers who pay Friday, or on sweldo day. Credit is fine — utang lists exist exactly for this — but only when every peso is written. The rule is simple: name, item, amount, and the promised date, all in one notebook. When a customer pays, mark the entry the same day, never later. Once a week, read the whole list and follow up kindly. Nena\'s list shows Marites still owes ₱30 and Jun paid in full; because she writes everything, her cash box and her utang page always agree at closing time.',
  cards: [
    { text: 'Credit sales are normal — but every utang must be written: name, item, amount, date.', icon: 'clipboard' },
    { text: 'Mark entries paid the same day; a stale list turns into arguments.', icon: 'checkmark-circle' },
    { text: 'Utang is not income yet — it is only cash when the customer pays.', icon: 'cash' },
    { text: 'Review the whole utang list once a week and follow up with a smile.', icon: 'calendar' },
  ],
  objectives: ['Record credit sales with name, amount, and date', 'Reconcile cash and utang at day\'s end'],
}, [
  mc('What is an utang list for?', [
    'Recording who still needs to pay you',
    'Decorating the stall wall',
    'Hiding sales that were never paid',
    'Ranking your favorite customers',
  ], 0, 'State the purpose of an utang list.', 'The list protects both sides: customers remember, and the business never loses track of credit.'),
  mp('Match each record to what it tracks.', [
    ['Utang list', 'Credit sales still unpaid'],
    ['Cash box', 'Money received today'],
    ['Paid entry', 'Crossed out same day'],
    ['Weekly review', 'Who still owes what'],
  ], 'Connect credit-tracking tools.', 'The list holds unpaid credit, the box holds real cash, and weekly reviews clear both.'),
  mc('A customer buys ₱60 on credit and pays ₱30 today. What do you record?', [
    'Utang list: ₱30 remaining; cash record: ₱30 received',
    'Erase the entry, they already paid',
    'Count the full ₱60 as today\'s sales',
    'Write nothing until full payment',
  ], 0, 'Record a partial credit payment.', 'Partial payments split across two records: the balance stays on the list, the cash enters the box.', 2),
  tf('A paid utang entry should be marked or crossed out the same day.', true, 'Enforce same-day marking.', 'Marking immediately prevents double-charging and keeps the list trustworthy.'),
  mc('Closing time: cash box has ₱850, records show ₱900 sales with ₱50 in new utang. What does this mean?', [
    'Balanced — the ₱50 was credit, not cash',
    '₱50 was stolen, panic now',
    'Add ₱50 imaginary cash to match',
    'The records are always wrong',
  ], 0, 'Reconcile cash against credit sales.', 'Cash plus new utang equals recorded sales; the missing ₱50 is credit, not loss.', 2),
  pf('📋', 'Who still owes, neatly written down', 'sky', ['Utang list', 'Wishlist', 'Playlist', 'Bucket list'], 0, 'Recognize an utang list.', 'The utang list is the credit ledger of a small Filipino business.'),
  wb('Mark paid utang entries ___ to keep the list true.', ['immediately', 'gently', 'slowly', 'never'], 0, 'Recall when to mark paid entries.', 'Immediate marking keeps the list honest; delays create double payments and disputes.'),
  sc('Nena\'s cousin has ₱100 of unpaid load credit for a month and asks for ₱500 more. What is the professional move?', [
    'Pause new credit until the old utang is settled',
    'Extend the ₱500 to be generous',
    'Erase the list to keep family peace',
    'Shout about it in front of customers',
  ], 0, 'Set a limit on accumulating credit.', 'Credit is a service with limits; pausing until old balances clear protects both cash and relationships.'),
  sb('Sort each sale: cash sale or utang (credit)?', ['Cash sale', 'Utang (credit)'], [
    ['₱25 paid in coins right now', 0],
    ['₱60 to be paid this Friday', 1],
    ['GCash transfer confirmed on the spot', 0],
    ['₱100 reserved for sweldo on the 15th', 1],
  ], 'Classify sales by payment timing.', 'Money received now is cash; money promised later is credit that must be listed.'),
  os('Order the steps for a credit sale.', ['Write name, item, and amount', 'Agree on the payment date', 'Hand over the goods', 'Mark paid when settled'], 'Sequence a proper utang transaction.', 'Write the terms first, deliver second, mark paid immediately when money arrives.'),
  cr('Customer', 'List mo muna ako, sa sweldo ko sa Friday babayaran ko promise.', 'Reply kindly while protecting your records.', [
    'Sure — I will write your name and ₱60, payable Friday',
    'Sure, no need to write anything',
    'No credit for anyone, ever',
  ], 0, 'Accept credit professionally.', 'Written terms keep trust; refusing all credit or skipping records both hurt the business.'),
  sw('List mistake', 'Healthy habit', 'Swipe each utang habit: mistake or habit?', [
    ['Marks paid entries the same day', true],
    ['Erases unpaid utang to feel better', false],
    ['Reviews the list every week', true],
    ['Grants unlimited credit to everyone', false],
    ['Keeps one notebook for all records', true],
    ['Trusts memory over writing', false],
  ], 'Audit credit-tracking habits.', 'Writing, marking, and reviewing keep credit safe; erasing and trusting memory lose money.'),
  si('Nena checks her utang page. Tap the entry handling that will cause trouble.', [
    ['Marites ₱60 — paid ₱30, ₱30 remaining', false],
    ['Jun ₱45 — paid in full, crossed out', false],
    ['Aling Beth ₱200 — entry erased because nakakahiya', true],
    ['New page total: ₱135 still unpaid', false],
  ], 'Spot the erased utang entry.', 'Erasing real credit out of embarrassment deletes money you are owed — the debt stays, the record does not.'),
  tf('Utang on your list counts as income you already received.', false, 'Clarify credit versus income.', 'Credit sales are only promises until paid; income arrives with the cash, not the promise.'),
  mp('Match each utang-list action to its effect.', [
    ['Write the entry', 'Starts a clear credit record'],
    ['Cross it out', 'Confirms payment received'],
    ['Weekly review', 'Finds who still owes'],
    ['Friendly follow-up', 'Collects without conflict'],
  ], 'Sequence utang management actions.', 'Write to remember, cross to confirm, review to find, follow up to collect.'),
  sc('A customer returns saying "Bayaran ko na yung ₱60 ko kahapon." What completes the transaction?', [
    'Receive ₱60, cross out the entry, show the cleared balance',
    'Take the money quietly without marking anything',
    'Ask them to pay again next week instead',
    'Add it to next month\'s utang',
  ], 0, 'Close out a credit payment properly.', 'Payment plus same-day marking plus showing the cleared list builds lasting trust.'),
]);

newLesson({
  id: 'ent-l13-profit-and-cash-numbers', moduleId: 'm3',
  title: 'Understanding Profit and Cash',
  subtitle: 'Read what your numbers really say',
  body: 'Revenue is everything customers handed you; profit is what remains after expenses. The cup that sells for ₱25 but costs ₱12 in ingredients leaves a ₱13 margin, and weekly profit is simply all sales minus all expenses. But profit and cash are not the same thing. If half your sales are utang, your records show profit while your cash box stays empty until payday. Jun\'s shop shows ₱2,000 profit, yet the box is light — most buyers pay Friday. Knowing this, he keeps a small buffer and watches collection days instead of panicking. Numbers do not just tell you if you earned; they tell you when the money actually arrives.',
  cards: [
    { text: 'Revenue is all money from sales; profit is revenue minus expenses.', icon: 'calculator' },
    { text: 'Margin is price minus cost per unit — it is what each sale feeds you.', icon: 'pie-chart' },
    { text: 'Profit on paper is not cash in the box when customers pay later.', icon: 'time' },
    { text: 'Watch collection days: utang heavy weeks need bigger cash buffers.', icon: 'trending-up' },
  ],
  objectives: ['Compute profit from revenue and expenses', 'Explain why profit and cash on hand differ'],
}, [
  mc('Sales were ₱5,000 and expenses were ₱3,800. What is the profit?', [
    '₱1,200',
    '₱5,000',
    '₱8,800',
    '₱3,800',
  ], 0, 'Compute profit from revenue and expenses.', 'Profit = revenue − expenses: 5,000 − 3,800 = ₱1,200.', 2),
  mp('Match each number to its meaning.', [
    ['Revenue', 'Total money from sales'],
    ['Expenses', 'Money spent to operate'],
    ['Profit', 'Revenue minus expenses'],
    ['Margin', 'Price minus cost per unit'],
  ], 'Connect the profit vocabulary.', 'Revenue and expenses combine into profit; margin zooms into one unit.'),
  mc('A cup costs ₱12 and sells for ₱25. What is the margin per cup?', [
    '₱13',
    '₱25',
    '₱12',
    '₱37',
  ], 0, 'Compute unit margin.', 'Margin = price − unit cost: 25 − 12 = ₱13 per cup.', 1),
  tf('Profit on paper can feel like no cash when most buyers pay later.', true, 'Distinguish profit from cash.', 'Utang-heavy sales book profit today but deliver cash on collection day.'),
  mc('Which move improves the ₱13 cup margin most safely?', [
    'Bulk-buying ingredients so the cup costs ₱10',
    'Doubling the price overnight',
    'Giving away free cups all week',
    'Ignoring supplier receipts',
  ], 0, 'Choose a safe margin improvement.', 'Cutting unit cost keeps customers whole and directly widens the margin.', 1),
  pf('💰', 'What stays after expenses are paid', 'lavender', ['Profit', 'Revenue', 'Expenses', 'Discount'], 0, 'Recognize profit in a picture.', 'Profit is the remainder — revenue with all costs already removed.'),
  wb('Profit equals revenue ___ expenses.', ['minus', 'plus', 'times', 'despite'], 0, 'Recall the profit formula.', 'Revenue minus expenses, every time — the plus sign belongs to wishful thinking.'),
  sc('Jun\'s records show ₱2,000 profit but the cash box is almost empty; most sales were utang. What should he do?', [
    'Track collection dates and keep a cash buffer until paydays arrive',
    'Declare the business broken',
    'Hide the records from himself',
    'Double all prices tomorrow',
  ], 0, 'Respond to profit-rich, cash-poor weeks.', 'Profit with delayed cash needs planning — collection dates and buffers, not panic.'),
  sb('Sort each move: raises profit or hurts profit?', ['Raises profit', 'Hurts profit'], [
    ['Bulk-buying ingredients at a discount', 0],
    ['Selling below cost to win fans', 1],
    ['Reducing wasted ingredients', 0],
    ['Buying supplies daily at retail', 1],
    ['Fixing the leaking cooler', 0],
  ], 'Classify profit levers and leaks.', 'Cheaper inputs and less waste lift profit; below-cost selling and retail habits bleed it.'),
  os('Order the weekly profit computation.', ['Add all sales', 'Add all expenses', 'Subtract expenses from sales', 'Compare with last week'], 'Sequence the profit check.', 'Sum sales, sum expenses, subtract, then compare — the trend matters as much as the total.'),
  cr('Father', 'Anak, malaki benta mo, bakit walang pera sa kahon?', 'Explain profit versus cash to your father.', [
    'Benta is not cash — most sales are utang; they turn to cash on Friday',
    'The money vanished mysteriously',
    'Business is a scam after all',
  ], 0, 'Explain the profit-cash gap simply.', 'Recorded sales can outrun collected cash; collection day closes the gap.'),
  sw('Profit trap', 'Healthy number', 'Swipe each habit: trap or healthy?', [
    ['Revenue minus expenses', true],
    ['Revenue alone as profit', false],
    ['Counts utang as collected', false],
    ['Uses real unit costs', true],
    ['Margin equals price minus cost', true],
    ['Profit is whatever is left in the box', false],
  ], 'Audit profit-computation habits.', 'Correct formulas and real costs give truth; shortcuts give comforting fiction.'),
  si('Ana checks her math. Tap the line that inflates her profit.', [
    ['Sales this week: ₱5,000', false],
    ['Expenses: ₱3,800', false],
    ['Profit: ₱1,200', false],
    ['Adds ₱500 of utang on top as bonus profit', true],
  ], 'Spot double-counted income.', 'Utang sales are already inside revenue; adding them again invents profit that does not exist.'),
  ab('Ana splits her ₱1,200 weekly profit: restock, family share, and savings for growth.', 1200, [
    ['Restock fund', 500, 600],
    ['Family share', 300, 400],
    ['Savings for growth', 300, 500],
  ], [[500, 600], [300, 400], [300, 500]], 'Allocate weekly profit across priorities.', 'Restock keeps sales running, family stays included, savings build the future.'),
  tf('High revenue always means high profit.', false, 'Break the revenue-profit confusion.', 'Expenses decide profit; huge revenue with huge costs can still end at zero.'),
  mp('Match each term to its role in the numbers.', [
    ['Fixed cost', 'Rent — the same every month'],
    ['Variable cost', 'Changes with each unit made'],
    ['Break-even', 'Sales needed to cover costs'],
    ['Margin per unit', 'What one sale feeds you'],
  ], 'Deepen the money vocabulary.', 'Fixed costs wait regardless of volume; variable costs ride each unit; break-even is where they balance.'),
]);

newLesson({
  id: 'ent-l14-cash-buffer-and-growth-money', moduleId: 'm3',
  title: 'Managing Cash and Growth Money',
  subtitle: 'Buffers first, then steady growth',
  body: 'Every business meets a slow week: rain keeps buyers home, a supplier raises prices, the stove dies on Saturday. A cash buffer — money you never touch for wants — turns those surprises from disasters into inconveniences. After the buffer, profit gets three jobs: restock to keep selling, a small family share, and a growth fund that buys equipment only when it is fully saved for. Borrowing can help, but only when the added profit clearly beats the interest. Rico saves ₱400 weekly toward a ₱7,000 second-hand freezer that would add ₱700 profit a week; his buffer stays untouched, and growth stays calm.',
  cards: [
    { text: 'A cash buffer covers slow weeks and surprises — fill it before dreaming big.', icon: 'shield-checkmark', visual: { kind: 'compare', beforeLabel: 'No buffer', afterLabel: 'With buffer', beforeNote: 'One slow week ends sales', afterNote: 'Slow week, still stocked' } },
    { text: 'Reinvesting means profit returns to the business as stock, tools, or skills.', icon: 'repeat' },
    { text: 'Borrow only when the added profit clearly beats the interest you must pay.', icon: 'scale' },
    { text: 'Save for equipment in steps; buy when the fund is complete, not on impulse.', icon: 'wallet' },
  ],
  objectives: ['Keep a cash buffer for slow weeks', 'Plan reinvestment and borrowing with numbers'],
}, [
  mc('Why does a small business keep a cash buffer?', [
    'To survive slow weeks and surprise costs',
    'To have money for impulsive shopping',
    'Buffers are required by law',
    'To avoid keeping any records',
  ], 0, 'State the purpose of a cash buffer.', 'Buffers absorb shocks — slow sales, broken equipment — without stopping the business.'),
  mp('Match each money move to its meaning.', [
    ['Cash buffer', 'Money kept for emergencies'],
    ['Reinvesting', 'Profit back into the business'],
    ['Borrowing', 'Money you must repay with interest'],
    ['Expansion', 'Adding capacity or products'],
  ], 'Connect cash-management vocabulary.', 'Buffers protect, reinvestment builds, borrowing leverages, expansion grows.'),
  mc('Ana earns ₱1,200 weekly profit. Which growth plan is safest?', [
    'Save ₱400 weekly until the second cooler is fully affordable',
    'Borrow ₱50,000 immediately for a branch',
    'Spend all profit on clothes this month',
    'Wait for a lottery win to fund growth',
  ], 0, 'Choose a safe growth-funding plan.', 'Saving from profit buys equipment without debt risk; the buffer stays intact.', 1),
  tf('Borrowing can be sensible when the added profit clearly beats the interest.', true, 'State when borrowing helps.', 'Loans are tools: if a freezer adds ₱700 weekly and interest costs ₱200, the loan pays for itself.'),
  mc('Rico receives a surprise ₱3,000. Which use helps the drinks stand most?', [
    'A second-hand cooler that adds ₱700 weekly profit',
    'A brand-new pair of sneakers',
    '₱3,000 of raffle tickets',
    'An expensive purely decorative sign',
  ], 0, 'Pick the highest-return use of windfall cash.', 'Equipment that adds weekly profit pays you back forever; sneakers do not restock themselves.'),
  pf('📈', 'Profit returning to grow the business', 'mint', ['Growth', 'Shrinkage', 'Stagnation', 'Confusion'], 0, 'Recognize reinvestment.', 'The upward line is profit finding its way back into stock, tools, and skills.'),
  wb('Keep cash for ___ when sales are slow.', ['emergencies', 'birthdays', 'vacations', 'medals'], 0, 'Recall what buffers are for.', 'Buffers exist for emergencies — slow weeks and breakdowns, not celebrations.'),
  sc('Rainy season arrives and sales drop 40%. Which business survives smoothly?', [
    'One with a ₱4,000 buffer and flexible restocking',
    'One that spent every peso on a new sign',
    'One that never wrote records down',
    'One that borrowed with no repayment plan',
  ], 0, 'Compare businesses facing a slow season.', 'Buffers and flexibility absorb demand dips; fully spent cash and blind debt do not.'),
  sb('Sort each use of ₱5,000: grows the business or drains it?', ['Grows the business', 'Drains the business'], [
    ['A second cooler for new products', 0],
    ['A ₱2,000 gadget impulse buy', 1],
    ['Bulk ingredients bought at a discount', 0],
    ['Daily milk tea taken from the till', 1],
    ['Repairing the leaking cooler', 0],
  ], 'Classify spending as investment or leakage.', 'Equipment, discounts, and repairs return value; impulse buys and till-treats do not.'),
  os('Order the calm growth plan.', ['Set aside weekly profit', 'Fill the cash buffer first', 'Price the next equipment', 'Buy when the fund is complete'], 'Sequence buffer-then-growth discipline.', 'Profit flows in, the buffer fills first, then equipment is bought fully funded.'),
  cr('Friend', 'Pautang mo ako ng ₱5,000, chika lang naman eh!', 'Protect the business cash politely.', [
    'Business cash stays in the stall — I can help you plan a small budget instead',
    'Sure, take the till money, it is fine',
    'Fine, and I will skip restocking too',
  ], 0, 'Set boundaries around business cash.', 'The till is not a wallet; lending it out breaks buffers and records at once.'),
  sw('Spending trap', 'Growth move', 'Swipe each line: trap or move?', [
    ['Saving ₱400 weekly for a freezer', true],
    ['All profit straight to new shoes', false],
    ['Comparing loan interest to added profit', true],
    ['Borrowing for a vacation', false],
    ['Filling the buffer before expanding', true],
    ['Zero plan for repaying borrowed cash', false],
  ], 'Reinforce buffer-then-growth habits.', 'Saving, comparing, and buffering grow the business; impulse spending and planless debt shrink it.'),
  si('Rico reviews his money plan. Tap the line that endangers the stall.', [
    ['Keeps a ₱1,500 buffer untouched', false],
    ['Saves ₱400 weekly toward a freezer', false],
    ['Plans to borrow ten times his monthly profit for a billboard', true],
    ['Checks the supplier discount for bulk buying', false],
  ], 'Spot the dangerous borrowing plan.', 'Debt ten times monthly profit, spent on decoration, can bury a young business.'),
  ab('Rico plans ₱6,000 this month: buffer top-up, freezer fund, and small repairs.', 6000, [
    ['Buffer top-up', 1500, 2000],
    ['Freezer fund', 3000, 3500],
    ['Repairs', 800, 1200],
  ], [[1500, 2000], [3000, 3500], [800, 1200]], 'Split growth money across three jobs.', 'Buffer first, freezer fund second, repairs third — every peso gets one clear job.'),
  tf('Reinvesting means profit goes back into the business to make more sales.', true, 'Define reinvestment.', 'Restock, tools, and skills bought with profit are what make next week bigger.'),
  mp('Match each term to its cash role.', [
    ['Buffer', 'Cash that buys calm'],
    ['Loan', 'Money to repay with interest'],
    ['Reinvested profit', 'Fuel for more sales'],
    ['Windfall', 'Surprise money to allocate'],
  ], 'Review the cash-management vocabulary.', 'Buffers calm, loans cost, reinvestment fuels, and windfalls deserve a plan.'),
]);

// ------------------------------------------------- new unit m4 (l15..l18) --
newLesson({
  id: 'ent-l15-reaching-more-customers', moduleId: 'm4',
  title: 'Reaching More Customers',
  subtitle: 'Simple marketing that fills slow hours',
  body: 'You do not need a billboard to grow — you need to be seen where your customers already are, with a message that names them. Word of mouth is free and powerful: happy buyers bring friends when the product is consistent. A promotion gives people a reason to try now, like "buy 5, get 1 free this week" or a student hour discount between 1 and 3 p.m. to fill slow hours. Post where your customers gather — campus groups, market chats, barangay pages — with a clear price, a clear time, and one photo. Then count who came because of it. Bea\'s ₱10-off student hour turns empty afternoons into her busiest lines.',
  cards: [
    { text: 'Word of mouth is your cheapest ad: consistent quality makes customers sell for you.', icon: 'people', visual: { kind: 'steps', steps: [{ label: 'Serve well daily' }, { label: 'Ask customers to share' }, { label: 'Count new arrivals' }] } },
    { text: 'A promo gives a reason to try now — a time limit makes it work.', icon: 'megaphone' },
    { text: 'Post where customers already gather, with price, time, and one clear photo.', icon: 'chatbubbles' },
    { text: 'Keeping a repeat customer costs less than winning a stranger.', icon: 'star' },
  ],
  objectives: ['Attract customers with a clear, targeted offer', 'Use promos to fill slow selling hours'],
}, [
  mc('What is the cheapest way to reach your first 50 customers?', [
    'Word of mouth plus posting where they already gather',
    'A television advertisement',
    'A billboard on EDSA',
    'Printing 50,000 flyers for the city',
  ], 0, 'Pick low-cost customer reach.', 'Direct posts and word of mouth cost almost nothing and reach exactly the right people.'),
  mp('Match each marketing term to what it does.', [
    ['Word of mouth', 'Happy customers tell others'],
    ['Promo', 'A limited reason to try now'],
    ['Referral', 'A friend brought by a buyer'],
    ['Repeat customer', 'Buys again and again'],
  ], 'Connect marketing terms to their effects.', 'Word of mouth spreads, promos trigger trials, referrals chain, and repeat customers compound.'),
  mc('Which promo makes sense for a new sandwich cart?', [
    'Buy 5, get 1 free — this week only',
    'Free sandwiches forever',
    'Prices double on weekends',
    'No promotion, just hope',
  ], 0, 'Design a sensible first promo.', 'Time-limited, cost-aware promos create trial without teaching customers to expect free food.'),
  tf('Posting the same clear offer where your customers already gather beats posting everywhere.', true, 'Value targeted posting.', 'A campus group post beats a city-wide spray — the right 200 eyes matter more than 20,000 wrong ones.'),
  mc('Which line actually pulls students toward the cart?', [
    'Hot pandesal ₱5 — ready at your 6:30 bus',
    'We are a dynamic food enterprise',
    'Synergy snacks for the modern lifestyle',
    'Buy or do not, whatever suits you',
  ], 0, 'Write customer-pulling messages.', 'Name the customer, the product, the price, and the moment — that is a message that works.'),
  pf('📣', 'A reason to try it right now', 'coral', ['Promotion', 'Punishment', 'Secret', 'Pollution'], 0, 'Recognize a promotion.', 'Promotions are temporary offers that give hesitant buyers a reason to try today.'),
  wb('Happy customers spread ___ about your business.', ['word', 'water', 'wool', 'worry'], 0, 'Recall the word-of-mouth engine.', 'Word of mouth turns satisfied buyers into your unpaid sales force.'),
  sc('Bea\'s milk tea stand is dead between 1 and 3 p.m. What is the smartest move?', [
    'A student hour: ₱10 off between 1 and 3 p.m.',
    'Close the stand at 2 p.m. every day',
    'Raise prices exactly at 2 p.m.',
    'Wait quietly for luck to change',
  ], 0, 'Use promos to fix a slow window.', 'Discounting the dead hours brings volume that was not coming anyway.'),
  sb('Sort each marketing move: pulls customers in or pushes them away?', ['Pulls customers', 'Pushes away'], [
    ['Clear price and time in the post', 0],
    ['No price and a blurry photo', 1],
    ['Replying to comments within the hour', 0],
    ['Ignoring messages for days', 1],
    ['Free taste on opening day', 0],
  ], 'Audit marketing behaviors.', 'Clarity, responsiveness, and samples attract; silence and blur repel.'),
  os('Order the promotion week plan.', ['Pick one slow time to fix', 'Design one clear offer', 'Post it where customers gather', 'Count buyers who used it'], 'Sequence a simple promotion.', 'Target a weak hour, make one offer, post it precisely, then measure the result.'),
  cr('Customer', 'Bakit palaging may discount? Baka malugi ka jan!', 'Explain your promo logic to a curious customer.', [
    'The promo fills slow hours at a price still above cost — everybody wins',
    'I just like losing money',
    'Discounts mean the product is bad',
  ], 0, 'Defend a cost-aware promo.', 'Promos on slow hours convert idle capacity into sales without ever dipping below cost.'),
  sw('Weak marketing', 'Working marketing', 'Swipe each line: weak or working?', [
    ['Names the customer and the price', true],
    ['Vague best-ever posts', false],
    ['Asks buyers to tag friends', true],
    ['Posts only at 3 a.m. to nobody', false],
    ['Tracks which promo brought buyers', true],
    ['Boosts every post blindly', false],
  ], 'Separate effective marketing from noise.', 'Specific, social, and measured marketing works; vague and blind boosting burns money.'),
  si('Jun reviews his promo plan. Tap the line that will confuse customers.', [
    ['Buy-2-take-1 flyer with price and time', false],
    ['Posted in the campus group at lunch', false],
    ['Promo text: "everything free sometime soon, maybe"', true],
    ['Counted 28 promo buyers on Friday', false],
  ], 'Spot the unclear promo.', 'Vague offers with no product, price, or time create curiosity but no customers.'),
  tf('Keeping a repeat customer costs more than winning a brand-new stranger.', false, 'Correct the retention myth.', 'Retention is cheaper: repeat buyers already trust you and skip the expensive first trial.'),
  mp('Match each retention tool to its effect.', [
    ['Referral', 'New buyer from an old buyer'],
    ['Promo', 'Time-limited trial trigger'],
    ['Word of mouth', 'Free advertising from fans'],
    ['Follow-up', 'A message after the sale'],
  ], 'Review the customer-growth toolkit.', 'Referrals and word of mouth multiply; promos trigger; follow-ups keep the door open.'),
  sc('A regular customer says "Sarap! May discount ba kapag madalas ako?" What keeps her coming?', [
    'A stamp card: buy 5, get 1 free',
    'A lifetime free-everything card',
    'Nothing, regulars need no reward',
    'A discount that dips below cost',
  ], 0, 'Reward repeat customers sustainably.', 'Stamp cards raise visit frequency at a cost you planned — loyalty with math.'),
]);

newLesson({
  id: 'ent-l16-problems-and-risks', moduleId: 'm4',
  title: 'Handling Problems and Risks',
  subtitle: 'Expect trouble, prepare simple backups',
  body: 'Small businesses do not fail because owners are careless; they fail because one surprise finds them unprepared. A supplier misses delivery on your best day. Rain floods the stall corner. A rival cart opens with lower prices. Risk thinking is simple: write down the three most likely problems, and for each one a backup — a second supplier, a tarpaulin and raised shelving, your own honest difference. Then test big ideas in small batches, so a failure costs ₱500 instead of ₱50,000. When trouble still lands, tell customers early and fix it visibly. Customers forgive problems; they remember how you handled them.',
  cards: [
    { text: 'Write your top three risks, and one simple backup for each.', icon: 'alert-circle', visual: { kind: 'board', groups: [{ label: 'Supplier fails', items: ['Second supplier ready', 'Two-day stock pad'] }, { label: 'Sales dip', items: ['Buffer cash kept', 'Promo ready to run'] }, { label: 'Rival arrives', items: ['Know your difference', 'Keep quality steady'] }] } },
    { text: 'Test new ideas in small batches so mistakes stay cheap.', icon: 'git-branch' },
    { text: 'When problems hit, tell customers early and fix it visibly.', icon: 'chatbubbles' },
    { text: 'Customers forgive problems; they remember how you handled them.', icon: 'thumbs-up' },
  ],
  objectives: ['Prepare simple backups for likely business problems', 'Respond to problems with honest, fast communication'],
}, [
  mc('Your supplier misses delivery on your best selling day. What prevents this pain next time?', [
    'A backup supplier list kept ready',
    'Blind hope and positive thinking',
    'Blaming customers for the weather',
    'Closing the business permanently',
  ], 0, 'Prepare a supply-chain backup.', 'A second supplier turns a crisis into a phone call.'),
  mp('Match each risk term to its meaning.', [
    ['Risk', 'Something that could go wrong'],
    ['Backup plan', 'A ready alternative if it does'],
    ['Slow sales', 'A demand problem to investigate'],
    ['Cash crunch', 'Not enough money to operate'],
  ], 'Connect risk-management vocabulary.', 'Risks are possibilities; backups are prepared answers; slow sales and crunches are common shapes of trouble.'),
  mc('Sales dropped 30% this week. What is the first move?', [
    'Ask customers and check what changed',
    'Panic and close for a month',
    'Blame the moon phases',
    'Double all prices immediately',
  ], 0, 'Investigate before reacting.', 'Dips have causes — weather, exams, a rival — and only asking finds them.'),
  tf('Writing down your top three risks with simple backups is a cheap insurance habit.', true, 'Value the written risk list.', 'Ten minutes of planning prevents the most common small-business killers.'),
  mc('Which is a smart small risk to take this week?', [
    'Testing ten units of a new flavor',
    'Betting the whole cart fund on one product',
    'Signing a five-year lease on day one',
    'Quitting school for a viral trend',
  ], 0, 'Choose right-sized risks.', 'Small tests cap the cost of being wrong while still teaching you something real.'),
  pf('🧯', 'A simple plan for when things break', 'yellow', ['Backup plan', 'Fire sale', 'Alarm clock', 'Lucky charm'], 0, 'Recognize a backup plan.', 'The extinguisher is the backup: prepared before the fire, worthless after it.'),
  wb('A ___ plan names what to do when things go wrong.', ['backup', 'birthday', 'ballet', 'bargain'], 0, 'Recall the backup-plan concept.', 'Backups are written before trouble; improvised plans are made during panic.'),
  sc('The stove breaks on Saturday morning — your biggest day. What do you do?', [
    'Use the backup burner and message regular customers about the delay',
    'Sell raw ingredients while crying',
    'Cancel the business forever',
    'Raise prices on products you cannot make',
  ], 0, 'Execute a backup plan calmly.', 'Prepared alternatives plus early customer messages turn disaster into an inconvenience.'),
  sb('Sort each item: a real risk to plan for, or a small worry?', ['Plan for it', 'Small worry'], [
    ['A sudden supplier price hike', 0],
    ['One customer did not smile today', 1],
    ['Rain flooding the stall corner', 0],
    ['Someone haggled once', 1],
    ['Power outage during peak hours', 0],
  ], 'Separate real risks from noise.', 'Plan for events that repeat and cost money; single awkward moments are noise.'),
  os('Order the steady-day problem routine.', ['Spot the problem early', 'Tell affected customers', 'Use the backup option', 'Note how to prevent it next time'], 'Sequence problem response.', 'Detect, communicate, activate the backup, then write the prevention note.'),
  cr('Customer', 'Wala bang stock? Dapat may ice pa kahapon pa eh!', 'Reply to a disappointed customer.', [
    'Sorry — delivery failed this morning; my backup supplier restocks me within the hour',
    'Not my problem, deal with it',
    'Hide behind the cooler silently',
  ], 0, 'Handle a stockout with honesty.', 'Explaining plus a concrete fix keeps the customer; silence sends them to your rival.'),
  sw('Panic move', 'Prepared move', 'Swipe each response: panic or prepared?', [
    ['Keeps a backup supplier list', true],
    ['Freezes when problems hit', false],
    ['Asks customers what changed', true],
    ['Blames customers for slow sales', false],
    ['Tests new ideas in small batches', true],
    ['Bets everything on one product', false],
  ], 'Reinforce prepared-owner habits.', 'Prepared owners keep lists, ask questions, and test small; panic freezes and bets big.'),
  si('Mang Danny reviews his risk list. Tap the line that is not actually a plan.', [
    ['Supplier A may fail — Supplier B ready', false],
    ['Rainy season dips sales — buffer saved', false],
    ['Plan: hope nothing bad ever happens', true],
    ['Stove backup burner arranged', false],
  ], 'Spot the fake plan.', 'Hope is not a plan; every other line names a specific prepared response.'),
  tf('Every risk needs a huge budget to manage.', false, 'Reject costly risk management.', 'Most small-business risks need lists, phone numbers, and habits — not big budgets.'),
  mp('Match each preparedness tool to what it protects.', [
    ['Backup supplier', 'Your daily stock'],
    ['Buffer cash', 'Your surprise expenses'],
    ['Small test batch', 'Your capital from big mistakes'],
    ['Prevention note', 'Your future self'],
  ], 'Match protections to their risks.', 'Suppliers cover stock, buffers cover shocks, small tests cap losses, notes stop repeats.'),
  sc('A rival cart opens nearby with lower prices. What is the wise response?', [
    'Check your costs, highlight your honest difference, keep quality steady',
    'Sell at any loss to destroy them',
    'Copy their menu exactly',
    'Leave the business this week',
  ], 0, 'Respond to competition strategically.', 'Price wars below cost burn both carts; differentiation and quality keep your buyers.'),
]);

newLesson({
  id: 'ent-l17-quality-repeatable-systems', moduleId: 'm4',
  title: 'Making Quality Repeatable',
  subtitle: 'Same taste, any day, any helper',
  body: 'Customers do not come back for your best day; they come back because they trust your everyday. Trust needs systems: the recipe written down with exact amounts, the same opening checklist at 4 a.m., and a taste test before anything is sold. When a helper joins, the written steps let them make it taste the same — you show once, do it together, check with the list, and correct kindly. Ana\'s helper once served a salty batch; instead of scolding, they re-tasted it, fixed the recipe card, and practiced that step. Consistency is not luck or talent. It is writing, checking, and gentle correcting, every single day.',
  cards: [
    { text: 'Write the exact steps and amounts down, so any helper makes it taste the same.', icon: 'document-text', visual: { kind: 'steps', steps: [{ label: 'Show the steps' }, { label: 'Do it together' }, { label: 'Check with the list' }, { label: 'Correct kindly' }] } },
    { text: 'Run the same opening checklist and taste test every batch.', icon: 'checkmark-circle' },
    { text: 'When a batch fails, re-check the recipe and retrain the step — no scolding.', icon: 'repeat' },
    { text: 'Predictable quality is why customers return without any promo.', icon: 'star' },
  ],
  objectives: ['Write routines that keep quality consistent', 'Train a helper with written steps and checks'],
}, [
  mc('Why write the recipe steps down exactly?', [
    'So anyone can make it taste the same',
    'So the paper looks official',
    'To change the taste every day',
    'Recipes are just decoration',
  ], 0, 'Explain written standards.', 'Written steps remove guesswork and make quality survive absences and new helpers.'),
  mp('Match each system tool to its job.', [
    ['Routine', 'The same steps every day'],
    ['Quality check', 'A test before serving'],
    ['Training', 'Teaching a helper the steps'],
    ['Consistency', 'Same result every visit'],
  ], 'Connect quality-system terms.', 'Routines standardize work; checks guard the output; training spreads the standard.'),
  mc('Your helper makes Tuesday\'s batch while you restock. What keeps the quality?', [
    'The written recipe and a taste check before selling',
    'Hope and good vibes',
    'Letting customers guess the cook',
    'Silently changing the recipe',
  ], 0, 'Keep quality during handoffs.', 'Standards plus checks transfer quality across people, not luck.'),
  tf('Consistent quality is why customers come back even without promos.', true, 'Link consistency to retention.', 'Customers pay for predictability; a promo cannot fix a product that changes daily.'),
  mc('What is the best final check before handing a cup to a customer?', [
    'Taste, temperature, and the correct label',
    'Shake it and hope for the best',
    'Ask the customer to test it first',
    'Skip checks when the line is long',
  ], 0, 'Apply a practical quality gate.', 'A three-second check — taste, temp, label — catches almost every serve mistake.'),
  pf('⭐', 'Same quality, every single time', 'sky', ['Consistency', 'Chaos', 'Guesswork', 'Laziness'], 0, 'Recognize consistency.', 'The star is the promise customers rely on: the same product on every visit.'),
  wb('Written steps make quality ___ for any helper.', ['repeatable', 'random', 'rainy', 'rapid'], 0, 'Recall why steps are written.', 'Repeatable means the result does not depend on who happens to be cooking.'),
  sc('A helper serves a too-salty batch to two customers. What is the system response?', [
    'Re-taste the batch, fix the recipe card, retrain that step kindly',
    'Fire everyone immediately',
    'Ignore it; customers will adapt',
    'Add more salt everywhere to match',
  ], 0, 'Fix systems, not just people.', 'Salty batches are process failures — correcting the card and the step prevents repeats.'),
  sb('Sort each habit: builds consistency or breaks it?', ['Builds consistency', 'Breaks consistency'], [
    ['Recipe cards on the wall', 0],
    ['Eyeballing amounts daily', 1],
    ['The same opening checklist', 0],
    ['Changing prices by mood', 1],
    ['Taste test on every batch', 0],
  ], 'Audit consistency habits.', 'Written standards and checks build; improvisation and mood-based changes break.'),
  os('Order the one-day helper training.', ['Show the steps once', 'Let them do it with you', 'Check with the quality list', 'Review and correct kindly'], 'Sequence helper training.', 'Demonstrate, co-work, verify against the list, then give kind corrections.'),
  cr('Helper', 'Ate, iba lasa nung ginawa ko kahapon, okay lang po ba?', 'Respond like a system-building owner.', [
    'Good catch — let us recheck the recipe card and retrain that step together',
    'Whatever, customers will survive',
    'You are fired, goodbye',
  ], 0, 'Respond to quality slips constructively.', 'Good helpers surface mistakes; fixing the system together keeps both quality and morale.'),
  sw('Quality slip', 'Quality system', 'Swipe each habit: slip or system?', [
    ['Same steps every batch', true],
    ['Whatever the mood says', false],
    ['Checklist before opening', true],
    ['Skipping checks when busy', false],
    ['Correcting kindly and re-teaching', true],
    ['Hiding mistakes from customers', false],
  ], 'Sort quality habits.', 'Systems are written and checked; slips are improvised and hidden.'),
  si('Ana audits her stall system. Tap the gap in her quality system.', [
    ['Recipe card posted on the wall', false],
    ['Taste check before serving', false],
    ['Helper guesses the sugar "by feeling"', true],
    ['Opening checklist at 4 a.m.', false],
  ], 'Find the unwritten step.', 'One guessed step breaks the chain — the batch is only as consistent as its least written step.'),
  tf('If customers cannot predict your quality, they stop relying on you.', true, 'State the cost of inconsistency.', 'Unpredictable products force customers to gamble elsewhere — usually with a rival.'),
  mp('Match each consistency tool to its moment.', [
    ['Recipe card', 'During every batch'],
    ['Checklist', 'Opening and closing'],
    ['Taste test', 'Before anything is sold'],
    ['Retrain', 'After a step slips'],
  ], 'Place each tool in the day.', 'Cards guide work, checklists bookend the day, taste tests guard the sale, retraining repairs slips.'),
  sc('You want your first day off in three weeks. What makes it safe?', [
    'A trained helper plus the written routine running without you',
    'Closing with no notice at all',
    'Selling the cart quickly',
    'Hoping customers wait a week',
  ], 0, 'Use systems to earn rest days.', 'A written routine and a trained helper are exactly what a day off is built from.'),
]);

newLesson({
  id: 'ent-l18-planning-your-next-step', moduleId: 'm4',
  title: 'Planning Your Next Step',
  subtitle: 'Goals with numbers, reviewed weekly',
  body: 'Growth is not a feeling; it is a series of dated, numbered targets you actually check. Every Sunday night, Ana writes her week: sales, profit, repeat buyers, and one thing to fix. Her goals always carry a number and a date — "save ₱5,000 for the second cooler by March 31" — so every week either moves toward it or shows what blocked it. When profit rises but repeat buyers fall, she knows new customers came once and did not return, and she fixes quality before scaling anything. Small business growth is boring in the best way: track, compare, fix one thing, set next week\'s target, repeat.',
  cards: [
    { text: 'A real goal has a number and a date — "₱5,000 saved by March 31".', icon: 'flag', visual: { kind: 'steps', steps: [{ label: 'Write the numbers' }, { label: 'Compare to last week' }, { label: 'Fix one thing' }, { label: 'Set the target' }] } },
    { text: 'Track weekly profit and repeat buyers — the two numbers that fund growth.', icon: 'stats-chart' },
    { text: 'Review every Sunday: one win, one fix, one target.', icon: 'calendar' },
    { text: 'Fix quality before scaling — growth on top of broken quality collapses.', icon: 'trending-up' },
  ],
  objectives: ['Set dated, numbered business goals', 'Run a weekly review that steers the business'],
}, [
  mc('Which number best shows whether the business is succeeding weekly?', [
    'Weekly profit and repeat buyers',
    'Follower count alone',
    'Compliments alone',
    'Hours worked alone',
  ], 0, 'Choose success metrics that matter.', 'Profit pays the bills and repeat buyers prove quality — everything else is decoration.'),
  mp('Match each planning term to its meaning.', [
    ['Goal', 'A target with a date'],
    ['Metric', 'A number you track'],
    ['Milestone', 'A checkpoint on the way'],
    ['Review', 'A weekly look at the numbers'],
  ], 'Connect the planning vocabulary.', 'Goals aim, metrics measure, milestones mark progress, reviews steer.'),
  mc('Which goal is written correctly?', [
    'Save ₱5,000 for the second cart by March 31',
    'Be huge someday',
    'Try to maybe grow a bit',
    'Vibes-based planning all the way',
  ], 0, 'Write a checkable goal.', 'Number plus date makes a goal checkable — you always know if you are on track.'),
  tf('Reviewing your numbers weekly helps you catch problems while they are small.', true, 'Value weekly reviews.', 'Small problems found Sunday cost a fix; the same problems found next quarter cost a business.'),
  mc('Profit is up 20% but quality complaints rose too. What is the best next step?', [
    'Fix quality first, then scale',
    'Open three branches tomorrow',
    'Ignore the complaints',
    'Raise prices and disappear',
  ], 0, 'Sequence growth decisions.', 'Scaling multiplies whatever exists — fix the leak before pouring more water through it.'),
  pf('📈', 'Numbers guiding your next step', 'mint', ['Growth plan', 'Random walk', 'Daydream', 'Lottery plan'], 0, 'Recognize planned growth.', 'The rising line is not luck — it is weekly targets reviewed and hit.'),
  wb('Set goals with a number and a ___.', ['deadline', 'daydream', 'dance', 'doubt'], 0, 'Recall goal-setting rules.', 'A date turns a wish into a deadline; without it, progress is optional forever.'),
  sc('Quarter review: profit is up, repeat buyers are down. What does this tell Ana?', [
    'New buyers came once but are not returning — fix retention first',
    'Everything is perfect, scale now',
    'Stop recording numbers',
    'Fire all the customers',
  ], 0, 'Read metric combinations correctly.', 'Mixed signals tell stories: rising profit with falling repeats means quality slipped.'),
  sb('Sort each item: track it weekly, or ignore it?', ['Track weekly', 'Ignore'], [
    ['Weekly profit', 0],
    ['Repeat buyers', 0],
    ['Cost per unit', 0],
    ['Yesterday\'s weather', 1],
    ['A neighbor\'s opinion of your logo', 1],
  ], 'Choose metrics worth tracking.', 'Track money and loyalty numbers; opinions and weather are not decisions.'),
  os('Order the Sunday night review.', ['Write sales and profit', 'Compare with last week', 'Note one win and one fix', 'Set next week\'s target'], 'Sequence the weekly review.', 'Record, compare, learn one lesson, commit to one target — fifteen minutes that steer everything.'),
  cr('Tita investor', 'Anong plano mo next year? Sana may malaking branch na agad!', 'Answer ambition with a grounded plan.', [
    'First steady profit and repeat buyers; the branch comes when the numbers support it',
    'Sure, three branches by summer',
    'I have no plan at all',
  ], 0, 'Sequence expansion behind evidence.', 'Branches follow proven weekly numbers, not enthusiasm alone.'),
  sw('Wishful thinking', 'Planned step', 'Swipe each line: wish or plan?', [
    ['₱5,000 saved by March 31', true],
    ['Someday, somehow, big', false],
    ['Weekly review every Sunday', true],
    ['Growth by pure luck', false],
    ['Second cooler when the fund is full', true],
    ['Borrowing big on a feeling', false],
  ], 'Sort plans from wishes.', 'Plans have numbers, dates, and sequences; wishes have adjectives.'),
  si('Ana reads her plan page. Tap the line that is not a real plan.', [
    ['Goal: ₱5,000 freezer fund by March 31', false],
    ['Tracks profit and repeat buyers weekly', false],
    ['Plan: expand by guessing loudly', true],
    ['Reviews every Sunday night', false],
  ], 'Spot the plan-shaped wish.', 'Guessing loudly is not a method; every other line is dated, numbered, and repeated.'),
  tf('A goal without a date is just a wish.', true, 'Reinforce dated goals.', 'Without a deadline, nothing forces the first step or the honest review.'),
  mp('Match each metric to the question it answers.', [
    ['Weekly profit', 'Can the business fund itself?'],
    ['Repeat buyers', 'Does quality keep fans?'],
    ['Buffer level', 'Can we survive surprises?'],
    ['Milestone date', 'Are we on schedule?'],
  ], 'Match metrics to decisions.', 'Each number drives one decision — funding, quality, survival, and pace.'),
  xm('Mini challenge: write your next-step plan — a goal with a number, the metric you will track, a date, and your first action.', 'Goal: \nNumber to track: \nDate: \nFirst action: \n', [
    ['Goal is filled in', '^Goal:\\s*\\S+'],
    ['Number to track includes a figure', '^Number to track:.*\\d'],
    ['Date is filled in', '^Date:\\s*\\S+'],
    ['First action is filled in', '^First action:\\s*\\S+'],
  ], 'Goal: A second cooler for the drinks stand.\nNumber to track: weekly profit, currently ₱1,200.\nDate: March 31.\nFirst action: save ₱400 of profit every Sunday into the freezer fund.', 'Write a dated, numbered growth goal.', 'Real plans state the goal, the metric, the deadline, and the very first action.'),
]);

// ---------------------------------------------------------------- finalize --
course.modules.push(
  {
    id: 'm3',
    title: 'Money, Records, and Cash Flow',
    description: 'Run the money side with discipline: track daily sales and expenses, keep honest records and utang lists, understand profit versus cash, and build the buffer habits that keep a small business alive in slow weeks.',
    accent: 'blue',
    lessons: ['ent-l11-tracking-business-money', 'ent-l12-records-and-utang-lists', 'ent-l13-profit-and-cash-numbers', 'ent-l14-cash-buffer-and-growth-money'],
    objectives: ['Record daily sales, expenses and credit correctly', 'Compute profit and understand where the cash goes', 'Build buffers and reinvest profit to grow steadily'],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: 't-entrepreneurship', count: 10 }] },
  },
  {
    id: 'm4',
    title: 'Growing the Business',
    description: 'Grow beyond the first sale: reach more customers with simple marketing, prepare backups for common risks, make quality repeatable with written routines, and plan your next step with dated, numbered targets.',
    accent: 'lavender',
    lessons: ['ent-l15-reaching-more-customers', 'ent-l16-problems-and-risks', 'ent-l17-quality-repeatable-systems', 'ent-l18-planning-your-next-step'],
    objectives: ['Attract and keep customers with simple marketing', 'Prepare backup plans for common business risks', 'Turn routines and weekly reviews into steady growth'],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: 't-entrepreneurship', count: 10 }] },
  },
);

writeFileSync(FILE, JSON.stringify(course, null, 2) + '\n', 'utf8');

// ------------------------------------------------------------- summary log --
console.log('PATCHED', courseId);
course.modules.forEach((m) => console.log(m.id, m.title, '->', m.lessons.length, 'lessons'));
course.lessons.forEach((l) => {
  const types = {};
  l.questions.forEach((q) => { types[q.type] = (types[q.type] || 0) + 1; });
  console.log(l.id, l.questions.length + 'q', JSON.stringify(types));
});
console.log('total questions:', course.lessons.reduce((s, l) => s + l.questions.length, 0));
