#!/usr/bin/env node
/**
 * marketing-fundamentals expansion patch:
 *  - appends 8 interactive questions (i3..i10) to each of the 9 existing lessons (7 -> 15)
 *  - adds modules m3 (Promotion and Channels) and m4 (Growing with Data) with 4 new lessons each (15 questions)
 *  - leaves existing questions, order, courseExam untouched.
 * Run: node task-content/marketing-fundamentals.patch.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = '/home/z/Kodumi/data/courses/marketing-fundamentals.json';
const course = JSON.parse(readFileSync(FILE, 'utf8'));
const COURSE = 'marketing-fundamentals';
const TOPIC = 't-marketing';

/* ------------------------------------------------------------------ */
/* Builders                                                            */
/* ------------------------------------------------------------------ */
const META = ['lo', 'd', 'p', 'e', 'xp', 'a', 'c', 'l', 'r', 'b', 'i', 't', 'correct', 'o', 'cats'];
const clean = (o) => {
  const out = { ...o };
  for (const k of META) delete out[k];
  return out;
};
const q = (lid, mid, local, type, o) => {
  const base = { id: `${lid}-${local}`, courseId: COURSE, moduleId: mid, lessonId: lid, topicId: TOPIC,
    learningObjective: o.lo, type, difficulty: o.d ?? 1, prompt: o.p, explanation: o.e, xp: o.xp ?? 10 };
  return { ...base, ...clean(o) };
};
// multiple_choice (first-5 slots of new lessons: exact answer-id convention)
const mc = (lid, mid, local, o) => {
  const answers = o.a.map((text, k) => ({ id: `${lid}-${local}-a${k}`, text }));
  return q(lid, mid, local, 'multiple_choice', { ...o, answers, correctAnswerId: `${lid}-${local}-a${o.c}` });
};
const tf = (lid, mid, local, o) => q(lid, mid, local, 'true_false', { ...o, correctAnswer: o.t });
const wb = (lid, mid, local, o) => {
  const bank = o.bank.map((text, k) => ({ id: `${lid}-${local}-w${k}`, text }));
  const correct = bank.find((b) => b.text === o.correct);
  if (!correct) throw new Error(`word_bank correct word not in bank: ${lid}-${local}`);
  return q(lid, mid, local, 'word_bank', { ...o, bank, correctWordIds: [correct.id] });
};
const pf = (lid, mid, local, o) => {
  const answers = o.a.map((text, k) => ({ id: `${lid}-${local}-a${k}`, text }));
  return q(lid, mid, local, 'picture_flashcard', { ...o, answers, correctAnswerId: `${lid}-${local}-a${o.c}` });
};
const sc = (lid, mid, local, o) => {
  const answers = o.a.map((text, k) => ({ id: `${lid}-${local}-a${k}`, text }));
  const consequences = Object.fromEntries(answers.map((a, k) =>
    [a.id, k === o.c ? `Right on — ${o.e}` : `Choosing "${a.text}" sends you the wrong way. ${o.e}`]));
  return q(lid, mid, local, 'scenario_choice', { ...o, answers, correctAnswerId: answers[o.c].id, consequences });
};
const mp = (lid, mid, local, o) => {
  const left = o.l.map((text, k) => ({ id: `${lid}-${local}-l${k}`, text }));
  const right = o.r.map((text, k) => ({ id: `${lid}-${local}-r${k}`, text }));
  const correctPairs = left.map((l, k) => ({ leftId: l.id, rightId: right[k].id }));
  const displayRight = [...right].reverse(); // de-aligned display order
  return q(lid, mid, local, 'match_pairs', { ...o, left, right: displayRight, correctPairs });
};
const sbk = (lid, mid, local, o) => {
  const buckets = o.b.map(([label], k) => ({ id: `${lid}-${local}-b${k}`, label }));
  const items = o.i.map(([text, bIdx], k) => ({ id: `${lid}-${local}-it${k}`, text, bucketId: buckets[bIdx].id }));
  return q(lid, mid, local, 'sort_buckets', { ...o, buckets, items });
};
const swp = (lid, mid, local, o) => {
  const { left, right, ...rest } = o;
  const cards = rest.cards.map(([text, correct], k) => ({ id: `${lid}-${local}-c${k}`, text, correct }));
  return q(lid, mid, local, 'swipe_cards', { ...rest, cards, leftLabel: left, rightLabel: right });
};
const cr = (lid, mid, local, o) => {
  const options = o.o.map((text, k) => ({ id: `${lid}-${local}-o${k}`, text }));
  const consequences = Object.fromEntries(options.map((op, k) =>
    [op.id, k === o.c ? `Right on — ${o.e}` : `Choosing "${op.text}" sends the wrong signal. ${o.e}`]));
  return q(lid, mid, local, 'chat_reply', { ...o, options, correctAnswerId: options[o.c].id, consequences });
};
const spt = (lid, mid, local, o) => {
  const chunks = o.chunks.map(([text, isIssue], k) => ({ id: `${lid}-${local}-k${k}`, text, isIssue }));
  return q(lid, mid, local, 'spot_the_issue', { ...o, chunks });
};
const ost = (lid, mid, local, o) => {
  const steps = o.steps.map((text, k) => ({ id: `${lid}-${local}-s${k}`, text }));
  const correctOrder = steps.map((s) => s.id);
  // display order: fixed permutation so the correct order is not shown sorted
  const perm = steps.length === 5 ? [2, 0, 4, 1, 3] : [1, 3, 0, 2];
  const display = perm.map((i) => steps[i]);
  return q(lid, mid, local, 'order_steps', { ...o, steps: display, correctOrder });
};
const ab = (lid, mid, local, o) => {
  const categories = o.cats.map(([label, min, max], k) => ({ id: `${lid}-${local}-cat${k}`, label, min, max }));
  const target = Object.fromEntries(o.cats.map(([, , , tLo, tHi], k) => [`${lid}-${local}-cat${k}`, [tLo, tHi]]));
  return q(lid, mid, local, 'allocate_budget', { ...o, currencyLabel: '₱', categories, target });
};
const vc = (lid, mid, local, o) => {
  const options = o.o.map(([label, spec], k) => ({ id: `${lid}-${local}-o${k}`, label, spec }));
  return q(lid, mid, local, 'visual_compare', { ...o, options, correctAnswerId: `${lid}-${local}-o${o.c}` });
};
const xm = (lid, mid, local, o) => q(lid, mid, local, 'mini_challenge', o);

/* ------------------------------------------------------------------ */
/* 1) Append 8 questions (i3..i10) to each existing lesson             */
/* ------------------------------------------------------------------ */
const APPEND = {};

APPEND['mkt-l01-marketing-vs-selling'] = (l, m) => [
  tf(l, m, 'i3', { lo: 'Place marketing and selling on a timeline.', d: 1, p: 'Marketing starts before the product exists, while selling starts once you have something to sell.', t: true, e: 'Marketing begins with listening and shaping the offer; selling begins when the finished product is ready to push.' }),
  wb(l, m, 'i4', { lo: 'Recognize listening as marketing work.', d: 2, p: 'Fill the blank.', sentence: 'Asking diners which dish to add next is ___ before selling.', bank: ['marketing', 'cooking', 'discounting', 'wrapping'], correct: 'marketing', e: 'Asking first, then adjusting the menu, is marketing: listening comes before the sale.' }),
  sc(l, m, 'i5', { lo: 'Choose the marketing-smart response to slow days.', d: 2, xp: 12,
    p: 'Rainy days empty his corner. What is the smarter move?',
    scenario: 'Mang Ben sells fishball sticks outside a school. On rainy days students stay inside and his sales drop. His cousin tells him to just shout louder about fishballs.',
    a: ['Shout louder so even fewer passersby hear him', 'Offer umbrella rentals and warm soup cups on rainy days', 'Post the same fishball photo ten times a day', 'Close every rainy day and hope summer returns'], c: 1,
    e: 'Marketing fits the offer to the situation: students still need food and dry shelter, so rainy-day items answer their real need.' }),
  swp(l, m, 'i6', { lo: 'Sort everyday moves as selling push or marketing fit.', d: 2, xp: 12,
    p: 'Swipe each move to the side that describes it.', left: 'Selling push', right: 'Marketing fit',
    cards: [['Shout discounts at everybody passing by', false], ['Notice office workers need quick lunches', true], ['Post the same ad five times a day', false], ['Ask dormers which snacks they crave', true], ['Sell pre-packed meals by the right gate', true], ['Rename the shop and wait for luck', false]],
    e: 'Marketing listens first and fits offer, price and place to a specific group; pushing the same message harder is just selling louder.' }),
  cr(l, m, 'i7', { lo: 'Coach a friend away from spamming.', d: 2, xp: 12,
    p: 'Reply to your friend.',
    messages: [{ from: 'Bea', text: 'My ukay live sales are dead 😭 Should I spam "BUY NOW!!!" every 5 minutes tonight?' }],
    o: ['Yes! More posts equal more buyers, guaranteed', 'Spam gets muted. Ask viewers which styles they want, then show those first', "Copy another seller's captions word for word"], c: 1,
    e: 'Repeating a push harder never fixes a mismatch; asking buyers what they want is marketing and makes selling easier.' }),
  spt(l, m, 'i8', { lo: 'Spot the pushy step in a store plan.', d: 3, xp: 15,
    p: 'Tap the line that is pure pushing instead of marketing.',
    chunks: [['Week 1: ask ten neighbors what they wish the store stocked', false], ['Week 2: post the same "SALE!" poster in every group chat, ten times a day', true], ['Week 3: stock what people asked for and share one helpful tip', false], ['Week 4: measure which products moved and repeat what worked', false]],
    e: 'The spam week pushes the same ad at everyone; the other weeks listen, fit the offer and measure — that is marketing.' }),
  pf(l, m, 'i9', { lo: 'Name the marketing picture term.', d: 1, p: 'Which term matches the picture?',
    emoji: '📱', caption: 'Post value, not just noise', scene: 'sky',
    a: ['social post', 'phone bill', 'school ID', 'tax form'], c: 0,
    e: 'A social post is content you publish for your audience — helpful or fun first, sale second.' }),
  mp(l, m, 'i10', { lo: 'Match a situation to the marketing-smart response.', d: 2, xp: 12,
    p: 'Match each situation to the response that fits it best. Tap a card on the left, then its match on the right.',
    l: ['A neighbor complains there is no cold water at noon', 'Your posts get ignored by everyone', 'Rivals shout discounts louder than you'],
    r: ['Know your buyers better and fit the offer to them', 'Stock chilled bottled water and ice', 'Share one tip your audience actually saves'],
    e: 'Marketing responds to needs with a fitted offer; louder noise rarely fixes anything.' }),
];

APPEND['mkt-l02-target-audience'] = (l, m) => [
  wb(l, m, 'i3', { lo: 'Explain why "everyone" reaches no one.', d: 1, p: 'Fill the blank.', sentence: "Talking to 'everyone' online really means talking to ___.", bank: ['no one', 'all buyers', 'the algorithm', 'your supplier'], correct: 'no one', e: 'A message for everybody fits nobody; specificity is what makes a message land.' }),
  pf(l, m, 'i4', { lo: 'Name the audience picture term.', d: 1, p: 'Which term matches the picture?',
    emoji: '🎯', caption: 'Who exactly will buy?', scene: 'mint',
    a: ['target market', 'random crowd', 'your cousins', 'all scrollers'], c: 0,
    e: 'The target market is the specific group most likely to buy from you — the bullseye, not the whole wall.' }),
  sc(l, m, 'i5', { lo: 'Pick the more specific audience over the bigger one.', d: 2, xp: 12,
    p: 'Which group should Ana focus on first?',
    scenario: 'Ana sells homemade baked goodies. Group A has 120,000 random members. Group B has 3,000 members of a Quezon City sweets-lovers community. She has time to work one group properly.',
    a: ['Group A: 120,000 members is 40 times bigger', 'Group B: 3,000 sweet lovers who already want what she sells', 'Both groups with identical copy-paste posts', 'Neither; wait for walk-in customers to appear'], c: 1,
    e: 'A smaller group that actually wants sweets buys more than a huge random crowd; audience quality beats audience size.' }),
  sbk(l, m, 'i6', { lo: 'Judge which audience definitions are specific enough.', d: 2, p: 'Sort each audience description. Tap an item, then its bucket.',
    b: [['Specific audience'], ['Too broad to aim at']],
    i: [['Dorm students two blocks from campus', 0], ['Everyone in the Philippines', 1], ['Cat owners who order pet food online', 0], ['All people who eat food', 1], ['Office workers needing a fast lunch', 0], ['Anyone who owns a phone', 1]],
    e: 'A useful audience names who they are and where to find them; "everyone with a phone" aims at nothing.' }),
  tf(l, m, 'i7', { lo: 'Reject vague audience definitions.', d: 1, p: "'Anyone who likes food' is a useful target audience for a carinderia.", t: false, e: 'Everyone likes food, so it guides no message, no channel and no price; useful audiences are specific.' }),
  cr(l, m, 'i8', { lo: 'Stay honest to your defined audience in a DM.', d: 2, xp: 12,
    p: 'Reply to the buyer.',
    messages: [{ from: 'Grace', text: 'Hi! Do you deliver to Batangas? I really want your cookies for my nephew there.' }],
    o: ['Yes po! We ship everywhere!!! (you have never shipped to Batangas)', 'We focus on QC dormers for fresh delivery po — I can recommend a Batangas baker friend', 'No.'], c: 1,
    e: 'Your audience defines what you can promise; pretending to serve everyone breaks deliveries and trust.' }),
  mp(l, m, 'i9', { lo: 'Match an audience to the question that defines it.', d: 2, p: 'Match each audience to the question that helps define it. Tap a card on the left, then its match on the right.',
    l: ['You want dorm students', 'You want young moms', 'You want office workers'],
    r: ['How long is their lunch break?', 'Which online groups do they join?', 'Where do they eat at 9pm?'],
    e: 'Each audience needs different details — routines, hangouts, budgets — before you can speak to them.' }),
  swp(l, m, 'i10', { lo: 'Keep audience-building habits, drop bad ones.', d: 2, xp: 12,
    p: 'Swipe each habit to the side that fits.', left: 'Skip', right: 'Keep',
    cards: [['Note age, location and budget', true], ['Believe bigger is always better', false], ['Ask where they spend time online', true], ['Target anyone who might possibly buy', false], ['Let the audience shape your price', true], ["Copy a rival's audience blindly", false]],
    e: 'Audience work is specific and honest; vague or copied definitions lead every later decision astray.' }),
];

