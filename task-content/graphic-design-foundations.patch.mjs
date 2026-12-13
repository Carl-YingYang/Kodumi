#!/usr/bin/env node
/**
 * graphic-design-foundations.patch.mjs
 * Expands data/courses/graphic-design-foundations.json:
 *  - Appends interactive questions to each of the 10 existing lessons
 *    (existing questions untouched; ids continue the iN/xm1 convention).
 *  - Adds units m3 (Layouts & Grid Systems) and m4 (Brand Kits & Portfolio)
 *    with 4 new lessons each (gd-l11..gd-l18, 16-17 questions each).
 *  - Writes task-content/graphic-design-foundations-report.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = '/home/z/Kodumi/data/courses/graphic-design-foundations.json';
const REPORT = '/home/z/Kodumi/task-content/graphic-design-foundations-report.json';
const course = JSON.parse(readFileSync(FILE, 'utf8'));
const CID = course.id;
const TOPIC = 't-graphic-design';
const PILOTS = new Set(['gd-l01-what-is-graphic-design', 'gd-l02-visual-hierarchy', 'gd-l03-using-contrast']);

/* ------------------------------ builders ------------------------------ */
function Q(l, type, o) {
  const i = l.questions.length;
  const id = i < 5 ? `${l.id}-q${i + 1}` : (type === 'mini_challenge' ? `${l.id}-xm1` : `${l.id}-i${i - 4}`);
  const q = {
    id, courseId: CID, moduleId: l.moduleId, lessonId: l.id, topicId: TOPIC,
    learningObjective: o.lo, type, difficulty: o.d ?? 1, prompt: o.p, explanation: o.ex,
    xp: o.xp ?? (PILOTS.has(l.id) ? 10 : 12),
  };
  if (o.ans) {
    q.answers = o.ans.map((t, k) => ({ id: `${id}-a${k}`, text: t }));
    q.correctAnswerId = `${id}-a${o.c ?? 0}`;
  }
  Object.assign(q, typeof o.x === 'function' ? o.x(id) : (o.x ?? {}));
  l.questions.push(q);
  return q;
}
const lazy = (fn) => (...a) => (a[0] && Array.isArray(a[0].questions)) ? fn(...a) : ((l) => fn(l, ...a));

const tf = lazy((l, p, v, lo, ex, d = 1) => Q(l, 'true_false', { p, v, lo, ex, d, x: { correctAnswer: v } }));
const wb = lazy((l, sentence, bank, c, lo, ex, d = 2) => Q(l, 'word_bank', {
  p: 'Complete the sentence.', lo, ex, d,
  x: (id) => ({ sentence, bank: bank.map((t, k) => ({ id: `${id}-w${k}`, text: t })), correctWordIds: [`${id}-w${c}`] }),
}));
const mp = lazy((l, p, pairs, lo, ex, d = 2) => Q(l, 'match_pairs', {
  p, lo, ex, d,
  x: (id) => {
    const n = pairs.length;
    const left = pairs.map(([t], k) => ({ id: `${id}-l${k}`, text: t }));
    const right = [...pairs].reverse().map(([, r], k) => ({ id: `${id}-r${k}`, text: r }));
    const correctPairs = pairs.map((_, k) => ({ leftId: `${id}-l${k}`, rightId: `${id}-r${n - 1 - k}` }));
    return { left, right, correctPairs };
  },
}));
const pf = lazy((l, emoji, caption, scene, ans, c, lo, ex, d = 1) => Q(l, 'picture_flashcard', {
  p: 'Which term matches the picture?', ans, c, lo, ex, d, x: { emoji, caption, scene },
}));
const scn = lazy((l, p, role, ans, c, cons, lo, ex, d = 2) => Q(l, 'scenario_choice', {
  p, ans, c, lo, ex, d,
  x: (id) => ({ scenario: p, role, consequences: Object.fromEntries(ans.map((_, k) => [`${id}-a${k}`, cons[k]])) }),
}));
const sb = lazy((l, p, buckets, items, lo, ex, d = 2) => Q(l, 'sort_buckets', {
  p, lo, ex, d,
  x: (id) => ({
    buckets: buckets.map((t, k) => ({ id: `${id}-b${k}`, label: t })),
    items: items.map(([t, b], k) => ({ id: `${id}-t${k}`, text: t, bucketId: `${id}-b${b}` })),
  }),
}));
const os = lazy((l, p, steps, lo, ex, d = 2) => Q(l, 'order_steps', {
  p, lo, ex, d,
  x: (id) => ({ steps: steps.map((t, k) => ({ id: `${id}-s${k}`, text: t })), correctOrder: steps.map((_, k) => `${id}-s${k}`) }),
}));
const cr = lazy((l, from, text, options, c, cons, lo, ex, d = 2) => Q(l, 'chat_reply', {
  p: `${from}: "${text}"`, lo, ex, d,
  x: (id) => ({
    messages: [{ from, text }],
    options: options.map((t, k) => ({ id: `${id}-o${k}`, text: t })),
    correctAnswerId: `${id}-o${c}`,
    consequences: Object.fromEntries(options.map((_, k) => [`${id}-o${k}`, cons[k]])),
  }),
}));
const sw = lazy((l, p, leftLabel, rightLabel, cards, lo, ex, d = 1) => Q(l, 'swipe_cards', {
  p, lo, ex, d,
  x: (id) => ({ leftLabel, rightLabel, cards: cards.map(([t, ok], k) => ({ id: `${id}-c${k}`, text: t, correct: ok })) }),
}));
const si = lazy((l, p, chunks, lo, ex, d = 2) => Q(l, 'spot_the_issue', {
  p, lo, ex, d,
  x: (id) => ({ chunks: chunks.map(([t, iss], k) => ({ id: `${id}-ch${k}`, text: t, isIssue: iss })) }),
}));
const ab = lazy((l, p, total, cats, targets, lo, ex, d = 3) => Q(l, 'allocate_budget', {
  p, lo, ex, d,
  x: (id) => ({
    currencyLabel: '₱', total, tolerance: 0,
    categories: cats.map(([label, min, max], k) => ({ id: `${id}-c${k}`, label, min, max })),
    target: Object.fromEntries(cats.map((_, k) => [`${id}-c${k}`, targets[k]])),
  }),
}));
const vc = lazy((l, p, options, correctIdx, lo, ex, d = 2) => Q(l, 'visual_compare', {
  p, lo, ex, d,
  x: (id) => ({
    options: options.map((o, k) => ({ id: `${id}-o${k + 1}`, label: o.label, spec: o.spec })),
    correctAnswerId: `${id}-o${correctIdx + 1}`,
  }),
}));

const L = (id) => course.lessons.find((x) => x.id === id);
if (!L('gd-l01-what-is-graphic-design')) throw new Error('course load failed');
// Snapshot of questions that already existed (never modified, only appended to).
const PREEXISTING = new Set(course.lessons.flatMap((l) => l.questions.map((q) => q.id)));
if (course.lessons.some((l) => l.questions.some((q) => !PREEXISTING.has(q.id)))) {
  throw new Error('course file already patched - restore the original before re-running');
}

/* ------------------- appends: m1 pilot lessons ------------------- */
// l01 ends scenario_choice; append pf, mp, tf, wb, sw, cr -> 16q
{
  const l = L('gd-l01-what-is-graphic-design');
  pf(l, '🖼️', 'barangay fiesta poster', 'coral', ['Poster', 'Palette', 'Grid', 'Font'], 0,
    'Connect the picture to the word poster.', 'A poster is one message arranged so people read it in seconds.');
  mp(l, 'Match each design word to its meaning.', [
    ['Hierarchy', 'first, second, third reading order'],
    ['Contrast', 'difference that makes things pop'],
    ['Alignment', 'clean shared edges'],
    ['White space', 'breathing room around elements'],
  ], 'Recall the four starter terms.', 'These four words power almost every design decision you will make.');
  tf(l, 'Design is decoration with no purpose.', false,
    'Define design as purposeful communication.', 'Design is communication made visual - every choice does a job.', 1);
  wb(l, 'Good design makes people understand and ___.', ['act', 'sleep', 'argue', 'guess'], 0,
    'Define the goal of a design.', 'A design works when people understand the message and do something.');
  sw(l, 'Strong or weak design choice?', 'Weak choice', 'Strong choice', [
    ['Price big enough to read', true],
    ['Five fonts on one flyer', false],
    ['Message first, decoration second', true],
    ['Gray text on gray background', false],
    ['One clear call to action', true],
  ], 'Rate common design choices.', 'Readability, restraint and one message make designs strong.');
  cr(l, 'Tita Nena', 'Anak, ang ganda ng fiesta poster, pero bakit parang maluwag may bakanteng parte?', [
    'Those gaps guide the eye', 'Paki-fill lahat ng space', 'Gawing mas maliit lahat',
  ], 0, [
    'White space is not waste - it points readers to the message.',
    'Filling every gap buries the message in noise.',
    'Shrinking everything makes it harder to read, not better.',
  ], 'Defend white space to a client.', 'White space guides the eye; explain it kindly and confidently.', 2);
}

// l02 ends true_false; append pf, sb, mp, wb, cr, sw -> 16q
{
  const l = L('gd-l02-visual-hierarchy');
  pf(l, '🔤', 'big title, small details', 'sky', ['Hierarchy', 'Gradient', 'Balance', 'Texture'], 0,
    'Name the concept shown by size steps.', 'Big first, small later - that size ladder is visual hierarchy.');
  sb(l, 'Sort: what does the eye read first?', ['Reads first', 'Reads later'], [
    ['Store name in huge bold type', 0],
    ['Price in giant red numbers', 0],
    ['Tiny terms and conditions', 1],
    ['Fine-print expiry date', 1],
  ], 'Rank elements by visual weight.', 'Huge and bold reads first; tiny and pale reads last.');
  mp(l, 'Match each element to its hierarchy job.', [
    ['Title', 'grabs attention first'],
    ['Details', 'support after the hook'],
    ['Call to action', 'tells what to do next'],
    ['Background', 'stays quiet behind all'],
  ], 'Map elements to hierarchy roles.', 'Every element has one job in the reading order.');
  wb(l, 'Size, weight and ___ all signal importance.', ['color', 'weather', 'sadness', 'noodles'], 0,
    'Recall the tools of hierarchy.', 'Size, weight and color shout louder than plain small text.');
  cr(l, 'Kuya Jun', 'Pare, lahat ng text sa flyer ko pareho ang laki. Bakit daw malito mga tao?', [
    'Gawing pinakamalaki ang title', 'I-small lahat para pantay', 'Dagdagan ng fonts',
  ], 0, [
    'One biggest element becomes the entry point of the eye.',
    'Equal size gives no entry point, so eyes wander.',
    'More fonts add noise, not order.',
  ], 'Coach a teammate on size priority.', 'Give the eye one door: make the most important thing the biggest.', 2);
  sw(l, 'Is this a focal point?', 'Nope', 'Yes!', [
    ['One giant 50% OFF', true],
    ['Six equally bold headlines', false],
    ['Model looking at the product', true],
    ['Every price the same size', false],
    ['Arrow pointing to the booth', true],
  ], 'Spot real focal points.', 'A focal point is one element that clearly wins attention.');
}

// l03 ends scenario_choice; append pf, mp, tf, wb, sw, cr -> 17q
{
  const l = L('gd-l03-using-contrast');
  pf(l, '⬛', 'dark text on light tarp', 'mint', ['Contrast', 'Gradient', 'Balance', 'Pattern'], 0,
    'Name the effect of dark on light.', 'Strong value difference is contrast - it makes text readable.');
  mp(l, 'Match each contrast move to its partner.', [
    ['Light background', 'pairs with dark text'],
    ['Big title', 'contrasts small details'],
    ['Bold weight', 'contrasts thin body text'],
    ['Warm accent', 'contrasts cool background'],
  ], 'Recall how contrast pairs work.', 'Contrast always needs two clearly different partners.');
  tf(l, 'Low-contrast text is fine if the design looks pretty.', false,
    'Judge weak contrast honestly.', 'If people squint, the design fails no matter how pretty it is.', 2);
  wb(l, 'Contrast is the ___ that makes things pop.', ['difference', 'discount', 'distance', 'dessert'], 0,
    'Define contrast in one word.', 'Contrast means difference - the bigger and clearer, the better.');
  sw(l, 'Readable under the sun?', 'Unreadable', 'Readable', [
    ['Black text on white tarp', true],
    ['Light yellow on cream', false],
    ['White on dark navy', true],
    ['Pastel pink on pastel peach', false],
    ['Huge bold red on cream', true],
  ], 'Sort outdoor-readable pairings.', 'Strong value contrast survives sunlight; close tones melt.');
  cr(l, 'Lola Bebing', 'Apo, ang price list ko hindi ko mabasa sa ilaw ng kandila. Anong gagawin?', [
    'Darken text, lighten background', 'I-italicize para elegant', 'Dagdagan ng design elements',
  ], 0, [
    'Bigger, darker text on a lighter ground fixes low contrast.',
    'Italics change style, not readability.',
    'More decoration competes with the message.',
  ], 'Fix a low-contrast price list.', 'Contrast first: dark text, light ground, generous size.', 2);
}

