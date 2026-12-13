#!/usr/bin/env node
/**
 * python-foundations.patch.mjs — content expansion (Task 1b-A).
 *
 * - Appends 4-6 new game-style questions to EVERY existing lesson (ids/content
 *   of existing questions untouched).
 * - Adds 2 new units: m4 "Lists in Action" (l16-l19) and m5 "Functions in
 *   Depth" (l20-l23), each new lesson carrying 16 questions + 3-4 learn cards.
 * - New questions: word_bank, picture_flashcard, true_false, sort_buckets,
 *   order_steps, swipe_cards, chat_reply, spot_the_issue etc. — Duolingo-style
 *   variety, >=40% interactive, <=2 choice-types in a row, <=3 multiple_choice.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const PATH = '/home/z/Kodumi/data/courses/python-foundations.json';
const C = 'python-foundations';
const course = JSON.parse(readFileSync(PATH, 'utf8'));

// ---------------------------------------------------------------------------
// builders
// ---------------------------------------------------------------------------
const mkAns = (qid, texts) => texts.map((t, i) => ({ id: `${qid}-a${i}`, text: t }));
const mkBank = (qid, texts) => texts.map((t, i) => ({ id: `${qid}-w${i + 1}`, text: t }));

function base(o, extra) {
  const b = {
    id: o.id,
    courseId: C,
    moduleId: o.m,
    lessonId: o.l,
    topicId: o.t,
    learningObjective: o.lo,
    type: o.type,
    difficulty: o.d ?? 1,
    prompt: o.p,
    explanation: o.ex,
    xp: o.xp ?? 10,
  };
  if (o.cardIndex !== undefined) b.cardIndex = o.cardIndex;
  return Object.assign(b, extra);
}
const mc = (o) => base(o, { answers: mkAns(o.id, o.a), correctAnswerId: `${o.id}-a${o.c}` });
const tf = (o) => base(o, { correctAnswer: o.v });
const wb = (o) => base(o, { sentence: o.s, bank: mkBank(o.id, o.b), correctWordIds: [`${o.id}-w${o.c}`] });
const pf = (o) => base(o, { emoji: o.emoji, caption: o.caption, scene: o.scene, answers: mkAns(o.id, o.a), correctAnswerId: `${o.id}-a${o.c}` });
const fe = (o) => base(o, { code: o.code, answers: mkAns(o.id, o.a), correctAnswerId: `${o.id}-a${o.c}` });
const mp = (o) => {
  const n = o.pairs.length;
  const left = o.pairs.map(([lt], i) => ({ id: `${o.id}-l${i}`, text: lt }));
  const straight = o.pairs.map(([, rt], i) => ({ id: `${o.id}-r${i}`, text: rt }));
  const rot = o.rot ?? 1;
  const right = straight.map((_, i) => straight[(i + rot) % n]);
  const correctPairs = o.pairs.map((_, i) => ({ leftId: `${o.id}-l${i}`, rightId: `${o.id}-r${i}` }));
  return base(o, { left, right, correctPairs });
};
const sb = (o) => base(o, {
  buckets: o.b.map(([label], i) => ({ id: `${o.id}-b${i}`, label })),
  items: o.i.map(([text, bIdx], i) => ({ id: `${o.id}-i${i}`, text, bucketId: `${o.id}-b${bIdx}` })),
});
const os = (o) => base(o, {
  steps: o.s.map((text, i) => ({ id: `${o.id}-s${i}`, text })),
  correctOrder: o.o.map((i) => `${o.id}-s${i}`),
});
const sw = (o) => base(o, {
  leftLabel: o.left, rightLabel: o.right,
  cards: o.c.map(([text, ok], i) => ({ id: `${o.id}-c${i}`, text, correct: ok })),
});
const sc = (o) => base(o, {
  scenario: o.scenario,
  answers: mkAns(o.id, o.a),
  correctAnswerId: `${o.id}-a${o.c}`,
  consequences: Object.fromEntries(o.a.map((_, i) => [`${o.id}-a${i}`, o.cons[i]])),
});
const cr = (o) => base(o, {
  messages: o.msg.map(([from, text]) => ({ from, text })),
  options: mkAns(o.id, o.o),
  correctAnswerId: `${o.id}-a${o.c}`,
  consequences: Object.fromEntries(o.o.map((_, i) => [`${o.id}-a${i}`, o.cons[i]])),
});
const si = (o) => base(o, { chunks: o.c.map(([text, bad], i) => ({ id: `${o.id}-k${i}`, text, isIssue: bad })) });
const uc = (o) => base(o, { code: o.code, tokens: o.tk.map(([text, kind, note]) => ({ text, kind, note })) });
const tc = (o) => base(o, {
  code: o.code,
  steps: o.st.map(([line, variables, output, expl]) => ({
    line, variables,
    ...(output === null ? {} : { output }),
    explanation: expl,
  })),
});
const ac = (o) => base(o, { blocks: o.b });
const cc = (o) => base(o, { code: o.code, acceptedAnswers: o.acc, hintBank: o.hint });
const dc = (o) => base(o, {
  code: o.code, buggyLine: o.line,
  fixes: o.f.map((text, i) => ({ id: `${o.id}-f${i}`, text })),
  correctFixId: `${o.id}-f${o.c}`,
});
const wcq = (o) => base(o, {
  ...(o.starter ? { starter: o.starter } : {}),
  checks: o.ch.map(([label, pattern], i) => ({ id: `c${i + 1}`, label, pattern, regex: true })),
  sampleSolution: o.sample,
});
const mini = (o) => base(o, {
  checks: o.ch.map(([label, pattern], i) => ({ id: `c${i + 1}`, label, pattern, regex: true })),
  sampleSolution: o.sample,
});

// ---------------------------------------------------------------------------
// appends to existing lessons
// ---------------------------------------------------------------------------
const lessonById = new Map(course.lessons.map((l) => [l.id, l]));
function dominantTopic(lesson) {
  const counts = new Map();
  for (const q of lesson.questions) counts.set(q.topicId, (counts.get(q.topicId) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}
function dominantLO(lesson) {
  const counts = new Map();
  for (const q of lesson.questions) counts.set(q.learningObjective, (counts.get(q.learningObjective) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}
function appendTo(lessonId, defs) {
  const lesson = lessonById.get(lessonId);
  if (!lesson) throw new Error(`lesson not found: ${lessonId}`);
  const m = lesson.moduleId;
  const t = dominantTopic(lesson);
  const lo = dominantLO(lesson);
  const built = defs.map((fn) => fn({ m, l: lesson.id, t, lo }));
  // full lesson id prefix for ids (python extension style: l12-lists-xu1)
  for (const q of built) {
    const short = q.id;
    q.id = q.id.replace(lesson.id, lesson.id); // keep as authored (already full or short)
    if (!q.id.startsWith(lesson.id)) q.id = `${lesson.id}-${short}`;
  }
  lesson.questions.push(...built);
}

// --- l01-what-is-python (pilot) --------------------------------------------
appendTo('l01-what-is-python', [
  (x) => wb({ ...x, id: 'l01-what-is-python-wb1', type: 'word_bank', d: 1, xp: 10, cardIndex: 0,
    p: 'Fill the blank.', s: 'A ___ is a list of instructions the computer runs.',
    b: ['program', 'photo', 'browser', 'password'], c: 1,
    ex: 'A program is a list of instructions the computer follows in order.' }),
  (x) => pf({ ...x, id: 'l01-what-is-python-pf1', type: 'picture_flashcard', d: 1, xp: 10, cardIndex: 0,
    p: 'Which term matches the picture?', emoji: '🐍', caption: 'The language you are learning', scene: 'mint',
    a: ['Python', 'A computer chip', 'A web browser', 'A game console'], c: 0,
    ex: 'Python is the programming language this course teaches. The snake is only its logo.' }),
  (x) => tf({ ...x, id: 'l01-what-is-python-tf1', type: 'true_false', d: 1, xp: 10, cardIndex: 1,
    p: 'A program runs its instructions from top to bottom.', v: true,
    ex: 'Lines run in order, one after another, from the first line down.' }),
  (x) => sb({ ...x, id: 'l01-what-is-python-sb1', type: 'sort_buckets', d: 2, xp: 12, cardIndex: 1,
    p: 'Python program or not a program?',
    b: [['Python program'], ['Not a program']],
    i: [['A script that prints your name', 0], ['A chatbot that answers questions', 0], ['Charging your phone', 1], ['Taking a photo', 1]],
    ex: 'Programs are instructions written for the computer. Charging and taking photos are button presses, not code.' }),
  (x) => sw({ ...x, id: 'l01-what-is-python-sw1', type: 'swipe_cards', d: 1, xp: 12, cardIndex: 3,
    p: 'Myth or fact? Swipe each card.', left: 'Myth', right: 'Fact',
    c: [['Python is a programming language', true], ['Python code is easy to read', true], ['A program is a list of instructions', true], ['Python is a computer chip', false], ['Python writes whole apps for you', false]],
    ex: 'Python is a readable programming language; programs are instruction lists you write yourself.' }),
]);

// --- l02-using-print (pilot) ------------------------------------------------
appendTo('l02-using-print', [
  (x) => wb({ ...x, id: 'l02-using-print-wb1', type: 'word_bank', d: 1, xp: 10, cardIndex: 0,
    p: 'Fill the blank.', s: 'The ___ command displays text on the screen.',
    b: ['print', 'hover', 'delete', 'save'], c: 1,
    ex: 'print() is the Python command for showing text on the screen.' }),
  (x) => pf({ ...x, id: 'l02-using-print-pf1', type: 'picture_flashcard', d: 1, xp: 10, cardIndex: 1,
    p: 'Which term matches the picture?', emoji: '🖨️', caption: 'What print() really does', scene: 'sky',
    a: ['Text on screen', 'A paper printout', 'A saved file', 'A new email'], c: 0,
    ex: 'print() displays text on the screen. Despite the name, no paper is involved.' }),
  (x) => tf({ ...x, id: 'l02-using-print-tf1', type: 'true_false', d: 1, xp: 10, cardIndex: 0,
    p: 'print() saves your text to a file.', v: false,
    ex: 'print() only shows text on the screen; it never saves files.' }),
  (x) => os({ ...x, id: 'l02-using-print-os1', type: 'order_steps', d: 2, xp: 12, cardIndex: 2,
    p: 'Arrange what happens, in order.',
    s: ['print("Good night") runs', 'Good night appears', 'print("Good morning") runs', 'Good morning appears last'],
    o: [2, 3, 0, 1],
    ex: 'Output appears in the same order as the print lines: the top line runs first.' }),
  (x) => sw({ ...x, id: 'l02-using-print-sw1', type: 'swipe_cards', d: 2, xp: 12, cardIndex: 3,
    p: 'True print behavior or not?', left: 'Nope', right: 'Yes',
    c: [['print("Hi") prints Hi', true], ['print("2 + 3") prints 5', false], ['Quotes mark the text to show', true], ['print shows the quotes too', false], ['One print() prints one line', true]],
    ex: 'Quoted text prints exactly as written: "2 + 3" appears literally, not 5.' }),
]);

// --- l03-comments (pilot, needs +6) -----------------------------------------
appendTo('l03-comments', [
  (x) => wb({ ...x, id: 'l03-comments-wb1', type: 'word_bank', d: 1, xp: 10, cardIndex: 0,
    p: 'Fill the blank.', s: 'A comment starts with the ___ symbol.',
    b: ['#', '@', '//', '--'], c: 1,
    ex: 'Python comments begin with #; the rest of that line is ignored.' }),
  (x) => pf({ ...x, id: 'l03-comments-pf1', type: 'picture_flashcard', d: 1, xp: 10, cardIndex: 1,
    p: 'Which term matches the picture?', emoji: '💬', caption: 'A note for humans', scene: 'yellow',
    a: ['Comment', 'Loop', 'Variable', 'Print'], c: 0,
    ex: 'Comments are notes for people. Python skips them completely when running code.' }),
  (x) => tf({ ...x, id: 'l03-comments-tf1', type: 'true_false', d: 1, xp: 10, cardIndex: 0,
    p: 'Python runs the code inside a comment.', v: false,
    ex: 'Comments are skipped. They exist to explain the code to humans.' }),
  (x) => os({ ...x, id: 'l03-comments-os1', type: 'order_steps', d: 2, xp: 12, cardIndex: 2,
    p: 'Arrange the run order.',
    s: ['print("Start") runs', 'Start appears', 'Python sees # and skips that line', 'print("End") runs', 'End appears'],
    o: [2, 3, 4, 0, 1],
    ex: 'Python reads top to bottom and skips comment lines entirely.' }),
  (x) => sw({ ...x, id: 'l03-comments-sw1', type: 'swipe_cards', d: 1, xp: 12, cardIndex: 1,
    p: 'Ignored by Python or runs for real?', left: 'Ignored', right: 'Runs',
    c: [['# greet the user', true], ['print("Hello")', false], ['# speed = 60', true], ['speed = 60', false], ['## TODO: add more', true]],
    ex: 'Lines starting with # are comments; Python only runs the other lines.' }),
  (x) => cr({ ...x, id: 'l03-comments-cr1', type: 'chat_reply', d: 2, xp: 12, cardIndex: 2,
    p: 'Kuya Jun asks about the # in your code. Reply best.',
    msg: [['Kuya Jun', 'Bakit may # sa code mo? Error ba yan?']],
    o: ["It's a comment - Python ignores it", 'It adds two numbers', 'It prints the note'],
    c: 0,
    cons: ["Right! # starts a comment, so Python skips that note. It is a helpful message for humans, not an error and not a command.", "No - a # line does not add anything. It is a comment: Python skips it completely when running your program.", "Not quite - nothing is printed. Comments are notes for people; Python ignores them when it runs the code."],
    ex: '# starts a comment: a note for humans that Python ignores.' }),
]);

// --- l04-variables -----------------------------------------------------------
appendTo('l04-variables', [
  (x) => wb({ ...x, id: 'l04-variables-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'A ___ stores a value under a name you choose.',
    b: ['variable', 'comment', 'loop', 'list'], c: 1,
    ex: 'A variable is a named box: the name keeps the value so you can reuse it.' }),
  (x) => pf({ ...x, id: 'l04-variables-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '📦', caption: 'A named box for values', scene: 'coral',
    a: ['Variable', 'Comment', 'Loop', 'Print'], c: 0,
    ex: 'Think of a variable as a labeled box holding one value.' }),
  (x) => tf({ ...x, id: 'l04-variables-tf1', type: 'true_false', d: 1, xp: 10,
    p: 'age = 15 stores the number 15 in age.', v: true,
    ex: '= stores the right-side value into the left-side name.' }),
  (x) => sb({ ...x, id: 'l04-variables-sb1', type: 'sort_buckets', d: 2, xp: 12,
    p: 'Good variable name or poor one?',
    b: [['Good name'], ['Poor name']],
    i: [['score', 0], ['player_name', 0], ['total_price', 0], ['x9q', 1], ['asdf', 1], ['stuff_stuff_stuff', 1]],
    ex: 'Good names describe the value; mystery names like x9q confuse readers.' }),
  (x) => cr({ ...x, id: 'l04-variables-cr1', type: 'chat_reply', d: 2, xp: 12,
    p: 'Bheybz needs help with a variable name. Reply best.',
    msg: [['Bheybz', "Pwede ba variable name na '2cold'? Ayaw mag-run eh."]],
    o: ['Names cannot start with a number', 'Add a space inside the name', 'Variables need CAPITAL letters'],
    c: 0,
    cons: ["Correct! Python names cannot start with a digit - rename it cold2 or cold_two and it will run.", "Spaces are not allowed inside names at all - and the real problem is the leading 2.", "Capitals are optional. The actual rule broken here: a name cannot start with the digit 2."],
    ex: 'Python variable names cannot start with a digit - write cold2 or cold_two.' }),
]);

// --- l05-data-types ----------------------------------------------------------
appendTo('l05-data-types', [
  (x) => wb({ ...x, id: 'l05-data-types-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: '"15" with quotes is a ___ , not a number.',
    b: ['string', 'integer', 'boolean', 'float'], c: 1,
    ex: 'Quotes make text. "15" is a string; 15 without quotes is an int.' }),
  (x) => pf({ ...x, id: 'l05-data-types-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '🔢', caption: 'A whole number value', scene: 'lavender',
    a: ['Integer', 'String', 'List', 'Comment'], c: 0,
    ex: 'Whole numbers like 7 or 42 are integers - written without quotes.' }),
  (x) => tf({ ...x, id: 'l05-data-types-tf1', type: 'true_false', d: 1, xp: 10,
    p: 'True and False are boolean values in Python.', v: true,
    ex: 'Python booleans are spelled True and False with capital first letters.' }),
  (x) => sb({ ...x, id: 'l05-data-types-sb1', type: 'sort_buckets', d: 2, xp: 12,
    p: 'Number value or text value?',
    b: [['Number'], ['Text']],
    i: [['42', 0], ['3.5', 0], ['7', 0], ['"hello"', 1], ['"42"', 1], ['"price"', 1]],
    ex: 'Numbers are bare digits; text always wears quotes.' }),
  (x) => si({ ...x, id: 'l05-data-types-si1', type: 'spot_the_issue', d: 3, xp: 15,
    p: 'One line mixes types the wrong way. Tap the issue.',
    c: [['score = 10', false], ['tag = "gold"', false], ['total = "30" + 5', true], ['print(score)', false], ['done = True', false]],
    ex: '"30" is text, so adding 5 mixes a string with a number and raises a TypeError.' }),
]);

// --- l06-arithmetic ----------------------------------------------------------
appendTo('l06-arithmetic', [
  (x) => wb({ ...x, id: 'l06-arithmetic-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'The ___ operator gives the remainder of a division.',
    b: ['%', '/', '*', '-'], c: 1,
    ex: '% is the modulo operator: 7 % 2 is 1, the leftover after dividing.' }),
  (x) => pf({ ...x, id: 'l06-arithmetic-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '➗', caption: 'Division that keeps decimals', scene: 'sky',
    a: ['The / operator', 'The % operator', 'The * operator', 'The + operator'], c: 0,
    ex: 'The slash / divides and keeps decimals: 7 / 2 is 3.5.' }),
  (x) => tf({ ...x, id: 'l06-arithmetic-tf1', type: 'true_false', d: 2, xp: 10,
    p: 'In Python, 2 + 3 * 4 equals 20.', v: false,
    ex: 'Multiplication runs first: 3 * 4 is 12, then 2 + 12 is 14.' }),
  (x) => sb({ ...x, id: 'l06-arithmetic-sb1', type: 'sort_buckets', d: 2, xp: 12,
    p: 'Whole number result or decimal result?',
    b: [['Whole number'], ['Decimal']],
    i: [['4 + 2', 0], ['9 - 3', 0], ['5 * 2', 0], ['7 / 2', 1], ['3 / 4', 1]],
    ex: '+ - * keep whole numbers whole here; / always gives a decimal like 3.5.' }),
  (x) => sw({ ...x, id: 'l06-arithmetic-sw1', type: 'swipe_cards', d: 2, xp: 12,
    p: 'Right answer or common mistake?', left: 'Mistake', right: 'Right',
    c: [['10 % 3 is 1', true], ['5 - 8 gives -3', true], ['10 / 2 gives 5.0', true], ['3 + 4 gives "7"', false], ['2 * 3 gives 6', true]],
    ex: 'Math answers are numbers; + on numbers never makes text.' }),
]);

// --- l07-comparisons ---------------------------------------------------------
appendTo('l07-comparisons', [
  (x) => wb({ ...x, id: 'l07-comparisons-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'To compare two values, Python uses ___ for equals.',
    b: ['==', '=', '>=', '!='], c: 1,
    ex: "One = stores a value; two == asks 'are these equal?'." }),
  (x) => pf({ ...x, id: 'l07-comparisons-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '⚖️', caption: 'Are both sides equal?', scene: 'mint',
    a: ['==', '=', '=>', '=!'], c: 0,
    ex: 'The double equals == compares two values and gives True or False.' }),
  (x) => tf({ ...x, id: 'l07-comparisons-tf1', type: 'true_false', d: 1, xp: 10,
    p: '10 >= 10 is True.', v: true,
    ex: '>= means greater or equal, so 10 >= 10 passes.' }),
  (x) => sb({ ...x, id: 'l07-comparisons-sb1', type: 'sort_buckets', d: 2, xp: 12,
    p: 'Does the comparison give True or False?',
    b: [['True'], ['False']],
    i: [['5 > 2', 0], ['3 == 3', 0], ['10 >= 9', 0], ['4 != 4', 1], ['2 < 1', 1], ['7 <= 6', 1]],
    ex: 'Each comparison checks the values and answers True or False.' }),
  (x) => sw({ ...x, id: 'l07-comparisons-sw1', type: 'swipe_cards', d: 2, xp: 12,
    p: 'Comparison fact or mix-up?', left: 'Mix-up', right: 'Fact',
    c: [['Comparisons return True or False', true], ['= compares two values', false], ['!= means not equal', true], ['7 < 7 is True', false], ['3 <= 3 is True', true]],
    ex: '= stores; == compares. 7 < 7 is False because 7 is not below 7.' }),
]);

// --- l08-if-else (+4) --------------------------------------------------------
appendTo('l08-if-else', [
  (x) => wb({ ...x, id: 'l08-if-else-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'The ___ keyword catches the case when the if is False.',
    b: ['else', 'elif', 'stop', 'print'], c: 1,
    ex: 'When the if condition is False, Python runs the else block instead.' }),
  (x) => pf({ ...x, id: 'l08-if-else-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '🔀', caption: 'Two paths, one choice', scene: 'coral',
    a: ['if / else', 'for loop', 'comment', 'list'], c: 0,
    ex: 'if / else picks a path: the condition decides which block runs.' }),
  (x) => tf({ ...x, id: 'l08-if-else-tf1', type: 'true_false', d: 1, xp: 10,
    p: 'Only one branch of if / else can run.', v: true,
    ex: 'Python runs either the if block or the else block, never both.' }),
  (x) => sb({ ...x, id: 'l08-if-else-sb1', type: 'sort_buckets', d: 2, xp: 12,
    p: 'Which block runs?',
    b: [['if block runs'], ['else block runs']],
    i: [['age = 20 with age >= 18', 0], ['temp = 35 with temp > 30', 0], ['score = 40 with score >= 50', 1], ['rain = 0 with rain > 0', 1]],
    ex: 'Test each condition: True runs the if block, False runs the else block.' }),
]);

// --- l09-booleans ------------------------------------------------------------
appendTo('l09-booleans', [
  (x) => wb({ ...x, id: 'l09-booleans-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'and is True only when ___ sides are True.',
    b: ['both', 'one', 'no', 'half'], c: 1,
    ex: 'and needs True on both sides; or needs at least one True.' }),
  (x) => pf({ ...x, id: 'l09-booleans-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '💡', caption: 'True or False values', scene: 'yellow',
    a: ['Booleans', 'Strings', 'Lists', 'Comments'], c: 0,
    ex: 'True and False are booleans: the yes/no values of Python.' }),
  (x) => tf({ ...x, id: 'l09-booleans-tf1', type: 'true_false', d: 1, xp: 10,
    p: 'not True gives False.', v: true,
    ex: 'not flips a boolean: not True is False, not False is True.' }),
  (x) => sb({ ...x, id: 'l09-booleans-sb1', type: 'sort_buckets', d: 2, xp: 12,
    p: 'True or False result?',
    b: [['True'], ['False']],
    i: [['True and True', 0], ['True or False', 0], ['not False', 0], ['False and False', 1], ['True and False', 1], ['not True', 1]],
    ex: 'and needs both True; or needs one; not flips the value.' }),
  (x) => cr({ ...x, id: 'l09-booleans-cr1', type: 'chat_reply', d: 2, xp: 12,
    p: 'Kuya Raffy tests your and/or knowledge. Reply best.',
    msg: [['Kuya Raffy', "So 'has_ticket or has_pass' - true if I only have a ticket?"]],
    o: ['Yes - or is True with at least one True', 'No - both must be True', 'No - or always gives False'],
    c: 0,
    cons: ["Right! or passes when at least one side is True, so a ticket alone opens the gate.", "That rule belongs to and. or is happier: one True is already enough.", "or can absolutely be True - it is False only when both sides are False."],
    ex: 'or is True when at least one side is True, so a ticket alone passes.' }),
]);

// --- l10-while-loops ---------------------------------------------------------
appendTo('l10-while-loops', [
  (x) => wb({ ...x, id: 'l10-while-loops-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'A while loop repeats as long as its condition is ___.',
    b: ['True', 'False', 'printed', 'empty'], c: 1,
    ex: 'The while condition is checked before every round; True means run again.' }),
  (x) => pf({ ...x, id: 'l10-while-loops-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '🔁', caption: 'Repeat while the gate is open', scene: 'lavender',
    a: ['while loop', 'comment', 'string', 'variable'], c: 0,
    ex: 'The while loop repeats its block while the condition stays True.' }),
  (x) => tf({ ...x, id: 'l10-while-loops-tf1', type: 'true_false', d: 2, xp: 10,
    p: 'Without a change inside, a while loop can run forever.', v: true,
    ex: 'The condition never turns False if nothing changes - that is an infinite loop.' }),
  (x) => os({ ...x, id: 'l10-while-loops-os1', type: 'order_steps', d: 2, xp: 12,
    p: 'Arrange one countdown loop.',
    s: ['n reaches 0: condition False, loop ends', 'Check n > 0: still True', 'n = n - 1 lowers the counter', 'Check n > 0 the first time', 'print(n) shows the count'],
    o: [3, 4, 2, 1, 0],
    ex: 'Each round: check the condition, run the body, update the variable.' }),
  (x) => sw({ ...x, id: 'l10-while-loops-sw1', type: 'swipe_cards', d: 2, xp: 12,
    p: 'While-loop fact or myth?', left: 'Myth', right: 'Fact',
    c: [['while checks the condition before each round', true], ['while True: never stops on its own', true], ['The condition turning False stops the loop', true], ['while runs exactly 5 times by default', false], ['The loop body is indented', true]],
    ex: 'while is condition-driven: check, run, update, repeat until False.' }),
]);

// --- l11-for-loops -----------------------------------------------------------
appendTo('l11-for-loops', [
  (x) => wb({ ...x, id: 'l11-for-loops-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'range(3) counts 0, 1 and ___.',
    b: ['2', '3', '4', '0'], c: 1,
    ex: 'range(3) gives 0, 1, 2 - it stops before 3.' }),
  (x) => pf({ ...x, id: 'l11-for-loops-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which tool matches the picture?', emoji: '🔢', caption: 'Counting numbers for a loop', scene: 'mint',
    a: ['range()', 'print()', 'len()', 'input()'], c: 0,
    ex: 'range() makes the numbers a for loop counts through, like 0, 1, 2.' }),
  (x) => tf({ ...x, id: 'l11-for-loops-tf1', type: 'true_false', d: 1, xp: 10,
    p: 'A for loop with range(4) runs 4 times.', v: true,
    ex: 'range(4) gives four numbers: 0, 1, 2, 3 - one round each.' }),
  (x) => sb({ ...x, id: 'l11-for-loops-sb1', type: 'sort_buckets', d: 2, xp: 12,
    p: 'Printed by for i in range(2) or not?',
    b: [['Printed'], ['Not printed']],
    i: [['0', 0], ['1', 0], ['2', 1], ['3', 1]],
    ex: 'range(2) gives 0 and 1 only - it stops before 2.' }),
  (x) => si({ ...x, id: 'l11-for-loops-si1', type: 'spot_the_issue', d: 3, xp: 15,
    p: 'One line breaks the loop. Tap the issue.',
    c: [['fruits = ["apple", "banana"]', false], ['for fruit in fruits', true], ['    print(fruit)', false], ['print("Done")', false], ['# loop over the list', false]],
    ex: 'A for line must end with a colon, or Python raises a SyntaxError.' }),
]);

// --- l12-lists ---------------------------------------------------------------
appendTo('l12-lists', [
  (x) => wb({ ...x, id: 'l12-lists-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'nums.___(8) adds 8 at the end of the list.',
    b: ['append', 'len', 'print', 'remove'], c: 1,
    ex: 'append() grows the list by adding one item at the end.' }),
  (x) => pf({ ...x, id: 'l12-lists-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '📋', caption: 'Values in numbered order', scene: 'sky',
    a: ['List', 'Comment', 'Boolean', 'Loop'], c: 0,
    ex: 'A list keeps several values in order inside square brackets.' }),
  (x) => tf({ ...x, id: 'l12-lists-tf1', type: 'true_false', d: 1, xp: 10,
    p: 'In the list [10, 20, 30], the 20 is at index 1.', v: true,
    ex: 'Indexes start at 0: 10 is index 0, so 20 is index 1.' }),
  (x) => os({ ...x, id: 'l12-lists-os1', type: 'order_steps', d: 2, xp: 12,
    p: 'Arrange building a list.',
    s: ['print(len(cart)) shows 2', 'Create the empty list: cart = []', 'Append "rice"', 'Append "eggs"'],
    o: [1, 2, 3, 0],
    ex: 'Start empty, append items one by one, then len() counts them.' }),
  (x) => sw({ ...x, id: 'l12-lists-sw1', type: 'swipe_cards', d: 2, xp: 12,
    p: 'List fact or myth?', left: 'Myth', right: 'Fact',
    c: [['Lists keep items in order', true], ['Indexing starts at 0', true], ['nums[-1] is the last item', true], ['len() adds an item', false], ['append() adds to the end', true]],
    ex: 'len() counts items; only append() adds them.' }),
]);

// --- l13-functions -----------------------------------------------------------
appendTo('l13-functions', [
  (x) => wb({ ...x, id: 'l13-functions-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'You start a function definition with the keyword ___.',
    b: ['def', 'if', 'for', 'print'], c: 1,
    ex: 'def tells Python you are defining a function with a name.' }),
  (x) => pf({ ...x, id: 'l13-functions-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '🧰', caption: 'A named block you can reuse', scene: 'coral',
    a: ['Function', 'Variable', 'Comment', 'List'], c: 0,
    ex: 'A function wraps code under a name you can call again and again.' }),
  (x) => tf({ ...x, id: 'l13-functions-tf1', type: 'true_false', d: 2, xp: 10,
    p: 'Defining a function with def runs it immediately.', v: false,
    ex: 'def only creates the function; the code runs when you call it.' }),
  (x) => sb({ ...x, id: 'l13-functions-sb1', type: 'sort_buckets', d: 2, xp: 12,
    p: 'Defining a function or calling it?',
    b: [['Defining'], ['Calling']],
    i: [['def cheer():', 0], ['def wave(name):', 0], ['def sing():', 0], ['cheer()', 1], ['wave("Ada")', 1], ['greet("Bo")', 1]],
    ex: 'def with a colon creates the function; the name with brackets calls it.' }),
  (x) => sw({ ...x, id: 'l13-functions-sw1', type: 'swipe_cards', d: 2, xp: 12,
    p: 'Function fact or myth?', left: 'Myth', right: 'Fact',
    c: [['Functions keep code tidy and reusable', true], ['A call runs the function body', true], ['def runs the body right away', false], ['Parameters are inputs a function takes', true], ['You can call a function many times', true]],
    ex: 'Define once with def, call as often as you need.' }),
]);

// --- l14-debugging (+4) ------------------------------------------------------
appendTo('l14-debugging', [
  (x) => wb({ ...x, id: 'l14-debugging-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'A NameError often means a name has a ___ in it.',
    b: ['typo', 'comment', 'loop', 'quote'], c: 1,
    ex: 'Python raises NameError when a name does not exist - often a misspelling.' }),
  (x) => pf({ ...x, id: 'l14-debugging-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '🐞', caption: 'Hunt the mistake, fix the code', scene: 'mint',
    a: ['Debugging', 'Defining', 'Printing', 'Looping'], c: 0,
    ex: 'Debugging means finding the bug and fixing it one change at a time.' }),
  (x) => tf({ ...x, id: 'l14-debugging-tf1', type: 'true_false', d: 1, xp: 10,
    p: 'Error messages are clues that show where to look.', v: true,
    ex: 'Python errors include the line number and problem type - start there.' }),
  (x) => sb({ ...x, id: 'l14-debugging-sb1', type: 'sort_buckets', d: 2, xp: 12,
    p: 'SyntaxError or NameError?',
    b: [['SyntaxError'], ['NameError']],
    i: [['for i in range(3)   # missing colon', 0], ["print('Hi'", 0], ['prnt(total)', 1], ['print(nmae)', 1]],
    ex: 'Misspelled names raise NameError; unreadable lines raise SyntaxError.' }),
]);

// --- l15-problem-solving -----------------------------------------------------
appendTo('l15-problem-solving', [
  (x) => wb({ ...x, id: 'l15-problem-solving-wb1', type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'Good planning step one: ___ the problem first.',
    b: ['understand', 'delete', 'print', 'guess'], c: 1,
    ex: 'Understand, plan, write, check - understanding first keeps the plan honest.' }),
  (x) => pf({ ...x, id: 'l15-problem-solving-pf1', type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which habit matches the picture?', emoji: '🧩', caption: 'Solve it piece by piece', scene: 'lavender',
    a: ['Plan the steps', 'Delete everything', 'Skip the testing', 'Guess and go'], c: 0,
    ex: 'Plan first: understand the problem, list the steps, then write code.' }),
  (x) => tf({ ...x, id: 'l15-problem-solving-tf1', type: 'true_false', d: 1, xp: 10,
    p: 'Tracing by hand can predict what a loop prints.', v: true,
    ex: 'Write the variables down each round and you can predict the output.' }),
  (x) => sb({ ...x, id: 'l15-problem-solving-sb1', type: 'sort_buckets', d: 2, xp: 12,
    p: 'Loop for it or decide with if?',
    b: [['Loop for it'], ['Decide with if']],
    i: [['Print every name in a list', 0], ['Repeat 10 laps', 0], ['Print Pass only if score >= 50', 1], ['Choose the bigger discount', 1]],
    ex: 'Loops repeat work; conditions choose between paths.' }),
  (x) => sw({ ...x, id: 'l15-problem-solving-sw1', type: 'swipe_cards', d: 2, xp: 12,
    p: 'Good habit or bad habit?', left: 'Bad habit', right: 'Good habit',
    c: [['Understand before you code', true], ['Check the result against the problem', true], ['Fix everything at once', false], ['Trace loops by hand when unsure', true], ['Plan the steps first', true]],
    ex: 'Slow planning beats fast guessing - and test one fix at a time.' }),
]);

// ---------------------------------------------------------------------------
// new modules + lessons
// ---------------------------------------------------------------------------
const LO16 = 'Grow and shrink lists with append, remove and len.';
const LO17 = 'Loop over list items to print, count and total them.';
const LO18 = 'Replace list items by index and build lists from empty.';
const LO19 = 'Plan and build a small program with lists.';
const LO20 = 'Write functions with parameters and call them with arguments.';
const LO21 = 'Use return to send results back and store them.';
const LO22 = 'Combine if / else with return to build deciding functions.';
const LO23 = 'Combine lists, loops, functions and conditions in one program.';

function newLesson(l) {
  return {
    id: l.id, moduleId: l.m, title: l.title, subtitle: l.sub,
    intro: { body: l.body, code: l.code, output: l.out, cards: l.cards },
    questions: l.qs,
  };
}
const card = (text, icon, example) => (example === undefined ? { text, icon } : { text, icon, example });

// --- l16-list-methods --------------------------------------------------------
const l16qs = [
  mp({ id: 'l16-q1', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'match_pairs', d: 1, xp: 12, rot: 2,
    p: 'Match each list tool to what it does.',
    pairs: [['cart.append("eggs")', 'adds to the end'], ['cart.remove("milk")', 'deletes a matching item'], ['len(cart)', 'counts the items'], ['"eggs" in cart', 'checks if a value is inside']],
    ex: 'append grows, remove shrinks, len counts, and in checks membership.' }),
  mc({ id: 'l16-q2', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'multiple_choice', d: 1, xp: 10,
    p: 'What does cart.append("milk") do?',
    a: ['Adds "milk" at the end', 'Replaces the first item', 'Deletes "milk"', 'Sorts the list'], c: 0,
    ex: 'append() adds its value as the last item; it never replaces or deletes.' }),
  wb({ id: 'l16-q3', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: '___ deletes the first matching item from a list.',
    b: ['remove', 'append', 'len', 'print'], c: 1,
    ex: 'remove() searches for the value and deletes the first match it finds.' }),
  mc({ id: 'l16-q4', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'predict_output', d: 2, xp: 12,
    p: 'What does this program print?',
    code: 'cart = ["rice", "eggs"]\ncart.append("milk")\nprint(len(cart))',
    a: ['2', '3', '1', '"milk"'], c: 1,
    ex: 'The list starts with 2 items; appending milk makes len 3.' }),
  pf({ id: 'l16-q5', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which tool matches the picture?', emoji: '🛒', caption: 'One more item in the cart', scene: 'coral',
    a: ['append()', 'remove()', 'len()', 'sort()'], c: 0,
    ex: 'The growing cart is append(): each call adds one item at the end.' }),
  tf({ id: 'l16-q6', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'true_false', d: 1, xp: 10,
    p: '"eggs" in cart checks if eggs is inside the list.', v: true,
    ex: 'The in check answers True or False about membership.' }),
  mc({ id: 'l16-q7', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'missing_code', d: 2, xp: 12,
    p: 'Fill the blank so the program prints 2.',
    code: 'cart = ["rice", "eggs", "milk"]\n___\nprint(len(cart))',
    a: ['cart.remove("milk")', 'cart.append("milk")', 'cart.len()', 'print(cart)'], c: 0,
    ex: 'Removing milk leaves 2 items. Appending would make 4.' }),
  uc({ id: 'l16-q8', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'understand_code', d: 1, xp: 10,
    p: 'Tap each highlighted piece to see how list methods work.',
    code: 'cart = ["rice", "eggs"]\ncart.remove("rice")\nprint(len(cart))',
    ex: 'remove() deletes the first matching item; len(cart) then counts 1.',
    tk: [
      ['cart', 'variable', 'The list variable holding the shopping items.'],
      ['["rice", "eggs"]', 'value', 'The starting list: two items in order.'],
      ['.remove("rice")', 'function', 'Deletes the first item equal to "rice".'],
      ['len(cart)', 'function', 'Counts the items left after the removal: 1.'],
    ] }),
  sb({ id: 'l16-q9', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'sort_buckets', d: 2, xp: 12,
    p: 'Grows the list or shrinks it?',
    b: [['Grows the list'], ['Shrinks the list']],
    i: [['cart.append("kape")', 0], ['cart.append("gulay")', 0], ['cart.remove("rice")', 1], ['cart.remove("milk")', 1]],
    ex: 'append adds an item; remove deletes one. Both change len().' }),
  tc({ id: 'l16-q10', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'trace_code', d: 2, xp: 12,
    p: 'Step through the program and watch the list change.',
    code: 'cart = ["rice"]\ncart.append("eggs")\ncart.remove("rice")\nprint(len(cart))\nprint(cart[0])',
    ex: 'Append grows to 2, remove drops to 1, and cart[0] is now "eggs".',
    st: [
      [1, { cart: '["rice"]' }, null, 'The list starts with one item.'],
      [2, { cart: '["rice", "eggs"]' }, null, 'append puts eggs at the end.'],
      [3, { cart: '["eggs"]' }, null, 'remove deletes the matching rice.'],
      [4, { cart: '["eggs"]' }, '1', 'len counts one item.'],
      [5, { cart: '["eggs"]' }, 'eggs', 'Index 0 now holds eggs.'],
    ] }),
  sc({ id: 'l16-q11', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'scenario_choice', d: 2, xp: 12,
    p: 'Which line records the sale in the sold list?',
    scenario: 'Your sari-sari store app keeps sold items in a list called sold. A pack of sardines just sold out. Which line records it?',
    a: ['sold.append("sardines")', 'sold.remove("sardines")', 'print(sold)', 'len(sold)'],
    c: 0,
    cons: ['Right - the sale adds sardines to the sold list, exactly what append() is for.', 'That deletes sardines from the list instead of recording the sale - wrong direction.', 'Printing the list shows it but records nothing - the sale is missing.', 'len() only counts items; it cannot record the new sale.'],
    ex: 'Recording a new sale means adding to the list: sold.append("sardines").' }),
  ac({ id: 'l16-q12', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'arrange_code', d: 2, xp: 12,
    p: 'Arrange the lines so the program prints 2.',
    b: ['cart = []', 'cart.append("soap")', 'cart.append("shampoo")', 'print(len(cart))'],
    ex: 'Create the list first, append twice, then print the count of 2.' }),
  cr({ id: 'l16-q13', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'chat_reply', d: 2, xp: 12,
    p: 'Besh asks a list question. Reply best.',
    msg: [['Besh', "Pano malaman kung nasa list na ba si 'milk'?"]],
    o: ['Use "milk" in cart', 'Use cart.remove("milk")', 'Use print(cart)'],
    c: 0,
    cons: ['Yes - the in check answers True or False without changing the list at all.', 'That deletes milk if it exists - a check should never destroy data.', 'Printing dumps the whole list; it works but you must squint, and in is cleaner.'],
    ex: '"milk" in cart is the membership check; it never changes the list.' }),
  cc({ id: 'l16-q14', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'complete_code', d: 2, xp: 12,
    p: 'Complete the line so it adds vitamins and the count prints 3.',
    code: 'cart = ["soap", "shampoo"]\n___("vitamins")\nprint(len(cart))',
    acc: ['cart.append'], hint: ['cart.append', 'append', 'cart.add'],
    ex: 'cart.append("vitamins") grows the list to 3 items.' }),
  fe({ id: 'l16-q15', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'find_error', d: 3, xp: 15,
    p: 'This program crashes. Which answer describes the bug?',
    code: 'cart = ["rice", "eggs"]\ncart.remove("milk")\nprint(cart)',
    a: ['remove crashes when the item is not in the list', 'Lists cannot hold text', 'remove needs square brackets', 'print cannot show lists'], c: 0,
    ex: 'Milk was never added, so remove finds nothing and raises a ValueError.' }),
  wcq({ id: 'l16-q16', m: 'm4', l: 'l16-list-methods', t: 't-lists', lo: LO16, type: 'write_code', d: 2, xp: 15,
    p: 'Write the missing lines: append eggs, then print the whole list.',
    ex: 'cart.append("eggs") grows the list and print(cart) shows ["rice", "eggs"].',
    starter: 'cart = ["rice"]\n# add eggs and print below\n',
    ch: [['cart.append("eggs") is used', 'cart\\.append\\s*\\(\\s*["\']eggs["\']\\s*\\)'], ['print(cart) is called', 'print\\s*\\(\\s*cart\\s*\\)']],
    sample: 'cart = ["rice"]\ncart.append("eggs")\nprint(cart)' }),
];
const l16 = newLesson({
  id: 'l16-list-methods', m: 'm4', title: 'Growing and Shrinking Lists', sub: 'Make lists change while the program runs.',
  body: 'Lists can grow and shrink while your program runs. cart.append("eggs") adds an item at the end, cart.remove("milk") deletes the first matching item, and len(cart) counts what is left. The in check asks whether a value is already inside the list without changing anything.',
  code: 'cart = ["rice"]\ncart.append("eggs")\nprint(len(cart))\nprint("eggs" in cart)',
  out: '2\nTrue',
  cards: [
    card('append() adds one item at the end of a list.', 'cart', "cart.append('eggs')"),
    card('remove() deletes the first matching item.', 'close-circle', "cart.remove('milk')"),
    card('len() counts items; in checks membership.', 'search', "'eggs' in cart gives True"),
    card('Lists change while the program runs - they are not frozen.', 'swap-horizontal'),
  ],
  qs: l16qs,
});

// --- l17-loops-over-lists ----------------------------------------------------
const LO17B = 'Trace how a loop variable takes each list value in turn.';
const l17qs = [
  mp({ id: 'l17-q1', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'match_pairs', d: 1, xp: 12, rot: 2,
    p: 'Match each piece of the total loop to its job.',
    pairs: [['for p in prices:', 'visits every price'], ['total = total + p', 'grows the running total'], ['print(total)', 'shows the final sum'], ['total = 0', 'starts the total at zero']],
    ex: 'Start the total at 0, add each price, then print the sum.' }),
  mc({ id: 'l17-q2', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'multiple_choice', d: 1, xp: 10,
    p: 'What does "for p in prices:" do?',
    a: ['Runs the block once per price', 'Runs the block once in total', 'Deletes the prices', 'Sorts the prices'], c: 0,
    ex: 'The for loop runs its indented block one time for every item in the list.' }),
  wb({ id: 'l17-q3', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17B, type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'In "for p in prices", p holds each ___ of the list.',
    b: ['item', 'error', 'comment', 'bracket'], c: 1,
    ex: 'The loop variable p takes one item per round: first price, then the next.' }),
  mc({ id: 'l17-q4', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'predict_output', d: 2, xp: 12,
    p: 'What does this program print?',
    code: 'fruits = ["apple", "banana"]\nfor f in fruits:\n    print(f)',
    a: ['apple then banana, each on its own line', 'banana then apple', 'apple and banana on one line', 'Nothing prints'], c: 0,
    ex: 'One round per item, in list order: apple first, then banana.' }),
  pf({ id: 'l17-q5', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which tool matches the picture?', emoji: '🔁', caption: 'One item each round', scene: 'lavender',
    a: ['for loop', 'if else', 'comment', 'string'], c: 0,
    ex: 'The repeating arrows are the for loop: one item per round.' }),
  tf({ id: 'l17-q6', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'true_false', d: 1, xp: 10,
    p: 'Looping over a list needs range().', v: false,
    ex: 'The list itself decides the rounds; range() is for counting numbers.' }),
  mc({ id: 'l17-q7', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'missing_code', d: 2, xp: 12,
    p: 'Fill the blank so the program prints 8.',
    code: 'nums = [3, 5]\ntotal = 0\nfor n in nums:\n    ___\nprint(total)',
    a: ['total = total + n', 'print(n)', 'total = 8', 'n = n + 1'], c: 0,
    ex: 'Adding each n to total gives 3 + 5 = 8.' }),
  uc({ id: 'l17-q8', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17B, type: 'understand_code', d: 1, xp: 10,
    p: 'Tap each highlighted piece to see how the loop runs.',
    code: 'names = ["Ada", "Bo"]\nfor name in names:\n    print("Hi", name)',
    ex: 'The loop greets every name: Hi Ada first, then Hi Bo.',
    tk: [
      ['names', 'variable', 'The list the loop walks through.'],
      ['for ... in ...', 'keyword', 'Starts a once-per-item loop.'],
      ['name', 'variable', 'The loop variable: one list item per round.'],
      ['print("Hi", name)', 'function', 'Runs each round with the current name.'],
    ] }),
  os({ id: 'l17-q9', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'order_steps', d: 2, xp: 12,
    p: 'Arrange the rounds of the total loop for prices [15, 8, 12].',
    s: ['Start: total = 0', 'Round 1: add 15, total is 15', 'Round 2: add 8, total is 23', 'Round 3: add 12, total is 35', 'print(total) shows 35'],
    o: [0, 1, 2, 3, 4],
    ex: 'The total grows round by round until the list runs out.' }),
  tc({ id: 'l17-q10', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'trace_code', d: 2, xp: 12,
    p: 'Trace the loop round by round.',
    code: 'nums = [2, 4]\ntotal = 0\nfor n in nums:\n    total = total + n\nprint(total)',
    ex: 'total starts at 0, takes 2, then 6 - that is what prints.',
    st: [
      [2, { total: '0', nums: '[2, 4]' }, null, 'The total starts at zero.'],
      [4, { total: '2', n: '2' }, null, 'Round 1: total becomes 0 + 2 = 2.'],
      [4, { total: '6', n: '4' }, null, 'Round 2: total becomes 2 + 4 = 6.'],
      [5, { total: '6' }, '6', 'The list is empty of new items; print shows 6.'],
    ] }),
  sc({ id: 'l17-q11', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'scenario_choice', d: 2, xp: 12,
    p: 'Which loop prints every item on its own line?',
    scenario: 'Your tindahan receipt app must show every item of the list cart on its own line. Which line does it?',
    a: ['for item in cart: print(item)', 'print(cart)', 'if item in cart: print(item)', 'while True: print(item)'],
    c: 0,
    cons: ['Right - a for loop visits every item and prints it on its own line.', 'That prints the whole list once, brackets and all - not one per line.', 'An if runs only once; it is a decision, not a repetition.', 'while True never stops - your receipt would print forever.'],
    ex: 'for item in cart repeats the print for every item, in order.' }),
  ac({ id: 'l17-q12', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'arrange_code', d: 2, xp: 12,
    p: 'Arrange the lines so the program totals the list.',
    b: ['total = 0', 'for p in prices:', '    total = total + p', 'print(total)'],
    ex: 'Start the total, loop and add, then print after the loop ends.' }),
  si({ id: 'l17-q13', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'spot_the_issue', d: 3, xp: 15,
    p: 'One line stops this program from running. Tap the issue.',
    c: [['prices = [10, 20]', false], ['total = 0', false], ['for p in prices', true], ['    total = total + p', false], ['print(total)', false]],
    ex: 'The for line is missing its colon, so Python raises a SyntaxError.' }),
  cc({ id: 'l17-q14', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'complete_code', d: 2, xp: 12,
    p: 'Complete the for line so it loops over nums.',
    code: 'nums = [1, 2, 3]\ntotal = 0\nfor n in ___:\n    total = total + n\nprint(total)',
    acc: ['nums'], hint: ['nums', 'n', 'range'],
    ex: 'The loop walks through nums, so its name goes after in.' }),
  fe({ id: 'l17-q15', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'find_error', d: 3, xp: 15,
    p: 'This program crashes before printing. Which answer describes the bug?',
    code: 'nums = [4, 6]\ntotal = 0\nfor n in nums:\ntotal = total + n\nprint(total)',
    a: ['The loop body must be indented', 'for cannot use lists', 'total must start at 1', 'print needs the loop variable'], c: 0,
    ex: 'The body lost its indent, so Python raises an IndentationError.' }),
  wcq({ id: 'l17-q16', m: 'm4', l: 'l17-loops-over-lists', t: 't-loops', lo: LO17, type: 'write_code', d: 2, xp: 15,
    p: 'Write a loop that prints every name in friends on its own line.',
    ex: 'The for loop takes each name in turn; print inside shows Ana, then Jo.',
    starter: 'friends = ["Ana", "Jo"]\n# your loop below\n',
    ch: [['A for loop over friends with a colon', 'for\\s+\\w+\\s+in\\s+friends\\s*:'], ['print() is called inside the loop', 'print\\s*\\(']],
    sample: 'friends = ["Ana", "Jo"]\nfor name in friends:\n    print(name)' }),
];
const l17 = newLesson({
  id: 'l17-loops-over-lists', m: 'm4', title: 'Loops Meet Lists', sub: 'One round per item - no counting needed.',
  body: 'for item in list runs the block once per item - no range needed. Use it to print a receipt, count items, or add up prices. The loop variable takes each value in turn, and the loop ends when the list has no new values left. Totals need a variable that starts at 0 before the loop.',
  code: 'prices = [15, 8, 12]\ntotal = 0\nfor p in prices:\n    total = total + p\nprint(total)',
  out: '35',
  cards: [
    card('for p in prices visits every item, one round each.', 'repeat', 'for p in prices:'),
    card('The loop variable holds one item per round.', 'person', 'p is 15, then 8, then 12'),
    card('total = total + p grows across the rounds.', 'trending-up', 'total = total + p'),
    card('No range() needed - the list decides the rounds.', 'list'),
  ],
  qs: l17qs,
});

// --- l18-updating-lists ------------------------------------------------------
const l18qs = [
  mp({ id: 'l18-q1', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'match_pairs', d: 1, xp: 12, rot: 1,
    p: 'Match each line to what it changes.',
    pairs: [['nums[0] = 99', 'replaces the first item'], ['nums.append(7)', 'adds 7 at the end'], ['nums[-1]', 'reads the last item'], ['len(nums)', 'counts the items']],
    ex: 'Index assignment replaces; append adds; -1 reads the newest item.' }),
  mc({ id: 'l18-q2', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'multiple_choice', d: 1, xp: 10,
    p: 'How do you put 5 into the second slot of nums?',
    a: ['nums[1] = 5', 'nums[2] = 5', 'nums(1) = 5', 'nums[5] = 1'], c: 0,
    ex: 'Slots start at 0, so the second slot is index 1.' }),
  wb({ id: 'l18-q3', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'An empty list is written as ___ .',
    b: ['[]', '""', '()', '##'], c: 1,
    ex: 'Square brackets with nothing inside make an empty list.' }),
  mc({ id: 'l18-q4', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'predict_output', d: 2, xp: 12,
    p: 'What does this program print?',
    code: 'nums = [4, 5, 6]\nnums[1] = 9\nprint(nums[1])',
    a: ['9', '5', '4', '6'], c: 0,
    ex: 'The assignment overwrites slot 1, so reading it shows 9.' }),
  pf({ id: 'l18-q5', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which action matches the picture?', emoji: '♻️', caption: 'Old value out, new value in', scene: 'yellow',
    a: ['Replace by index', 'Delete the list', 'Print the list', 'Rename the list'], c: 0,
    ex: 'The swap arrows are index assignment: same slot, new value.' }),
  tf({ id: 'l18-q6', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'true_false', d: 2, xp: 10,
    p: 'nums[0] = 99 makes the list longer.', v: false,
    ex: 'Assignment by index replaces a value; only append() changes the size.' }),
  mc({ id: 'l18-q7', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'missing_code', d: 2, xp: 12,
    p: 'Fill the blank so the program prints [1, 8, 3].',
    code: 'nums = [1, 2, 3]\n___\nprint(nums)',
    a: ['nums[1] = 8', 'nums[8] = 1', 'nums.append(8)', 'nums.remove(8)'], c: 0,
    ex: 'Slot 1 holds 2; overwriting it with 8 gives [1, 8, 3].' }),
  uc({ id: 'l18-q8', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'understand_code', d: 1, xp: 10,
    p: 'Tap each highlighted piece to see index assignment in action.',
    code: 'nums = [5, 6]\nnums[0] = 12\nprint(nums[-1])',
    ex: 'Slot 0 now holds 12; the last item is still 6.',
    tk: [
      ['nums', 'variable', 'The list being changed.'],
      ['[0]', 'operator', 'Slot zero - the first position.'],
      ['= 12', 'operator', 'Writes 12 over the old value 5.'],
      ['[-1]', 'operator', 'Negative index: the last item, 6.'],
    ] }),
  sb({ id: 'l18-q9', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'sort_buckets', d: 2, xp: 12,
    p: 'Changes a value or changes the size?',
    b: [['Changes a value'], ['Changes the size']],
    i: [['nums[0] = 9', 0], ['nums[2] = 1', 0], ['nums.append(9)', 1], ['nums.remove(2)', 1]],
    ex: 'Index assignment swaps values in place; append and remove resize.' }),
  tc({ id: 'l18-q10', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'trace_code', d: 2, xp: 12,
    p: 'Trace how the cart is built and read.',
    code: 'cart = []\ncart.append("rice")\ncart.append("ulam")\nprint(len(cart))\nprint(cart[-1])',
    ex: 'Two appends make len 2, and cart[-1] reads the newest item.',
    st: [
      [1, { cart: '[]' }, null, 'The cart starts empty.'],
      [2, { cart: '["rice"]' }, null, 'Rice is appended.'],
      [3, { cart: '["rice", "ulam"]' }, null, 'Ulam joins at the end.'],
      [4, { cart: '["rice", "ulam"]' }, '2', 'len counts 2 items.'],
      [5, { cart: '["rice", "ulam"]' }, 'ulam', 'cart[-1] is the last item.'],
    ] }),
  sc({ id: 'l18-q11', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'scenario_choice', d: 2, xp: 12,
    p: 'Which line updates the stock count?',
    scenario: "Your stock list tracks sacks of rice at slot 0. After today's sales only 2 sacks remain. Which line updates it?",
    a: ['stock[0] = 2', 'stock.append(2)', 'stock.remove(2)', 'print(stock[0])'],
    c: 0,
    cons: ['Right - slot 0 is overwritten with the new count, keeping the list the same size.', 'Appending adds a new slot - the list grows and the count is wrong.', 'Removing the value 2 deletes a slot - not what a stock update does.', 'Printing only shows the old value; nothing is updated.'],
    ex: 'stock[0] = 2 replaces the value in slot 0 without resizing.' }),
  ac({ id: 'l18-q12', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'arrange_code', d: 2, xp: 12,
    p: 'Arrange the lines so the program prints [8, 2, 9].',
    b: ['nums = [1, 2]', 'nums[0] = 8', 'nums.append(9)', 'print(nums)'],
    ex: 'Create, replace slot 0, append 9, then print the list.' }),
  sw({ id: 'l18-q13', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'swipe_cards', d: 3, xp: 12,
    p: 'Will it work or crash?', left: 'Crash', right: 'Works',
    c: [['nums[1] = 5 on a 2-item list', true], ['nums[5] = 5 on a 3-item list', false], ['cart.append("x") on any list', true], ['empty[0] = 1 on a new empty list', false], ['nums[-1] = 0 to replace the last item', true]],
    ex: 'Only existing slots can be assigned; empty lists have none.' }),
  cc({ id: 'l18-q14', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'complete_code', d: 2, xp: 12,
    p: 'Complete the line so slot 1 becomes 10.',
    code: 'nums = [7, 8]\nnums[1] = ___\nprint(nums[1])',
    acc: ['10'], hint: ['10', '1', 'nums'],
    ex: 'The new value 10 lands in slot 1, replacing 8.' }),
  fe({ id: 'l18-q15', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'find_error', d: 3, xp: 15,
    p: 'This program crashes. Which answer describes the bug?',
    code: 'nums = [1, 2, 3]\nprint(nums[5])',
    a: ['Index 5 does not exist in a 3-item list', 'print cannot read lists', 'The list needs quotes', 'Index 5 exists but is empty'], c: 0,
    ex: 'Valid indexes are 0 to 2; slot 5 raises an IndexError.' }),
  wcq({ id: 'l18-q16', m: 'm4', l: 'l18-updating-lists', t: 't-lists', lo: LO18, type: 'write_code', d: 2, xp: 15,
    p: 'Append 20 to scores, then print the last item with a negative index.',
    ex: 'append grows the list to [10, 20]; scores[-1] reads the last item, 20.',
    starter: 'scores = [10]\n# append and print below\n',
    ch: [['scores.append(20) is used', 'scores\\.append\\s*\\(\\s*20\\s*\\)'], ['print(scores[-1]) is used', 'print\\s*\\(\\s*scores\\[-1\\]\\s*\\)']],
    sample: 'scores = [10]\nscores.append(20)\nprint(scores[-1])' }),
];
const l18 = newLesson({
  id: 'l18-updating-lists', m: 'm4', title: 'Changing List Items', sub: 'Swap values by index, build from empty.',
  body: 'You can replace any item by index: nums[0] = 99 puts 99 in the first slot without changing the list size. Lists start empty with [] and grow with append. Reading nums[-1] always shows the newest item of a growing list - handy right after an append.',
  code: 'nums = [1, 2]\nnums[0] = 99\nnums.append(7)\nprint(nums)\nprint(nums[-1])',
  out: '[99, 2, 7]\n7',
  cards: [
    card('nums[0] = 99 replaces the first slot in place.', 'swap-horizontal', 'nums[0] = 99'),
    card('[] makes an empty list; append fills it.', 'cart', 'cart = []'),
    card('nums[-1] is the last item - handy after appends.', 'search', 'nums[-1]'),
    card('Assigning by index never changes the list size.', 'scale'),
  ],
  qs: l18qs,
});

// --- l19-list-project --------------------------------------------------------
const LO19B = 'Debug list programs by reading errors and checking one change.';
const l19qs = [
  mp({ id: 'l19-q1', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'match_pairs', d: 1, xp: 12, rot: 2,
    p: 'Match each store event to the line that handles it.',
    pairs: [['Start the program', 'list the stock'], ['An item sells', 'stock.remove(item)'], ['A delivery arrives', 'stock.append(item)'], ['Boss asks the count', 'print(len(stock))']],
    ex: 'remove records a sale, append a delivery, and len reports the count.' }),
  mc({ id: 'l19-q2', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'multiple_choice', d: 1, xp: 10,
    p: 'What is the first step of solving any small problem?',
    a: ['Understand the problem', 'Write the final line first', 'Add random features', 'Rename all variables'], c: 0,
    ex: 'Understand, plan, write, check - understanding always comes first.' }),
  wb({ id: 'l19-q3', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'Work in steps: understand, plan, ___, check.',
    b: ['write', 'sleep', 'guess', 'repeat'], c: 1,
    ex: 'The four steps: understand, plan, write, check.' }),
  mc({ id: 'l19-q4', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'predict_output', d: 2, xp: 12,
    p: 'What does this program print?',
    code: 'stock = ["sardines", "soap"]\nstock.append("noodles")\nstock.remove("sardines")\nprint(len(stock))',
    a: ['2', '3', '1', '"noodles"'], c: 0,
    ex: 'Two items, plus noodles, minus sardines: 2 remain.' }),
  pf({ id: 'l19-q5', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'picture_flashcard', d: 1, xp: 10,
    p: 'What does the picture represent?', emoji: '🏪', caption: 'Your tracker runs the stall', scene: 'mint',
    a: ['A real project', 'A comment', 'A crash', 'A typo'], c: 0,
    ex: 'A small program that tracks real stock is a genuine project.' }),
  tf({ id: 'l19-q6', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'true_false', d: 1, xp: 10,
    p: 'Checking the result against the problem is part of the plan.', v: true,
    ex: 'Understand, plan, write, check - the last step catches surprises.' }),
  mc({ id: 'l19-q7', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'missing_code', d: 2, xp: 12,
    p: 'Fill the blank so the count prints 3.',
    code: 'stock = ["sardines", "soap", "rice"]\nstock.remove("soap")\n___\nprint(len(stock))',
    a: ['stock.append("shampoo")', 'stock.remove("rice")', 'print(stock[3])', 'stock = 3'], c: 0,
    ex: 'After removing soap, appending one item brings the count back to 3.' }),
  uc({ id: 'l19-q8', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'understand_code', d: 1, xp: 10,
    p: 'Tap each highlighted piece to see the tracker at work.',
    code: 'stock = ["sardines", "noodles"]\nstock.remove("noodles")\nstock.append("rice")\nprint(stock)',
    ex: 'Sell noodles, restock rice, then print the list to check.',
    tk: [
      ['stock', 'variable', 'The store\'s list of items.'],
      ['.remove("noodles")', 'function', 'Sells out: deletes the matching item.'],
      ['.append("rice")', 'function', 'Restocks: adds the item at the end.'],
      ['print(stock)', 'function', 'Shows the whole list to check your work.'],
    ] }),
  os({ id: 'l19-q9', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'order_steps', d: 1, xp: 12,
    p: 'Arrange the four problem-solving steps.',
    s: ['Understand: what must the program do?', 'Plan: list the steps on paper', 'Write: translate each step to code', 'Check: run it and compare the output'],
    o: [0, 1, 2, 3],
    ex: 'Understand, plan, write, check - in that order.' }),
  tc({ id: 'l19-q10', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'trace_code', d: 2, xp: 12,
    p: 'Trace the tracker: sale, delivery, report.',
    code: 'stock = ["soap"]\nstock.append("rice")\nstock.remove("soap")\nprint(len(stock))',
    ex: 'One delivery and one sale leave exactly one item: rice.',
    st: [
      [1, { stock: '["soap"]' }, null, 'The shelf starts with soap.'],
      [2, { stock: '["soap", "rice"]' }, null, 'The rice delivery arrives.'],
      [3, { stock: '["rice"]' }, null, 'Soap sells out and is removed.'],
      [4, { stock: '["rice"]' }, '1', 'len reports one item left.'],
    ] }),
  sc({ id: 'l19-q11', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'scenario_choice', d: 2, xp: 12,
    p: 'Which line order matches the plan?',
    scenario: 'Nanay wants the count after today: one item sold out, one delivery arrived, then report how many are left. Your plan says remove, append, then len. Which order of lines matches?',
    a: ['remove first, append second, len last', 'len first, remove second, append last', 'append twice, remove once, no len', 'print only, no changes'],
    c: 0,
    cons: ['Right - follow the plan exactly: record the sale, the delivery, then report.', 'Printing the count first reports the old number before any change happens.', 'Two appends would overcount the delivery - the plan says one.', 'Printing without changes tells Nanay nothing about today.'],
    ex: 'Code the plan in order: remove, append, then report with len.' }),
  ac({ id: 'l19-q12', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'arrange_code', d: 2, xp: 12,
    p: 'Arrange the tracker lines so the count prints 2.',
    b: ['stock = ["sardines", "soap"]', 'stock.remove("sardines")', 'stock.append("rice")', 'print(len(stock))'],
    ex: 'Two items, one sale, one delivery: 2 left.' }),
  cr({ id: 'l19-q13', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'chat_reply', d: 2, xp: 12,
    p: 'Aling Nena asks how to see the remaining stock. Reply best.',
    msg: [['Tindera Aling Nena', 'After sales, pano malaman kung ilan natira?']],
    o: ['print(len(stock))', 'print(stock.len())', 'print(size(stock))'],
    c: 0,
    cons: ['Yes - len(stock) counts the items and print shows it.', 'Python lists have no .len() method - the count comes from the len() function.', 'There is no size() function for lists in Python either.'],
    ex: 'len(stock) is the Python way to count list items.' }),
  cc({ id: 'l19-q14', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'complete_code', d: 2, xp: 12,
    p: 'Complete the line so the list prints [\'rice\'].',
    code: 'stock = ["sardines"]\nstock.remove("sardines")\nstock.___("rice")\nprint(stock)',
    acc: ['append'], hint: ['append', 'remove', 'add'],
    ex: 'After the sale, append restocks rice as the only item.' }),
  fe({ id: 'l19-q15', m: 'm4', l: 'l19-list-project', t: 't-debugging', lo: LO19B, type: 'find_error', d: 3, xp: 15,
    p: 'The tracker crashes on line 2. Which answer describes the bug?',
    code: 'stock = ["sardines", "soap"]\nstock.remove("noodles")\nprint(stock)',
    a: ['"noodles" is not in the list, so remove crashes', 'remove needs a number', 'Lists cannot mix items', 'print(stock) is not allowed'], c: 0,
    ex: 'remove only deletes items that exist; noodles was never in stock.' }),
  mini({ id: 'l19-q16', m: 'm4', l: 'l19-list-project', t: 't-problem-solving', lo: LO19, type: 'mini_challenge', d: 2, xp: 20,
    p: 'Mini challenge: start stock with ["sardines"], append "rice", then print len(stock).',
    ex: 'append then len report the shelf: two items after the delivery.',
    ch: [['stock.append("rice") is used', 'stock\\.append\\s*\\(\\s*["\']rice["\']\\s*\\)'], ['print(len(stock)) is used', 'print\\s*\\(\\s*len\\s*\\(\\s*stock\\s*\\)\\s*\\)']],
    sample: 'stock = ["sardines"]\nstock.append("rice")\nprint(len(stock))' }),
];
const l19 = newLesson({
  id: 'l19-list-project', m: 'm4', title: 'Project: Sari-Sari Stock', sub: 'Track a store shelf with one list.',
  body: 'Time to combine everything: a tiny stock program for a sari-sari store. Start with a list of items, remove what sells out, append what arrives, and report the count with len. Work in four steps - understand, plan, write, check - and print the list along the way to verify each move.',
  code: 'stock = ["sardines", "noodles", "soap"]\nstock.remove("noodles")\nstock.append("rice")\nprint(len(stock))\nprint(stock)',
  out: "3\n['sardines', 'soap', 'rice']",
  cards: [
    card('Plan the steps before typing any code.', 'clipboard'),
    card('remove() sells out an item; append() restocks.', 'swap-horizontal', "stock.remove('noodles')"),
    card('len(stock) reports how many are left.', 'stats-chart', 'print(len(stock))'),
    card('Print the list to check your result.', 'eye'),
  ],
  qs: l19qs,
});

// --- l20-parameters ----------------------------------------------------------
const l20qs = [
  mp({ id: 'l20-q1', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'match_pairs', d: 1, xp: 12, rot: 2,
    p: 'Match each piece of a function to its name.',
    pairs: [['name in def greet(name):', 'a parameter'], ['"Ada" in greet("Ada")', 'an argument'], ['def', 'starts the definition'], ['greet("Ada")', 'a call that runs it']],
    ex: 'Parameters are declared in def; arguments are the real values passed in.' }),
  mc({ id: 'l20-q2', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'multiple_choice', d: 1, xp: 10,
    p: 'In greet("Ada"), what is "Ada"?',
    a: ['An argument passed to the parameter', 'A comment', 'A new function', 'A loop'], c: 0,
    ex: 'The call hands "Ada" to the parameter name.' }),
  wb({ id: 'l20-q3', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'Values a function receives are called ___.',
    b: ['parameters', 'comments', 'indexes', 'booleans'], c: 1,
    ex: 'Parameters are the inputs written between the brackets in def.' }),
  mc({ id: 'l20-q4', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'predict_output', d: 2, xp: 12,
    p: 'What does this program print?',
    code: 'def shout(word):\n    print(word + "!")\nshout("Go")',
    a: ['Go!', 'shout!', 'Go', 'word!'], c: 0,
    ex: 'word takes the value "Go", so the line prints Go!.' }),
  pf({ id: 'l20-q5', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which term matches the picture?', emoji: '📥', caption: 'The function takes a value in', scene: 'sky',
    a: ['Parameter', 'Comment', 'Index', 'List'], c: 0,
    ex: 'The inbox arrow is a parameter: a value arriving for the function.' }),
  tf({ id: 'l20-q6', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'true_false', d: 1, xp: 10,
    p: 'greet("Ada") and greet("Bo") can print different text.', v: true,
    ex: 'The parameter takes a new value each call, so each run differs.' }),
  mc({ id: 'l20-q7', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'missing_code', d: 2, xp: 12,
    p: 'Fill the blank so the call prints 5.',
    code: 'def add(a, b):\n    print(a + b)\n___(2, 3)',
    a: ['add', 'def', 'print', 'add()'], c: 0,
    ex: 'Calling add runs the body with a = 2 and b = 3.' }),
  uc({ id: 'l20-q8', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'understand_code', d: 1, xp: 10,
    p: 'Tap each highlighted piece to follow the parameter.',
    code: 'def cheer(team):\n    print("Go", team + "!")\ncheer("UE")',
    ex: 'The call passes "UE" into team, so the line prints Go UE!.',
    tk: [
      ['def cheer(team):', 'keyword', 'Defines cheer with one parameter.'],
      ['team', 'variable', 'Parameter: filled by each call.'],
      ['cheer("UE")', 'function', 'Call: "UE" becomes the value of team.'],
      ['"Go", team + "!"', 'value', 'Builds the message: Go UE!.'],
    ] }),
  sb({ id: 'l20-q9', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'sort_buckets', d: 2, xp: 12,
    p: 'Parameter or argument?',
    b: [['Parameter'], ['Argument']],
    i: [['name in def greet(name):', 0], ['a, b in def add(a, b):', 0], ['score in def bonus(score):', 0], ['"Ada" in greet("Ada")', 1], ['2 in add(2, 3)', 1], ['50 in bonus(50)', 1]],
    ex: 'Declared in def: parameters. Passed in a call: arguments.' }),
  tc({ id: 'l20-q10', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'trace_code', d: 2, xp: 12,
    p: 'Trace the call with its argument.',
    code: 'def twice(n):\n    print(n * 2)\ntwice(5)',
    ex: 'def only stores the function; the call passes 5 in and prints 10.',
    st: [
      [1, { n: 'waiting for a call' }, null, 'def stores the function; nothing runs yet.'],
      [3, { n: '5' }, '10', 'The call passes 5 into n; print(n * 2) shows 10.'],
    ] }),
  sc({ id: 'l20-q11', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'scenario_choice', d: 2, xp: 12,
    p: 'Which design greets every resident with one function?',
    scenario: 'Your barangay app must greet many residents by name without rewriting code for each one. Which design fits?',
    a: ['One greet(name) function called with each name', 'One separate function per resident', 'A comment listing all names', 'No function - print 100 lines'],
    c: 0,
    cons: ['Right - one parameterized function reused for every name is exactly what parameters are for.', 'A hundred near-identical functions is copy-paste, not reuse.', 'A comment explains code; it greets nobody.', 'Printing 100 lines by hand buries the greeting logic in repetition.'],
    ex: 'One parameterized function plus many calls beats copies.' }),
  ac({ id: 'l20-q12', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'arrange_code', d: 2, xp: 12,
    p: 'Arrange the lines so the program greets Luna, then Rex.',
    b: ['def wave(name):', '    print("Hi", name)', 'wave("Luna")', 'wave("Rex")'],
    ex: 'Define once, then call it twice with different arguments.' }),
  sw({ id: 'l20-q13', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'swipe_cards', d: 2, xp: 12,
    p: 'Parameter practice: correct or wrong?', left: 'Wrong', right: 'Correct',
    c: [['greet("Ada") passes an argument', true], ['def greet(name): declares a parameter', true], ['Parameters need quotes around the name', false], ['One parameter per program only', false], ['Arguments can differ on every call', true]],
    ex: 'Parameter names are bare; arguments are the values you pass.' }),
  cc({ id: 'l20-q14', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'complete_code', d: 2, xp: 12,
    p: 'Complete the body so double(6) prints 12.',
    code: 'def double(n):\n    print(n * ___)\ndouble(6)',
    acc: ['2'], hint: ['2', '3', 'n'],
    ex: 'Doubling multiplies by 2: 6 * 2 is 12.' }),
  fe({ id: 'l20-q15', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'find_error', d: 3, xp: 15,
    p: 'This program crashes on line 1. Which answer describes the bug?',
    code: 'def greet(name)\n    print("Hi", name)\ngreet("Ada")',
    a: ['The def line is missing its colon', 'print cannot use commas', 'greet("Ada") needs def in front', 'Parameters must be numbers'], c: 0,
    ex: 'A function definition line ends with a colon, like if and for.' }),
  wcq({ id: 'l20-q16', m: 'm5', l: 'l20-parameters', t: 't-functions', lo: LO20, type: 'write_code', d: 2, xp: 15,
    p: 'Write hello(name) that prints Hi plus the name, then call it with "Ada".',
    ex: 'def stores hello; the call passes "Ada" in and the body prints Hi Ada.',
    starter: '# define hello below, then call it\n',
    ch: [['hello(name) is defined with def and a colon', 'def\\s+hello\\s*\\(\\s*name\\s*\\)\\s*:'], ['hello("Ada") is called', 'hello\\s*\\(\\s*["\']Ada["\']\\s*\\)']],
    sample: 'def hello(name):\n    print("Hi", name)\nhello("Ada")' }),
];
const l20 = newLesson({
  id: 'l20-parameters', m: 'm5', title: 'Parameters and Arguments', sub: 'One function, many different inputs.',
  body: 'Parameters let one function greet anyone. def greet(name): receives a value on every call; greet("Ada") passes "Ada" in as the argument. Two inputs? Separate them with a comma: def add(a, b):. Each call fills the parameters with fresh values, so one definition does endless jobs.',
  code: 'def greet(name):\n    print("Hello", name)\ngreet("Ada")\ngreet("Bo")',
  out: 'Hello Ada\nHello Bo',
  cards: [
    card('Parameters are the inputs a function accepts.', 'hand-left', 'def greet(name):'),
    card('Arguments are the real values passed on a call.', 'pencil', 'greet("Ada")'),
    card('Two parameters are separated by a comma.', 'git-branch', 'def add(a, b):'),
    card('Each call can pass a different argument.', 'swap-horizontal'),
  ],
  qs: l20qs,
});

// --- l21-return-values -------------------------------------------------------
const l21qs = [
  mp({ id: 'l21-q1', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'match_pairs', d: 1, xp: 12, rot: 2,
    p: 'Match each line to what it does with the result.',
    pairs: [['return n * 2', 'sends the result back'], ['result = double(5)', 'stores the returned value'], ['print(double(3))', 'prints the result right away'], ['None', 'what a call gives with no return']],
    ex: 'return hands a value back; store it or print it directly.' }),
  mc({ id: 'l21-q2', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'multiple_choice', d: 1, xp: 10,
    p: 'What does double(4) give if double returns n * 2?',
    a: ['8', '"n * 2"', '4', 'Nothing'], c: 0,
    ex: 'The call returns 4 * 2, which is 8.' }),
  wb({ id: 'l21-q3', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'The ___ keyword hands a value back to the caller.',
    b: ['return', 'print', 'def', 'in'], c: 1,
    ex: 'return sends the computed value back to whoever called the function.' }),
  mc({ id: 'l21-q4', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'predict_output', d: 2, xp: 12,
    p: 'What does this program print?',
    code: 'def triple(n):\n    return n * 3\nprint(triple(4))',
    a: ['12', 'n * 3', '4', 'triple'], c: 0,
    ex: 'triple(4) returns 12, and print shows it.' }),
  pf({ id: 'l21-q5', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which keyword matches the picture?', emoji: '📤', caption: 'Value goes back to the caller', scene: 'coral',
    a: ['return', 'print', 'append', 'range'], c: 0,
    ex: 'The outgoing arrow is return: the value travels back to the caller.' }),
  tf({ id: 'l21-q6', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'true_false', d: 1, xp: 10,
    p: 'print(result) and print(double(5)) can show the same 10.', v: true,
    ex: 'One prints a stored result; the other prints the call directly.' }),
  mc({ id: 'l21-q7', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'missing_code', d: 2, xp: 12,
    p: 'Fill the blank so the program prints 5.',
    code: 'def add(a, b):\n    ___ a + b\nprint(add(2, 3))',
    a: ['return', 'print', 'def', 'append'], c: 0,
    ex: 'return sends 5 back, and print(add(2, 3)) shows it.' }),
  uc({ id: 'l21-q8', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'understand_code', d: 1, xp: 10,
    p: 'Tap each highlighted piece to follow the returned value.',
    code: 'def price_with_vat(p):\n    return p + p * 0.1\ntotal = price_with_vat(100)\nprint(total)',
    ex: 'The call returns 110.0, total stores it, and print shows 110.0.',
    tk: [
      ['return', 'keyword', 'Hands the computed value back to the caller.'],
      ['p + p * 0.1', 'value', 'The result: 110.0 when p is 100.'],
      ['total = price_with_vat(100)', 'variable', 'total stores what the call returned.'],
      ['print(total)', 'function', 'Shows the stored result: 110.0.'],
    ] }),
  os({ id: 'l21-q9', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'order_steps', d: 2, xp: 12,
    p: 'Arrange what happens when result = double(5) runs.',
    s: ['Call: result = double(5)', 'Inside: n * 2 is computed as 10', 'return sends 10 back', 'result now stores 10', 'print(result) shows 10'],
    o: [0, 1, 2, 3, 4],
    ex: 'Call, compute, return, store, then print.' }),
  tc({ id: 'l21-q10', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'trace_code', d: 3, xp: 12,
    p: 'Trace the returned value as it moves.',
    code: 'def double(n):\n    return n * 2\nx = double(3)\nx = double(x)\nprint(x)',
    ex: 'double(3) gives 6; double(6) gives 12 - that prints.',
    st: [
      [3, { x: '6' }, null, 'double(3) returns 6 and x stores it.'],
      [4, { x: '12' }, null, 'double(6) returns 12 and overwrites x.'],
      [5, { x: '12' }, '12', 'print shows the final value 12.'],
    ] }),
  sc({ id: 'l21-q11', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'scenario_choice', d: 2, xp: 12,
    p: 'Which design can both show the price and reuse it?',
    scenario: "Aling Nena's price checker must show the discounted price AND reuse that price later for the receipt total. Which design fits?",
    a: ['A function that returns the discounted price', 'A function that only prints it', 'A comment with the price', 'A list of all prices'],
    c: 0,
    cons: ['Right - a returned value can be printed and reused in the next calculation.', 'A printed value is shown but gone - nothing is stored to reuse.', 'A comment is a note for humans, not a value the program can use.', 'A list holds many values; it does not compute the discount for you.'],
    ex: 'return gives the value back so the caller can store and reuse it.' }),
  ac({ id: 'l21-q12', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'arrange_code', d: 2, xp: 12,
    p: 'Arrange the lines so the program prints 5.',
    b: ['def add(a, b):', '    return a + b', 'sum = add(2, 3)', 'print(sum)'],
    ex: 'Define, return the sum, store the result, print it.' }),
  si({ id: 'l21-q13', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'spot_the_issue', d: 3, xp: 15,
    p: 'One function forgets something important. Tap the issue.',
    c: [['def half(n):', false], ['    return n / 2', false], ['print(half(10))', false], ['def double(n):', false], ['    print(n * 2)  # no return!', true]],
    ex: 'double prints but never returns, so callers only get None.' }),
  cc({ id: 'l21-q14', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'complete_code', d: 2, xp: 12,
    p: 'Complete the return line so add(2, 3) prints 5.',
    code: 'def add(a, b):\n    return a ___ b\nprint(add(2, 3))',
    acc: ['+'], hint: ['+', '-', '*'],
    ex: 'Adding a and b gives 5, which return sends back.' }),
  fe({ id: 'l21-q15', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'find_error', d: 3, xp: 15,
    p: 'This program crashes on the last line. Which answer describes the bug?',
    code: 'def double(n):\n    return n * 2\nresult = double(5)\nprint(reslt)',
    a: ['reslt is a typo - the variable is result', 'double(5) never returns', 'return needs print', 'Variables cannot hold results'], c: 0,
    ex: 'Python only knows result; reslt is an undefined name.' }),
  wcq({ id: 'l21-q16', m: 'm5', l: 'l21-return-values', t: 't-functions', lo: LO21, type: 'write_code', d: 2, xp: 15,
    p: 'Write area(w, h) that returns w * h, then print area(3, 4).',
    ex: 'area(3, 4) computes 3 * 4 and returns 12 for print to show.',
    starter: '# define area below, then print the call\n',
    ch: [['area(w, h) is defined', 'def\\s+area\\s*\\(\\s*w\\s*,\\s*h\\s*\\)\\s*:'], ['return w * h is used', 'return\\s+w\\s*\\*\\s*h'], ['print(area(3, 4)) is called', 'print\\s*\\(\\s*area\\s*\\(\\s*3\\s*,\\s*4\\s*\\)\\s*\\)']],
    sample: 'def area(w, h):\n    return w * h\nprint(area(3, 4))' }),
];
const l21 = newLesson({
  id: 'l21-return-values', m: 'm5', title: 'Return Values', sub: 'Hand the result back to the caller.',
  body: 'return hands a result back to whoever called the function. double(5) can give 10, which you store: result = double(5). Or use it directly: print(double(5)). A function without return gives back None - nothing you can use later.',
  code: 'def double(n):\n    return n * 2\nresult = double(5)\nprint(result)\nprint(double(3))',
  out: '10\n6',
  cards: [
    card('return sends a value back to whoever called.', 'swap-horizontal', 'return n * 2'),
    card('Store it: result = double(5).', 'cube', 'result = double(5)'),
    card('Use it directly: print(double(3)).', 'terminal', 'print(double(3))'),
    card('No return? The call gives None.', 'alert-circle'),
  ],
  qs: l21qs,
});

// --- l22-functions-conditions ------------------------------------------------
const l22qs = [
  mp({ id: 'l22-q1', m: 'm5', l: 'l22-functions-conditions', t: 't-functions', lo: LO22, type: 'match_pairs', d: 1, xp: 12, rot: 2,
    p: 'Match each piece of the deciding function.',
    pairs: [['age < 18', 'the condition tested'], ['"Discount"', 'returned for young visitors'], ['else', 'handles every other age'], ['ticket(15)', 'a call with its own argument']],
    ex: 'The condition picks which return value the call gets.' }),
  mc({ id: 'l22-q2', m: 'm5', l: 'l22-functions-conditions', t: 't-functions', lo: LO22, type: 'multiple_choice', d: 1, xp: 10,
    p: 'What does ticket(12) return?',
    a: ['"Discount"', '"Full price"', '12', 'age'], c: 0,
    ex: '12 < 18 is True, so the if branch returns Discount.' }),
  wb({ id: 'l22-q3', m: 'm5', l: 'l22-functions-conditions', t: 't-functions', lo: LO22, type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'A deciding function ___ a different value per condition.',
    b: ['returns', 'deletes', 'loops', 'comments'], c: 1,
    ex: 'Each condition path returns its own value.' }),
  mc({ id: 'l22-q4', m: 'm5', l: 'l22-functions-conditions', t: 't-conditions', lo: LO22, type: 'predict_output', d: 2, xp: 12,
    p: 'What does this program print?',
    code: 'def sign(n):\n    if n > 0:\n        return "plus"\n    else:\n        return "minus"\nprint(sign(-5))',
    a: ['minus', 'plus', '-5', 'n'], c: 0,
    ex: '-5 > 0 is False, so the else branch returns minus.' }),
  pf({ id: 'l22-q5', m: 'm5', l: 'l22-functions-conditions', t: 't-conditions', lo: LO22, type: 'picture_flashcard', d: 1, xp: 10,
    p: 'Which tool matches the picture?', emoji: '🚦', caption: 'The function picks the path', scene: 'mint',
    a: ['if / else', 'append', 'len', 'range'], c: 0,
    ex: 'The traffic light is the if / else choice inside the function.' }),
  tf({ id: 'l22-q6', m: 'm5', l: 'l22-functions-conditions', t: 't-functions', lo: LO22, type: 'true_false', d: 2, xp: 10,
    p: 'After a return runs, the function stops right there.', v: true,
    ex: 'return hands back the value and ends that call immediately.' }),
  mc({ id: 'l22-q7', m: 'm5', l: 'l22-functions-conditions', t: 't-conditions', lo: LO22, type: 'missing_code', d: 2, xp: 12,
    p: 'Fill the blank to start the decision.',
    code: 'def pass_fail(score):\n    ___ score >= 50:\n        return "Pass"\n    else:\n        return "Fail"',
    a: ['if', 'for', 'print', 'def'], c: 0,
    ex: 'if starts the condition that chooses between the returns.' }),
  uc({ id: 'l22-q8', m: 'm5', l: 'l22-functions-conditions', t: 't-functions', lo: LO22, type: 'understand_code', d: 2, xp: 10,
    p: 'Tap each highlighted piece to see both exits.',
    code: 'def discount(price):\n    if price >= 100:\n        return price - 10\n    return price\nprint(discount(150))',
    ex: '150 passes the if, so the first return gives 140.',
    tk: [
      ['if price >= 100:', 'keyword', 'Only big prices take the discount path.'],
      ['return price - 10', 'function', 'The first exit: 140 for price 150.'],
      ['return price', 'keyword', 'The second exit: runs only when the if was False.'],
      ['discount(150)', 'function', 'The call that triggers the first branch.'],
    ] }),
  sb({ id: 'l22-q9', m: 'm5', l: 'l22-functions-conditions', t: 't-conditions', lo: LO22, type: 'sort_buckets', d: 2, xp: 12,
    p: 'Which calls return "Discount"? (age < 18)',
    b: [['Discount'], ['Full price']],
    i: [['ticket(10)', 0], ['ticket(17)', 0], ['ticket(18)', 1], ['ticket(40)', 1]],
    ex: 'Only ages under 18 satisfy age < 18.' }),
  tc({ id: 'l22-q10', m: 'm5', l: 'l22-functions-conditions', t: 't-conditions', lo: LO22, type: 'trace_code', d: 2, xp: 12,
    p: 'Trace both calls of the deciding function.',
    code: 'def grade(score):\n    if score >= 75:\n        return "P"\n    return "F"\nprint(grade(80))\nprint(grade(60))',
    ex: '80 passes the if; 60 falls to the final return.',
    st: [
      [5, { score: '80' }, 'P', '80 >= 75 is True, so grade(80) returns P.'],
      [6, { score: '60' }, 'F', '60 >= 75 is False, so the last return gives F.'],
    ] }),
  sc({ id: 'l22-q11', m: 'm5', l: 'l22-functions-conditions', t: 't-conditions', lo: LO22, type: 'scenario_choice', d: 2, xp: 12,
    p: 'Which function matches the fare rule?',
    scenario: 'MRT rule: riders under 18 pay "Discount", everyone else pays "Full". Which function implements the rule?',
    a: ['if age < 18: return "Discount", else "Full"', 'A function that prints the age', 'A function that always returns "Discount"', 'A function with no parameters'],
    c: 0,
    cons: ['Right - the condition splits the two fares exactly as the rule says.', 'Printing the age shows a number, never the fare category.', 'Always returning Discount undercharges every adult rider.', 'Without a parameter the function cannot know the rider\'s age.'],
    ex: 'if age < 18 chooses Discount; else covers Full.' }),
  ac({ id: 'l22-q12', m: 'm5', l: 'l22-functions-conditions', t: 't-functions', lo: LO22, type: 'arrange_code', d: 2, xp: 12,
    p: 'Arrange the deciding function.',
    b: ['def check(n):', '    if n > 10:', '        return "big"', '    return "small"'],
    ex: 'def first, the if with its return, then the fallback return.' }),
  cr({ id: 'l22-q13', m: 'm5', l: 'l22-functions-conditions', t: 't-functions', lo: LO22, type: 'chat_reply', d: 2, xp: 12,
    p: 'Kim wonders where the answer shows up. Reply best.',
    msg: [['Classmate Kim', 'Bakit walang print sa loob ng ticket()? Pano lalabas yung sagot?']],
    o: ['return hands it back; print shows it outside', 'return deletes the answer', 'The answer never leaves the function'],
    c: 0,
    cons: ['Yes - return passes the value out, and print(ticket(15)) displays it at the call site.', 'Nothing is deleted - return delivers the value to the caller.', 'It does leave: that is exactly what return is for.'],
    ex: 'return passes the value out; the caller decides to print it.' }),
  cc({ id: 'l22-q14', m: 'm5', l: 'l22-functions-conditions', t: 't-functions', lo: LO22, type: 'complete_code', d: 2, xp: 12,
    p: 'Complete the line so gate(True) prints only Welcome.',
    code: 'def gate(has_pass):\n    if has_pass:\n        ___ "Welcome"\n    return "Buy a ticket"\nprint(gate(True))',
    acc: ['return'], hint: ['return', 'print', 'if'],
    ex: 'return exits with Welcome; a print would still run the next return.' }),
  fe({ id: 'l22-q15', m: 'm5', l: 'l22-functions-conditions', t: 't-conditions', lo: LO22, type: 'find_error', d: 3, xp: 15,
    p: 'This program crashes on line 2. Which answer describes the bug?',
    code: 'def ticket(age):\n    if age < 18\n        return "Discount"\n    return "Full"\nprint(ticket(12))',
    a: ['The if line is missing its colon', 'return cannot sit inside if', 'ticket(12) needs print inside', 'age must be a string'], c: 0,
    ex: 'Every if line ends with a colon before its indented block.' }),
  mini({ id: 'l22-q16', m: 'm5', l: 'l22-functions-conditions', t: 't-functions', lo: LO22, type: 'mini_challenge', d: 2, xp: 20,
    p: 'Mini challenge: write decide(n) returning "even" when n % 2 == 0, else "odd"; print decide(4).',
    ex: 'decide(4) passes the even test, so the function returns "even".',
    ch: [['decide(n) is defined', 'def\\s+decide\\s*\\(\\s*n\\s*\\)\\s*:'], ['n % 2 == 0 is tested', '%\\s*2\\s*==\\s*0'], ['"odd" is returned', 'return\\s+["\']odd["\']']],
    sample: 'def decide(n):\n    if n % 2 == 0:\n        return "even"\n    return "odd"\nprint(decide(4))' }),
];
const l22 = newLesson({
  id: 'l22-functions-conditions', m: 'm5', title: 'Functions That Decide', sub: 'if inside a function - one rule, many answers.',
  body: 'Put if inside a function and it decides for every caller. def ticket(age): returns "Discount" when age < 18, else "Full price". One definition, many answers: call it for each visitor and each call tests its own argument. Remember: return exits the function immediately with its value.',
  code: 'def ticket(age):\n    if age < 18:\n        return "Discount"\n    else:\n        return "Full price"\nprint(ticket(15))\nprint(ticket(30))',
  out: 'Discount\nFull price',
  cards: [
    card('if inside a function chooses the return value.', 'funnel', 'if age < 18:'),
    card('Each call tests its own argument.', 'person', 'ticket(15), ticket(30)'),
    card('return exits the function immediately.', 'key', 'return "Discount"'),
    card('One function, many different results.', 'swap-horizontal'),
  ],
  qs: l22qs,
});

// --- l23-final-project -------------------------------------------------------
const l23qs = [
  mp({ id: 'l23-q1', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'match_pairs', d: 1, xp: 12, rot: 1,
    p: 'Match each part of the grade assistant.',
    pairs: [['scores = [90, 80, 70]', 'the data list'], ['for n in nums:', 'totals one score per round'], ['return total / len(nums)', 'hands back the average'], ['if avg >= 75:', 'decides Pass or Try again']],
    ex: 'List, loop, function, decision - the full toolbox in one program.' }),
  mc({ id: 'l23-q2', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'multiple_choice', d: 1, xp: 10,
    p: 'Which tool repeats work over every score?',
    a: ['A for loop', 'A comment', 'print()', 'A variable'], c: 0,
    ex: 'A for loop visits every item of the list.' }),
  wb({ id: 'l23-q3', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'word_bank', d: 1, xp: 10,
    p: 'Fill the blank.', s: 'The function uses ___ to hand the average back.',
    b: ['return', 'print', 'append', 'remove'], c: 1,
    ex: 'return sends the average back so the caller can store it.' }),
  mc({ id: 'l23-q4', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'predict_output', d: 2, xp: 12,
    p: 'What does this program print?',
    code: 'def total(nums):\n    t = 0\n    for n in nums:\n        t = t + n\n    return t\nprint(total([10, 20, 30]))',
    a: ['60', '10', '30', '3'], c: 0,
    ex: '10 + 20 + 30 totals 60.' }),
  pf({ id: 'l23-q5', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'picture_flashcard', d: 1, xp: 10,
    p: 'What does the picture represent?', emoji: '🏆', caption: 'Passing grade, well earned', scene: 'yellow',
    a: ['An if-else check', 'A comment', 'A typo', 'A crash'], c: 0,
    ex: 'The trophy is the Pass branch of the final if / else.' }),
  tf({ id: 'l23-q6', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'true_false', d: 1, xp: 10,
    p: 'Tracing by hand can verify the average before running.', v: true,
    ex: '90 + 80 + 70 = 240 and 240 / 3 = 80 - just like the program.' }),
  mc({ id: 'l23-q7', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'missing_code', d: 2, xp: 12,
    p: 'Fill the blank so the average is returned.',
    code: 'def average(nums):\n    total = 0\n    for n in nums:\n        total = total + n\n    ___ total / len(nums)\nprint(average([80, 90]))',
    a: ['return', 'print', 'append', 'if'], c: 0,
    ex: 'return sends 85.0 back to the print call.' }),
  uc({ id: 'l23-q8', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'understand_code', d: 2, xp: 10,
    p: 'Tap each highlighted piece of the result lines.',
    code: 'avg = average([90, 80])\nprint(avg)',
    ex: 'The call returns 85.0, avg stores it, print shows 85.0.',
    tk: [
      ['average([90, 80])', 'function', 'The call: returns 85.0.'],
      ['[90, 80]', 'value', 'The list passed as the argument.'],
      ['avg', 'variable', 'Stores the returned average.'],
      ['print(avg)', 'function', 'Shows 85.0.'],
    ] }),
  os({ id: 'l23-q9', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'order_steps', d: 1, xp: 12,
    p: 'Arrange the plan for the grade assistant.',
    s: ['Understand: report Pass or Try again from scores', 'Plan: total the list, then divide by the count', 'Write: the loop, the function, the if', 'Check: trace 240 / 3 = 80 against the output'],
    o: [0, 1, 2, 3],
    ex: 'Understand, plan, write, check - the full cycle.' }),
  tc({ id: 'l23-q10', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'trace_code', d: 2, xp: 12,
    p: 'Trace the total loop for scores [5, 10].',
    code: 't = 0\nfor n in [5, 10]:\n    t = t + n\nprint(t)',
    ex: 't grows 0, 5, 15 - and 15 prints.',
    st: [
      [1, { t: '0' }, null, 'The total starts at zero.'],
      [3, { t: '5', n: '5' }, null, 'Round 1: t = 0 + 5.'],
      [3, { t: '15', n: '10' }, null, 'Round 2: t = 5 + 10.'],
      [4, { t: '15' }, '15', 'print shows the final total.'],
    ] }),
  sc({ id: 'l23-q11', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'scenario_choice', d: 2, xp: 12,
    p: 'The app shows the wrong verdict. Where do you look first?',
    scenario: 'Your grade assistant shows "Try again" but the student actually passed. Where do you look first?',
    a: ['The if condition and the threshold', 'Delete the whole program', 'Rename all the variables', 'Add more subjects'],
    c: 0,
    cons: ['Right - a wrong verdict usually means the condition or threshold is off; check it first.', 'Deleting working code throws away the fix along with the bug.', 'Renaming variables changes nothing about the decision.', 'Extra subjects add data but not a fix for the logic.'],
    ex: 'Debug one targeted thing first: the deciding condition.' }),
  ac({ id: 'l23-q12', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'arrange_code', d: 3, xp: 12,
    p: 'Arrange the averaging function.',
    b: ['def average(nums):', '    total = 0', '    for n in nums:', '        total = total + n', '    return total / len(nums)'],
    ex: 'Define, start the total, loop and add, then return the average.' }),
  sw({ id: 'l23-q13', m: 'm5', l: 'l23-final-project', t: 't-debugging', lo: LO23, type: 'swipe_cards', d: 3, xp: 12,
    p: 'Bug or fine? Swipe each line idea.', left: 'Bug', right: 'Fine',
    c: [['for body not indented', false], ['total starts at 0', true], ['return inside the loop', false], ['len(nums) divides the total', true], ['if avg >= 75: picks the message', true]],
    ex: 'Indent the body, keep return after the loop, divide by the count.' }),
  cc({ id: 'l23-q14', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'complete_code', d: 2, xp: 12,
    p: 'Complete the line so the average prints 80.0.',
    code: 'scores = [90, 80, 70]\navg = 0\nfor s in scores:\n    avg = avg + s\navg = avg ___ len(scores)\nprint(avg)',
    acc: ['/'], hint: ['/', '*', '+'],
    ex: 'The total 240 divided by 3 scores gives 80.0.' }),
  fe({ id: 'l23-q15', m: 'm5', l: 'l23-final-project', t: 't-debugging', lo: LO23, type: 'find_error', d: 3, xp: 15,
    p: 'This prints None instead of a number. Which answer describes the bug?',
    code: 'def average(nums):\n    total = 0\n    for n in nums:\n        total = total + n\nprint(average([80, 90]))',
    a: ['The function has no return, so it gives None', 'Lists cannot be averaged', 'The loop runs twice too often', 'print cannot call functions'], c: 0,
    ex: 'Without return, the computed total stays inside and None comes out.' }),
  mini({ id: 'l23-q16', m: 'm5', l: 'l23-final-project', t: 't-problem-solving', lo: LO23, type: 'mini_challenge', d: 3, xp: 20,
    p: 'Mini challenge: write bonus(score) returning 10 when score >= 75, else 5; print bonus(90).',
    ex: '90 >= 75 is True, so bonus returns 10 and print shows it.',
    ch: [['bonus(score) is defined', 'def\\s+bonus\\s*\\(\\s*score\\s*\\)\\s*:'], ['10 is returned', 'return\\s+10'], ['5 is returned', 'return\\s+5'], ['bonus(90) is printed', 'print\\s*\\(\\s*bonus\\s*\\(\\s*90\\s*\\)\\s*\\)']],
    sample: 'def bonus(score):\n    if score >= 75:\n        return 10\n    return 5\nprint(bonus(90))' }),
];
const l23 = newLesson({
  id: 'l23-final-project', m: 'm5', title: 'Final Project: Grade Assistant', sub: 'Everything together, planned and traced.',
  body: 'Capstone time: a grade assistant. scores is a list; the loop totals them; the function returns the average; the if prints Pass or Try again. Plan first - understand, plan, write, check - then trace it by hand: 90 + 80 + 70 = 240, and 240 / 3 = 80.0. One program, every tool you have learned.',
  code: 'def average(nums):\n    total = 0\n    for n in nums:\n        total = total + n\n    return total / len(nums)\nscores = [90, 80, 70]\navg = average(scores)\nif avg >= 75:\n    print("Pass", avg)\nelse:\n    print("Try again", avg)',
  out: 'Pass 80.0',
  cards: [
    card('One program: list, loop, function, and if together.', 'layers'),
    card('The loop totals; the function returns the average.', 'repeat', 'return total / len(nums)'),
    card('avg stores the returned value for the if check.', 'cube', 'avg = average(scores)'),
    card('Trace by hand before you trust the output.', 'search'),
  ],
  qs: l23qs,
});

// ---------------------------------------------------------------------------
// modules
// ---------------------------------------------------------------------------
course.modules.push({
  id: 'm4',
  title: 'Lists in Action',
  description: 'Make your lists work: grow them, shrink them, loop over them, and ship a tiny store tracker.',
  accent: 'blue',
  lessons: ['l16-list-methods', 'l17-loops-over-lists', 'l18-updating-lists', 'l19-list-project'],
  objectives: [
    'Grow and shrink lists with append, remove and len',
    'Loop over list items and total them',
    'Build a small list-driven program',
  ],
  exam: {
    questionCount: 10,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 40,
    blueprint: [
      { topicId: 't-lists', count: 5 },
      { topicId: 't-loops', count: 3 },
      { topicId: 't-problem-solving', count: 2 },
    ],
  },
});
course.modules.push({
  id: 'm5',
  title: 'Functions in Depth',
  description: 'Level up your functions: parameters, return values, decisions inside, and a capstone grade assistant.',
  accent: 'lavender',
  lessons: ['l20-parameters', 'l21-return-values', 'l22-functions-conditions', 'l23-final-project'],
  objectives: [
    'Write functions with parameters and return values',
    'Combine if / else with return',
    'Ship a capstone program combining every tool',
  ],
  exam: {
    questionCount: 10,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 40,
    blueprint: [
      { topicId: 't-functions', count: 6 },
      { topicId: 't-conditions', count: 2 },
      { topicId: 't-problem-solving', count: 2 },
    ],
  },
});

// add new lessons at the end of the lessons array
for (const lesson of [l16, l17, l18, l19, l20, l21, l22, l23]) {
  course.lessons.push(lesson);
}

// ---------------------------------------------------------------------------
// write back + self-check
// ---------------------------------------------------------------------------
writeFileSync(PATH, JSON.stringify(course, null, 2) + '\n');

const problems = [];
const allQ = new Set();
for (const lesson of course.lessons) {
  const n = lesson.questions.length;
  if (n < 15 || n > 20) problems.push(`${lesson.id}: ${n} questions (needs 15-20)`);
  const types = lesson.questions.map((q) => q.type);
  const mcCount = types.filter((t) => t === 'multiple_choice').length;
  if (mcCount > 3) problems.push(`${lesson.id}: ${mcCount} multiple_choice`);
  let run = 0;
  let worst = 0;
  for (const t of types) {
    if (['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error'].includes(t)) { run += 1; worst = Math.max(worst, run); } else run = 0;
  }
  if (worst > 2) problems.push(`${lesson.id}: ${worst} choice in a row`);
  const has = (t) => types.includes(t);
  for (const need of ['match_pairs', 'word_bank', 'picture_flashcard', 'true_false']) {
    if (!has(need)) problems.push(`${lesson.id}: missing ${need}`);
  }
  if (!has('order_steps') && !has('sort_buckets') && !has('scenario_choice')) {
    problems.push(`${lesson.id}: missing order_steps/sort_buckets/scenario_choice`);
  }
  const interactive = new Set(['scenario_choice', 'order_steps', 'arrange_code', 'complete_code', 'debug_code', 'write_code', 'mini_challenge', 'match_pairs', 'sort_buckets', 'true_false', 'word_bank', 'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard']);
  const iCount = types.filter((t) => interactive.has(t)).length;
  if (iCount / n < 0.4) problems.push(`${lesson.id}: interactive ${(100 * iCount / n).toFixed(0)}%`);
  for (const q of lesson.questions) {
    if (allQ.has(q.id)) problems.push(`duplicate id ${q.id}`);
    allQ.add(q.id);
    if (q.xp < 10 || q.xp > 20) problems.push(`${q.id}: xp ${q.xp}`);
    if (![1, 2, 3].includes(q.difficulty)) problems.push(`${q.id}: difficulty ${q.difficulty}`);
    if (q.type === 'true_false' && typeof q.correctAnswer !== 'boolean') problems.push(`${q.id}: true_false bad`);
    if (q.type === 'word_bank' && (q.sentence.match(/___/g) ?? []).length !== 1) problems.push(`${q.id}: word_bank blank`);
  }
}
const typeTally = {};
for (const lesson of course.lessons) for (const q of lesson.questions) typeTally[q.type] = (typeTally[q.type] ?? 0) + 1;

console.log('modules:', course.modules.map((m) => `${m.id}(${m.lessons.length})`).join(' '));
console.log('lessons:', course.lessons.length, 'questions:', course.lessons.reduce((s, l) => s + l.questions.length, 0));
console.log('type tally:', JSON.stringify(typeTally));
console.log('per-lesson counts:', course.lessons.map((l) => `${l.id}=${l.questions.length}`).join(' '));
if (problems.length) {
  console.log('SELF-CHECK PROBLEMS:');
  for (const p of problems) console.log('  -', p);
  process.exit(1);
}
console.log('SELF-CHECK OK');