APPEND['mkt-l03-customer-needs'] = (l, m) => [
  wb(l, m, 'i3', { lo: 'Name the need behind a common purchase.', d: 2, p: 'Fill the blank.', sentence: 'People buy a rice cooker mostly for the ___: easy, hands-off meals.', bank: ['convenience', 'color', 'box', 'logo'], correct: 'convenience', e: 'The box says 1.8 liters; the buyer hears "rice ready while I get dressed" — convenience is the outcome.' }),
  pf(l, m, 'i4', { lo: 'Name the tool that uncovers needs.', d: 1, p: 'Which term matches the picture?',
    emoji: '📊', caption: 'Ask before you build the offer', scene: 'lavender',
    a: ['customer survey', 'birthday party', 'store inventory', 'delivery truck'], c: 0,
    e: 'A survey (or plain conversation) uncovers the outcome customers actually want before you promote.' }),
  sc(l, m, 'i5', { lo: 'Answer the need behind the question, not the feature.', d: 2, xp: 12,
    p: 'Which question should Carlo answer in his next post?',
    scenario: 'Carlo sells backpacks. One student commented "Ang ganda ng design!" but did not buy. Another asked, "Kasya ba ang 15-inch laptop at hindi masakit ang balikat pagbitbit ko?"',
    a: ['Post more design photos with no words', 'Answer it: fits a 15-inch laptop, padded straps, lighter on the shoulder', 'Only post the price and nothing else', 'Hide comments that ask questions'], c: 1,
    e: 'The second student revealed the real need — carry comfortably; answering it turns interest into purchase.' }),
  sbk(l, m, 'i6', { lo: 'Separate features from customer outcomes.', d: 2, p: 'Sort each line. Tap an item, then its bucket.',
    b: [['Product feature'], ['Outcome the customer wants']],
    i: [['5000 mAh battery', 0], ['Phone lasts the whole school day', 1], ['Waterproof fabric', 0], ['Books stay dry in the rain', 1], ['Padded straps', 0], ['No aching shoulders after class', 1]],
    e: 'Features describe the product; outcomes describe the buyer\'s life after using it — people pay for outcomes.' }),
  tf(l, m, 'i7', { lo: 'Judge spec-first versus outcome-first wording.', d: 2, p: "'It has a 1.2-liter capacity' convinces buyers more than 'soup stays hot until lunch'.", t: false, e: 'Capacity is a feature; staying full until lunch is the outcome the buyer actually wants.' }),
  mp(l, m, 'i8', { lo: 'Match a need to the offer that answers it.', d: 2, p: 'Match each need to the offer that answers it. Tap a card on the left, then its match on the right.',
    l: ['Saves time on busy mornings', 'Feels safe ordering online', 'Looks good on a budget'],
    r: ['Stylish ukay finds under ₱200', 'Pre-packed breakfast packs', 'Clear photos, prices and easy returns'],
    e: 'Every strong offer maps to a felt need: time, safety or looking good without overspending.' }),
  spt(l, m, 'i9', { lo: 'Spot need-free selling in a post.', d: 3, xp: 15,
    p: 'Tap the chunk that pushes without speaking to any need.',
    chunks: [['OceanTumbler: 900ml, double-wall steel, 4 colors', false], ['Keeps water ice-cold through a whole shift', false], ['Perfect for tricycle drivers under the noon sun', false], ['BUY NOW!!! LIMITED!!! HURRY!!! WHY ARE YOU STILL READING!!!', true]],
    e: 'The first three lines move from spec to outcome to a real person; the last line is pressure with no need in sight.' }),
  vc(l, m, 'i10', { lo: 'Compare a need-led post against a spec wall.', d: 2, xp: 15,
    p: 'Which tumbler post speaks to a customer need?',
    o: [['Post A', { layout: 'poster', title: 'Cold water all shift', body: '900ml steel · ₱499 · made for jeepney drivers', bg: '#fff6e6', fg: '#2b1d24', accent: '#2f6f73', contrast: 'high' }],
         ['Post B', { layout: 'poster', title: 'SPEC SHEET 900ML WALL', body: 'Capacity dimensions warranty colorways coating numbers', bg: '#d6a26b', fg: '#f7e08b', accent: '#d9534f', contrast: 'low' }]], c: 0,
    e: 'Post A leads with the outcome and shows who it is for; Post B lists specs nobody asked for in colors nobody can read.' }),
];

APPEND['mkt-l04-brand-identity-positioning'] = (l, m) => [
  pf(l, m, 'i3', { lo: 'Name the brand picture term.', d: 1, p: 'Which term matches the picture?',
    emoji: '🖌️', caption: 'Same look everywhere', scene: 'yellow',
    a: ['brand kit', 'school kit', 'first-aid kit', 'tool box'], c: 0,
    e: 'A brand kit is your fixed set of colors, logo and style so every post looks unmistakably yours.' }),
  tf(l, m, 'i4', { lo: 'Judge consistency as brand strength.', d: 1, p: 'Changing your shop colors, logo and voice every month strengthens your brand.', t: false, e: 'Recognition is built by repetition; monthly makeovers restart recognition from zero.' }),
  sc(l, m, 'i5', { lo: 'Protect a clear position when new money appears.', d: 3, xp: 15,
    p: 'What should Liza weigh before deciding?',
    scenario: "Liza's carinderia is positioned as the fastest affordable lunch near City Hall. A customer suggests adding a slow, premium 30-minute dining experience.",
    a: ['Add it quietly — any extra money is always good', "Check whether it fits 'fast affordable lunch' or confuses her regulars", 'Copy the fine-dining place across the street immediately', 'Never change anything ever, positions are forever'], c: 1,
    e: 'A position is a promise; adding the opposite experience without thinking can blur why people chose her in the first place.' }),
  mp(l, m, 'i6', { lo: 'Match brand elements to their job.', d: 2, p: 'Match each brand element to what it does. Tap a card on the left, then its match on the right.',
    l: ['Same profile photo everywhere', 'Friendly, plain-spoken captions', "'The 24-hour print shop near campus'"],
    r: ["Owns a clear spot in students' minds", 'People recognize you at a glance', 'That is your tone of voice'],
    e: 'Identity is look and sound; positioning is the spot you occupy compared with alternatives.' }),
  sbk(l, m, 'i7', { lo: 'Separate positioning statements from vague slogans.', d: 2, p: 'Sort each line. Tap an item, then its bucket.',
    b: [['Positioning statement'], ['Vague slogan']],
    i: [['Cheapest fresh halo-halo in Malabon', 0], ['We are simply the best', 1], ['Fast repairs for student laptops', 0], ['Quality you can trust', 1], ['The load station that never closes', 0], ['Try us today', 1]],
    e: 'Positioning names who you serve and how you differ; vague slogans could belong to anyone.' }),
  swp(l, m, 'i8', { lo: 'Distinguish brand-building from brand-blurring moves.', d: 2, xp: 12,
    p: 'Swipe each move to the side that fits.', left: 'Blur the brand', right: 'Build the brand',
    cards: [['Same colors on receipts, posts and packaging', true], ['New logo whenever you feel bored', false], ['One clear promise: 30-minute delivery, always', true], ['Post anything in any random style', false], ['Voice stays friendly in every reply', true], ['Copy whichever rival is trending', false]],
    e: 'Brands grow from consistent look, promise and voice — not from chasing whatever is trending.' }),
  spt(l, m, 'i9', { lo: 'Spot inconsistency in a brand makeover plan.', d: 3, xp: 15,
    p: 'Tap the line that breaks brand consistency.',
    chunks: [['New logo: same brown and cream as always', false], ['Caption tone: switches from polite to street slang depending on mood', true], ['Profile photo updated once, then reused everywhere', false], ['Menu board, packaging and page all match', false]],
    e: 'Voice is part of identity; a tone that changes with mood leaves customers unsure who is talking.' }),
  wb(l, m, 'i10', { lo: 'Define positioning in one sentence.', d: 2, p: 'Fill the blank.', sentence: "Positioning is the spot you ___ in the customer's mind.", bank: ['occupy', 'delete', 'borrow', 'hide'], correct: 'occupy', e: 'Positioning is the specific spot you occupy versus alternatives — the affordable one, the fastest one.' }),
];

APPEND['mkt-l05-customer-journey'] = (l, m) => [
  wb(l, m, 'i3', { lo: 'Name the post-purchase touch buyers need.', d: 2, p: 'Fill the blank.', sentence: 'A buyer who just ordered still needs a friendly ___.', bank: ['follow-up', 'lecture', 'billboard', 'rent bill'], correct: 'follow-up', e: 'The journey does not end at checkout; a friendly follow-up turns one order into a habit.' }),
  pf(l, m, 'i4', { lo: 'Name the post-purchase picture term.', d: 1, p: 'Which term matches the picture?',
    emoji: '⭐', caption: 'Ask after a happy delivery', scene: 'coral',
    a: ['customer review', 'job interview', 'court hearing', 'eye exam'], c: 0,
    e: 'A review collected right after a happy delivery captures the feeling while it is fresh.' }),
  sc(l, m, 'i5', { lo: 'Match the push to the journey stage.', d: 2, xp: 12,
    p: 'What push does this stage need?',
    scenario: 'A student saw your milk tea post, visited your menu page twice this week, but has not ordered yet.',
    a: ['Another identical awareness post, word for word', 'A small first-order incentive with clear how-to-order steps', 'A loyalty reward for a purchase that never happened', 'Nothing; wait silently until she decides'], c: 1,
    e: 'She is considering, not discovering: lower the step to order and the hesitation shrinks.' }),
  sbk(l, m, 'i6', { lo: 'Separate first-time needs from repeat-buyer needs.', d: 2, p: 'Sort each need. Tap an item, then its bucket.',
    b: [['First-time buyer needs'], ['Repeat buyer needs']],
    i: [['Simple how-to-order guide', 0], ["Recognition: 'Salamat sa pagbalik!'", 1], ['Easy payment and delivery info', 0], ['Early access to new flavors', 1], ['Thank-you note with the receipt', 0], ['Loyalty perk after five orders', 1]],
    e: 'First-timers need reassurance and clarity; regulars value recognition and small privileges.' }),
  tf(l, m, 'i7', { lo: 'Reject the idea that the journey ends at payment.', d: 1, p: 'The customer journey ends the moment the customer pays.', t: false, e: 'Delivery, follow-up, reviews and reorders are all journey stages that create the next purchase.' }),
  mp(l, m, 'i8', { lo: 'Match journey stages to fitting actions.', d: 2, p: 'Match each journey stage to the action that fits it. Tap a card on the left, then its match on the right.',
    l: ['Awareness: never heard of you', 'Consideration: comparing options', 'Repeat: bought three times'],
    r: ['Loyalty perk and early access', 'One helpful, shareable post', 'Clear prices and honest reviews'],
    e: 'Each stage asks for a different push: introduce, reassure, then reward.' }),
  cr(l, m, 'i9', { lo: 'Turn a happy post-purchase message into the next order.', d: 2, xp: 12,
    p: 'Reply to the buyer.',
    messages: [{ from: 'Josh', text: 'Salamat! Mainit pa rin po pagdating 😍 Next order ulit for sure' }],
    o: ['(seen, no reply)', 'Salamat po! Save this voucher for your next cup 🧋', 'Please leave 5 stars only, no comments needed'], c: 1,
    e: 'A warm thank-you plus an easy next step rides the good feeling straight into a repeat order.' }),
  swp(l, m, 'i10', { lo: 'Match pushes to the right journey stage.', d: 2, xp: 12,
    p: 'Swipe each push to the side that fits.', left: 'Wrong stage', right: 'Right stage',
    cards: [['Helpful tip post for new scrollers', true], ['Loyalty card pitched to someone who never bought', false], ['How-to-order guide for hesitant first-timers', true], ['Upsell a third cup to a first-time viewer', false], ['Thank-you note after delivery', true], ["'New customers only' discount sent to your most loyal buyer", false]],
    e: 'Every stage has its own push; using the wrong one wastes the moment and confuses the buyer.' }),
];

APPEND['mkt-l06-marketing-mix-4ps'] = (l, m) => [
  pf(l, m, 'i3', { lo: 'Name the 4Ps picture term.', d: 1, p: 'Which term matches the picture?',
    emoji: '🏷️', caption: 'One of the 4Ps', scene: 'coral',
    a: ['price tag', 'bus fare', 'weather report', 'name plate'], c: 0,
    e: 'Price is one of the 4Ps — what it costs and why that feels fair.' }),
  tf(l, m, 'i4', { lo: 'Check the 4Ps as one set.', d: 1, p: 'The 4Ps are checked one at a time, never together.', t: false, e: 'The mix only works as a set: a great product at the wrong place still fails.' }),
  sc(l, m, 'i5', { lo: 'Diagnose which P is broken.', d: 2, xp: 12,
    p: 'Which P should Aling Nena fix first?',
    scenario: "Aling Nena's halo-halo tastes great and the price feels fair, but her stall sits on a quiet side street while students crowd the main gate two blocks away.",
    a: ['Product: change the recipe again', 'Place: move a cart to where students actually pass', 'Promotion: post more ads but stay on the quiet street', 'Price: cut everything to half'], c: 1,
    e: 'Product and price pass; the customers simply cannot reach her — Place is the broken P.' }),
  mp(l, m, 'i6', { lo: 'Match each P to its decision.', d: 1, p: 'Match each P to the decision it covers. Tap a card on the left, then its match on the right.',
    l: ['Product', 'Price', 'Place', 'Promotion'],
    r: ['How they hear about it', 'What you sell, quality, packaging', 'Where customers can get it', 'What it costs and why it is fair'],
    e: 'Product, price, place and promotion each own one decision — checked together, they form the mix.' }),
  sbk(l, m, 'i7', { lo: 'Sort decisions into the right P.', d: 2, p: 'Sort each decision. Tap an item, then its bucket.',
    b: [['Price decision'], ['Place decision']],
    i: [['Bundle two empanadas for ₱50', 0], ['Sell at the campus gate cart', 1], ['Weekday senior discount', 0], ['Open a stall by the jeepney stop', 1], ['Family size at a lower per-cup cost', 0], ['Pickup point at the palengke booth', 1]],
    e: 'Price decisions change what customers pay; place decisions change where they can get it.' }),
  spt(l, m, 'i8', { lo: 'Spot the P that sabotages the mix.', d: 3, xp: 15,
    p: 'Tap the line that breaks the marketing mix.',
    chunks: [['Product: iced coffee in reusable cups', false], ['Price: ₱45 — students say it feels fair', false], ['Place: pickup only at a plant an hour away', true], ['Promotion: one clear post on the campus page', false]],
    e: 'A fair price and a clear post cannot rescue an unreachable pickup point; the Ps must fit together.' }),
  swp(l, m, 'i9', { lo: 'Judge whether the four Ps fit together.', d: 2, xp: 12,
    p: 'Swipe each mix to the side that fits.', left: 'Mismatch', right: 'Good mix',
    cards: [['Budget school snacks promoted with luxury gold posters', false], ['Cheap lunch packs sold right at the factory gate', true], ['Dorm-only delivery promoted inside dorm group chats', true], ['Fancy gift boxes sold with no ribbon and no gift wrap', false], ['Cold drinks stocked beside the basketball court', true], ['₱1,200 socks promoted mainly to jeepney drivers', false]],
    e: 'A good mix aligns product, price, place and promotion around one audience; a mismatch confuses everyone.' }),
  wb(l, m, 'i10', { lo: 'Recall the 4Ps as one set.', d: 1, p: 'Fill the blank.', sentence: 'Product, price, place and promotion are checked as one ___.', bank: ['mix', 'movie', 'monsoon', 'mystery'], correct: 'mix', e: 'Together they are the marketing mix — four decisions that must fit each other.' }),
];