/* ------------------- appends: m2 lessons (i3+) ------------------- */
// l04 ends sort_buckets; append pf, wb, mp, tf, sw, cr, scn, os, si -> 16q
{
  const l = L('gd-l04-color-theory');
  pf(l, '🎨', 'fruit stall palette', 'yellow', ['Palette', 'Grid', 'Margin', 'Cropping'], 0,
    'Name the chosen set of colors.', 'A palette is a small set of colors picked on purpose.');
  wb(l, 'Opposite colors on the color wheel are called ___ colors.', ['complementary', 'primary', 'neutral', 'pastel'], 0,
    'Define complementary colors.', 'Opposites on the wheel, like red and green, make each other pop.');
  mp(l, 'Match each color to its common message.', [
    ['Warm red', 'hunger and urgency'],
    ['Cool blue', 'calm and trust'],
    ['Sunny yellow', 'cheerful and alert'],
    ['Fresh green', 'health and nature'],
  ], 'Connect colors to feelings.', 'Color temperature sends a mood before anyone reads a word.');
  tf(l, 'Using five bright colors makes a design clearer.', false,
    'Restrain the palette.', 'Too many colors fight each other; two or three speak clearly.');
  sw(l, 'Fits a milk tea promo?', 'Skip', 'Use it', [
    ['Pastel pink and cream', true],
    ['Muddy brown-gray palette', false],
    ['Warm caramel and milk white', true],
    ['Neon green on neon pink', false],
    ['Soft lavender and peach', true],
  ], 'Judge palettes for a milk tea brand.', 'Milky, soft palettes taste like milk tea; muddy or neon ones do not.');
  cr(l, 'Ate Riza', 'Plant shop ko po. Anong kulay dapat ng posts ko sa IG?', [
    'Leafy greens plus white', 'Rainbow lahat ng posts', 'Black and dark red',
  ], 0, [
    'Greens say plants; white keeps prices readable.',
    'Rainbow posts look like different shops every week.',
    'Dark red reads like a sale warning, not a leafy brand.',
  ], 'Pick colors that fit the product.', 'Let the product suggest the palette; nature sells green.', 2);
  scn(l, 'Barangay clean-up drive poster - which palette fits?', 'Barangay SK designer', [
    'Green and white, one accent', 'Neon pink all over', 'Every color of the rainbow',
  ], 0, [
    'Green says clean environment; white keeps it readable.',
    'Neon pink says party, not clean-up drive.',
    'Rainbow palettes bury the message in noise.',
  ], 'Choose a fitting palette for a cause.', 'Match palette to message: environment reads green and clean.', 2);
  os(l, 'Order the steps of choosing a palette.', [
    'Know the message and audience',
    'Pick one main color',
    'Add a supporting color',
    'Choose a neutral background',
    'Test one accent for emphasis',
  ], 'Sequence the palette recipe.', 'Message first, then main color, support, neutral, accent.');
  si(l, 'Tap the color problem in this clean-up poster.', [
    ['CLEAN-UP DAY in strong green', false],
    ['title in light yellow on white paper', true],
    ['Saturday, 8 AM, Covered Court', false],
    ['details in dark blue, easy to read', false],
  ], 'Spot the failing color pairing.', 'Light yellow on white is nearly invisible - contrast saves messages.');
}

// l05 ends match_pairs; append pf, wb, sb, tf, vc, cr, sw, si, scn -> 16q
{
  const l = L('gd-l05-typography-pairing');
  pf(l, '🔤', 'bold title, simple body', 'lavender', ['Typography', 'Palette', 'Budget', 'Exporting'], 0,
    'Name the craft of choosing type.', 'Typography is how type carries the voice of the message.');
  wb(l, 'Stick to two ___ so the layout stays calm.', ['fonts', 'photos', 'borders', 'stickers'], 0,
    'Recall the two-font rule.', 'Two fonts can contrast; five fonts collide.');
  sb(l, 'Sort: serif or sans-serif job?', ['Serif use', 'Sans-serif use'], [
    ['Elegant wedding invite title', 0],
    ['Formal government certificate', 0],
    ['Casual IG sale post', 1],
    ['Clean app interface text', 1],
  ], 'Classify serif and sans-serif uses.', 'Serif reads formal and classic; sans-serif reads modern and casual.');
  tf(l, 'Three or more fonts in one design usually look messy.', true,
    'Confirm the font-count rule.', 'Each extra font adds a new voice; two already give contrast.');
  vc(l, 'Which flyer pairs its fonts well?', [
    { label: 'Flyer A', spec: { layout: 'poster', bg: '#3a3f6b', fg: '#fff6e6', accent: '#f2c14e', title: 'BIG SALE NGAYON', body: 'Rice ₱45 · Sardines ₱28', contrast: 'high', bodyScale: 1 } },
    { label: 'Flyer B', spec: { layout: 'poster', bg: '#8f8a94', fg: '#c9c4c8', accent: '#e3b9a0', title: 'BIG SALE NGAYON', body: 'Rice ₱45 · Sardines ₱28', contrast: 'low', bodyScale: 1.8 } },
  ], 0, 'See a strong type pairing.', 'A big bold title over quiet body text is a working pair.');
  cr(l, 'Coach Mau', 'Pwede five fonts sa tarp ni Lola para mas festive? Sayang yung downloaded fonts ko!', [
    'Two fonts max, tama na', 'I-upload lahat ng five', 'Palitan ng emoji lahat',
  ], 0, [
    'Two fonts give contrast without the chaos.',
    'Five font voices on one tarp = visual noise.',
    'Emojis cannot replace real type hierarchy.',
  ], 'Hold the two-font line politely.', 'Offer contrast with weight and size, not with more fonts.', 2);
  sw(l, 'Does the font fit the job?', 'Mismatch', 'Fits', [
    ['Brush script for a spa promo', true],
    ['Comic font for a funeral program', false],
    ['Clean sans for a delivery app', true],
    ['Gothic blackletter for a kids party', false],
    ['Elegant serif for wedding invitations', true],
  ], 'Judge font personality fits.', 'Fonts carry personality - match it to the occasion.');
  si(l, 'Tap the typography problems on this menu board.', [
    ['LUGAWAN NI ALING ROSA in bold slab', false],
    ['body text in curly script, hard to scan', true],
    ['prices in tiny italic serif', true],
    ['open hours in clean bold sans', false],
  ], 'Spot font misuse in a real menu.', 'Curly scripts and tiny italics slow readers; bold sans keeps lines scannable.');
  scn(l, 'Lola turns 80. The family wants "lahat ng magagandang fonts" on the tarp.', 'Family designer', [
    'Elegant serif title, simple sans details', 'All five favorite fonts together', 'Smallest text possible to fit more',
  ], 0, [
    'One elegant voice for the title, one quiet partner for details.',
    'Five fonts make a birthday tarp look like a ransom note.',
    'Tiny text fails lola and the lolas in the audience.',
  ], 'Apply the pairing recipe under pressure.', 'Honor the request by choosing elegant - not by piling fonts.');
}

// l06 ends word_bank; append pf, tf, sb, mp, cr, sw, os, si, scn -> 16q
{
  const l = L('gd-l06-alignment-spacing');
  pf(l, '📏', 'even edges, calm layout', 'mint', ['Margin', 'Gradient', 'Font', 'Logo'], 0,
    'Name the empty frame around content.', 'Margins are the quiet frame that makes content breathe.');
  tf(l, 'White space means wasted space.', false,
    'Debunk the white-space myth.', 'White space is a tool - it points the eye and calms the page.');
  sb(l, 'Sort: aligned or misaligned?', ['Aligned', 'Misaligned'], [
    ['Titles share one left edge', 0],
    ['Photos line up on the same top line', 0],
    ['A block drifting off the column', 1],
    ['Random centered line in a left list', 1],
  ], 'Classify alignment states.', 'Shared edges read as tidy; stray blocks read as mistakes.');
  mp(l, 'Match each spacing term to its meaning.', [
    ['Gutter', 'gap between columns'],
    ['Leading', 'space between text lines'],
    ['Margin', 'empty frame around the page'],
    ['Padding', 'space inside a box around its text'],
  ], 'Name the invisible spacing parts.', 'Each gap has a name and a job in a tidy layout.');
  cr(l, 'Boss Ding', 'Bakit dikit-dikit sa gilid ng tarp yung texts mo? Halos tabas na!', [
    'Add margins and a safe zone', 'Ganyan talaga yan, iwan mo', 'Palakihin pa ang texts',
  ], 0, [
    'Margins keep text away from trim lines where cutters bite.',
    'Edge-hugging text risks getting sliced off in printing.',
    'Bigger text with no margin just gets cut bigger.',
  ], 'Fix edge crowding before printing.', 'Pull content inside a safe margin before sending to print.', 2);
  sw(l, 'Tidy or messy?', 'Messy', 'Tidy', [
    ['Items snap to one left edge', true],
    ['One element ignores the grid', false],
    ['Even gaps between cards', true],
    ['Text touching the tarp edge', false],
    ['Columns share the same gutter', true],
  ], 'Rate alignment habits.', 'Consistent edges and even gaps are the hallmarks of tidiness.');
  os(l, 'Order the steps to clean up a messy menu board.', [
    'Set the margins first',
    'Snap items to one column',
    'Make the gaps even',
    'Group related items',
    'Step back and check edges',
  ], 'Sequence a cleanup workflow.', 'Margins, column, gaps, grouping, then a final edge check.');
  si(l, 'Tap the alignment problems on this school flyer.', [
    ['CLUB FAIR header centered nicely', false],
    ['price list touching the poster edge', true],
    ['items aligned in two neat columns', false],
    ['one stray item floating below the column', true],
  ], 'Spot misaligned elements.', 'Edge-hugging and stray blocks break the quiet order of a layout.');
  scn(l, 'Barangay health day flyer looks cramped and chaotic. What is the fix?', 'SK volunteer', [
    'Add breathing room, cut extra items', 'Shrink everything to fit more', 'Add three more colors',
  ], 0, [
    'Space plus fewer items instantly reads as organized.',
    'Smaller everything becomes harder to read, not tidier.',
    'More colors multiply the chaos.',
  ], 'Choose space over cramming.', 'When in doubt, remove and space out - clutter is the problem.');
}

// l07 ends visual_compare; append pf, wb, sb, tf, mp, cr, sw, si, scn -> 16q
{
  const l = L('gd-l07-composition-balance');
  pf(l, '🖼️', 'one hero image, quiet sides', 'coral', ['Focal point', 'Palette', 'Gutter', 'Template'], 0,
    'Name the first landing spot of the eye.', 'A composition is built around one clear focal point.');
  wb(l, 'Every layout needs one clear ___ point.', ['focal', 'rainbow', 'second', 'corner'], 0,
    'Recall the focal point rule.', 'One focal point leads; two or more compete and confuse.');
  sb(l, 'Sort: which balance is which?', ['Symmetrical', 'Asymmetrical'], [
    ['Logo mirrored left and right', 0],
    ['Formal certificate with centered lines', 0],
    ['Big photo left, text block right', 1],
    ['Bold title balanced by a stamp opposite', 1],
  ], 'Classify symmetrical and asymmetrical balance.', 'Mirroring is symmetrical; offset weights can still balance.');
  tf(l, 'Asymmetrical layouts are always unbalanced.', false,
    'Debunk the symmetry myth.', 'Asymmetry balances by weight and position, not by mirroring.');
  mp(l, 'Match each composition term to its meaning.', [
    ['Balance', 'visual weight feels even'],
    ['Focal point', 'first place the eye lands'],
    ['Tension', 'elements that feel about to tip'],
    ['Composition', 'how all parts sit together'],
  ], 'Recall composition vocabulary.', 'Balance, focal point and tension describe how weight sits on the page.');
  cr(l, 'Ninang Joy', 'Parang natatumba yung design - ang bigat ng kaliwa, bakante ang kanan. Ano gawin?', [
    'Move one element to the right', 'Gawing lahat kaliwa din', 'Burahin lahat at ulet',
  ], 0, [
    'Shifting weight across the middle restores balance.',
    'Piling more weight on one side tips it further.',
    'Starting over ignores an easy rebalancing fix.',
  ], 'Rebalance an off-kilter layout.', 'Balance means distributing visual weight across the whole frame.', 2);
  sw(l, 'Does it balance?', 'Tips over', 'Balanced', [
    ['Logo dead center, even sides', true],
    ['All elements piled bottom-left', false],
    ['Big star top-right balanced by text bottom-left', true],
    ['Footer heavier than the giant header', false],
    ['Photo centered with quiet margins', true],
  ], 'Judge balance at a glance.', 'Even weight feels calm; one-sided piles feel like they will slide.');
  si(l, 'Tap the balance problems in this fiesta concert tarp.', [
    ['FIESTA CONCERT title big at top center', false],
    ['all text crammed into the bottom-left corner', true],
    ['band photo fills the top half', false],
    ['one lone date floating on the empty right', true],
  ], 'Spot one-sided weight.', 'Corner piles and lonely floaters make layouts feel like they tip.');
  scn(l, 'The barangay anniversary tarp looks like it is falling to the left. Best fix?', 'Design committee member', [
    'Rebalance weight across the middle', 'Add more items to the left', 'Rotate the whole design',
  ], 0, [
    'Move or resize elements until weight sits evenly.',
    'More left-side weight makes the tip worse.',
    'Rotation does not fix lopsided weight.',
  ], 'Fix imbalance deliberately.', 'Diagnose where the weight sits, then distribute it.');
}