APPEND['mkt-l07-content-social-media'] = (l, m) => [
  wb(l, m, 'i3', { lo: 'Recall the value test for posts.', d: 2, p: 'Fill the blank.', sentence: 'A post people would save even without buying passes the ___ test.', bank: ['value', 'volume', 'velvet', 'vendor'], correct: 'value', e: 'Content marketing posts things the audience values — useful, fun or true — so they follow you willingly.' }),
  pf(l, m, 'i4', { lo: 'Name the content picture term.', d: 1, p: 'Which term matches the picture?',
    emoji: '📱', caption: 'Value first, sale later', scene: 'sky',
    a: ['social post', 'phone bill', 'SIM card', 'textbook page'], c: 0,
    e: 'A social post is your content on a platform — the daily handshake between you and your audience.' }),
  sc(l, m, 'i5', { lo: 'Turn repeated questions into content.', d: 2, xp: 12,
    p: 'What is the best content move for Kuya Jun?',
    scenario: 'Kuya Jun sells plants online. Every week, followers ask the same question: how often should I water a pothos? He is tired of repeating himself.',
    a: ["Reply 'Search the page!' to every comment", 'Pin a short 3-step watering guide post that answers it once', 'Post ten sale announcements instead', 'Delete the question wherever it appears'], c: 1,
    e: 'Repetitive questions are content gold: answer once, pin it, and every future asker becomes a fan.' }),
  cr(l, m, 'i6', { lo: 'Reply to price complaints with value.', d: 2, xp: 12,
    p: 'Reply to the comment.',
    messages: [{ from: 'Commenter', text: 'Ang mahal naman po ng ₱120 🙁' }],
    o: ["Edi don't buy 🙄", 'Hi! Good for sharing — two rice plus gulay. Try our ₱65 solo bowl po 🍲', '(delete the comment)'], c: 1,
    e: 'Replies are content too: one respectful answer can convert the complainer and everyone reading along.' }),
  sbk(l, m, 'i7', { lo: 'Separate value content from noise.', d: 2, p: 'Sort each post idea. Tap an item, then its bucket.',
    b: [['Content people value'], ['Noise']],
    i: [['One-minute guide: tapa in 3 steps', 0], ['BUY NOW posted eight times a day', 1], ["A tindera's story of her first 100 orders", 0], ['Ten hashtags over a blurry photo', 1], ["Answer to 'pwede bang half rice?'", 0], ["Repost of someone else's ad", 1]],
    e: 'Value posts teach, prove or answer; noise begs for attention without giving anything back.' }),
  tf(l, m, 'i8', { lo: 'Treat replies as part of content.', d: 1, p: 'Replies to comments are part of your content, not a chore outside it.', t: true, e: 'Every reply is public content that shows future buyers how you treat people.' }),
  swp(l, m, 'i9', { lo: 'Predict what earns saves versus scrolls.', d: 2, xp: 12,
    p: 'Swipe each post to the side that fits.', left: 'Scroll past', right: 'Save it',
    cards: [['Five styling tips for white ukay finds', true], ['SALE SALE SALE with twelve hashtags', false], ['Behind-the-scenes: packing 50 orders', true], ['A stolen, blurry repost of an ad', false], ['An honest answer to a common question', true], ['A wall of emojis with zero information', false]],
    e: 'People save posts that help or delight them; they scroll past begging and noise.' }),
  vc(l, m, 'i10', { lo: 'Compare a value post against a cluttered one.', d: 2, xp: 15,
    p: 'Which post earns saves and follows?',
    o: [['Post A', { layout: 'poster', title: 'Keep kalabasa fresh', body: 'One tip, real photos, easy to save and share.', bg: '#fff6e6', fg: '#2b1d24', accent: '#3f6b3a', contrast: 'high' }],
         ['Post B', { layout: 'poster', title: 'FOLLOW LIKE SHARE BUY NOW!!!', body: 'Twelve hashtags, zero tips, a blurry wall of text.', bg: '#d6a26b', fg: '#f7e08b', accent: '#d9534f', contrast: 'low' }]], c: 0,
    e: 'One clear, useful message in readable colors earns saves; clutter asks for everything and gives nothing.' }),
];

APPEND['mkt-l08-simple-campaign'] = (l, m) => [
  wb(l, m, 'i3', { lo: 'Recall the campaign structure.', d: 2, p: 'Fill the blank.', sentence: 'A campaign needs one goal, one audience, one message and one ___.', bank: ['deadline', 'daydream', 'detour', 'discount'], correct: 'deadline', e: 'One goal, one audience, one message and a deadline keep small campaigns honest and measurable.' }),
  pf(l, m, 'i4', { lo: 'Name the campaign picture term.', d: 1, p: 'Which term matches the picture?',
    emoji: '📣', caption: 'One clear push', scene: 'yellow',
    a: ['promotion', 'procrastination', 'protest rally', 'printer ink'], c: 0,
    e: 'Promotion is the push itself: one message, aimed at one audience, with an end date.' }),
  sc(l, m, 'i5', { lo: 'Keep the campaign aimed at its audience.', d: 2, xp: 12,
    p: "What should Ana do with the friend's offer?",
    scenario: "Ana's campus fair campaign targets dormers with the message 'buy 1 get 1 before 9am'. A friend offers a budget boost for a generic nationwide audience.",
    a: ['Accept it — more reach is always better', 'Decline the generic boost; keep the budget on dorm channels', "Change the goal to 'go viral this weekend'", 'Drop the deadline and run it forever'], c: 1,
    e: 'Reach that is not your audience is noise; the campaign works because every part points at dormers with a deadline.' }),
  ost(l, m, 'i6', { lo: 'Sequence a campaign week correctly.', d: 2, xp: 15,
    p: 'Arrange the campaign steps in the correct order.',
    steps: ['Set the goal: 40 pre-packed meal orders by Sunday', 'Name the audience: office workers two blocks away', 'Pick one message: ₱59 rice meal before 11am', 'Prepare photos and captions before launch day', 'After the deadline, compare orders against the goal'],
    e: 'A campaign runs goal → audience → message → prepared materials → measured result.' }),
  cr(l, m, 'i7', { lo: 'Answer campaign questions with clarity.', d: 2, xp: 12,
    p: 'Reply to the buyer.',
    messages: [{ from: 'Mika', text: 'Until when po ang buy 1 get 1? And paano umorder?' }],
    o: ['Secret po, just keep watching our page', 'Until Sunday po! DM ORDER + your room number before 9am to get it 🥤', "Wala pong deadline, forever promo po 'yan"], c: 1,
    e: 'Campaign replies restate the two things buyers need: the deadline and the exact next step.' }),
  spt(l, m, 'i8', { lo: 'Spot broken campaign structure.', d: 3, xp: 15,
    p: 'Tap the TWO lines that break campaign discipline.',
    chunks: [['Audience: dorm students near the campus', false], ['Goal: more sales, hopefully, someday', true], ["Message: 'Best quality affordable price trusted service order now'", true], ['Deadline: this weekend only', false]],
    e: 'A goal must be a number with a date, and one message must carry one idea — five slogans in one line is silence.' }),
  swp(l, m, 'i9', { lo: 'Distinguish campaign discipline from drift.', d: 2, xp: 12,
    p: 'Swipe each move to the side that fits.', left: 'Campaign drift', right: 'Campaign discipline',
    cards: [['One goal: 30 orders by Sunday', true], ['Goal: get famous somehow, somehow', false], ['Message: buy 1 get 1 before 9am', true], ['Also push shirts, load and pet food in the same post', false], ['Channels: dorm group chat plus one gate flyer', true], ['Post randomly whenever you feel bored', false]],
    e: 'Discipline means every element points at the same audience and the same number; drift spends money on noise.' }),
  ab(l, m, 'i10', { lo: 'Spread a small campaign budget across channels.', d: 3, xp: 15,
    p: 'Split the ₱600 weekend campaign budget across the three channels.',
    total: 600, tolerance: 30,
    cats: [['Gate free tastes', 200, 350, 240, 320], ['Dorm group-chat boost', 100, 200, 140, 180], ['Printed flyers at the gate', 60, 120, 80, 100]],
    e: 'Most goes to tastes students can try on the spot, the rest reaches dormers where they already gather.' }),
];

APPEND['mkt-l09-measuring-results'] = (l, m) => [
  wb(l, m, 'i3', { lo: 'Prefer comparison over single numbers.', d: 2, p: 'Fill the blank.', sentence: 'Compare this week with last week instead of ___ one big number.', bank: ['staring', 'printing', 'wrapping', 'renting'], correct: 'staring', e: 'Numbers mean something only next to a baseline; last week is the easiest honest baseline you have.' }),
  pf(l, m, 'i4', { lo: 'Name the tracking picture term.', d: 1, p: 'Which term matches the picture?',
    emoji: '📊', caption: 'One row per post, every week', scene: 'lavender',
    a: ['results tracker', 'horoscope', 'phone wallpaper', 'packing list'], c: 0,
    e: 'A simple tracker — reach, saves, orders per post — turns scattered notifications into decisions.' }),
  sc(l, m, 'i5', { lo: 'Boost the post that converts, not the loudest.', d: 2, xp: 12,
    p: 'Where should the boost budget go?',
    scenario: 'Post A reached 3,000 people and sold 2 orders. Post B reached 400 people and sold 12 orders. You can boost only one.',
    a: ['Boost Post A — the biggest reach always wins', 'Boost Post B — orders per viewer is far higher', 'Split the budget evenly and ignore orders', 'Stop marketing entirely this week'], c: 1,
    e: 'Post B turns viewers into buyers at many times the rate of A; reach without orders is just applause.' }),
  tf(l, m, 'i6', { lo: 'Rank orders above reach.', d: 1, p: 'Reach is the most important number for a small online shop.', t: false, e: 'Reach only counts eyes; orders and repeat buyers pay the bills.' }),
  mp(l, m, 'i7', { lo: 'Match metrics to what they reveal.', d: 2, p: 'Match each metric to what it tells you. Tap a card on the left, then its match on the right.',
    l: ['Reach', 'Engagement', 'Orders after the post'],
    r: ['Who reacted, commented or saved', 'Whether it actually sold', 'How many people saw it'],
    e: 'Three layers: seen, cared, bought — each metric answers a different question.' }),
  sbk(l, m, 'i8', { lo: 'Separate vanity numbers from real signals.', d: 2, p: 'Sort each number. Tap an item, then its bucket.',
    b: [['Vanity number'], ['Real signal']],
    i: [['10,000 views, 0 orders', 0], ['300 views, 15 orders', 1], ['500 likes from strangers abroad', 0], ['40 saves from dormers who asked the price', 1], ['Follower spike from one meme, sales flat', 0], ['Repeat buyers doubled after follow-ups', 1]],
    e: 'Vanity numbers applaud; real signals connect attention to buyers and revenue.' }),
  cr(l, m, 'i9', { lo: 'Explain reach-versus-orders to a family member.', d: 2, xp: 12,
    p: 'Reply to Tita Marites.',
    messages: [{ from: 'Tita Marites', text: 'Anak, 2,000 views pero 1 order lang? Sira ba page ko?' }],
    o: ['Yes, the page is broken; buy a new phone', "Views are just eyes, iLa. Let's test a price-and-how-to-order post this week and compare orders", 'Views do not matter at all; ignore everything'], c: 1,
    e: 'Reach is attention, not sales; testing a clearer buying path and comparing weeks explains the gap honestly.' }),
  swp(l, m, 'i10', { lo: 'Swipe numbers to vanity or signal.', d: 2, xp: 12,
    p: 'Swipe each item to the side that fits.', left: 'Vanity', right: 'Signal',
    cards: [['Reach with zero orders', false], ['Orders per 100 viewers improving', true], ['Like count inflated by giveaway bait', false], ["Comments asking 'how to order?'", true], ['Boost budget moved to the post that converts', true], ['Tracking only follower count weekly', false]],
    e: 'Signals tie attention to buying behavior; vanity numbers exist to feel good.' }),
];

/* ------------------------------------------------------------------ */
/* 2) New lessons                                                      */
/* ------------------------------------------------------------------ */
const NEW_LESSONS = [];
const N = (lesson) => { NEW_LESSONS.push(lesson); return lesson; };