// l08 ends match_pairs; append pf, wb, sb, tf, sw, cr, os, si, scn -> 16q
{
  const l = L('gd-l08-readability-accessibility');
  pf(l, '👀', 'readable from three meters', 'sky', ['Readability', 'Palette', 'Budget', 'Workflow'], 0,
    'Name the quality of easy reading.', 'Readability is how effortlessly people can read your text.');
  wb(l, 'Small text needs a ___ background to stay readable.', ['plain', 'patterned', 'rainbow', 'mirrored'], 0,
    'Choose backgrounds that support text.', 'Busy backgrounds fight small text; plain ones let it breathe.');
  sb(l, 'Sort: easy or hard to read?', ['Easy to read', 'Hard to read'], [
    ['Dark text on light background', 0],
    ['Short lines with normal spacing', 0],
    ['Light gray text on white', 1],
    ['Text over a busy photo', 1],
  ], 'Classify readability conditions.', 'Strong contrast and calm backgrounds make reading effortless.');
  tf(l, 'If color is the only clue, colorblind viewers may miss the message.', true,
    'Recall the color-only rule.', 'Always add a second clue: icon, label or position.');
  sw(l, 'Accessible or excluding?', 'Excludes', 'Includes', [
    ['Red and green as the only labels', false],
    ['Icon plus color for status', true],
    ['Big bold labels on buttons', true],
    ['Thin script font for warnings', false],
    ['High-contrast text everywhere', true],
  ], 'Rate accessibility habits.', 'Pairs of clues - color plus shape or text - include every viewer.');
  cr(l, 'Teacher Lita', 'Hindi mabasa ng mga estudyante sa likod ang slides ko. Ano gawin?', [
    'Bigger text, fewer words each slide', 'I-add ng dagdag decorations', 'Small font, dagdag slides na lang',
  ], 0, [
    'Larger type with less text reads from every seat.',
    'Decorations compete with the text you want read.',
    'Tiny fonts on more slides repeat the same problem.',
  ], 'Respond to a real readability complaint.', 'Size up, trim down - readability is generous text.', 2);
  os(l, 'Order the readability checklist steps.', [
    'View it from reading distance',
    'Check text size and contrast',
    'Remove text over busy areas',
    'Add icons beside color-only signals',
    'Ask someone else to read it',
  ], 'Sequence a readability check.', 'Distance, contrast, background, second clues, then a fresh pair of eyes.');
  si(l, 'Tap the accessibility failures on this clinic tarp.', [
    ['FREE MEDICINES on Saturday in big bold', false],
    ['clinic hours in six-point script', true],
    ['map drawn in dark lines on white', false],
    ['red-only CLOSED stamp for no slots', true],
  ], 'Spot real accessibility failures.', 'Tiny script excludes readers; color-only signals exclude colorblind ones.');
  scn(l, 'Seniors say they cannot read the vaccination schedule tarp from the gate.', 'SK volunteer', [
    'Bigger type, stronger contrast', 'Keep it small, add mirrors', 'Pastel text to look gentle',
  ], 0, [
    'Size and contrast are the two levers of readability.',
    'Mirrors are not a reading strategy.',
    'Pastels lower contrast and make it worse.',
  ], 'Fix readability for real viewers.', 'Design for the weakest eyes in your audience, not the strongest.');
}

// l09 ends visual_compare; append pf, wb, sb, tf, mp, cr, sw, si, scn -> 16q
{
  const l = L('gd-l09-design-workflow');
  pf(l, '📝', 'start with the brief', 'yellow', ['Brief', 'Margin', 'Gradient', 'Portfolio'], 0,
    'Name the document that starts the work.', 'The brief states the goal, audience and must-have details.');
  wb(l, 'The ___ states the goal, audience and details.', ['brief', 'palette', 'margin', 'export'], 0,
    'Define the first workflow step.', 'No brief, no target - the brief anchors every decision.');
  sb(l, 'Sort: early step or final step?', ['Early steps', 'Final steps'], [
    ['Read the brief', 0],
    ['Sketch thumbnails', 0],
    ['Collect photos and details', 0],
    ['Refine after feedback', 1],
    ['Double-check the spelling', 1],
    ['Export the final file', 1],
  ], 'Classify workflow stages.', 'Understanding and exploring come early; polishing and shipping come last.');
  tf(l, 'Sketching thumbnails wastes time before the real design.', false,
    'Defend the thumbnail step.', 'Ten cheap sketches prevent one expensive wrong design.');
  mp(l, 'Match each workflow step to its purpose.', [
    ['Brief', 'defines goal and details'],
    ['Sketch', 'explores ideas fast'],
    ['Draft', 'builds the chosen idea'],
    ['Refine', 'polishes after feedback'],
  ], 'Recall the design workflow.', 'Brief, sketch, draft, refine - the loop that ships good work.');
  cr(l, 'Client Marco', 'Skip na natin yung sketch, diretso gawa na sa Canva para mabilis?', [
    'Quick thumbnails save rework', 'Sige, skip na natin', 'Copy na lang ng random template',
  ], 0, [
    'Ten minutes of sketching beats ten hours of redoing.',
    'Skipping exploration usually costs more time later.',
    'Random templates ignore the brief and the brand.',
  ], 'Explain why sketches come first.', 'Thumbnails are the cheapest place to find the right idea.', 2);
  sw(l, 'Right step or wrong step?', 'Wrong step', 'Right step', [
    ['Ask questions when the brief is unclear', true],
    ['Export before checking the text', false],
    ['Show one refined draft for feedback', true],
    ['Add effects while details are still missing', false],
    ['Sleep on it before final export', true],
  ], 'Rate workflow decisions.', 'Understanding first, polish last - effects before content is backwards.');
  si(l, 'Tap the workflow mistakes in this project recap.', [
    ['Brief collected: event, date, venue, budget', false],
    ['designer started with effects before reading the brief', true],
    ['thumbnails explored in three directions', false],
    ['export finished before the spelling check', true],
  ], 'Spot broken workflow order.', 'Effects before brief and export before checking both skip essential steps.');
  scn(l, 'Kap wants the fiesta tarp "now na" but gave no details. What do you do?', 'Student designer', [
    'Ask three quick questions first', 'Design with placeholder dates', "Copy last year's tarp exactly",
  ], 0, [
    'Date, venue and contact take one minute and save one reprint.',
    'Placeholder dates risk printing wrong information.',
    "Last year's details are probably wrong this year.",
  ], 'Protect the brief under time pressure.', 'Even rushed work starts with the facts that make it correct.');
}

// l10 ends order_steps; append pf, wb, sb, tf, mp, cr, ab, sw, si, scn -> 17q
{
  const l = L('gd-l10-first-design-project');
  pf(l, '🖼️', 'finished school club poster', 'coral', ['Portfolio piece', 'Palette', 'Gutter', 'Template'], 0,
    'Name a finished, showcase-ready design.', 'A finished project becomes the first piece of your portfolio.');
  wb(l, 'Export the design in the ___ the printer requests.', ['format', 'flavor', 'password', 'playlist'], 0,
    'Recall the delivery requirement.', 'Printers need specific formats and sizes - always confirm before export.');
  sb(l, 'Sort: brief item or final checklist?', ['From the brief', 'Final checklist'], [
    ['Event name, date, venue', 0],
    ['Budget and deadline', 0],
    ['Client contact person', 0],
    ['Contrast and margins pass', 1],
    ['Spelling double-checked', 1],
    ['Correct export format', 1],
  ], 'Separate brief facts from exit checks.', 'The brief defines the job; the checklist proves it is done.');
  tf(l, 'You should export the file before checking margins and spelling.', false,
    'Sequence the final checks.', 'Checks come before export - reprints cost more than minutes.');
  mp(l, 'Match each project stage to its action.', [
    ['Kickoff', 'confirm the brief'],
    ['Drafting', 'build one strong direction'],
    ['Review', 'check against the checklist'],
    ['Delivery', 'export and send files'],
  ], 'Sequence a small project.', 'Confirm, build, check, deliver - a small project, done properly.');
  cr(l, 'Tita Malou', 'Anak, tapos na ba? Ipadala mo na kahit hindi pa final, please!', [
    'Send after the final check', 'Send now, fix later', 'Send unfinished with sorry na lang',
  ], 0, [
    'One clean, checked file protects your first client win.',
    'Rushed unfinished files become your reputation.',
    'Sorry does not fix wrong prices on a printed tarp.',
  ], 'Resist shipping an unchecked file.', 'A final check is fifteen minutes; a reprint is a day and money.', 2);
  ab(l, 'Budget ₱800 for printing 20 fun run posters. Allocate it.', 800, [
    ['Printing cost', 400, 600],
    ['Photocopy backups', 100, 200],
    ['Tape and string', 50, 150],
  ], [[500, 500], [200, 200], [100, 100]],
    'Plan a real print budget.', 'Printing takes the biggest share; supplies get small fixed amounts.', 3);
  sw(l, 'Ready to ship?', 'Not yet', 'Ready', [
    ['All brief details present', true],
    ['Two typos in the store name', false],
    ['Margins and contrast checked', true],
    ['Watermark still on the photo', false],
    ['Client approved the colors', true],
  ], 'Judge ship-readiness.', 'Ship means complete, correct, checked and approved.');
  si(l, 'Tap the delivery mistakes in this project handoff.', [
    ["Poster for Bing's Bibingka with the correct store name", false],
    ['price says ₱80 but the brief says ₱90', true],
    ['event date matches the brief', false],
    ['saved as a .txt file instead of a PNG image', true],
  ], 'Spot handoff errors.', 'Wrong numbers and wrong file formats turn finished work into failed work.');
  scn(l, 'Your first paying project is done. What makes it portfolio-worthy?', 'Beginning designer', [
    'Clean export plus one line on goal and result', 'Send all raw drafts and files', 'Only a blurry phone photo',
  ], 0, [
    'A clean file with a goal-and-result line tells the story.',
    'Raw drafts confuse clients about what you actually made.',
    'Blurry photos undersell clean work.',
  ], 'Finish a project into a portfolio piece.', 'Portfolio pieces are finished, clean and explained.');
}

/* ------------------------------ new lessons ------------------------------ */
function newLesson(id, moduleId, title, subtitle, body, cards, objectives, build) {
  const l = { id, moduleId, title, subtitle, intro: { body, cards }, objectives, questions: [] };
  build(l);
  return l;
}

// ---------- gd-l11 grids and columns (pattern A) ----------
course.lessons.push(newLesson(
  'gd-l11-grids-and-columns', 'm3', 'Grids and Columns', 'Invisible lines keep every layout tidy.',
  'Look at a palengke price board with three neat columns: fruits, vegetables, fish. Every price sits in its lane, so a buyer finds "saba ₱40" in two seconds. Now picture the same list painted any which way, each price at a different height and angle. Same information, but now you read everything twice and still miss the fish. A grid is the invisible system of margins, columns and gutters that makes the first board possible. Designers do not draw the grid for decoration; they draw it so every item has a home and every edge agrees. Once the grid is set, placing content becomes fast, and breaking it becomes a loud, deliberate choice.',
  [
    { text: 'A grid splits the page into columns and rows.', icon: 'grid', example: 'Price board: three neat columns.' },
    { text: 'Margins frame the page; gutters split the columns.', icon: 'layers', example: 'Gap between lanes is the gutter.' },
    { text: 'Columns give every item the same home.', icon: 'list' },
    { text: 'Break the grid rarely, and on purpose.', icon: 'flash', example: 'One item spills out for drama.' },
  ],
  ['Set up margins, columns and gutters for any page', 'Use the grid to align content and speed up layout work'],
  (l) => {
    Q(l, 'multiple_choice', { lo: 'Define a layout grid.', d: 1, p: 'What is a grid in layout design?', ex: 'An invisible system of columns and guides that keeps content aligned.', ans: ['Invisible guides of columns and rows', 'A photo filter', 'A printing error', 'A color palette'], c: 0, xp: 10 });
    mp(l, 'Match each grid part to its role.', [
      ['Gutter', 'gap between columns'],
      ['Margin', 'empty frame around the page'],
      ['Column', 'vertical content lane'],
      ['Baseline', 'invisible line text sits on'],
    ], 'Name the parts of a grid.', 'Gutters, margins, columns and baselines form the invisible skeleton.', 1);
    Q(l, 'multiple_choice', { lo: 'Explain why grids help readers.', d: 1, p: 'Why does a 3-column price board work so well?', ex: 'Aligned lanes let buyers scan prices fast without hunting.', ans: ['Prices line up and scan fast', 'It uses more ink', 'Columns confuse buyers', 'It hides the cheapest item'], c: 0, xp: 10 });
    pf(l, '📐', 'columns on a price list', 'lavender', ['Grid', 'Gradient', 'Logo', 'Watermark'], 0,
      'Name the structure under the list.', 'Even columns under content are the grid doing its quiet work.', 1);
    Q(l, 'multiple_choice', { lo: 'Judge when breaking the grid is valid.', d: 2, p: 'When is it OK to break the grid?', ex: 'A deliberate break creates emphasis; accidental breaks just look wrong.', ans: ['Deliberately, to make a focal point', 'Never, under any circumstance', 'Whenever you feel bored', 'To squeeze in more typos'], c: 0, xp: 12 });
    wb(l, 'The ___ is the gap between two columns.', ['gutter', 'margin', 'rainbow', 'title'], 0,
      'Recall the name of the column gap.', 'Gutter is the gap; margin is the frame around everything.', 2);
    tf(l, 'Margins give your content breathing room.', true,
      'Confirm the role of margins.', 'Margins stop content from hugging the edge and getting trimmed.', 1);
    sb(l, 'Sort: grid part or not?', ['Part of the grid', 'Not part of the grid'], [
      ['Gutter', 0], ['Baseline', 0], ['Column', 0],
      ['Emoji sticker', 1], ['Printer cartridge', 1], ['Font choice', 1],
    ], 'Classify grid vocabulary.', 'Gutters, baselines and columns build grids; supplies and styling do not.', 2);
    cr(l, 'Principal Santos', 'I-columns mo lahat ng five para mas sulit ang school menu board?', [
      'Two or three clear columns', 'Five columns, sige po', 'Wala na po, tuloy-tuloy lang',
    ], 0, [
      'Fewer, wider columns keep text readable on a small board.',
      'Five narrow columns force tiny text nobody can read.',
      'No columns at all brings back the chaos you fixed.',
    ], 'Choose a column count that fits the content.', 'Column count follows content: small boards want fewer, wider lanes.', 2);
    sw(l, 'Grid-smart or grid-oops?', 'Grid oops', 'Grid smart', [
      ['Items snap to column edges', true],
      ['Every block a different width', false],
      ['Even gutters throughout', true],
      ['Text crossing into the next column', false],
      ['One item spanning two columns on purpose', true],
    ], 'Rate grid discipline.', 'Snap, keep gutters even; crossing lanes is only smart when it is deliberate.', 1);
    si(l, 'Tap the grid problems on this market board.', [
      ['Header spans the full width neatly', false],
      ['one column drifts past the margin', true],
      ['prices aligned down their column', false],
      ['gutter widths change at random', true],
    ], 'Spot broken grid discipline.', 'Columns that escape margins and uneven gutters break the tidy system.', 2);
    scn(l, 'The barangay evacuation map must be understood in panic mode. How do you lay it out?', 'Barangay designer', [
      'Grid the zones into clear columns', 'Scatter zones artistically', 'Rotate zones to fit more',
    ], 0, [
      'A strong grid means stressed readers find their zone instantly.',
      'Artistic scatter is the worst choice in an emergency.',
      'Rotated zones slow down already-panicked readers.',
    ], 'Apply grids where clarity matters most.', 'The higher the stress, the stricter the grid.', 2);
    os(l, 'Order the steps to set up a grid.', [
      'Measure the page size',
      'Set the margins',
      'Divide the space into columns',
      'Set even gutters',
      'Snap content to the grid',
    ], 'Sequence grid setup.', 'Measure, margin, columns, gutters, then snap the content in.', 2);
    vc(l, 'Which price board follows its grid?', [
      { label: 'Board A', spec: { layout: 'poster', bg: '#fff6e6', fg: '#3a3f6b', accent: '#d9534f', title: 'PALengke PRICE LIST', body: 'Fruits · Vegetables · Fish — three aligned columns', alignment: 'left', contrast: 'high' } },
      { label: 'Board B', spec: { layout: 'poster', bg: '#fff6e6', fg: '#3a3f6b', accent: '#d9534f', title: 'PALengke PRICE LIST', body: 'items at random heights and angles everywhere', contrast: 'low', cluttered: true } },
    ], 0, 'See a grid-aligned layout.', 'Shared lanes and edges read fast; scatter forces re-reading.', 2);
    mp(l, 'Match each grid type to its best use.', [
      ['Manuscript grid', 'long text documents'],
      ['Column grid', 'posters and web pages'],
      ['Modular grid', 'menus and catalogs'],
      ['Baseline grid', 'even rhythm for text lines'],
    ], 'Name grid types and uses.', 'Pick the grid that matches the content you are organizing.', 2);
    tf(l, 'A good grid makes future edits faster.', true,
      'Connect grids to speed.', 'With a grid, new items snap into place without redesigning the page.', 2);
  }
));

// ---------- gd-l12 visual flow (pattern B) ----------
course.lessons.push(newLesson(
  'gd-l12-visual-flow', 'm3', 'Visual Flow Patterns', 'Design the path the eye will take.',
  'Watch someone read a jeepney sign: eyes jump top-left, sweep across, then land wherever the brightest thing pulls them. Good designers plan that jump. Sparse layouts with a few big words follow a Z-pattern: title top-left, key visual across the middle, call to action at the bottom-right where the scan ends. Text-heavy pages like newsletters follow an F-pattern: two strong lines at top, then scanning down the left edge. Flow is built from size steps, arrows, contrast and white space that quietly say "look here first, then here." When every element shouts equally, the eye freezes and reads nothing. Design the door, the hallway and the exit.',
  [
    { text: 'People scan in predictable paths.', icon: 'eye', example: 'Eyes enter top-left first.' },
    { text: 'Z-pattern fits sparse, bold layouts.', icon: 'swap-horizontal', example: 'Tarp: title, photo, CTA.' },
    { text: 'F-pattern fits text-heavy pages.', icon: 'list' },
    { text: 'Put the key action where scanning ends.', icon: 'flag', example: 'ORDER NOW at bottom-right.' },
  ],
  ['Guide the reader with Z and F flow patterns', 'Place key elements along the natural scan path'],
  (l) => {
    Q(l, 'multiple_choice', { lo: 'Define visual flow.', d: 1, p: 'What is visual flow?', ex: 'The planned path the eye takes through a design.', ans: ['The path the eye takes', 'The ink flow of a printer', 'A river beside the plaza', 'The price of tarpaulin'], c: 0, xp: 10 });
    mp(l, 'Match each flow term to its meaning.', [
      ['Z-pattern', 'zigzag across sparse layouts'],
      ['F-pattern', 'scan shape of text-heavy pages'],
      ['Reading gravity', 'eyes start at the top-left'],
      ['Exit point', 'where the call to action sits'],
    ], 'Recall flow vocabulary.', 'Z and F patterns, gravity and exits describe how eyes travel.', 1);
    Q(l, 'multiple_choice', { lo: 'Recall the default entry point.', d: 1, p: 'Where do most viewers look first?', ex: 'Reading gravity pulls the eye to the top-left first.', ans: ['Top-left', 'Bottom-right', 'Dead center', 'Back page'], c: 0, xp: 10 });
    pf(l, '👀', 'eyes follow the big arrow', 'sky', ['Flow', 'Palette', 'Gutter', 'Budget'], 0,
      'Name what the arrow is guiding.', 'Arrows, size and contrast steer the eye along a planned path.', 1);
    Q(l, 'multiple_choice', { lo: 'Place a call to action smartly.', d: 2, p: 'Best spot for "ORDER NOW" on a simple flyer?', ex: 'The Z-pattern ends bottom-right - land the action there.', ans: ['Bottom-right, where the Z ends', 'Top-right corner tiny', 'Under a pile of stickers', 'Nowhere, let them guess'], c: 0, xp: 12 });
    scn(l, 'A barangay feed poster announces free rabies shots. Design the flow.', 'SK designer', [
      'Title top-left, photo middle, CTA bottom-right', 'Everything centered same size', 'CTA first, title last',
    ], 0, [
      'A Z-path takes voters from headline to action smoothly.',
      'Equal shouting means no entry point and no exit.',
      'Action before context reads backwards.',
    ], 'Design a Z-flow for a public notice.', 'Enter top-left, cross the middle, exit at the action.', 2);
    os(l, 'Order the steps to design a clear flow.', [
      'Decide the first thing to read',
      'Place the title at the entry point',
      'Lead the eye with size and arrows',
      'End the path at the call to action',
      'Squint to test the whole path',
    ], 'Sequence flow design.', 'Entry, path, exit, then a squint-test to confirm the route.', 2);
    wb(l, 'The eye naturally starts at the ___-left.', ['top', 'bottom', 'middle', 'back'], 0,
      'Recall reading gravity.', 'Reading gravity: the eye enters top-left in left-to-right cultures.', 1);
    sb(l, 'Sort: which pattern fits which job?', ['Z-pattern job', 'F-pattern job'], [
      ['Fiesta tarp with few big words', 0],
      ['Product flyer with one photo', 0],
      ['News page full of paragraphs', 1],
      ['Long barangay bulletin text', 1],
    ], 'Match patterns to content density.', 'Few elements zigzag in a Z; dense text scans in an F.', 2);
    cr(l, 'Ate Bing', 'Lahat ng benta ko nasa gitna ng post ko, sabi ng suki magulo daw. Anong kulang?', [
      'A path: title, photo, price, order', 'I-double ang emojis sa gitna', 'Tanggalin lahat ng spaces',
    ], 0, [
      'Give the eye a door, a hallway and an exit to the order.',
      'More emojis in the middle add noise, not direction.',
      'Removing spacing flattens the path completely.',
    ], 'Coach flow for an online shop post.', 'Title, visual, price, then order button - that is a path.', 2);
    sw(l, 'Flow helper or flow killer?', 'Flow killer', 'Flow helper', [
      ['Big arrow toward the order form', true],
      ['Four CTAs shouting at once', false],
      ['Size steps from title to details', true],
      ['Price floating at a random spot', false],
      ['White space guiding the path', true],
    ], 'Rate flow decisions.', 'One path, sized steps and calm space help; competing shouts kill flow.', 1);
    tf(l, 'Every element should shout equally to be seen.', false,
      'Reject equal shouting.', 'Equal weight equals no path; hierarchy is what makes flow possible.', 1);
    si(l, 'Tap the flow failures in this sale poster.', [
      ['Title big at top-left', false],
      ['price hidden bottom-left in pale gray', true],
      ['arrow leads to the order number', false],
      ['five competing bright badges across the middle', true],
    ], 'Spot flow breakers.', 'A weak, misplaced price and mid-page badge pile both derail the path.', 2);
    mp(l, 'Match each flow checkpoint to its tool.', [
      ['Entrance', 'strongest contrast at top-left'],
      ['Path', 'size steps and arrows'],
      ['Exit', 'call to action placement'],
      ['Detour', 'accidental bright element'],
    ], 'Map flow checkpoints to tools.', 'Entrance, path, exit - and remove anything that detours the eye.', 2);
    vc(l, 'Which poster guides the eye in one clean path?', [
      { label: 'Poster A', spec: { layout: 'poster', bg: '#3a3f6b', fg: '#fff6e6', accent: '#f2c14e', title: 'FREE RABIES SHOTS', body: 'Saturday 9 AM → Covered Court → Bring pets leashed', alignment: 'left', contrast: 'high' } },
      { label: 'Poster B', spec: { layout: 'poster', bg: '#3a3f6b', fg: '#fff6e6', accent: '#f29aa0', title: 'FREE RABIES SHOTS', body: 'five badges, two arrows, four fonts, zero path', contrast: 'medium', cluttered: true } },
    ], 0, 'See one clean visual path.', 'A quiet background with stepped emphasis reads in one sweep.', 2);
    tf(l, 'Squinting at your design reveals its true flow.', true,
      'Recall the squint test.', 'Squinting blurs details and exposes what really leads the eye.', 2);
  }
));