/* --- mkt-l10 Promotion and Channels (m3) --- */
N(((l = 'mkt-l10-promotion-channels', m = 'm3') => ({
  id: l, moduleId: m,
  title: 'Promotion and Channels',
  subtitle: 'Be seen where your buyers already are.',
  intro: {
    body: 'Promotion is how the right people hear about your offer. But shouting everywhere wastes money; the smart move is choosing channels your specific audience already uses. A campus milk tea brand belongs in the campus Facebook group, not on a highway billboard. Promotion also moves in two directions: push puts your message in front of people, like boosted posts, flyers and DMs; pull makes people find you, like helpful videos, searchable posts and word of mouth. Channels come in three kinds: owned media you control, paid media you rent, and earned media other people share because it is good. Pick one channel that fits, say one clear thing, then measure which channel actually produces orders before spending again.',
    cards: [
      { text: 'Push promotion brings your message to people; pull promotion makes them find you.', icon: 'megaphone',
        visual: { kind: 'compare', beforeLabel: 'Push: boosted post, flyers', afterLabel: 'Pull: content they search' } },
      { text: 'Owned media you control; paid you rent; earned you earn.', icon: 'layers' },
      { text: 'A campus milk tea ad belongs in the campus group, not on EDSA.', icon: 'map' },
      { text: 'Pick one fitting channel, then count the orders it brings.', icon: 'stats-chart' },
    ],
  },
  objectives: ['Distinguish push from pull promotion', 'Match channels to a specific audience', 'Sort owned, paid and earned media'],
  questions: [
    mc(l, m, 'q1', { lo: 'Define promotion within the mix.', d: 1, p: 'What does promotion decide in the marketing mix?',
      a: ['How customers hear about the offer and why act now', 'Where the product is manufactured', 'Which employees get salaries this month', 'How many competitors exist in the barangay'], c: 0,
      e: 'Promotion is the P that spreads the word: the message, the channel and the reason to act now.', xp: 10 }),
    mc(l, m, 'q2', { lo: 'Distinguish push from pull promotion.', d: 2, p: 'A how-to video that makes customers search for your shop is which kind of promotion?',
      a: ['Push — you interrupted their scrolling', 'Pull — people find you because the content is worth finding', 'Neither; videos cannot promote anything', 'Both, because every video is an advertisement'], c: 1,
      e: 'Push interrupts with your message; pull attracts buyers who go looking for it.', xp: 10 }),
    pf(l, m, 'q3', { lo: 'Name the promotion picture term.', d: 1, p: 'Which term matches the picture?',
      emoji: '📣', caption: 'The P that spreads the word', scene: 'mint',
      a: ['promotion', 'probation', 'protection', 'protein'], c: 0,
      e: 'Promotion is how your offer reaches ears and feeds — the megaphone of the 4Ps.' }),
    mp(l, m, 'q4', { lo: 'Match channels to their best use.', d: 2, p: 'Match each channel to the job it does best. Tap a card on the left, then its match on the right.',
      l: ['Barangay Facebook group', 'TikTok short videos', 'Shopee or Lazada shop', 'Gate-to-gate flyers'],
      r: ['Showing products in action', 'Local promos for the neighbors', 'Reaching students walking home', 'Buyers ready to checkout online'],
      e: 'Each channel has a strength: community, demonstration, checkout, or foot traffic.' }),
    mc(l, m, 'q5', { lo: 'Define owned media.', d: 2, p: 'Which of these is owned media?',
      a: ['A boosted post you paid for', 'A viral meme a celebrity reposted', 'Your own Facebook page and Viber group', 'A billboard rented along EDSA'], c: 2,
      e: 'Owned media are channels you control — your page, your group chat, your customer list.', xp: 10 }),
    wb(l, m, 'i1', { lo: 'Define owned media in one sentence.', d: 2, p: 'Fill the blank.', sentence: 'Pages, groups and chats you control are ___ media.', bank: ['owned', 'rented', 'stolen', 'borrowed'], correct: 'owned', e: 'Owned media are the channels you control outright — no algorithm can take your own group chat away.' }),
    sc(l, m, 'i2', { lo: 'Choose the channel that fits the audience and budget.', d: 2, xp: 12,
      p: 'Where should the ₱300 go?',
      scenario: 'You are launching a new milk tea flavor near a campus with ₱300. One classmate says boost a post to everyone in the city; another says spend it all in the campus org group plus five free tastes for the officers.',
      a: ['Boost to everyone in the city — biggest number wins', 'Campus org group post plus free tastes for the officers', 'Save the money; promotion never works anyway'], c: 1,
      e: '₱300 spread across a whole city buys noise; the org group reaches exactly the dormers who can walk to you.' }),
    sbk(l, m, 'i3', { lo: 'Sort promotion moves into push and pull.', d: 2, p: 'Sort each move. Tap an item, then its bucket.',
      b: [['Push: you go to them'], ['Pull: they find you']],
      i: [['Boosted post aimed at dormers', 0], ['How-to video people search for', 1], ['Flyer handed out at the gate', 0], ["Friend's recommendation after tasting", 1], ['Sponsored Shopee listing', 0], ['Save-worthy recipe post', 1]],
      e: 'Push carries your message to people; pull earns visits because the content is worth finding.' }),
    tf(l, m, 'i4', { lo: 'Put audience fit above channel size.', d: 1, p: 'The best channel is whichever one your specific audience actually uses.', t: true, e: 'A small group full of the right people beats a huge channel full of strangers.' }),
    swp(l, m, 'i5', { lo: 'Judge channel-audience fit.', d: 2, xp: 12,
      p: 'Swipe each pairing to the side that fits.', left: 'Wrong channel', right: 'Right channel',
      cards: [['Milk tea offers in the campus org group', true], ['Selling industrial drills via K-drama fan pages', false], ['Pet food tips inside cat-lover groups', true], ['Wedding cakes advertised in a gaming group', false], ['Load promos at the jeepney stop near school', true], ['Retirement plans marketed to grade-schoolers', false]],
      e: 'Channels work when the audience already gathers there with the right need in mind.' }),
    cr(l, m, 'i6', { lo: "Match the offer to a group's real members.", d: 2, xp: 12,
      p: 'Reply to the group admin.',
      messages: [{ from: 'Barangay group admin', text: 'Hi! ₱500 to pin your ad for one week. Ano ibebenta niyo? Our group is Barangay San Isidro residents only.' }],
      o: ['Post the car ad anywhere, whatever fits', 'Our cat-food bundle fits San Isidro pet owners — pin that with a ₱20-off coupon', 'Ignore; group admins are always a scam'], c: 1,
      e: 'Paid placements only pay off when the product matches who the channel actually reaches.' }),
    spt(l, m, 'i7', { lo: 'Spot channel-audience mismatch.', d: 3, xp: 15,
      p: 'Tap the line that wastes the budget.',
      chunks: [['Audience: dorm students near the campus', false], ['Channel: billboard along EDSA, ₱25,000', true], ['Message: one clear offer with a deadline', false], ['Measure: count orders from the promo code', false]],
      e: 'A highway billboard cannot be seen, priced or afforded by a campus milk tea budget; fit the channel to the audience.' }),
    ost(l, m, 'i8', { lo: 'Sequence channel selection correctly.', d: 2, xp: 15,
      p: 'Arrange the channel-picking steps in the correct order.',
      steps: ['List where your audience already spends time', 'Pick the one channel with the best fit', 'Post one clear message with a deadline', 'Count replies and orders from that channel', 'Keep what works and drop the rest'],
      e: 'Fit first, one message next, then measure — that order keeps small budgets alive.' }),
    mp(l, m, 'i9', { lo: 'Sort media types with examples.', d: 2, p: 'Match each media type to its example. Tap a card on the left, then its match on the right.',
      l: ['Owned media', 'Paid media', 'Earned media'],
      r: ["A customer's glowing share to friends", 'Your own FB page and Viber group', 'A boosted post or sponsored listing'],
      e: 'You control owned, rent paid, and earn the rest by being worth sharing.' }),
    vc(l, m, 'i10', { lo: 'Compare readable promotion design.', d: 2, xp: 15,
      p: 'Which campus promo poster will students actually read?',
      o: [['Poster A', { layout: 'poster', title: 'Buy 1 get 1, before 9am', body: 'Campus gate 3 · this week only · dormers welcome', bg: '#fff6e6', fg: '#2b1d24', accent: '#3a3f6b', contrast: 'high' }],
           ['Poster B', { layout: 'poster', title: 'MILKTEA MELTDOWN!!!', body: 'Neon text on neon swirls, five fonts, no price anywhere.', bg: '#8fd3e0', fg: '#f2c14e', accent: '#d9534f', contrast: 'low' }]], c: 0,
      e: 'Promotion only works if people can read it in two seconds: clear offer, clear place, clear deadline.' }),
  ],
}))());

/* --- mkt-l11 Messages That Sell (m3) --- */
N(((l = 'mkt-l11-messages-that-sell', m = 'm3') => ({
  id: l, moduleId: m,
  title: 'Messages That Sell',
  subtitle: 'One line, one benefit, one next step.',
  intro: {
    body: "A marketing message does one job: move a specific person to act. That means leading with the outcome they want, not the spec list on the box. 'Cold water all shift' beats '900ml double-wall steel' because buyers hear themselves surviving noon traffic. Keep it to one message — five promises in one caption is zero promises. Put the benefit in the first line before scrolling cuts you off, back it with one proof like a price or a review, and end with a call to action that says exactly what to do next: 'DM TUMBLER + color'. Write like you talk, cut every word that impresses nobody, and test which message actually brings orders.",
    cards: [
      { text: 'Lead with the outcome the buyer feels, not the spec.', icon: 'pencil',
        visual: { kind: 'compare', beforeLabel: 'Spec: 900ml steel', afterLabel: 'Benefit: cold all shift' } },
      { text: 'Five promises in one caption equals zero promises.', icon: 'megaphone' },
      { text: 'Put the benefit in the first line, before the fold.', icon: 'list' },
      { text: "End with a CTA: 'DM TUMBLER + color'.", icon: 'chatbubbles' },
    ],
  },
  objectives: ['Turn features into buyer outcomes in one line', 'Write captions with one message and a clear CTA'],
  questions: [
    mc(l, m, 'q1', { lo: 'Choose benefit-led wording.', d: 2, p: 'Which headline is benefit-led?',
      a: ['900ml double-wall stainless steel vessel', 'Cold water all shift, even at noon', 'Model T-2024 rev. 2 now shipping', 'We are a passionate beverage company'], c: 1,
      e: 'The benefit states the outcome the buyer feels; the others state facts about the box.', xp: 10 }),
    mc(l, m, 'q2', { lo: 'Define a call to action.', d: 1, p: 'What does a call to action (CTA) do?',
      a: ['It politely wishes readers a nice day', 'It hides the price to create mystery', 'It tells exactly what to do next, like "DM TUMBLER + color"', 'It lists every product you have ever sold'], c: 2,
      e: 'A CTA removes guessing: one clear action, stated like you would say it to a friend.', xp: 10 }),
    pf(l, m, 'q3', { lo: 'Name the message picture term.', d: 1, p: 'Which term matches the picture?',
      emoji: '📣', caption: 'One message, one action', scene: 'yellow',
      a: ['promotion', 'probation', 'protection', 'procrastination'], c: 0,
      e: 'Promotion messages carry one promise and one next step — not five.' }),
    mp(l, m, 'q4', { lo: 'Diagnose broken messages.', d: 2, p: 'Match each caption to the verdict it deserves. Tap a card on the left, then its match on the right.',
      l: ['Ten hashtags, no sentence', "'Best quality trusted service affordable price'", "'₱59 rice meal before 11am, gate 3'"],
      r: ['Clear offer with time and place', 'Noise; say one thing instead', 'Five messages equal zero message'],
      e: 'One idea per message wins; cluttered captions ask for everything and get ignored.' }),
    mc(l, m, 'q5', { lo: 'Place the benefit where it survives scrolling.', d: 2, p: 'Where does the key benefit belong in a post?',
      a: ['In the last hashtag', 'Buried in the seventh comment reply', 'In the first line, before anyone scrolls past', 'In the photo alt-text only'], c: 2,
      e: 'Scrolling is merciless: the first line is the only line many people read.', xp: 10 }),
    wb(l, m, 'i1', { lo: 'Name what messages should sell.', d: 2, p: 'Fill the blank.', sentence: 'Sell the ___: cold water all shift, not just specs.', bank: ['benefit', 'barcode', 'boiler', 'budget'], correct: 'benefit', e: "Features describe the box; benefits describe the buyer's better day. Sell the benefit." }),
    sc(l, m, 'i2', { lo: 'Rewrite a failing post around outcome and CTA.', d: 2, xp: 12,
      p: 'Which change most likely gets DMs?',
      scenario: "Your aircon-cleaning post gets views but no messages. It reads: 'We are the #1 trusted aircon cleaning! Book now!!!'",
      a: ['Add more exclamation points', "Say the outcome plus how to book: 'Breathe cool again — DM CLEAN + your area'", 'Rename the service to something fancier', 'Remove the price and the steps to create mystery'], c: 1,
      e: 'Buyers reply when they see their outcome and a clear next step; hype with neither earns silence.' }),
    sbk(l, m, 'i3', { lo: 'Sort clear messages from cluttered ones.', d: 2, p: 'Sort each caption. Tap an item, then its bucket.',
      b: [['Clear message'], ['Cluttered message']],
      i: [['₱59 rice meal before 11am, gate 3', 0], ['BEST QUALITY TRUSTED SERVICE AFFORDABLE NOW!!', 1], ['One photo, one line, one CTA', 0], ['Twelve hashtags over a blurry photo', 1], ["'Message MENU + area to order'", 0], ["'Order now maybe soon limited!!!'", 1]],
      e: 'Clear captions carry one offer and one action; cluttered ones stack slogans until nothing sticks.' }),
    tf(l, m, 'i4', { lo: 'Recognize a concrete CTA.', d: 1, p: "A good CTA says exactly what to do next, like 'DM MENU + your barangay'.", t: true, e: 'Concrete CTAs remove every guess between interest and order.' }),
    swp(l, m, 'i5', { lo: 'Judge captions as ready or needing rewrite.', d: 2, xp: 12,
      p: 'Swipe each caption to the side that fits.', left: 'Rewrite', right: 'Ship it',
      cards: [["'DM BUY + size to order today'", true], ["'Buy now before it is too late forever!!!'", false], ["'Hot pandesal ready at 6am, Samat St.'", true], ["'We are passionate about excellence synergies'", false], ["'Buy 1 get 1 before 9am — gate 3'", true], ["'Hello world please like share and subscribe'", false]],
      e: 'Shippable captions say something concrete to someone specific; the rest need rewriting.' }),
    cr(l, m, 'i6', { lo: 'Close a sale with a complete reply.', d: 2, xp: 12,
      p: 'Reply to the DM.',
      messages: [{ from: 'Ichiro', text: 'Pwede po ba size small? Ilan kulay meron?' }],
      o: ['Check the photos po', 'Yes po! Small and medium, 4 colors — send COLOR + size and we reserve yours today', 'Maybe po'], c: 1,
      e: 'A closing reply answers the question, adds the missing info, and states the exact next step.' }),
    spt(l, m, 'i7', { lo: 'Spot jargon that hides the benefit.', d: 3, xp: 15,
      p: 'Tap the line that buries the benefit in jargon.',
      chunks: [['LumaSlim Tumbler — hydration reinvented for the modern lifestyle journey', true], ['Keeps water icy for 12 hours', false], ['₱499 with a free straw this week', false], ['DM TUMBLER + color to reserve yours', false]],
      e: "'Reinvented lifestyle journey' says nothing felt; the other lines state outcome, price and next step." }),
    mp(l, m, 'i8', { lo: 'Classify headline types.', d: 2, p: 'Match each headline to its type. Tap a card on the left, then its match on the right.',
      l: ["'Cold water all shift'", "'900ml double-wall steel'", "'Finally! The tumbler everyone talks about'"],
      r: ['Hype headline', 'Benefit headline', 'Spec headline'],
      e: 'Benefit headlines sell; spec headlines describe; hype headlines promise applause instead of outcomes.' }),
    vc(l, m, 'i9', { lo: 'Compare benefit-first against jargon-first posters.', d: 2, xp: 15,
      p: 'Which poster turns viewers into DMs?',
      o: [['Poster A', { layout: 'poster', title: 'Cold water all shift', body: '₱499 · free straw this week · DM TUMBLER + color', bg: '#fff6e6', fg: '#2b1d24', accent: '#2f6f73', contrast: 'high' }],
           ['Poster B', { layout: 'poster', title: 'HYDRATION REINVENTED', body: 'The modern lifestyle journey begins today!!! Synergy inside.', bg: '#d6a26b', fg: '#f7e08b', accent: '#d9534f', contrast: 'low' }]], c: 0,
      e: 'Poster A leads with a felt outcome, one proof and one action; Poster B performs words with no buyer in them.' }),
    ost(l, m, 'i10', { lo: 'Sequence writing a post correctly.', d: 2, xp: 15,
      p: 'Arrange the post-writing steps in the correct order.',
      steps: ['Lead with the outcome in one line', 'Add one proof: price, photo or review', 'Say exactly how to order', 'Post once, reply fast, measure orders'],
      e: 'Outcome first, proof second, action third — then let replies and orders grade the post.' }),
  ],
}))());