// ---------- gd-l13 formats and sizes (pattern A + budget) ----------
course.lessons.push(newLesson(
  'gd-l13-formats-and-sizes', 'm3', 'Formats and Sizes', 'Right design, right size, every time.',
  'Ate Riza ordered a fiesta tarpaulin, then asked for "the same design" as her Instagram post. Problem: the tarp is 3 by 5 feet, read from across the street, while her post is a square 1080 by 1080 screen image read at arm length. Same brand, completely different jobs. Every format carries rules: tarpaulins need huge type, bleed edges and a safe zone because printers trim and grommets bite corners; feed posts need square crops where faces stay inside; stories run tall at 9:16; covers get cropped by the app on phones. Designing at the final size with the final proportions keeps text predictable, faces visible and nothing important cut off. Ask the size first, design second.',
  [
    { text: 'Every job has a size and shape.', icon: 'image', example: 'Tarp 3x5 ft, post 1080 square.' },
    { text: 'Safe zones keep edges intact.', icon: 'shield-checkmark', example: 'Printers trim a few millimeters.' },
    { text: 'Square feeds, tall stories, wide covers.', icon: 'albums' },
    { text: 'Export at the size the printer asks.', icon: 'document-text', example: 'Full size, PNG or PDF.' },
  ],
  ['Match formats to their print and screen jobs', 'Protect vital content with safe zones and correct exports'],
  (l) => {
    Q(l, 'multiple_choice', { lo: 'Explain designing at final size.', d: 1, p: 'Why design at the final size from the start?', ex: 'Final size keeps type predictable and nothing gets cut or stretched.', ans: ['Text scales predictably, nothing gets cut', 'Files become automatically pretty', 'It saves money on ink', 'It hides the safe zone'], c: 0, xp: 10 });
    mp(l, 'Match each format to its job.', [
      ['3x5 ft tarpaulin', 'big print read from afar'],
      ['1080x1080 feed post', 'square social image'],
      ['Story frame', 'tall 9:16 screen design'],
      ['Cover banner', 'wide header image'],
    ], 'Recall common formats.', 'Tarp, square, story, cover - each has its own canvas rules.', 1);
    Q(l, 'multiple_choice', { lo: 'Define the safe zone.', d: 1, p: 'What is a safe zone?', ex: 'Vital text stays inside the safe zone so trimming cannot eat it.', ans: ['Area where vital text must stay', 'Where you put stickers', 'The center pixel only', 'A free trial area'], c: 0, xp: 10 });
    pf(l, '🖼️', 'tarp for the fiesta stage', 'coral', ['Format', 'Palette', 'Font', 'Gradient'], 0,
      'Name the size-and-shape decision.', 'Choosing the right format is the first decision of every job.', 1);
    Q(l, 'multiple_choice', { lo: 'Predict what stretching breaks.', d: 2, p: 'Your square post gets stretched into a wide cover. What breaks?', ex: 'Stretched canvases distort text and faces, then crops cut the rest.', ans: ['Text and faces stretch, edges crop', 'The colors become brighter', 'Nothing ever changes', 'The file prints itself'], c: 0, xp: 12 });
    wb(l, 'Keep vital text inside the ___ zone.', ['safe', 'gray', 'corner', 'fun'], 0,
      'Recall the protective area.', 'The safe zone protects text from trimming and grommets.', 1);
    sb(l, 'Sort: print job or screen job?', ['Print job', 'Screen job'], [
      ['Barangay tarpaulin', 0], ['Wedding invitations', 0], ['Palengke flyers', 0],
      ['Instagram sale post', 1], ['Facebook cover photo', 1], ['TikTok story frame', 1],
    ], 'Classify formats by medium.', 'Tarpaulins, invites and flyers print; posts, covers and stories screen.', 2);
    tf(l, 'Bigger file size always means a better design.', false,
      'Debunk the size-quality myth.', 'Good design is fit for purpose, not measured in megabytes.', 1);
    scn(l, 'Kuya Romy printed the tarp 2x3 ft but you designed 3x5 ft. What went wrong first?', 'Student designer', [
      'The exact size was never confirmed', 'The colors were too bright', 'The font was too modern',
    ], 0, [
      'Size confirmation comes before any designing.',
      'Brightness never changes a canvas size.',
      'Font style cannot resize a tarpaulin.',
    ], 'Confirm size before designing.', 'Ask the exact final size first; it shapes every decision after.', 2);
    os(l, 'Order the steps before sending to the printer.', [
      'Confirm the final size',
      'Add bleed and a safe zone',
      'Check text stays inside the safe area',
      'Export PNG or PDF at full size',
      'Send the file with the size noted',
    ], 'Sequence the print handoff.', 'Confirm, bleed, check, export, send - no surprises at the print shop.', 2);
    cr(l, 'Printing shop Kuya Romy', 'Anong exact size ng tarp mo? I-state mo na buo, hindi ako manghuhula.', [
      '3x5 feet plus bleed, full size', 'Bahala na po kayo', 'Small lang po, kahit ano',
    ], 0, [
      'Exact size plus bleed means a correct, clean print.',
      "Leaving size to the shop risks a wrong-shaped tarp.",
      'Vague sizes get vague results.',
    ], 'Give printers exact specifications.', 'Printers need exact size, bleed and format - state them plainly.', 2);
    sw(l, 'Does the format fit the job?', 'Mismatch', 'Fits', [
      ['Square post for a product shot', true],
      ['Story frame for a long menu', false],
      ['Wide cover for a shop banner', true],
      ['Tiny 300px image blown up to tarp size', false],
      ['A4 flyer for handouts', true],
    ], 'Judge format fits.', 'Match canvas shape to viewing distance and content length.', 1);
    si(l, 'Tap the sizing mistakes in this online shop post.', [
      ['logo sits inside the safe margins', false],
      ['caption text touches the very edge', true],
      ['square canvas with the product centered', false],
      ['price sticker half-cut at the corner', true],
    ], 'Spot format mistakes.', 'Edge-touching text and corner-cut stickers both break safe-zone rules.', 2);
    mp(l, 'Match each print term to its meaning.', [
      ['Bleed', 'extra edge that gets trimmed'],
      ['Safe zone', 'keep vital text here'],
      ['Aspect ratio', 'width to height proportion'],
      ['Resolution', 'pixels per inch of detail'],
    ], 'Recall format vocabulary.', 'Bleed, safe zone, ratio and resolution decide print quality.', 2);
    ab(l, 'Budget ₱1,500 for the fiesta tarpaulin job. Allocate it.', 1500, [
      ['Design and layout fee', 300, 400],
      ['Tarp printing 3x5 ft', 900, 1100],
      ['Eyelets and installation', 150, 250],
    ], [[350, 350], [1000, 1000], [150, 150]],
      'Plan a real tarpaulin budget.', 'Printing dominates the budget; design and install take smaller shares.', 3);
    vc(l, 'Which post survives being shown wide and cropped?', [
      { label: 'Post A', spec: { layout: 'photo-frame', bg: '#fff6e6', fg: '#3a3f6b', accent: '#2f6f73', title: "Riza's Plants", body: 'Pilea ₱150 - logo and price inside safe zone', crop: 'center', contrast: 'high' } },
      { label: 'Post B', spec: { layout: 'photo-frame', bg: '#fff6e6', fg: '#3a3f6b', accent: '#2f6f73', title: "Riza's Plants", body: 'price sticker kissing the edge, logo half out', crop: 'cut', contrast: 'low' } },
    ], 0, 'Judge crop-safe design.', 'Centered, safe-zone content survives any crop; edge content gets eaten.', 2);
    tf(l, 'Designing at final size prevents stretched text.', true,
      'Confirm the final-size habit.', 'At final size, type stays true; stretching is what distorts it.', 2);
  }
));

// ---------- gd-l14 fixing crowded layouts (pattern B) ----------
course.lessons.push(newLesson(
  'gd-l14-fixing-crowded-layouts', 'm3', 'Fixing Crowded Layouts', 'Less clutter, more message.',
  'The barangay bulletin board has twelve announcements taped over each other. Nobody reads twelve; everybody reads the biggest one and leaves. Crowded layouts behave the same way. The fix is not shrinking text to fit more - that just makes twelve unreadable things. The fix is ranking: list every required item, put the top three in the spotlight, cut or shrink the rest. Then group what remains - related items sit together, separated by space - and give each group room to breathe. A crowded layout usually means the designer never ranked the message at all. Cutting feels scary, but remember: the viewer was never going to read item twelve anyway. Choose what wins their two seconds.',
  [
    { text: 'Crowding hides your real message.', icon: 'alert-circle', example: 'Twelve announcements, zero readers.' },
    { text: 'Cut items before shrinking text.', icon: 'funnel', example: 'Two offers beat nine.' },
    { text: 'Group related things; separate the rest.', icon: 'layers' },
    { text: 'One idea per panel wins.', icon: 'checkmark-circle', example: 'Each section, single message.' },
  ],
  ['Diagnose and fix crowded layouts by ranking and cutting', 'Use grouping and spacing to organize what remains'],
  (l) => {
    Q(l, 'multiple_choice', { lo: 'Recall the first crowding fix.', d: 1, p: 'First fix for a crowded poster?', ex: 'Cutting the non-essential creates room; shrinking text creates unreadability.', ans: ['Cut whatever is not essential', 'Shrink all the text', 'Add more decorations', 'Rotate everything 15 degrees'], c: 0, xp: 10 });
    mp(l, 'Match each decluttering move to its effect.', [
      ['Rank', 'decides what leads and what shrinks'],
      ['Group', 'related items sit together'],
      ['Cut', 'removes the non-essential'],
      ['Space', 'gives each group room'],
    ], 'Recall the decluttering toolkit.', 'Rank, cut, group, space - the sequence that rescues crowded layouts.', 1);
    Q(l, 'multiple_choice', { lo: 'Choose the strong move.', d: 2, p: 'Nine items fight on one flyer. Best move?', ex: 'Feature the top three; move the rest to a small section or another sheet.', ans: ['Feature the top three only', 'Make all nine tiny', 'Add a tenth item', 'Print on bigger paper only'], c: 0, xp: 12 });
    pf(l, '✂️', 'cut before you shrink', 'yellow', ['Cutting', 'Gradient', 'Leading', 'Kerning'], 0,
      'Name the decluttering move.', 'The scissors come out before the shrink tool - cut first.', 1);
    Q(l, 'multiple_choice', { lo: 'Define one-message-per-panel.', d: 1, p: 'What does "one message per panel" mean?', ex: 'Each section carries a single idea, readable at one glance.', ans: ['Each section carries one idea', 'One panel per whole poster', 'Panels must be square', 'Messages must rhyme'], c: 0, xp: 10 });
    wb(l, '___ items before you shrink the text.', ['Cut', 'Multiply', 'Blur', 'Count'], 0,
      'Recall the decluttering order.', 'Cut first, shrink last - shrinking unreadable text helps nobody.', 1);
    tf(l, 'Empty space on a flyer is a design failure.', false,
      'Defend breathing room.', 'Empty space is deliberate order; crammed space is the actual failure.', 1);
    sb(l, 'Sort: keep or cut for a one-event poster?', ['Keep', 'Cut'], [
      ['Event name and date', 0], ['Venue and contact', 0], ['One clear photo', 0],
      ['Eight sponsor logos', 1], ['Full barangay history', 1], ['Twelve hashtags', 1],
    ], 'Practice ranking under pressure.', 'Name, date, venue, contact and one image lead; everything else waits.', 2);
    cr(l, 'Kagawad Reyes', 'Idagdag mo lahat ng 12 announcements sa isang poster para makumpleto!', [
      'One main announcement, rest as small list', 'I-shrink lahat para pumapasok', 'Dagdagan pa ng 13th announcement',
    ], 0, [
      'One hero message plus a tidy list keeps everything present and readable.',
      'Twelve shrunk items become twelve unreadable items.',
      'Adding a thirteenth makes the pile worse.',
    ], 'Push back on "lagyan lahat" requests.', 'Offer structure: hero message first, complete list second.', 2);
    sw(l, 'Crowd fix or crowd fuel?', 'Makes it worse', 'Helps', [
      ['Shrink all text to fit more', false],
      ['Split into two posters', true],
      ['Delete repeated details', true],
      ['Add a second background pattern', false],
      ['Group related items with spacing', true],
    ], 'Rate decluttering moves.', 'Splitting, deleting and grouping clear clutter; shrinking and patterning feed it.', 1);
    si(l, 'Tap the clutter problems in this fiesta flyer.', [
      ['Main headline with strong contrast', false],
      ['six different font colors in one paragraph', true],
      ['consistent bullet list beside it', false],
      ['four overlapping stickers covering the price', true],
    ], 'Spot clutter at work.', 'Rainbow paragraphs and sticker pile-ups bury the price you worked to show.', 2);
    scn(l, 'The fiesta committee hands you a flyer with "everything" on it. What ships?', 'Student designer', [
      'One hero message, rest small and grouped', 'Everything at equal size', 'Everything squeezed smaller',
    ], 0, [
      'A hero plus organized groups reads fast and stays complete.',
      'Equal size means equal invisibility.',
      'Squeezing smaller just miniaturizes the chaos.',
    ], 'Ship clarity under completeness pressure.', 'Rank the message, group the rest, and let space do the sorting.', 2);
    os(l, 'Order the decluttering steps.', [
      'List every required item',
      'Rank items by importance',
      'Cut the bottom third',
      'Group what remains',
      'Add space between groups',
    ], 'Sequence the decluttering workflow.', 'List, rank, cut, group, space - clutter becomes order in five moves.', 2);
    mp(l, 'Match each clutter cause to its cure.', [
      ['Proximity ignored', 'near items must be related'],
      ['Redundancy', 'say each thing once only'],
      ['Missing contrast', 'separate main from minor'],
      ['No alignment', 'quiet order underneath all'],
    ], 'Diagnose clutter causes.', 'Every crowded look traces back to one broken organizing principle.', 2);
    vc(l, 'Which bulletin board would you actually read?', [
      { label: 'Board A', spec: { layout: 'poster', bg: '#fff6e6', fg: '#3a3f6b', accent: '#3f6b3a', title: 'ANNOUNCEMENTS', body: 'three clear groups with space between them', alignment: 'left', contrast: 'high' } },
      { label: 'Board B', spec: { layout: 'poster', bg: '#fff6e6', fg: '#3a3f6b', accent: '#e8833a', title: 'ANNOUNCEMENTS!!!', body: 'twelve items, five fonts, zero space', contrast: 'low', cluttered: true } },
    ], 0, 'Compare tidy and cluttered boards.', 'Groups plus space get read; twelve-item walls get skipped.', 2);
    tf(l, 'A crowded layout usually means the message was never ranked.', true,
      'Trace clutter to its cause.', 'Clutter is a ranking problem first and a spacing problem second.', 2);
  }
));

// ---------- gd-l15 brand kit basics (pattern A) ----------
course.lessons.push(newLesson(
  'gd-l15-brand-kit-basics', 'm4', 'Brand Kit Basics', 'One kit, every design on brand.',
  'Aling Nena\'s bakeshop posts on Facebook every week. Some posts look pastel and sweet, some look like a fiesta invitation, one looked like a funeral notice. Customers could not tell it was the same shop. A brand kit fixes that with four simple decisions: one logo used the same way every time, two fonts (one for titles, one for details), three colors (one main, one support, one accent), and one page of rules saying what never happens - no comic font, no rainbow gradients, no cropping the logo. The kit is not decoration bureaucracy; it is the reason a buyer scrolling past knows it is Aling Nena before reading a word. Small shops need this more than big brands, because they have less time to redo decisions.',
  [
    { text: 'A brand kit is your design rulebook.', icon: 'book', example: 'One page, four decisions.' },
    { text: 'Logo, colors, fonts, usage rules.', icon: 'briefcase', example: 'Two fonts, three colors.' },
    { text: 'Consistency builds trust fast.', icon: 'thumbs-up' },
    { text: 'Write rules even for a small shop.', icon: 'pencil', example: 'No comic font. Ever.' },
  ],
  ['List the parts of a simple brand kit', 'Build and apply a starter kit for a real shop'],
  (l) => {
    Q(l, 'multiple_choice', { lo: 'List brand kit contents.', d: 1, p: 'What lives in a basic brand kit?', ex: 'Logo, colors, fonts and usage rules - the minimum starter kit.', ans: ['Logo, colors, fonts and rules', 'Every font ever downloaded', 'A new logo per post', 'Random inspiration screenshots'], c: 0, xp: 10 });
    mp(l, 'Match each kit part to its role.', [
      ['Logo', 'the recognizable mark'],
      ['Palette', 'the approved color set'],
      ['Type pair', 'the two chosen fonts'],
      ['Usage rules', 'what never to do'],
    ], 'Name the kit parts.', 'Mark, palette, type pair and rules - the whole kit on one page.', 1);
    Q(l, 'multiple_choice', { lo: 'Explain palette limits.', d: 1, p: 'Why limit a brand palette to three colors?', ex: 'Repetition of a small set is what makes a brand recognizable.', ans: ['Repetition makes the brand recognizable', 'Three is the app maximum', 'More colors are illegal', 'Printers charge per color idea'], c: 0, xp: 10 });
    pf(l, '⬛', 'one mark, same spot always', 'lavender', ['Logo', 'Gradient', 'Margin', 'Grid'], 0,
      'Name the consistent mark.', 'A logo repeated in one way becomes the face of the brand.', 1);
    Q(l, 'multiple_choice', { lo: 'Connect kits to efficiency.', d: 2, p: 'A brand kit mainly saves you...', ex: 'Decided-once rules mean every new post starts half-finished.', ans: ['Time and keeps posts consistent', 'Money on printers', 'Storage space', 'Followers instantly'], c: 0, xp: 12 });
    wb(l, 'A brand kit is a rulebook, not a ___.', ['decoration', 'receipt', 'recipe', 'ransom'], 0,
      'Define the kit purpose.', 'The kit guides decisions; it is not wall art for your folder.', 2);
    tf(l, 'Small shops benefit from brand kits too.', true,
      'Extend kits to small business.', 'Small shops post constantly - kits make every post count twice.', 1);
    sb(l, 'Sort: in the kit or out?', ['In the kit', 'Outside the kit'], [
      ['Logo files', 0], ['Two chosen fonts', 0], ['Three brand colors', 0],
      ["Today's meme", 1], ['Random gradient of the day', 1], ["The neighbor's logo", 1],
    ], 'Sort kit contents from noise.', 'Kit = the decided assets and rules; trends stay outside.', 2);
    cr(l, 'Ate Riza', 'Pwede palitan ko ng kulay ang posts every week para fresh?', [
      'Keep the core, rotate one accent', 'Palitan lahat every week', 'Random na lang every post',
    ], 0, [
      'A stable core builds recognition; a rotating accent keeps it fresh.',
      'Full palette changes reset recognition to zero weekly.',
      'Random colors make every post a different shop.',
    ], 'Balance freshness with consistency.', 'Fresh accents are fine; the core palette is not a weekly decision.', 2);
    sw(l, 'On brand or off brand?', 'Off brand', 'On brand', [
      ['Same logo on every post', true],
      ['New font each upload', false],
      ['Brand colors for prices', true],
      ['Random clipart stickers', false],
      ['Consistent photo style', true],
    ], 'Rate brand consistency.', 'Repeated marks, colors and photo style read as one brand.', 1);
    si(l, 'Tap the brand kit violations in this shop audit.', [
      ['logo top-left on every template', false],
      ['different phone number on two posts', true],
      ['brand navy used for all titles', false],
      ['one post uses comic font plus rainbow gradient', true],
    ], 'Spot kit violations.', 'Wrong contact details and banned fonts break the rules the kit exists to protect.', 2);
    scn(l, "Aling Nena's bakeshop needs a starter kit today. What do you deliver?", 'Student designer', [
      'Two fonts, three colors, one logo, one rules page', 'Ten fonts and ten colors to choose later', 'No kit, decide post by post',
    ], 0, [
      'The minimum kit: decided assets plus a one-page rulebook.',
      'Ten options means every post restarts the decision.',
      'Post-by-post deciding is how the funeral-notice post happened.',
    ], 'Deliver a starter brand kit.', 'Small kit, strictly kept, beats a big kit nobody follows.', 2);
    os(l, 'Order the steps to build a starter kit.', [
      'List the brand feeling in three words',
      'Choose two fonts',
      'Pick three colors',
      'Set the logo rules',
      'Write the one-page guide',
    ], 'Sequence kit building.', 'Feeling, fonts, colors, logo rules, guide - the kit writes itself in order.', 2);
    mp(l, 'Match each color role to its job.', [
      ['Primary color', 'used most, carries the brand'],
      ['Secondary color', 'supports sections and buttons'],
      ['Neutral', 'backgrounds and body text'],
      ['Accent', 'sparingly, for highlights'],
    ], 'Assign color roles.', 'Primary leads, secondary supports, neutral calms, accent sparks.', 2);
    vc(l, 'Which set of posts reads as one brand?', [
      { label: 'Set A', spec: { layout: 'palette', bg: '#fff6e6', fg: '#7a4b35', accent: '#d9534f', title: "Nena's Bakeshop", body: 'same palette and type on all three posts', contrast: 'high' } },
      { label: 'Set B', spec: { layout: 'palette', bg: '#8fd3e0', fg: '#5a5560', accent: '#f2c14e', title: "Nena's Bakeshop?", body: 'three different looks, same shop', contrast: 'low', cluttered: true } },
    ], 0, 'Recognize brand consistency.', 'One repeated look gets recognized; three looks get ignored.', 2);
    tf(l, 'A brand kit can fit on one page.', true,
      'Keep the kit light.', 'One page is enough: assets, roles, rules - keep it usable.', 2);
  }
));

// ---------- gd-l16 brand consistency (pattern B) ----------
course.lessons.push(newLesson(
  'gd-l16-brand-consistency', 'm4', 'Brand Consistency', 'Same look, every post, every print.',
  'The sari-sari store down the street posts its weekly price list every Sabado. Regulars recognize it before reading a single word: same navy header, same logo bottom-right, same yellow price accents, same font. That instant recognition is consistency compounding - each identical post trains customers a little more. The engine behind it is the template: a reusable layout that carries the brand kit forward, so the designer only swaps in new prices. Consistency does not mean frozen - sale numbers, photos and captions change every week. It means the frame never changes while the content does. Rules may bend for a big campaign, but deliberately and temporarily. Steady frames, fresh content: that is how a small store looks big.',
  [
    { text: 'Templates carry your kit forward.', icon: 'document-text', example: 'Swap prices, keep the frame.' },
    { text: 'Same logo spot, same fonts.', icon: 'repeat' },
    { text: 'Break rules only for campaigns.', icon: 'flag', example: 'Anniversary week only.' },
    { text: 'Consistency compounds into recognition.', icon: 'trending-up' },
  ],
  ['Build reusable templates from a brand kit', 'Keep every output consistent without freezing creativity'],
  (l) => {
    Q(l, 'multiple_choice', { lo: 'Choose the consistency engine.', d: 1, p: 'Fastest way to stay consistent?', ex: 'Templates lock the look so every new post starts on brand.', ans: ['Build templates from your kit', 'Redesign every post from zero', 'Copy other shops randomly', 'Ask followers each week'], c: 0, xp: 10 });
    mp(l, 'Match each consistency tool to its job.', [
      ['Template', 'reusable layout with locked style'],
      ['Logo lockup', 'fixed spot and size'],
      ['Caption style', 'same voice and punctuation'],
      ['Hashtag set', 'same tags on every post'],
    ], 'Recall consistency tools.', 'Templates, lockups, caption voice and tag sets keep outputs identical.', 1);
    Q(l, 'multiple_choice', { lo: 'Judge when rules may bend.', d: 2, p: 'When may you bend brand rules?', ex: 'Deliberate, temporary campaign exceptions only - never accidental drift.', ans: ['For a special campaign, deliberately', 'Whenever bored', 'Every single post', 'Never for any reason'], c: 0, xp: 12 });
    pf(l, '🔁', 'same template, new price', 'mint', ['Template', 'Palette', 'Bleed', 'Kerning'], 0,
      'Name the reusable frame.', 'The template keeps the frame; only the content changes.', 1);
    Q(l, 'multiple_choice', { lo: 'Diagnose a messy grid.', d: 2, p: 'Your post grid looks messy. Likely cause?', ex: 'Changing templates and colors break the rhythm that made it tidy.', ans: ['Templates and colors keep changing', 'Too many good sales', 'The photos are too pretty', 'Posting too regularly'], c: 0, xp: 12 });
    scn(l, 'The tindahan needs its weekly price post. Fastest on-brand move?', 'Store designer', [
      'Reuse the template, swap prices', 'Redesign from scratch', 'Post a plain text list',
    ], 0, [
      'The template carries the brand; prices are the only new part.',
      'Weekly redesigns waste hours and reset recognition.',
      'Plain text lists look like a different shop.',
    ], 'Apply the template workflow.', 'Same frame, fresh content - consistency in one move.', 2);
    wb(l, 'Keep the logo in the ___ spot on every post.', ['same', 'random', 'hidden', 'triple'], 0,
      'Recall the logo lockup rule.', 'A fixed logo spot trains recognition faster than any ad.', 1);
    sb(l, 'Sort: stays consistent or may change?', ['Keep consistent', 'May change'], [
      ['Logo placement', 0], ['Two brand fonts', 0], ['Core palette', 0],
      ['Sale price numbers', 1], ['Photo of the day', 1], ['Caption topic', 1],
    ], 'Separate frame from content.', 'The frame stays; prices, photos and topics are content.', 2);
    tf(l, 'Changing your logo weekly builds recognition.', false,
      'Defend logo stability.', 'Recognition grows from repetition, not reinvention.', 1);
    cr(l, 'Kuya Jun', 'Nakakasawa na yung template ko - palitan ko na lahat para bagong looks?', [
      'Refresh accents, keep the structure', 'Palitan lahat including logo', 'Iwan na, stop posting na lang',
    ], 0, [
      'Rotate accents and photos; the recognizable structure stays.',
      'Changing everything including the logo starts over from zero.',
      'Stopping posting loses all trained recognition.',
    ], 'Advise a tired small brand.', 'Refresh content and accents; consistency is the asset worth keeping.', 2);
    sw(l, 'Consistent or slip?', 'Slip', 'Consistent', [
      ['Same header font on all posts', true],
      ['Blue Monday, orange Tuesday, green Wednesday', false],
      ['Logo always bottom-right', true],
      ['Prices in a different font each week', false],
      ['Weekly sale uses the set accent', true],
    ], 'Audit a posting week.', 'Fixed fonts and logo spots pass; weekly style roulette fails.', 1);
    os(l, 'Order the weekly template workflow.', [
      'Open the master template',
      'Swap in the new content',
      'Check the kit rules still hold',
      'Export in the right size',
      'Post and archive the file',
    ], 'Sequence the template workflow.', 'Open, swap, check, export, archive - five steps, always on brand.', 2);
    si(l, 'Tap the consistency slips in this week of posts.', [
      ['sale post uses the brand navy title', false],
      ["logo missing from Wednesday's post", true],
      ['prices in the brand accent color', false],
      ['template margins changed, layout shifts', true],
    ], 'Spot weekly slips.', 'Missing logos and drifting margins are the small leaks that blur a brand.', 2);
    mp(l, 'Match each payoff of consistency.', [
      ['Recognition', 'buyers spot you instantly'],
      ['Recall', 'remembered after one glance'],
      ['Trust', 'consistency signals reliability'],
      ['Efficiency', 'templates save real time'],
    ], 'Name the payoffs.', 'Consistency pays in recognition, recall, trust and saved hours.', 2);
    vc(l, 'Which week of posts trains recognition?', [
      { label: 'Week A', spec: { layout: 'palette', bg: '#3a3f6b', fg: '#fff6e6', accent: '#f2c14e', title: 'Weekly Prices', body: 'same frame, three posts, only prices change', contrast: 'high' } },
      { label: 'Week B', spec: { layout: 'palette', bg: '#f29aa0', fg: '#5a5560', accent: '#a8d672', title: 'Weekly?? Prices?', body: 'three different frames and palettes', contrast: 'low', cluttered: true } },
    ], 0, 'Compare consistent vs drifting weeks.', 'One repeated frame compounds; three drifting frames confuse.', 2);
    tf(l, 'Consistency beats constant reinvention for small brands.', true,
      'State the small-brand principle.', 'Small brands win by being recognizable, not by being new every week.', 2);
  }
));