/* --- mkt-l12 Word of Mouth and Reviews (m3) --- */
N(((l = 'mkt-l12-word-of-mouth-reviews', m = 'm3') => ({
  id: l, moduleId: m,
  title: 'Word of Mouth and Reviews',
  subtitle: 'Let happy buyers do the talking.',
  intro: {
    body: "The most trusted ad in any barangay is a neighbor's recommendation. Word of mouth is earned promotion: it grows from fast replies, honest fixes and small delights like a thank-you note in the parcel. Reviews multiply that trust, so ask for one right after a happy delivery — an honest request, never a purchase requirement. Complaints are word of mouth too, just upside down: a calm public reply, a real apology and a fast fix can turn a critic into a promoter, while arguing or deleting comments can warn away hundreds of silent watchers. Referrals speed it up: give happy buyers a code or link so recommending you takes one tap.",
    cards: [
      { text: 'Reviews and referrals are promotion you earn, not pay for.', icon: 'star',
        visual: { kind: 'compare', beforeLabel: 'Ads: rented trust', afterLabel: 'Word of mouth: earned' } },
      { text: 'Ask for a review right after a happy delivery.', icon: 'thumbs-up' },
      { text: 'Calm public replies to complaints protect a watching crowd.', icon: 'eye' },
      { text: 'Give happy buyers a code so referring takes one tap.', icon: 'gift' },
    ],
  },
  objectives: ['Use reviews and referrals as earned promotion', 'Handle public complaints without losing the crowd'],
  questions: [
    mc(l, m, 'q1', { lo: 'Explain the power of reviews.', d: 1, p: 'Why are reviews such powerful promotion?',
      a: ['They are required by law for every shop', 'Buyers trust other buyers more than ads', 'They replace the need for a product', 'They guarantee five stars forever'], c: 1,
      e: "A stranger's honest experience carries trust no self-written ad can buy.", xp: 10 }),
    mc(l, m, 'q2', { lo: 'Choose the right first move on a public complaint.', d: 2, p: 'A customer posts a public complaint about a late delivery. Best first move?',
      a: ['Argue with proof of delivery screenshots', 'Reply fast and calmly, apologize, move details to DM', 'Delete the comment and hope nobody saw', 'Wait two weeks for it to die down'], c: 1,
      e: 'The crowd watching matters as much as the complainant: calm, sorry, and move to fixing in private.', xp: 12 }),
    pf(l, m, 'q3', { lo: 'Name the review picture term.', d: 1, p: 'Which term matches the picture?',
      emoji: '⭐', caption: 'Ask after a happy delivery', scene: 'coral',
      a: ['customer review', 'job interview', 'beauty pageant', 'eye exam'], c: 0,
      e: "A review is a customer's public verdict — earned promotion in its purest form." }),
    mp(l, m, 'q4', { lo: 'Match situations to word-of-mouth moves.', d: 2, p: 'Match each situation to the move that fits it. Tap a card on the left, then its match on the right.',
      l: ['A happy repeat buyer', 'A public complaint', 'A neighbor asks where to buy'],
      r: ['Calm public reply, then fix it fast', 'Make referring easy: share your shop link', 'Invite an honest review or referral code'],
      e: 'Word of mouth can be invited, repaired and speeded up — all three need a gentle hand.' }),
    mc(l, m, 'q5', { lo: 'Spot marketing hidden in service.', d: 2, p: 'Which service moment is also marketing?',
      a: ['The packing note that makes buyers post photos', 'The invoice with fourteen decimal places', 'The hold music on your phone line', 'The parking ticket from your delivery trike'], c: 0,
      e: 'Delight travels: a small unexpected touch gets photographed, posted and retold.', xp: 10 }),
    wb(l, m, 'i1', { lo: 'Name earned promotion.', d: 2, p: 'Fill the blank.', sentence: 'Buyers trust other buyers, so ___ are free promotion.', bank: ['reviews', 'invoices', 'lawsuits', 'rumors'], correct: 'reviews', e: 'Reviews are buyer-to-buyer proof; they sell while you sleep and cost nothing but honesty.' }),
    sc(l, m, 'i2', { lo: 'Handle an angry public complaint correctly.', d: 2, xp: 12,
      p: 'What do you reply publicly?',
      scenario: "A buyer posts on your page: 'Dumating late at sira ang box!!' It has 300 views and climbing.",
      a: ['Argue with courier logs until she gives up', "Reply: 'Sorry po! PM your order number — replacement today or refund, your choice.'", 'Ignore it until the post drowns in new memes', 'Report the buyer for negativity'], c: 1,
      e: 'Acknowledge, own it, and offer a concrete fix; hundreds of silent readers grade you on that reply.' }),
    sbk(l, m, 'i3', { lo: 'Sort referral-earning from referral-killing moves.', d: 2, p: 'Sort each move. Tap an item, then its bucket.',
      b: [['Earns referrals'], ['Kills referrals']],
      i: [['Thank-you note in every parcel', 0], ['Arguing publicly with a complaining customer', 1], ['Fast, honest replies to questions', 0], ["'Read the description!!' as an answer", 1], ['Easy replacement when an item arrives damaged', 0], ['Ghosting buyers after payment', 1]],
      e: 'People recommend sellers who are easy, honest and quick to make things right.' }),
    tf(l, m, 'i4', { lo: 'Weigh the audience of one public argument.', d: 2, p: 'One angry reply from the owner can be seen by thousands of potential buyers.', t: true, e: 'Complaint threads outlive the complaint; the silent audience remembers who exploded.' }),
    swp(l, m, 'i5', { lo: 'Sort trust builders from trust killers.', d: 2, xp: 12,
      p: 'Swipe each move to the side that fits.', left: 'Trust killer', right: 'Trust builder',
      cards: [['Reply to every concern within hours', true], ['Delete bad reviews quietly', false], ['Fix mistakes before being asked twice', true], ['Blame the courier in public', false], ['Post real customer photos with permission', true], ['Buy fake five-star reviews', false]],
      e: 'Trust compounds from honesty and speed; fakes and cover-ups collapse it overnight.' }),
    cr(l, m, 'i6', { lo: 'Make referring effortless for a fan.', d: 2, xp: 12,
      p: 'Reply to the loyal customer.',
      messages: [{ from: 'Ate Rhea', text: 'Grabe ang bilis ng delivery sobra 😍 May makukuha ba ko if i-refer ko friends ko?' }],
      o: ['Wala po, referrals are illegal', '₱20 off for you and your friend — send them this code: RHEA20 🎁', 'Secret po eh'], c: 1,
      e: 'A ready-made code turns goodwill into a next order; fans want to share, so hand them the tool.' }),
    spt(l, m, 'i7', { lo: 'Spot defensiveness inside an apology.', d: 3, xp: 15,
      p: 'Tap the line that sneaks an excuse into the apology.',
      chunks: [["'We are sorry your cup arrived cracked.'", false], ["'But our packaging passed international standards.'", true], ["'PM us your order number for a free replacement today.'", false], ["'We value every customer.'", false]],
      e: "A 'but' cancels an apology; the fix must come without a defense speech." }),
    ost(l, m, 'i8', { lo: 'Sequence complaint handling correctly.', d: 2, xp: 15,
      p: 'Arrange the complaint-handling steps in the correct order.',
      steps: ['Reply fast and calmly in public', 'Apologize for the experience', 'Move details to DM: order number', 'Fix it: replace or refund', 'Follow up so they can update the review'],
      e: 'Public calm, private fixing, and a last touch that often upgrades the review.' }),
    mp(l, m, 'i9', { lo: 'Match reviews to responses.', d: 2, p: 'Match each message to the right response. Tap a card on the left, then its match on the right.',
      l: ["'Sobrang bilis! Salamat!'", "'Sira ang zipper'", "'Anong size meron kayo?'"],
      r: ['Replace and apologize first', 'Thank them; ask to share photos', 'Answer sizes plus how to order'],
      e: 'Praise, problem or question — each deserves its own script.' }),
    wb(l, m, 'i10', { lo: 'Name what calm replies teach watchers.', d: 2, p: 'Fill the blank.', sentence: 'Everyone watching your calm reply learns they can ___ you.', bank: ['trust', 'sue', 'scam', 'avoid'], correct: 'trust', e: 'Handled complaints are advertisements for how you treat people when things go wrong.' }),
  ],
}))());