// ---------- gd-l17 feedback and revision (pattern A) ----------
course.lessons.push(newLesson(
  'gd-l17-feedback-and-revision', 'm4', 'Feedback and Revision', 'Notes in, better design out.',
  'You send the SK sports fest poster to the chat. Kap answers: "Ayoko pa, kulang pa." Kulang na what? Vague feedback is normal - most people feel something but cannot name it. The professional move is to ask one concrete question: "Which part po - title, colors, or details?" Then collect every note in one place, group them by theme, and fix in order: brief-level problems first (wrong date, missing venue), then clarity problems (contrast, size), then taste adjustments last. Save each round as v1, v2, v3 so nothing is lost and anyone can compare. Finally, show the fix back to the person who asked - the loop closes when they nod. Feedback is not an insult; it is free data from a fresh pair of eyes.',
  [
    { text: 'Feedback is data, not an insult.', icon: 'chatbubbles', example: 'Notes are free fresh eyes.' },
    { text: 'Ask what, never assume.', icon: 'help-circle', example: 'Which part - title or colors?' },
    { text: 'Fix the brief issues first.', icon: 'clipboard', example: 'Wrong date beats wrong font.' },
    { text: 'Version your exports: v1, v2.', icon: 'git-branch' },
  ],
  ['Turn vague feedback into concrete fixes', 'Run a revision loop with versions and confirmation'],
  (l) => {
    Q(l, 'multiple_choice', { lo: 'Handle vague feedback.', d: 1, p: "Feedback says: 'Kulang pa.' First move?", ex: 'One concrete question turns a mood into a fixable note.', ans: ['Ask which part feels incomplete', 'Start redesigning everything', 'Ignore and submit anyway', 'Take it personally'], c: 0, xp: 10 });
    mp(l, 'Match each revision move to its purpose.', [
      ['Clarify', 'ask what exactly feels off'],
      ['Prioritize', 'fix brief issues first'],
      ['Version', 'save v1, v2, v3 exports'],
      ['Close the loop', 'show the fix to the giver'],
    ], 'Recall the revision toolkit.', 'Clarify, prioritize, version, close - the loop that improves work fast.', 1);
    Q(l, 'multiple_choice', { lo: 'Resolve conflicting notes.', d: 2, p: 'Mom wants bigger text; kagawad wants more items. What wins?', ex: 'Readability is a brief-level need; more items is an addition request.', ans: ['Bigger text wins, cut items', 'Both win: tiny text, more items', 'Ignore both', 'Split the difference at medium'], c: 0, xp: 12 });
    pf(l, '✏️', 'v2 after feedback', 'yellow', ['Revision', 'Palette', 'Grid', 'Export'], 0,
      'Name the improvement round.', 'Each feedback round becomes a numbered version you can compare.', 1);
    Q(l, 'multiple_choice', { lo: 'Reply to harsh feedback.', d: 1, p: 'Best reply to harsh feedback?', ex: 'Thank, then ask for the first concrete fix - professional and useful.', ans: ['Thanks - what should I fix first?', 'Argue about taste', 'Post a counter-essay', 'Quit silently'], c: 0, xp: 10 });
    cr(l, 'Kap. Delia', 'Ayoko parin, ewan ko ba... may kulang parin, hindi ko masabi.', [
      'Which part po - title, colors, or details?', 'Ganyan po talaga yan kap', 'Burahin na lang lahat',
    ], 0, [
      'Naming the three parts helps her point at the real problem.',
      'Surrendering the design to vagueness helps nobody.',
      'Deleting everything wastes the good parts too.',
    ], 'Turn a vague rejection into a concrete note.', 'Offer part-by-part choices; vague becomes specific in one reply.', 2);
    wb(l, 'Save each round as a ___ so nothing is lost.', ['version', 'snack', 'secret', 'wish'], 0,
      'Recall versioning.', 'v1, v2, v3 - versions make every change comparable and recoverable.', 1);
    tf(l, 'Good designers never need revisions.', false,
      'Normalize revision.', 'Every professional work goes through rounds; revision is the craft.', 1);
    sb(l, 'Sort: useful note or not yet?', ['Useful note', 'Not useful yet'], [
      ['The price is hard to read', 0], ['Move the date higher', 0], ['The logo overlaps the photo', 0],
      ['Make it more wow', 1], ["I just don't like it", 1],
    ], 'Classify feedback quality.', 'Specific, fixable notes are useful; feelings need a follow-up question.', 2);
    scn(l, 'The client rejects v3 but cannot say why. What do you send?', 'Student freelancer', [
      'A request for one concrete example', 'The same v3 again', 'Five new random directions',
    ], 0, [
      'One example ("like this poster here?") surfaces the real objection.',
      'Resending the same file answers a question nobody understood.',
      'Five new directions restart the project and the confusion.',
    ], 'Unblock a stuck client politely.', 'When why is missing, ask for one example and listen.', 2);
    sw(l, 'Professional reply?', 'Defensive', 'Professional', [
      ['Ask for one example', true],
      ['Argue about taste', false],
      ['Note the fix and version it', true],
      ['Take it personally and vanish', false],
      ['Thank and confirm the change', true],
    ], 'Rate feedback replies.', 'Ask, note, version, thank - defensiveness only costs you the client.', 1);
    os(l, 'Order the revision loop.', [
      'Collect all notes in one place',
      'Group them by theme',
      'Fix brief-level issues first',
      'Export v2',
      'Show and confirm the fix',
    ], 'Sequence the revision loop.', 'Collect, group, fix, export, confirm - the loop closes with a nod.', 2);
    si(l, 'Tap the revision process failures in this recap.', [
      ['v1 saved with the date in the filename', false],
      ['final sent without showing the fix first', true],
      ['notes listed in one place', false],
      ['three conflicting versions emailed around', true],
    ], 'Spot process failures.', 'Skipping the show-back and scattering versions both break the loop.', 2);
    mp(l, 'Match each note type to its handling.', [
      ['Subjective', 'taste - ask for examples'],
      ['Objective', 'measurable - just fix it'],
      ['Blocking', 'breaks the brief - fix now'],
      ['Nice-to-have', 'park it for later'],
    ], 'Sort notes by urgency.', 'Objective and blocking notes jump the queue; taste notes need questions.', 2);
    vc(l, 'Which version actually addressed the note "title is too weak"?', [
      { label: 'Version B', spec: { layout: 'poster', bg: '#fff6e6', fg: '#3a3f6b', accent: '#d9534f', title: 'SPORTS FEST 2025', body: 'same layout, title now double the size', contrast: 'high', bodyScale: 0.9 } },
      { label: 'Version A', spec: { layout: 'poster', bg: '#fff6e6', fg: '#8f8a94', accent: '#d6a26b', title: 'sports fest 2025', body: 'same weak title, colors shuffled instead', contrast: 'low', bodyScale: 1.4 } },
    ], 0, 'Check revisions against notes.', 'A real fix targets the named problem; shuffling other parts dodges it.', 2);
    tf(l, 'Confirming the fix closes the feedback loop.', true,
      'Recall loop closure.', 'The loop ends when the giver sees the fix and agrees.', 2);
  }
));

// ---------- gd-l18 portfolio showcase (pattern B) ----------
course.lessons.push(newLesson(
  'gd-l18-portfolio-showcase', 'm4', 'Portfolio Showcase', 'Show your best work with pride.',
  'A market vendor asks: "Pwede ba magpa-design? May samples ka ba?" Your answer is your portfolio - and a starter portfolio is small on purpose: three to five strong pieces, each exported clean at the right size, each with one line saying what it had to achieve and what you did. A fiesta tarpaulin photo, shot straight and cropped tight, beats ten blurry screenshots. A before/after pair proves you improve things, not just decorate them. Weak pieces do not get explained; they get replaced as you grow. Presentation is part of the grade: consistent frames, no watermarks, no app icons, no old phone numbers. Curate like a judge, present like a shop - your portfolio is the shop where clients buy your skill.',
  [
    { text: 'Show 3-5 best, not everything.', icon: 'star', example: 'Three strong beats fifty okay.' },
    { text: 'One line: goal, choice, result.', icon: 'document-text' },
    { text: 'Before/after proves your thinking.', icon: 'swap-horizontal', example: 'Messy flyer to tidy flyer.' },
    { text: 'Keep files exported and organized.', icon: 'archive', example: 'No watermarks, no screenshots.' },
  ],
  ['Curate a small, strong starter portfolio', 'Present pieces with clean exports and context'],
  (l) => {
    Q(l, 'multiple_choice', { lo: 'Size a starter portfolio.', d: 1, p: 'How many pieces in a starter portfolio?', ex: 'Three to five strong pieces - curation beats volume.', ans: ['Three to five strong pieces', 'Everything you ever made', 'Zero until you feel ready', 'One blurry photo'], c: 0, xp: 10 });
    mp(l, 'Match each portfolio term to its meaning.', [
      ['Case line', 'goal, choice, result in one line'],
      ['Before/after', 'shows your improvement'],
      ['Variety', 'post, tarp and logo work'],
      ['Clean export', 'no watermarks, correct size'],
    ], 'Recall portfolio vocabulary.', 'Case lines, pairs, variety and clean exports make work look professional.', 1);
    Q(l, 'multiple_choice', { lo: 'Caption your best piece.', d: 2, p: "What belongs in your best piece's caption?", ex: 'The goal it served - context turns a picture into proof.', ans: ['What the design had to achieve', 'How much it cost', 'Your favorite meme', 'Nothing at all'], c: 0, xp: 12 });
    pf(l, '🏆', 'your three best works', 'coral', ['Portfolio', 'Palette', 'Margin', 'Gutter'], 0,
      'Name the curated collection.', 'A portfolio is your best work, chosen like a judge and shown like a shop.', 1);
    Q(l, 'multiple_choice', { lo: 'Spot presentation failures.', d: 1, p: 'A watermark on your sample photo means...', ex: 'Watermarked samples signal unfinished exports - fix before showing.', ans: ['Fix the export before showcasing', 'The design is premium now', 'Watermarks help clients focus', 'Nothing, post it proudly'], c: 0, xp: 10 });
    wb(l, 'A portfolio shows only your ___ work.', ['strongest', 'longest', 'funniest', 'tastiest'], 0,
      'Define curation.', 'Curation means choosing the strongest and leaving the rest out.', 1);
    sb(l, 'Sort: portfolio-ready or needs work?', ['Portfolio-ready', 'Needs work'], [
      ['Fiesta poster exported clean', 0], ['Before/after of a flyer', 0], ['IG post at correct size', 0],
      ['Screenshot with a watermark', 1], ['Blurry phone photo of a wall', 1], ['Draft with placeholder text', 1],
    ], 'Judge showcase readiness.', 'Clean exports and context go in; watermarks, blur and placeholders wait.', 2);
    tf(l, 'A portfolio improves when you replace weak pieces.', true,
      'Keep the portfolio alive.', 'Portfolios are living collections - swap weak pieces as you grow.', 1);
    cr(l, 'Tita Guy', 'Ipost mo lahat ng 50 gawa mo para makita ng mga tao!', [
      'Curate 3-5 best with one line each', 'I-upload lahat 50', 'Post na lang screenshots lahat',
    ], 0, [
      'Few strong pieces with context read as skill, not clutter.',
      'Fifty undifferentiated pieces hide your best work.',
      'Raw screenshots read as unfinished, not professional.',
    ], 'Curate, do not dump.', 'Clients judge your average; show the top, hide the rest.', 2);
    sw(l, 'Showcase or hide?', 'Hide', 'Showcase', [
      ['Your cleanest tarp photo', true], ['Screenshot with the app icon visible', false],
      ['Before/after pair of a menu', true], ['Half-finished draft with placeholder text', false],
      ['Brand kit applied across five posts', true],
    ], 'Sort your own gallery.', 'Straight photos and system work showcase; raw tool traces hide.', 1);
    scn(l, 'A market vendor asks for samples right now. What do you send?', 'Student designer', [
      'Three pieces, one line of context each', 'A folder of 30 files', 'One blurry wall photo',
    ], 0, [
      'Three curated pieces with context answer "can they do my job?"',
      'Thirty files make clients do the curating - they will not.',
      'One blurry photo answers the question badly.',
    ], 'Respond to a real client inquiry.', 'Lead with three strong pieces, each explained in one line.', 2);
    os(l, 'Order the steps to assemble a starter portfolio.', [
      'Pick the three strongest pieces',
      'Re-export each file cleanly',
      'Write one line per piece',
      'Arrange strongest first',
      'Ask a friend to review it',
    ], 'Sequence portfolio assembly.', 'Pick, export, explain, order, review - a starter portfolio in one sitting.', 2);
    si(l, 'Tap the presentation failures in this portfolio page.', [
      ['poster photo cropped straight, no clutter', false],
      ['caption states the goal and the result', false],
      ['an old phone number visible on the sample', true],
      ['image saved as a blurry screenshot', true],
    ], 'Spot presentation failures.', 'Wrong contact details and blurry exports both undercut clean work.', 2);
    mp(l, 'Match each presentation habit to its effect.', [
      ['Curate', 'choose few, strong pieces'],
      ['Context', 'one line of goal and result'],
      ['Presentation', 'clean crops, consistent frames'],
      ['Update', 'swap weak pieces yearly'],
    ], 'Recall presentation habits.', 'Curate, explain, present cleanly, keep updating - the living portfolio.', 2);
    vc(l, 'Which portfolio presentation wins the client?', [
      { label: 'Presentation A', spec: { layout: 'photo-frame', bg: '#fff6e6', fg: '#3a3f6b', accent: '#7a5c9e', title: 'Fiesta Tarpaulin', body: 'straight crop, one line: goal and result', crop: 'center', contrast: 'high' } },
      { label: 'Presentation B', spec: { layout: 'photo-frame', bg: '#c9c4c8', fg: '#8f8a94', accent: '#e3b9a0', title: 'sample1_final_v3 (1)', body: 'blurry screenshot, watermark, no context', crop: 'tight', contrast: 'low' } },
    ], 0, 'Compare portfolio presentations.', 'Clean, framed, explained work sells; raw screenshots apologize.', 2);
    tf(l, 'Presentation quality is part of the portfolio grade.', true,
      'Connect presentation to perception.', 'Clients judge the presentation as the work - polish both.', 2);
  }
));