/* --- mkt-l13 Promo Offers and Timing (m3) --- */
N(((l = 'mkt-l13-promo-offers-timing', m = 'm3') => ({
  id: l, moduleId: m,
  title: 'Promo Offers and Timing',
  subtitle: 'Offers with a reason and an end.',
  intro: {
    body: 'A promo is a reason to buy now, not a permanent apology for your prices. Good offers have two parts: a reason — payday, the ber months, a campus fair, 12.12 — and an end, so regular prices still mean something. The math comes first: check your cost, then pick a discount, bundle or freebie that still leaves profit in every sale. Bundles raise the order size while keeping margin; payday bundles fit when money actually arrives; threshold free shipping pushes bigger baskets without giving everything away. Announce early, remind once, close on time, and count orders and profit afterwards — an offer that sells a lot but loses money is just fast losing.',
    cards: [
      { text: 'Every offer needs a reason to buy and a clear end.', icon: 'calendar',
        visual: { kind: 'compare', beforeLabel: 'Sale with no end', afterLabel: 'Payday bundle, June 12-15' } },
      { text: 'Check the cost first; every sale must still earn.', icon: 'calculator' },
      { text: 'Bundles raise order size while protecting margin.', icon: 'gift' },
      { text: 'Announce early, remind once, close on time.', icon: 'megaphone' },
    ],
  },
  objectives: ['Design offers that keep a safe margin', 'Use Filipino buying seasons like payday and ber months'],
  questions: [
    mc(l, m, 'q1', { lo: 'Choose the margin-safe offer.', d: 2, p: 'Which offer protects your margin best?',
      a: ['50% off everything, forever, no reason', 'Free shipping on ₱1 minimum orders', 'Bundle: meal plus drink at ₱79 when cost is ₱45', 'Buy 1 take 5 on the bestseller'], c: 2,
      e: 'Bundles raise the basket while keeping ₱34 of profit; the others bleed money per sale.', xp: 12 }),
    mc(l, m, 'q2', { lo: 'Explain why deadlines drive action.', d: 1, p: 'Why give an offer a deadline?',
      a: ['Deadlines are required by e-commerce law', 'A deadline gives a reason to buy now, not someday', 'Deadlines make products taste better', 'Without deadlines, customers forget prices'], c: 1,
      e: '"Someday" never converts; a real end date turns interest into tonight\'s order.', xp: 10 }),
    pf(l, m, 'q3', { lo: 'Name the offer picture term.', d: 1, p: 'Which term matches the picture?',
      emoji: '🎁', caption: 'Bundle: meal + drink ₱79', scene: 'mint',
      a: ['gift bundle', 'tax audit', 'random refund', 'mystery box'], c: 0,
      e: 'A bundle pairs items into one offer — bigger basket, protected margin.' }),
    mp(l, m, 'q4', { lo: 'Match timing to the fitting offer.', d: 2, p: 'Match each moment to the offer that fits it. Tap a card on the left, then its match on the right.',
      l: ['Payday week (15th and 30th)', 'Ber months (September to December)', 'Campus fair weekend'],
      r: ['Gift bundles ready to ship', 'Slightly bigger pack, same price', 'Student bundle with a free sticker'],
      e: 'Timing wins when the offer matches how money and mood move that week.' }),
    mc(l, m, 'q5', { lo: 'Compute a safe discount.', d: 3, p: 'Your cake costs ₱220 to make and sells at ₱350. Which promo is safest?',
      a: ['₱300 off this weekend', '₱50 off with a deadline — still ₱80 margin', 'Buy 1 take 1 all month', 'Free cake for everyone who shares the post'], c: 1,
      e: 'Every promo must answer first: does it still earn? ₱50 off keeps ₱80 per cake.', xp: 12 }),
    wb(l, m, 'i1', { lo: 'Recall the two parts of every offer.', d: 1, p: 'Fill the blank.', sentence: 'An offer needs a reason and an ___.', bank: ['end', 'excuse', 'elephant', 'echo'], correct: 'end', e: 'A reason explains why now; an end protects your regular price from becoming a joke.' }),
    sc(l, m, 'i2', { lo: 'Design an offer for cash-strapped buyers.', d: 2, xp: 12,
      p: 'Which offer fits best?',
      scenario: 'Sales dip mid-month before payday. Students still crave your ₱120 rice meal but wallets are empty until the 15th.',
      a: ['Half price all month — volume will fix it', "₱99 'payday wait' bundle every 12th to 15th, sized for sharing", 'Give free food to influencers forever', 'Raise prices to look premium'], c: 1,
      e: 'Match the wallet\'s rhythm: a smaller payday-timed bundle keeps margin and rides the calendar.' }),
    sbk(l, m, 'i3', { lo: 'Sort margin-safe promos from margin killers.', d: 2, p: 'Sort each promo. Tap an item, then its bucket.',
      b: [['Margin-safe promo'], ['Margin killer']],
      i: [['Bundle meal + drink ₱79 (cost ₱45)', 0], ['50% off everything, always', 1], ['Free shipping above ₱500', 0], ['₱1 total checkout sale', 1], ['Payday-only ₱20 off with deadline', 0], ['Free unlimited refills forever', 1]],
      e: 'Safe promos raise baskets or ride the calendar with profit inside; killers ignore cost entirely.' }),
    tf(l, m, 'i4', { lo: 'Weigh thin margins against take-one promos.', d: 2, p: "'Buy 1 take 1' on items with thin margins can lose money on every single sale.", t: true, e: 'Two products, one price: if the margin is small, take-one multiplies the loss.' }),
    swp(l, m, 'i5', { lo: 'Distinguish planned promos from rushed ones.', d: 2, xp: 12,
      p: 'Swipe each promo to the side that fits.', left: 'Rushed promo', right: 'Planned promo',
      cards: [['12.12: one strong discount, one week only', true], ['Random price cuts whenever you feel bored', false], ['Ber-month gift bundles announced in October', true], ["Copying every rival's promo at the same time", false], ['Payday bundle sized for sharing', true], ['A sale with no end date and no reason', false]],
      e: 'Planned promos have reason, math and an end; rushed ones just move numbers.' }),
    cr(l, m, 'i6', { lo: 'Defend a deadline without losing the buyer.', d: 2, xp: 12,
      p: 'Reply to the customer.',
      messages: [{ from: 'Kyla', text: 'Bakit po may deadline ang ₱79 bundle?? Extended niyo na po forever pls 🥺' }],
      o: ["Sige po, extended forever na po 'yan", 'This Sunday po! After that it returns to ₱95 — para fair din sa regular price 😊', 'Secret business strategy po'], c: 1,
      e: 'A kind, firm deadline keeps the offer special and the regular price credible.' }),
    spt(l, m, 'i7', { lo: 'Spot meaningless hype in promo posts.', d: 3, xp: 15,
      p: 'Tap the line that is pure hype with no meaning.',
      chunks: [['Payday Bundle: 2 meals + 1.5L water, ₱149', false], ["'Cheaper than cooking!!! GuaranSPLITS savings!!'", true], ['June 12-15 only, pre-order by DM', false], ['Regular price returns June 16', false]],
      e: 'The hype line invents a word and a claim; the rest states offer, window and end.' }),
    vc(l, m, 'i8', { lo: 'Compare a planned promo poster against noise.', d: 2, xp: 15,
      p: 'Which promo poster can actually be ordered from?',
      o: [['Poster A', { layout: 'poster', title: 'Payday Bundle ₱149', body: '2 meals + 1.5L water · June 12-15 only · pre-order by DM', bg: '#fff6e6', fg: '#2b1d24', accent: '#a8704a', contrast: 'high' }],
           ['Poster B', { layout: 'poster', title: 'MEGA SALE ALWAYS!!!', body: 'No items, no dates, no prices — just fireworks emoji.', bg: '#d6a26b', fg: '#f7e08b', accent: '#d9534f', contrast: 'low' }]], c: 0,
      e: 'A real offer names the bundle, the window and the next step; a shout names nothing.' }),
    ost(l, m, 'i9', { lo: 'Sequence planning one promo.', d: 2, xp: 15,
      p: 'Arrange the promo-planning steps in the correct order.',
      steps: ['Check your margin: price, cost, safe discount', 'Pick the reason: payday, 12.12, campus week', 'Set the deadline and the exact bundle', 'Announce early, remind once, close on time', 'Count orders and profit, not just likes'],
      e: 'Math before dates, dates before posting, and profit — not applause — as the final number.' }),
    mp(l, m, 'i10', { lo: 'Match promo types to their job.', d: 2, p: 'Match each promo type to the job it does. Tap a card on the left, then its match on the right.',
      l: ['Bundle', 'Deadline discount', 'Free-shipping threshold'],
      r: ['Push bigger baskets without cutting price', 'Create a reason to buy now', 'Raise order size, keep margin'],
      e: 'Each promo is a tool: size, urgency, or basket-building — pick by the job, not by habit.' }),
  ],
}))());

/* --- mkt-l14 Metrics That Matter (m4) --- */
N(((l = 'mkt-l14-metrics-that-matter', m = 'm4') => ({
  id: l, moduleId: m,
  title: 'Metrics That Matter',
  subtitle: 'Numbers that lead to decisions.',
  intro: {
    body: "Measuring is not collecting the biggest numbers; it is finding the ones that change what you do next. Reach tells how many people saw a post. Engagement — reactions, saves, comments — tells who cared. Conversion tells who actually bought: orders divided by viewers. Applause numbers like likes and follower spikes feel great but sell nothing; the posts that earn DMs asking 'how much?' and repeat orders are the ones to feed. Track per post in one simple weekly row: reach, saves, messages, orders. Compare against last week, not against vibes. Then act: more budget or effort for the format that moves viewers to orders, less for the one that only buys applause.",
    cards: [
      { text: 'Reach shows who saw it; conversion shows who bought.', icon: 'stats-chart',
        visual: { kind: 'board', groups: [
          { label: 'See', items: ['reach', 'impressions'] },
          { label: 'Care', items: ['saves', 'comments'] },
          { label: 'Buy', items: ['DMs', 'orders'] },
        ] } },
      { text: 'Likes applaud; orders pay the bills.', icon: 'trending-up' },
      { text: 'Log one row per post every week.', icon: 'clipboard' },
      { text: 'Compare with last week, then move budget or effort.', icon: 'swap-horizontal' },
    ],
  },
  objectives: ['Separate applause metrics from buyer metrics', 'Compute simple rates like orders per viewer'],
  questions: [
    mc(l, m, 'q1', { lo: 'Pick the metric that proves selling.', d: 1, p: 'Which number best shows a post actually sells?',
      a: ['Follower count', 'Orders that came from that post', 'Likes', 'Reach'], c: 1,
      e: 'Only orders connect a post to revenue; everything else is a step on the way.', xp: 10 }),
    mc(l, m, 'q2', { lo: 'Compute a simple engagement rate.', d: 2, p: 'A how-to post was seen by 400 people and saved 20 times. Its save rate is?',
      a: ['2%', '50%', '5%', '200%'], c: 2,
      e: '20 saves out of 400 viewers is 20 ÷ 400 = 5% — a strong save rate for a how-to.', xp: 12 }),
    pf(l, m, 'q3', { lo: 'Name the metrics picture term.', d: 1, p: 'Which term matches the picture?',
      emoji: '📊', caption: 'One row per post, every week', scene: 'lavender',
      a: ['results tracker', 'horoscope', 'wallpaper', 'packing list'], c: 0,
      e: 'A results tracker turns scattered numbers into one comparable row per post.' }),
    mp(l, m, 'q4', { lo: 'Match metrics to their questions.', d: 2, p: 'Match each metric to the question it answers. Tap a card on the left, then its match on the right.',
      l: ['Reach', 'Saves', 'DMs after posting', 'Orders'],
      r: ['Was it worth keeping?', 'How many saw it?', 'Did it sell?', 'Did it start conversations?'],
      e: 'Seen, kept, talked about, bought — four stages, four metrics.' }),
    mc(l, m, 'q5', { lo: 'Interpret reach up, orders flat.', d: 3, p: 'Reach doubled this week but orders stayed at 2. Best conclusion?',
      a: ['Everything is fine; reach is everything', 'The new viewers are probably not our buyers; check who we reached', 'Reach is useless; never post again', 'Buy 5,000 followers to fix it'], c: 1,
      e: 'Reach without orders means attention landed on the wrong people or the wrong promise.', xp: 12 }),
    xm(l, m, 'xm1', { lo: 'Log one post and act on its numbers.', d: 3, xp: 20,
      p: 'Mini challenge: log one real post in your tracker, then write the decision it forces.',
      starter: 'Post: \nReach: \nOrders: \nDecision: \n',
      checks: [
        { id: 'c1', label: 'Reach and Orders both have numbers', pattern: '(?=[\\s\\S]*Reach:\\s*\\d+)(?=[\\s\\S]*Orders:\\s*\\d+)', regex: true, multiline: true },
        { id: 'c2', label: 'The decision names what you will do (keep, boost, change, cut...)', pattern: '^Decision:\\s*\\S+', regex: true, multiline: true },
      ],
      sampleSolution: 'Post: repotting how-to\nReach: 600\nOrders: 6\nDecision: keep the how-to format and give it the boost budget this week.',
      e: 'A metric earns its place only when it forces a decision: keep, boost, change or cut.' }),
    wb(l, m, 'i2', { lo: 'Tie metrics to decisions.', d: 2, p: 'Fill the blank.', sentence: 'A number only matters when it changes a ___.', bank: ['decision', 'dessert', 'dynasty', 'dialect'], correct: 'decision', e: 'Tracking exists to act: keep, boost, change or cut — otherwise it is decoration.' }),
    sc(l, m, 'i3', { lo: 'Choose content from tracked results.', d: 2, xp: 12,
      p: 'Which format deserves more effort next week?',
      scenario: 'Your weekly tracker: how-to post = 600 reach, 40 saves, 3 DMs, 6 orders. Meme post = 4,000 reach, 30 likes, 0 DMs, 0 orders.',
      a: ['Meme post — reach is king', 'How-to post — it moves viewers all the way to orders', 'Neither; stop tracking this page', 'Post memes with even more hashtags'], c: 1,
      e: 'The how-to walks viewers from seeing to saving to buying; the meme rents applause for a day.' }),
    sbk(l, m, 'i4', { lo: 'Sort buyer metrics from applause metrics.', d: 2, p: 'Sort each metric. Tap an item, then its bucket.',
      b: [['Tracks buyers'], ['Tracks applause']],
      i: [['Orders per post', 0], ['Like count', 1], ['DMs asking the price', 0], ['Views from strangers abroad', 1], ['Saves of a how-to guide', 0], ['Follower spike from a giveaway', 1]],
      e: 'Buyer metrics sit on the road to revenue; applause metrics sit on the road to feeling good.' }),
    tf(l, m, 'i5', { lo: 'Compute engagement rate correctly.', d: 2, p: 'Engagement rate = reactions divided by reach, so 40 reactions on 400 reach is 10%.', t: true, e: '40 ÷ 400 = 0.10 = 10% — rates make posts of different sizes comparable.' }),
    swp(l, m, 'i6', { lo: 'Swipe metrics to vanity or decision-worthy.', d: 2, xp: 12,
      p: 'Swipe each metric to the side that fits.', left: 'Vanity', right: 'Decision-worthy',
      cards: [['Reach with zero orders', false], ['Save rate rising on how-tos', true], ['Follower count after giveaway bait', false], ['Cost per new order from a ₱100 boost', true], ['Impressions from one random viral meme', false], ['Repeat-buyer share climbing monthly', true]],
      e: "Decision-worthy metrics change next week's plan; vanity metrics only decorate it." }),
    cr(l, m, 'i7', { lo: 'Explain conversion rate simply.', d: 2, xp: 12,
      p: 'Reply to your classmate.',
      messages: [{ from: 'Kaye', text: 'bes, ano ibig sabihin ng "conversion rate"?? need sa report natin 😭' }],
      o: ['Iba na topic yan, di ko alam', 'Ilan sa nakakita ang umakyat hanggang order — 5 orders sa 500 reach = 1%', "It's when you convert videos to MP4"], c: 1,
      e: 'Conversion rate is the share of viewers who take the buying action — small number, big meaning.' }),
    spt(l, m, 'i8', { lo: 'Spot non-metric filler in a report.', d: 3, xp: 15,
      p: 'Tap the line that is not a real metric.',
      chunks: [['Week 3: how-to posts earn the most orders', false], ['Boost budget: move ₱150 to how-tos', false], ["'Vibes were immaculate this week'", true], ['Next: test price-post versus how-to in the same week', false]],
      e: 'Vibes cannot be compared or acted on; every real row is a number next to a baseline.' }),
    ost(l, m, 'i9', { lo: 'Sequence the weekly metrics routine.', d: 2, xp: 15,
      p: 'Arrange the weekly routine in the correct order.',
      steps: ['Log reach, saves, DMs and orders per post', 'Compare against last week, not vibes', 'Spot the post with the best orders-per-viewer', 'Give it more budget or repeat the format', 'Cut the format that only buys applause'],
      e: 'Log, compare, spot, feed the winner, starve the applause — a weekly loop that compounds.' }),
    tf(l, m, 'i10', { lo: 'Reject judging posts in isolation.', d: 2, p: "Each post should be judged alone; comparing it with last week's posts is unfair and useless.", t: false, e: 'Comparison is the whole point: last week is your baseline, and posts of the same format are your rivals.' }),
  ],
}))());

/* --- mkt-l15 Test and Improve (m4) --- */
N(((l = 'mkt-l15-test-and-improve', m = 'm4') => ({
  id: l, moduleId: m,
  title: 'Test and Improve',
  subtitle: 'Change one thing; read the result.',
  intro: {
    body: 'Marketing improves by testing, not by guessing louder. A fair test changes exactly one thing — the caption, the photo, the price line, the posting time — while everything else stays the same: same product, same week, same budget per version. Then you count results, not opinions: orders per post, not which version your cousin prefers. Keep the winner and queue the next single change, so each week your posts get measurably better. Small differences can be luck, so re-run close calls before believing them, and write every result down — a notebook of tests becomes your own private playbook of what your buyers actually respond to.',
    cards: [
      { text: 'A fair test changes one thing and keeps everything else fixed.', icon: 'swap-horizontal',
        visual: { kind: 'steps', steps: [
          { label: 'Change one thing' }, { label: 'Run both fairly' }, { label: 'Count orders' }, { label: 'Keep the winner' },
        ] } },
      { text: 'Same product, same week, same budget per version.', icon: 'scale' },
      { text: 'Count orders, not compliments.', icon: 'stats-chart' },
      { text: 'Write results down; close calls deserve a re-run.', icon: 'document-text' },
    ],
  },
  objectives: ['Set up a fair one-change test', 'Decide from counted results, not opinions'],
  questions: [
    mc(l, m, 'q1', { lo: 'Design a fair A/B test.', d: 2, p: 'What makes a fair A/B test of two captions?',
      a: ['Different products, different weeks, extra budget for A', 'Same photo, same week, only the caption differs', 'Whatever your cousin likes more', 'Post A ten times and B once'], c: 1,
      e: 'Fairness means one difference; everything else equal, so the orders can only blame the caption.', xp: 12 }),
    mc(l, m, 'q2', { lo: 'Act on a test result correctly.', d: 2, p: 'Price-first beat benefit-first in orders. Next step?',
      a: ['Adopt the winner and queue the next single test', 'Declare marketing useless and stop', 'Change five more things at once', 'Keep testing forever without ever changing'], c: 0,
      e: 'A test only pays off when its winner ships and the next one-change test is queued.', xp: 12 }),
    pf(l, m, 'q3', { lo: 'Name the testing picture term.', d: 1, p: 'Which term matches the picture?',
      emoji: '📊', caption: 'Two posts, one change', scene: 'sky',
      a: ['A/B test', 'alphabet test', 'blood test', 'road test'], c: 0,
      e: 'An A/B test compares two versions that differ in exactly one thing.' }),
    mp(l, m, 'q4', { lo: 'Match changes to what they test.', d: 2, p: 'Match each change to the question it tests. Tap a card on the left, then its match on the right.',
      l: ['Caption: benefit first versus price first', 'Photo: single item versus styled set', 'Time: 7am post versus 7pm post'],
      r: ['When your buyers are online', 'Which message sells more', 'Which look stops the scroll'],
      e: 'Every change tests one question; knowing the question is half the experiment.' }),
    mc(l, m, 'q5', { lo: 'Diagnose a contaminated test.', d: 3, p: 'You changed photo, caption AND price at once; orders rose. What do you actually know?',
      a: ['The photo definitely worked', 'All three worked equally, guaranteed', 'Nothing about which change worked', 'The caption definitely worked'], c: 2,
      e: 'Three changes at once is a blur: the rise could belong to any of them or to luck.', xp: 12 }),
    wb(l, m, 'i1', { lo: 'Recall the one-change rule.', d: 2, p: 'Fill the blank.', sentence: 'Test one ___ at a time so results stay readable.', bank: ['change', 'camel', 'carnival', 'cabinet'], correct: 'change', e: 'One change per round keeps the cause and the effect in the same line of sight.' }),
    sc(l, m, 'i2', { lo: 'Set up a fair caption test.', d: 2, xp: 12,
      p: 'How should the test be run?',
      scenario: 'You sell rice meals and want to test whether "₱59 before 11am" or "Hot lunch, zero queue" sells more. Both captions are ready.',
      a: ['Run A this month and B next month', 'Boost A with ₱500 and B with ₱50', 'Same photo and time slot, A on Tuesday, B on Thursday; count orders per post', 'Ask your cousin which caption looks nicer'], c: 2,
      e: 'Keep product, photo, slot and budget equal; only the caption and the day swap, and orders decide.' }),
    sbk(l, m, 'i3', { lo: 'Sort fair tests from confused ones.', d: 2, p: 'Sort each setup. Tap an item, then its bucket.',
      b: [['Fair test'], ['Confused test']],
      i: [['Same photo, two captions, same week', 0], ['Different products on different days', 1], ['Same budget per variant', 0], ['Boost one variant with 10x money', 1], ['One change per round', 0], ['Change price, photo and caption together', 1]],
      e: 'Fair tests isolate one difference; confused tests stack differences until nothing is learnable.' }),
    tf(l, m, 'i4', { lo: 'Respect small sample sizes.', d: 3, p: 'If version A wins by 1 order out of 300 views, you can already declare it a law of marketing.', t: false, e: 'One order is noise territory; close calls deserve a re-run before you rewrite your playbook.' }),
    swp(l, m, 'i5', { lo: 'Sort good experiments from bad ones.', d: 2, xp: 12,
      p: 'Swipe each practice to the side that fits.', left: 'Bad experiment', right: 'Good experiment',
      cards: [['Two captions, one photo, one week', true], ["New product, new price, new caption, one 'test'", false], ['Same time slot for both variants', true], ['Judging after only 20 views', false], ['Writing the result down either way', true], ['Quitting the moment A loses once', false]],
      e: 'Good experiments isolate, wait for enough data, and record what happened.' }),
    cr(l, m, 'i6', { lo: 'Turn a pattern into a next test.', d: 2, xp: 12,
      p: 'Reply to your business partner.',
      messages: [{ from: 'Renz', text: 'pre, caption A laging panalo tuwing Sabado. tapos na ba tayo sa testing?' }],
      o: ['Oo, hindi na tayo magte-test ulit forever', 'A wins Saturdays so far — keep A on weekends, test B on weekday lunch next', 'I-delete na natin ang page'], c: 1,
      e: 'A winning pattern is a starting point: adopt it, then test the next element where it is untested.' }),
    spt(l, m, 'i7', { lo: 'Spot overclaiming in a test conclusion.', d: 3, xp: 15,
      p: 'Tap the conclusion that overclaims.',
      chunks: [['Test 2: same photo, caption versus caption, same week', false], ['Result: B sold 9, A sold 4', false], ["Conclusion: B's emoji caused global inflation", true], ['Next test: price line placement', false]],
      e: 'Results support narrow conclusions — one caption beat another on one week; nothing more.' }),
    ost(l, m, 'i8', { lo: 'Sequence the testing loop.', d: 2, xp: 15,
      p: 'Arrange the testing loop in the correct order.',
      steps: ['Pick one thing to change', 'Run both versions fairly', 'Count orders, not opinions', 'Keep the winner', 'Queue the next single change'],
      e: 'Change, compare, decide, keep, repeat — the loop that compounds small wins.' }),
    vc(l, m, 'i9', { lo: 'Compare two headline test variants.', d: 2, xp: 15,
      p: 'Which variant respects the one-change rule against the original "₱59 before 11am" post?',
      o: [['Variant A', { layout: 'poster', title: 'Hot lunch, zero queue', body: 'Same ₱59 rice meal photo, same price, same slot — only the headline changed.', bg: '#fff6e6', fg: '#2b1d24', accent: '#3f6b3a', contrast: 'high' }],
           ['Variant B', { layout: 'poster', title: 'NEW PRICE!! NEW LOGO!! NEW PRODUCT!!', body: 'Everything changed at once — good luck finding the cause.', bg: '#d6a26b', fg: '#f7e08b', accent: '#d9534f', contrast: 'low' }]], c: 0,
      e: 'Variant A changes only the headline, so any order difference belongs to it; Variant B changes everything and proves nothing.' }),
    wb(l, m, 'i10', { lo: 'Record results instead of trusting memory.', d: 2, p: 'Fill the blank.', sentence: 'Write every test result down; ___ beats memory.', bank: ['paper', 'gossip', 'luck', 'drama'], correct: 'paper', e: 'A written log becomes your playbook; memory smooths defeats and inflates wins.' }),
  ],
}))());

/* --- mkt-l16 Keeping Customers (m4) --- */
N(((l = 'mkt-l16-keeping-customers', m = 'm4') => ({
  id: l, moduleId: m,
  title: 'Keeping Customers',
  subtitle: 'The second order is the real win.',
  intro: {
    body: 'New buyers are exciting, but repeat buyers pay the rent: keeping one costs far less than finding a replacement. Retention starts with the order itself — on time, as promised — then a thank-you note that includes how to reorder. Ask for an honest review after a happy delivery. Two quiet weeks later, one gentle restock note is helpful, while three sales messages a day is a reason to mute you. Regulars deserve recognition: remember the usual order, grant early access to new batches, and run loyalty perks you have actually costed, like a stamp card with a free tenth item. Small surprises — a sticker, a handwritten name — turn one-time buyers into people who bring friends.',
    cards: [
      { text: 'Keeping a buyer costs less than finding a new one.', icon: 'repeat',
        visual: { kind: 'compare', beforeLabel: 'New buyer: ads, boosts', afterLabel: 'Repeat buyer: a note' } },
      { text: 'Thank-you note, honest review request, then one gentle restock note.', icon: 'heart' },
      { text: 'Regulars get recognition and early access.', icon: 'star' },
      { text: 'Cost loyalty perks before promising them.', icon: 'calculator' },
    ],
  },
  objectives: ['Design a simple follow-up cadence after purchase', 'Reward repeat buyers with affordable perks'],
  questions: [
    mc(l, m, 'q1', { lo: 'Explain why retention beats acquisition for small shops.', d: 1, p: 'Why do repeat buyers matter more than new ones for a small shop?',
      a: ['They cost less to keep than new buyers cost to find', 'They never leave bad reviews', 'They always pay double', 'Repeat buyers are required by the platform'], c: 0,
      e: 'A returning buyer needs a note, not an ad budget — retention is the cheapest growth a small shop owns.', xp: 10 }),
    mc(l, m, 'q2', { lo: 'Pick the right first follow-up.', d: 2, p: 'A first-time buyer just received the order. Best follow-up?',
      a: ['Daily discount spam starting tomorrow', 'A thank-you note with how to reorder and a review ask', 'Total silence; they will come back naturally', 'A demand for five stars only'], c: 1,
      e: 'Thanks plus reorder steps plus an honest review ask — one warm touch, three jobs done.', xp: 12 }),
    pf(l, m, 'q3', { lo: 'Name the retention picture term.', d: 1, p: 'Which term matches the picture?',
      emoji: '💌', caption: 'Restock note to past buyers', scene: 'mint',
      a: ['email blast', 'love letter', 'spam storm', 'shopping list'], c: 0,
      e: 'A message blast to past buyers — one kind note, one deadline — is retention promotion.' }),
    mp(l, m, 'q4', { lo: 'Match buyer states to retention moves.', d: 2, p: 'Match each buyer state to the move that fits it. Tap a card on the left, then its match on the right.',
      l: ['Bought once, went quiet', 'Buys every payday', 'Left items in the cart'],
      r: ["One friendly 'still want this?' message", 'A gentle restock note after two weeks', 'Recognition plus early access'],
      e: 'Quiet, loyal or hesitant — each state calls for a different, human-sized touch.' }),
    mc(l, m, 'q5', { lo: 'Choose an affordable loyalty perk.', d: 2, p: 'Your milk tea costs ₱45 to make and sells at ₱120. Which loyalty reward is margin-safe?',
      a: ['Free unlimited refills for members', '50% off forever for everyone who joins', 'Stamp card: free 10th drink, costed at ₱45', 'Cash back bigger than the price'], c: 2,
      e: 'The stamp card costs you one ₱45 drink per ten orders — affordable gratitude.', xp: 12 }),
    wb(l, m, 'i1', { lo: 'Recall the retention economics.', d: 1, p: 'Fill the blank.', sentence: 'Keeping a buyer costs ___ than finding a new one.', bank: ['less', 'more', 'later', 'louder'], correct: 'less', e: 'Ads and boosts hunt strangers; a returning buyer needs only recognition and a reason.' }),
    sc(l, m, 'i2', { lo: 'Recover buyers who went quiet.', d: 2, xp: 12,
      p: 'What is the best move?',
      scenario: 'Forty people bought your ube spread in March. It is now May and none have reordered. Their contact list sits in your DMs.',
      a: ['Post a generic sale to the whole city', "Message past buyers: 'New batch just cooked — ₱20 off for old friends until Friday'", 'Wait for them to remember you on their own', 'Delete their contacts to feel organized'], c: 1,
      e: 'Past buyers are warm leads; one kind note with a deadline revives them better than shouting at strangers.' }),
    sbk(l, m, 'i3', { lo: 'Sort retention moves from churn causes.', d: 2, p: 'Sort each move. Tap an item, then its bucket.',
      b: [['Brings buyers back'], ['Pushes them away']],
      i: [['Thank-you note with reorder steps', 0], ['Three sales DMs a day, every day', 1], ['Early access for regulars', 0], ["Replying 'asa description po' to questions", 1], ['A loyalty stamp card', 0], ['Raising the delivery fee after checkout', 1]],
      e: 'Buyers return to sellers who feel grateful, helpful and predictable — not pushy.' }),
    tf(l, m, 'i4', { lo: 'Judge unaffordable loyalty programs.', d: 2, p: 'A loyalty program you cannot afford is worse than no program at all.', t: true, e: 'A promise you later break, or a perk that eats profit, kills loyalty louder than never promising.' }),
    swp(l, m, 'i5', { lo: 'Sort loyalty moves from churn risks.', d: 2, xp: 12,
      p: 'Swipe each move to the side that fits.', left: 'Churn risk', right: 'Loyalty move',
      cards: [['Thank buyers by name after delivery', true], ['Spam every buyer three times daily', false], ["Remember a regular's usual order", true], ['Ignore messages for two weeks', false], ['Surprise sticker in the parcel', true], ['Change prices between quote and checkout', false]],
      e: 'Loyalty grows from remembered names and small delights; churn grows from pressure and surprise fees.' }),
    cr(l, m, 'i6', { lo: 'Welcome a returning buyer warmly.', d: 2, xp: 12,
      p: 'Reply to the past buyer.',
      messages: [{ from: 'Dana', text: 'may stock pa po ba ng ube? last March pa ako bumili eh 😅' }],
      o: ['Sino po kayo?', 'May bagong batch po! For old friends: DANA20 until Friday — want one reserved?', 'Check Shopee nalang po'], c: 1,
      e: 'Recognize the returning buyer, reward the comeback, and reserve the jar — three seconds that create a repeat order.' }),
    spt(l, m, 'i7', { lo: 'Spot threats inside a follow-up note.', d: 3, xp: 15,
      p: 'Tap the line that turns helpful into threatening.',
      chunks: [["'Hi Ana! Salamat sa ube order last March!'", false], ["'New batch every Saturday, still ₱180.'", false], ["'You MUST buy 5 jars today or we delete your contact!!!'", true], ["'Reply UBE and we reserve one for you.'", false]],
      e: 'Retention notes invite; they never threaten. Pressure reads as punishment for not buying.' }),
    ost(l, m, 'i8', { lo: 'Sequence the post-purchase cadence.', d: 2, xp: 15,
      p: 'Arrange the retention steps in the correct order.',
      steps: ['Deliver on time as promised', 'Send a thank-you note with reorder steps', 'Ask for an honest review', 'Two weeks later, one gentle restock note', 'Reward the second order with early access'],
      e: 'Promise, gratitude, proof, patience, privilege — the cadence that turns one order into a habit.' }),
    ab(l, m, 'i9', { lo: 'Budget for retention without bleeding margin.', d: 3, xp: 15,
      p: 'Split the ₱400 monthly retention budget across the three items.',
      total: 400, tolerance: 20,
      cats: [['Thank-you notes and stickers', 100, 200, 120, 180], ['Loyalty freebie fund', 120, 220, 150, 200], ['Boost for the restock post', 60, 120, 80, 100]],
      e: 'Retention favors personal touches over ads: notes and freebies get the bulk, the boost just reminds.' }),
    tf(l, m, 'i10', { lo: 'Reject pressure as a retention tactic.', d: 2, p: 'Retention means selling to strangers harder; repeat buyers need no attention at all.', t: false, e: 'Retention is attention to people who already trusted you once — the opposite of shouting at strangers.' }),
  ],
}))());