/* ------------------------------ new modules ------------------------------ */
course.modules.push(
  {
    id: 'm3',
    title: 'Layouts & Grid Systems',
    description: 'Structure any page: grids, columns, gutters, visual flow and the right format for every print and screen job.',
    accent: 'blue',
    lessons: ['gd-l11-grids-and-columns', 'gd-l12-visual-flow', 'gd-l13-formats-and-sizes', 'gd-l14-fixing-crowded-layouts'],
    objectives: [
      'Build layouts on margins, columns and gutters',
      "Guide the reader's eye with proven flow patterns",
      'Pick the right size, format and safe zone for each job',
    ],
    exam: {
      questionCount: 10,
      durationMinutes: 10,
      passScore: 70,
      passBonusXp: 40,
      blueprint: [{ topicId: 't-graphic-design', count: 10 }],
    },
  },
  {
    id: 'm4',
    title: 'Brand Kits & Portfolio',
    description: 'Turn skills into a system: build a brand kit, keep every post consistent, handle feedback and show your best work.',
    accent: 'mint',
    lessons: ['gd-l15-brand-kit-basics', 'gd-l16-brand-consistency', 'gd-l17-feedback-and-revision', 'gd-l18-portfolio-showcase'],
    objectives: [
      'Build a simple brand kit for a real shop',
      'Keep designs consistent across every platform',
      'Use feedback and present a small strong portfolio',
    ],
    exam: {
      questionCount: 10,
      durationMinutes: 10,
      passScore: 70,
      passBonusXp: 40,
      blueprint: [{ topicId: 't-graphic-design', count: 10 }],
    },
  }
);

/* ------------------------------ write ------------------------------ */
writeFileSync(FILE, JSON.stringify(course, null, 2) + '\n');
console.log('modules:', course.modules.map((m) => `${m.id}(${m.lessons.length})`).join(' '));
console.log('per-lesson counts:', course.lessons.map((l) => `${l.id}=${l.questions.length}`).join(', '));
console.log('total questions:', course.lessons.reduce((s, l) => s + l.questions.length, 0));

/* ------------------------------ self-audit ------------------------------ */
const INTERACTIVE = new Set(['scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare', 'mini_challenge', 'match_pairs', 'sort_buckets', 'true_false', 'word_bank', 'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard']);
const CHOICE = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);
const wc = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
const ICONS = new Set('book school bulb options cash time pulse people pricetag cart chatbubbles briefcase calculator pie-chart wallet card stats-chart home business create image camera videocam document-text megaphone mic layers color-palette flash checkmark-circle help-circle information-circle star trophy flag map compass key lock-open rocket thumbs-up hand-left git-branch repeat swap-horizontal funnel list grid cloud globe shield-checkmark cube build hardware-chip code-slash terminal search speedometer trending-up trending-down alert-circle close-circle calendar person ribbon medal sparkles gift heart planet scale timer eye chatbox clipboard pencil location albums archive'.split(' '));
const problems = [];

for (const l of course.lessons) {
  const qs = l.questions;
  const types = {};
  for (const q of qs) types[q.type] = (types[q.type] ?? 0) + 1;
  const mcCount = types.multiple_choice ?? 0;
  let run = 0, worst = 0;
  for (const q of qs) { if (CHOICE.has(q.type)) { run += 1; worst = Math.max(worst, run); } else run = 0; }
  const inter = qs.filter((q) => INTERACTIVE.has(q.type)).length;
  const isPilot = PILOTS.has(l.id);
  if (qs.length < 15 || qs.length > 20) problems.push(`${l.id}: ${qs.length} questions`);
  if (!(types.match_pairs >= 1)) problems.push(`${l.id}: no match_pairs`);
  if (!(types.word_bank >= 1)) problems.push(`${l.id}: no word_bank`);
  if (!(types.picture_flashcard >= 1)) problems.push(`${l.id}: no picture_flashcard`);
  if (!((types.order_steps ?? 0) + (types.sort_buckets ?? 0) + (types.scenario_choice ?? 0) + (types.true_false ?? 0) >= 1)) problems.push(`${l.id}: no order/sort/scenario/tf`);
  if (mcCount > 3) problems.push(`${l.id}: ${mcCount} MC`);
  if (worst > 2) problems.push(`${l.id}: ${worst} choice in a row`);
  if (inter / qs.length < 0.4) problems.push(`${l.id}: interactive ${(100 * inter / qs.length).toFixed(0)}%`);
  if (isPilot) {
    for (let i = 1; i < qs.length; i++) if (qs[i].type === qs[i - 1].type) problems.push(`${l.id}: adjacent same type ${qs[i].id}`);
    const newTypes = new Set(['chat_reply', 'swipe_cards', 'spot_the_issue']);
    if (qs.filter((q) => newTypes.has(q.type)).length < 2) problems.push(`${l.id}: pilot tap-first types <2`);
    for (const q of qs) {
      if (PREEXISTING.has(q.id)) continue;
      const pw = wc(q.prompt);
      const max = q.type === 'scenario_choice' || q.type === 'chat_reply' ? 25 : (q.type === 'multiple_choice' || q.type === 'true_false') ? 12 : null;
      if (max !== null && pw > max) problems.push(`${q.id}: prompt ${pw} > ${max}`);
      if (wc(q.explanation) > 25) problems.push(`${q.id}: explanation ${wc(q.explanation)} > 25`);
      if (q.type === 'multiple_choice') for (const a of q.answers) if (wc(a.text) > 10) problems.push(`${q.id}: option ${wc(a.text)} > 10`);
      if (q.xp < 5 || q.xp > 15) problems.push(`${q.id}: xp ${q.xp} outside pilot 5-15`);
    }
  } else {
    if (q_xpOutside(qs)) problems.push(`${l.id}: xp outside 10-20`);
  }
  for (const q of qs) {
    if (![1, 2, 3].includes(q.difficulty)) problems.push(`${q.id}: difficulty ${q.difficulty}`);
    if (!q.learningObjective) problems.push(`${q.id}: missing learningObjective`);
    if (PREEXISTING.has(q.id)) continue; // untouched originals: authoring limits not re-checked
    if (q.type === 'word_bank') {
      if (wc(q.sentence) > 12) problems.push(`${q.id}: sentence ${wc(q.sentence)} words`);
      if ((q.sentence.match(/___/g) ?? []).length !== 1) problems.push(`${q.id}: sentence blanks`);
    }
    if (q.type === 'picture_flashcard') {
      if (q.caption && wc(q.caption) > 8) problems.push(`${q.id}: caption >8 words`);
      for (const a of q.answers) if (wc(a.text) > 3) problems.push(`${q.id}: pf answer "${a.text}" >3 words`);
      if (!['mint', 'lavender', 'yellow', 'coral', 'sky'].includes(q.scene)) problems.push(`${q.id}: bad scene ${q.scene}`);
      if (!q.emoji || String(q.emoji).length < 1) problems.push(`${q.id}: no emoji`);
    }
    if (q.type === 'swipe_cards' && (q.cards.length < 5 || q.cards.length > 6)) problems.push(`${q.id}: swipe cards ${q.cards.length}`);
    if (q.type === 'chat_reply' && q.options.length !== 3) problems.push(`${q.id}: chat options ${q.options.length}`);
    if (q.type === 'scenario_choice') for (const a of q.answers) if (!q.consequences[a.id]) problems.push(`${q.id}: missing consequence`);
    if (q.type === 'chat_reply') for (const a of q.options) if (!q.consequences[a.id]) problems.push(`${q.id}: missing chat consequence`);
    if (q.type === 'spot_the_issue') {
      const issues = q.chunks.filter((c) => c.isIssue).length;
      if (issues < 1 || issues > 2) problems.push(`${q.id}: ${issues} issues`);
    }
    if (q.type === 'match_pairs' && (q.left.length < 3 || q.left.length > 4)) problems.push(`${q.id}: pairs ${q.left.length}`);
    if (q.type === 'sort_buckets') {
      if (q.buckets.length < 2 || q.buckets.length > 3) problems.push(`${q.id}: buckets ${q.buckets.length}`);
      const per = new Map();
      for (const it of q.items) per.set(it.bucketId, (per.get(it.bucketId) ?? 0) + 1);
      for (const [b, n] of per) if (n < 2) problems.push(`${q.id}: bucket ${b} has ${n}`);
    }
    if (q.type === 'order_steps' && (q.steps.length < 4 || q.steps.length > 5)) problems.push(`${q.id}: steps ${q.steps.length}`);
    if (q.type === 'allocate_budget') {
      const sumLo = Object.values(q.target).reduce((s, t) => s + t[0], 0);
      const sumHi = Object.values(q.target).reduce((s, t) => s + t[1], 0);
      if (sumLo > q.total || sumHi < q.total) problems.push(`${q.id}: budget infeasible ${sumLo}-${sumHi} vs ${q.total}`);
    }
    if (q.type === 'visual_compare') {
      if (q.options.length !== 2) problems.push(`${q.id}: vc options ${q.options.length}`);
    }
  }
  if (!PILOTS.has(l.id)) {
    const bodyWords = wc(l.intro?.body);
    if (bodyWords < 55 || bodyWords > 140) problems.push(`${l.id}: intro body ${bodyWords} words`);
    if (l.intro.cards.length < 3 || l.intro.cards.length > 4) problems.push(`${l.id}: cards ${l.intro.cards.length}`);
    for (const c of l.intro.cards) {
      if (wc(c.text) > 28) problems.push(`${l.id}: card text ${wc(c.text)}`);
      if (c.example !== undefined && wc(c.example) > 14) problems.push(`${l.id}: card example ${wc(c.example)}`);
      if (!ICONS.has(c.icon)) problems.push(`${l.id}: icon ${c.icon} not whitelisted`);
    }
  }
}
function q_xpOutside(qs) {
  return qs.some((q) => !(Number.isFinite(q.xp) && q.xp >= 10 && q.xp <= 20));
}

/* id convention check for appended questions */
for (const l of course.lessons) {
  l.questions.forEach((q, i) => {
    if (i < 5) return;
    const expected = q.type === 'mini_challenge' ? `${l.id}-xm1` : `${l.id}-i${i - 4}`;
    const pilotQok = PILOTS.has(l.id) && /^q(?:[6-9]|1[0-9]|20)$/.test(q.id.slice(l.id.length + 1));
    if (q.id !== expected && !pilotQok) problems.push(`${q.id}: id should be ${expected}`);
  });
}

const report = {
  courseId: CID,
  modules: course.modules.map((m) => ({ id: m.id, lessons: m.lessons })),
  lessonCount: course.lessons.length,
};
writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');
console.log(`report written to ${REPORT}`);

if (problems.length) {
  console.log('\nSELF-AUDIT PROBLEMS:');
  problems.forEach((p) => console.log('  - ' + p));
  process.exit(1);
}
console.log('SELF-AUDIT: all lesson-level rules satisfied');