/* --- mkt-l17 Your One-Page Marketing Plan (m4) --- */
N(((l = 'mkt-l17-one-page-plan', m = 'm4') => ({
  id: l, moduleId: m,
  title: 'Your One-Page Marketing Plan',
  subtitle: 'One page, whole business, real numbers.',
  intro: {
    body: "Everything in this course fits on one page. Start with the audience: who exactly, where they gather, what they need. Next the promise: the one line that fits that need better than the alternatives. Then the channel they already use, and the offer with a reason and a deadline. Finish with the metric: one number, one deadline, checked on one date. A plan like 'dormers near the campus, hot ₱59 breakfast before 7am, campus group plus one flyer, 30 orders by Sunday' can actually be run by one person this week. Vague plans with five audiences and no numbers cannot. Run the page, measure honestly, then adjust one line at a time — that is a marketing system, not a poster.",
    cards: [
      { text: 'One audience, one promise, one channel, one offer, one metric.', icon: 'map',
        visual: { kind: 'steps', steps: [
          { label: 'Audience: who exactly' }, { label: 'Promise: one line' }, { label: 'Channel: where they are' }, { label: 'Metric: one number' },
        ] } },
      { text: "'Dormers, ₱59 breakfast, campus group, 30 orders by Sunday' can actually run.", icon: 'checkmark-circle' },
      { text: 'Vague plans with five audiences cannot be run or measured.', icon: 'alert-circle' },
      { text: 'Measure honestly, then adjust one line at a time.', icon: 'trending-up' },
    ],
  },
  objectives: ['Assemble a one-page plan: audience, promise, channel, offer, metric', 'Judge and adjust a plan with one honest number'],
  questions: [
    mc(l, m, 'q1', { lo: 'Order the plan correctly.', d: 1, p: 'What comes first in a one-page marketing plan?',
      a: ['Logo colors and fonts', 'Who exactly the plan serves', 'The budget', 'The viral dance challenge'], c: 1,
      e: 'Audience first: every other line — promise, channel, offer, metric — is shaped by who you serve.', xp: 10 }),
    mc(l, m, 'q2', { lo: 'Recognize a complete plan line.', d: 2, p: 'Which is a complete plan line?',
      a: ['Dormers near Mendiola · ₱59 breakfast bundle · campus FB group · 30 orders by Sunday · count orders', 'Go viral somehow', 'Be the best brand ever', 'Sell more things to more people soon'], c: 0,
      e: 'A complete line names who, what, where, how many and by when — it can actually be run.', xp: 12 }),
    pf(l, m, 'q3', { lo: 'Name the plan picture term.', d: 1, p: 'Which term matches the picture?',
      emoji: '🎯', caption: 'Every plan starts here', scene: 'coral',
      a: ['target market', 'tourist spot', 'archery class', 'random guess'], c: 0,
      e: 'The plan starts at the bullseye: the specific group the whole page serves.' }),
    mp(l, m, 'q4', { lo: 'Match plan slots to their content.', d: 2, p: 'Match each plan slot to its content. Tap a card on the left, then its match on the right.',
      l: ['Audience', 'Promise', 'Channel', 'Measure'],
      r: ['Campus org group + one gate flyer', 'Dormers two blocks from campus', '30 orders by Sunday night', 'Hot lunch, zero queue, ₱59'],
      e: 'Each slot answers one question: who, what promise, where, and how will you know.' }),
    mc(l, m, 'q5', { lo: 'Respond to a missed plan number.', d: 3, p: 'Your plan promised 30 orders by Sunday; you got 22. Smart response?',
      a: ['Quit; plans only work in movies', 'Declare victory anyway', 'Study the gap — channel, message or offer — then adjust one thing next month', 'Change everything at once overnight'], c: 2,
      e: 'A miss is information: find the weak line, change one thing, re-run — that is a system.', xp: 12 }),
    wb(l, m, 'i1', { lo: 'Recall the five plan slots.', d: 2, p: 'Fill the blank.', sentence: 'A plan fits on one page: audience, promise, channel, offer, ___.', bank: ['metric', 'melody', 'mystery', 'marathon'], correct: 'metric', e: 'The last slot makes the plan honest: one number, one date, checked without excuses.' }),
    sc(l, m, 'i2', { lo: 'Fix a vague plan.', d: 2, xp: 12,
      p: 'What do you fix first?',
      scenario: "A friend's marketing plan reads: 'Go viral, sell everything, somehow profit.' She asks for help before Monday.",
      a: ['Add more emojis to make it official', 'Pick one audience, one promise, one channel, one number', 'Buy followers immediately to look alive', 'Rename the business ten times for luck'], c: 1,
      e: 'Vague plans cannot be run; filling the five slots turns a wish into a week of work.' }),
    sbk(l, m, 'i3', { lo: 'Separate plan lines from wish lines.', d: 2, p: 'Sort each line. Tap an item, then its bucket.',
      b: [['Plan line'], ['Wish line']],
      i: [['Audience: dormers near campus', 0], ['Be famous worldwide someday', 1], ['Channel: campus FB group + one flyer', 0], ['Market to the whole internet', 1], ['Metric: 30 orders by Sunday', 0], ['Metric: infinite growth vibes', 1]],
      e: 'Plan lines can be run this week; wish lines cannot even be graded.' }),
    tf(l, m, 'i4', { lo: 'Prefer one runnable plan over vague goals.', d: 1, p: 'A plan that names one audience, one message and one number is easier to run than five vague goals.', t: true, e: 'Runnable beats grandiose: one page you can act on this week.' }),
    xm(l, m, 'xm1', { lo: 'Draft a complete one-page plan.', d: 3, xp: 20,
      p: 'Mini challenge: draft your one-page plan — all five slots filled, metric with a number.',
      starter: 'Audience: \nPromise: \nChannel: \nMetric: \n',
      checks: [
        { id: 'c1', label: 'All four lines are filled in', pattern: '(?=[\\s\\S]*Audience:\\s*\\S)(?=[\\s\\S]*Promise:\\s*\\S)(?=[\\s\\S]*Channel:\\s*\\S)(?=[\\s\\S]*Metric:\\s*\\S)', regex: true, multiline: true },
        { id: 'c2', label: 'The metric includes a number', pattern: '^Metric:.*\\d', regex: true, multiline: true },
      ],
      sampleSolution: 'Audience: dormers near the Mendiola campus\nPromise: hot ₱59 breakfast bundle, ready before 7am\nChannel: campus org FB group + one gate flyer\nMetric: 30 orders by Sunday night.',
      e: 'Five slots, one page, one number — a plan a single person can run this week.' }),
    cr(l, m, 'i6', { lo: 'Explain a plan to a skeptic simply.', d: 2, xp: 12,
      p: 'Reply to your aunt.',
      messages: [{ from: 'Tita Lorna', text: 'Iho, ano ba talaga yang "marketing plan" na yan? Mahal ba yan?' }],
      o: ['Mahal po, need agency agad', 'Isang page lang po: para kanino, ano pangako, saan ipo-post, paano susukatin — libre po simula', 'Secret po ng mga CEO'], c: 1,
      e: 'A plan is five answers on one page; it costs a notebook, not an agency.' }),
    spt(l, m, 'i7', { lo: 'Spot the unfocused line in a plan.', d: 3, xp: 15,
      p: 'Tap the line that breaks the one-page discipline.',
      chunks: [['Audience: office workers two blocks away', false], ['Promise: ₱59 hot lunch before 11am', false], ['Channel: everywhere the internet exists', true], ['Metric: 40 pre-orders by Friday', false]],
      e: "'Everywhere' is no channel; one page holds one audience, one promise, one place, one number." }),
    ost(l, m, 'i8', { lo: 'Sequence building the plan.', d: 2, xp: 15,
      p: 'Arrange the plan-building steps in the correct order.',
      steps: ['Define the audience with specifics', 'Write the one promise that fits them', 'Choose the channel they already use', 'Attach one offer with a deadline', 'Name the one metric and the check date'],
      e: 'Audience, promise, channel, offer, metric — the same order the plan is written in.' }),
    swp(l, m, 'i9', { lo: 'Sort plan cores from plan fillers.', d: 2, xp: 12,
      p: 'Swipe each item to the side that fits.', left: 'Plan filler', right: 'Plan core',
      cards: [['One audience with a real need', true], ["'Everyone, everywhere, everything'", false], ['One metric with a date', true], ['Goals written in invisible ink', false], ['One channel where they gather', true], ['Eleven hashtags as strategy', false]],
      e: 'Cores can be run and measured; fillers decorate a page that will never move.' }),
    ab(l, m, 'i10', { lo: 'Spread a first-month plan budget.', d: 3, xp: 15,
      p: 'Split the ₱500 first-month plan budget across the three items.',
      total: 500, tolerance: 30,
      cats: [['Content props and samples', 100, 200, 130, 180], ['Launch-week group boost', 120, 250, 180, 240], ['Gate flyers', 60, 120, 70, 110]],
      e: 'Samples let people taste the promise, the boost reaches the group, flyers catch the walk home.' }),
  ],
}))());

/* ------------------------------------------------------------------ */
/* 3) New modules                                                      */
/* ------------------------------------------------------------------ */
const newModules = [
  {
    id: 'm3',
    title: 'Promotion and Channels',
    description: 'Get seen: choose promotion that fits your audience, write messages that sell, earn word of mouth and reviews, and run offers with a reason and an end.',
    accent: 'blue',
    lessons: ['mkt-l10-promotion-channels', 'mkt-l11-messages-that-sell', 'mkt-l12-word-of-mouth-reviews', 'mkt-l13-promo-offers-timing'],
    objectives: [
      'Choose channels and offers that fit a specific audience',
      'Write clear, benefit-led messages with a call to action',
      'Turn reviews, referrals and timing into earned promotion',
    ],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: 't-marketing', count: 10 }] },
  },
  {
    id: 'm4',
    title: 'Growing with Data',
    description: 'Grow on purpose: track numbers that lead to decisions, test one change at a time, keep buyers coming back, and pull it together in a one-page marketing plan.',
    accent: 'lavender',
    lessons: ['mkt-l14-metrics-that-matter', 'mkt-l15-test-and-improve', 'mkt-l16-keeping-customers', 'mkt-l17-one-page-plan'],
    objectives: [
      'Track and compare numbers that lead to decisions',
      'Run fair one-change tests and improve weekly',
      'Retain buyers and draft a one-page marketing plan',
    ],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: 't-marketing', count: 10 }] },
  },
];

/* ------------------------------------------------------------------ */
/* 4) Apply patches                                                    */
/* ------------------------------------------------------------------ */
// 4a. Append to existing lessons (in declared order; ids must line up with positions i3..i10).
let appended = 0;
for (const lesson of course.lessons) {
  const add = APPEND[lesson.id];
  if (!add) throw new Error(`no append list for existing lesson ${lesson.id}`);
  if (lesson.questions.length !== 7) throw new Error(`${lesson.id}: expected 7 existing questions, found ${lesson.questions.length}`);
  const built = add(lesson.id, lesson.moduleId);
  if (built.length !== 8) throw new Error(`${lesson.id}: append list must have 8 questions, found ${built.length}`);
  built.forEach((question, k) => {
    const expected = `${lesson.id}-i${k + 3}`;
    if (question.id !== expected) throw new Error(`${lesson.id}: appended id ${question.id} should be ${expected}`);
    lesson.questions.push(question);
  });
  appended += built.length;
}

// 4b. Add new lessons.
for (const lesson of NEW_LESSONS) {
  if (course.lessons.some((l) => l.id === lesson.id)) throw new Error(`lesson ${lesson.id} already exists`);
  if (lesson.questions.length !== 15) throw new Error(`${lesson.id}: expected 15 questions, found ${lesson.questions.length}`);
  course.lessons.push(lesson);
}

// 4c. Modules: add m3 and m4.
const moduleIds = new Set(course.modules.map((m) => m.id));
for (const mod of newModules) {
  if (moduleIds.has(mod.id)) throw new Error(`module ${mod.id} already exists`);
  course.modules.push(mod);
}

// Sanity: global id uniqueness + id/position conventions before writing.
{
  const seen = new Map();
  for (const lesson of course.lessons) {
    lesson.questions.forEach((qq, i) => {
      if (seen.has(qq.id)) throw new Error(`duplicate question id ${qq.id}`);
      seen.set(qq.id, lesson.id);
      if (i >= 5) {
        const expected = qq.type === 'mini_challenge' ? `${lesson.id}-xm1` : `${lesson.id}-i${i - 4}`;
        if (qq.id !== expected) throw new Error(`${lesson.id} index ${i}: id ${qq.id} should be ${expected}`);
      } else if (!qq.id.startsWith(`${lesson.id}-q${i + 1}-`) && qq.id !== `${lesson.id}-q${i + 1}`) {
        throw new Error(`${lesson.id} index ${i}: id ${qq.id} should start ${lesson.id}-q${i + 1}`);
      }
    });
  }
}

writeFileSync(FILE, JSON.stringify(course, null, 2) + '\n');
console.log(`OK: appended ${appended} questions to 9 existing lessons; added ${NEW_LESSONS.length} new lessons and ${newModules.length} modules.`);
console.log(`Total questions now: ${course.lessons.reduce((s, l) => s + l.questions.length, 0)}`);
