#!/usr/bin/env node
/**
 * csharp-foundations expansion patch (task 1b-R1).
 * - Appends 4-6 questions to each existing lesson (never touching existing ones).
 * - Adds 2 new modules (m4, m5) with 4 new lessons each (16 questions apiece).
 * - Auto-builds exam blueprints for the new modules from exam-legal questions.
 * - Self-checks every rule, then writes the course JSON + the report JSON.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const PATH = '/home/z/Kodumi/data/courses/csharp-foundations.json';
const REPORT_PATH = '/home/z/Kodumi/task-content/csharp-foundations-report.json';
const CID = 'csharp-foundations';

const course = JSON.parse(readFileSync(PATH, 'utf8'));

if (course.lessons.some((l) => l.id === 'l16-lists-in-action')) {
  console.error('PATCH ALREADY APPLIED - aborting to keep the patch idempotent.');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const WC = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
const lessonById = (id) => course.lessons.find((l) => l.id === id);
const modById = (id) => course.modules.find((m) => m.id === id);
const rot = (arr) => arr.map((_, i) => arr[(i + 1) % arr.length]); // deterministic shuffle

const INTERACTIVE = new Set([
  'scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare',
  'arrange_code', 'complete_code', 'debug_code', 'write_code', 'mini_challenge',
  'match_pairs', 'sort_buckets', 'true_false', 'word_bank',
  'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard',
]);
const CHOICE = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);

// base question factory
function q(lesson, qid, topic, lo, type, d, xp, prompt, explanation, extra = {}) {
  return {
    id: qid, courseId: CID, moduleId: lesson.moduleId, lessonId: lesson.id,
    topicId: topic, learningObjective: lo, type, difficulty: d, prompt,
    explanation, xp, ...extra,
  };
}
// choice-style answers: ordered = [[text, isCorrect], ...]
function pick(qid, ordered) {
  const answers = ordered.map(([text], k) => ({ id: `${qid}-a${k}`, text }));
  const hit = ordered.findIndex(([, ok]) => ok);
  if (hit < 0) throw new Error(`no correct answer for ${qid}`);
  return { answers, correctAnswerId: `${qid}-a${hit}` };
}
function A(lesson, qid, topic, lo, type, d, xp, prompt, ordered, explanation, code) {
  const extra = code === undefined ? {} : { code };
  return q(lesson, qid, topic, lo, type, d, xp, prompt, explanation, { ...pick(qid, ordered), ...extra });
}
function TF(lesson, qid, topic, lo, d, xp, statement, isTrue, explanation) {
  return q(lesson, qid, topic, lo, 'true_false', d, xp, statement, explanation, { correctAnswer: isTrue });
}
function WB(lesson, qid, topic, lo, d, xp, sentence, bankTexts, correctIdx, explanation) {
  const bank = bankTexts.map((text, k) => ({ id: `${qid}-w${k}`, text }));
  return q(lesson, qid, topic, lo, 'word_bank', d, xp, 'Fill the blank.', explanation, {
    sentence, bank, correctWordIds: [`${qid}-w${correctIdx}`],
  });
}
function PF(lesson, qid, topic, lo, d, xp, emoji, caption, scene, ordered, explanation) {
  return q(lesson, qid, topic, lo, 'picture_flashcard', d, xp, 'Which term matches the picture?', explanation, {
    emoji, caption, scene, ...pick(qid, ordered),
  });
}
function MP(lesson, qid, topic, lo, d, xp, pairs, explanation) {
  // pairs: [[leftText, rightText], ...] (3-4)
  const left = pairs.map(([text], k) => ({ id: `${qid}-l${k}`, text }));
  const rightTxt = pairs.map(([, t]) => t);
  const right = rot(rightTxt).map((text, k) => ({ id: `${qid}-r${k}`, text }));
  const correctPairs = pairs.map(([, rText], k) => {
    const r = right.find((c) => c.text === rText);
    return { leftId: `${qid}-l${k}`, rightId: r.id };
  });
  return q(lesson, qid, topic, lo, 'match_pairs', d, xp,
    'Match each piece to its job. Tap a card on the left, then its match on the right.',
    explanation, { left, right, correctPairs });
}
function SB(lesson, qid, topic, lo, d, xp, prompt, buckets, items, explanation) {
  const bs = buckets.map((label, k) => ({ id: `${qid}-b${k}`, label }));
  const its = items.map(([text, b], k) => ({ id: `${qid}-it${k}`, text, bucketId: `${qid}-b${b}` }));
  return q(lesson, qid, topic, lo, 'sort_buckets', d, xp, prompt, explanation, { buckets: bs, items: its });
}
function OS(lesson, qid, topic, lo, d, xp, prompt, stepsInOrder, explanation) {
  const ids = stepsInOrder.map((_, k) => `${qid}-s${k}`);
  const shown = rot(stepsInOrder); // deterministic shuffle for display
  const steps = shown.map((text, k) => ({ id: `${qid}-s${k}`, text }));
  return q(lesson, qid, topic, lo, 'order_steps', d, xp, prompt, explanation, { steps, correctOrder: ids });
}
function SC(lesson, qid, topic, lo, d, xp, prompt, scenario, ordered, cons, explanation, role) {
  const p = pick(qid, ordered);
  const base = q(lesson, qid, topic, lo, 'scenario_choice', d, xp, prompt, explanation, {
    ...p, scenario, consequences: cons,
  });
  if (role) base.role = role;
  return base;
}
function ARR(lesson, qid, topic, lo, d, xp, prompt, blocks, explanation) {
  return q(lesson, qid, topic, lo, 'arrange_code', d, xp, prompt, explanation, { blocks });
}
function COMP(lesson, qid, topic, lo, d, xp, prompt, code, accepted, hints, explanation) {
  const extra = { code, acceptedAnswers: accepted };
  if (hints) extra.hintBank = hints;
  return q(lesson, qid, topic, lo, 'complete_code', d, xp, prompt, explanation, extra);
}
function UND(lesson, qid, topic, lo, d, xp, code, tokens, explanation) {
  return q(lesson, qid, topic, lo, 'understand_code', d, xp,
    'Tap each highlighted piece of the code to learn what it does.', explanation, { code, tokens });
}
function TRACE(lesson, qid, topic, lo, d, xp, prompt, code, steps, explanation) {
  return q(lesson, qid, topic, lo, 'trace_code', d, xp, prompt, explanation, { code, steps });
}
function MINI(lesson, qid, topic, lo, d, xp, prompt, checks, sample, starter, explanation) {
  const extra = { checks, sampleSolution: sample };
  if (starter !== undefined) extra.starter = starter;
  return q(lesson, qid, topic, lo, 'mini_challenge', d, xp, prompt, explanation, extra);
}

// ---------------------------------------------------------------------------
// PART 1 - appended questions for existing lessons
// ---------------------------------------------------------------------------
const append = {
  'l01-what-is-csharp': (l) => {
    const LO = 'Explain what C# is and recognize valid C# syntax.';
    return [
      TF(l, 'cs-l01-what-is-csharp-i1', 't-syntax', LO, 1, 10,
        'C# is only used for making video games.', false,
        'C# also runs phone apps, business software and websites. Games made with Unity are just one of its many jobs.'),
      A(l, 'cs-l01-what-is-csharp-i2', 't-syntax', LO, 'predict_output', 2, 10,
        'What does this line print?', [
          ['C# rocks', true], ['"C# rocks"', false], ['c# rocks', false], ['Nothing - it is a comment', false],
        ], 'Quotes mark where the text starts and ends. The computer prints only what is inside, exactly as written, capital letters included.',
        'Console.WriteLine("C# rocks");'),
      WB(l, 'cs-l01-what-is-csharp-i3', 't-syntax', LO, 1, 10,
        'Every C# statement ends with a ___.',
        ['semicolon', 'comma', 'colon', 'question mark'], 0,
        'A semicolon ; tells the computer "this instruction is finished". Forgetting it is the most common beginner error.'),
      PF(l, 'cs-l01-what-is-csharp-i4', 't-syntax', LO, 1, 10, '🎮', 'Games, apps and business software', 'mint', [
        ['A programming language', true], ['A game console', false], ['A web browser', false], ['A computer mouse', false],
      ], 'C# is a programming language made by Microsoft. It powers games, apps and business software all over the world.'),
      SB(l, 'cs-l01-what-is-csharp-i5', 't-syntax', LO, 2, 12, 'C# code or not C# code?',
        ['C# code', 'Not C# code'], [
          ['Console.WriteLine("Hi");', 0], ['string name = "Ada";', 0],
          ['print("Hi")', 1], ['System.out.println("Hi");', 1],
        ], 'C# uses Console.WriteLine and types like string. print belongs to Python and System.out.println to Java.'),
    ];
  },
  'l02-console-output': (l) => {
    const LO = 'Use Console.WriteLine() and Console.Write() correctly.';
    return [
      TF(l, 'cs-l02-console-output-i1', 't-print', LO, 1, 10,
        'Console.Write() jumps to a new line after printing.', false,
        'Write stays on the same line. Only WriteLine ends the line, which is why the two are often combined.'),
      A(l, 'cs-l02-console-output-i2', 't-print', LO, 'predict_output', 2, 10,
        'What appears on the screen?', [
          ['AB', true], ['A and B on separate lines', false], ['A only', false], ['B A', false],
        ], 'Both calls use Write, so nothing ends the line. A is printed, then B lands right next to it, making AB.',
        'Console.Write("A");\nConsole.Write("B");'),
      WB(l, 'cs-l02-console-output-i3', 't-print', LO, 1, 10,
        'Console.___() prints but stays on the same line.',
        ['Write', 'WriteLine', 'ReadLine', 'Print'], 0,
        'Console.Write() prints without ending the line. WriteLine does the same job but then moves the cursor down.'),
      PF(l, 'cs-l02-console-output-i4', 't-print', LO, 1, 10, '🖨️', 'Text appears in the console', 'sky', [
        ['Console output', true], ['A printer machine', false], ['A camera', false], ['A microphone', false],
      ], 'Console.WriteLine() and Console.Write() show text in the console window - the black screen where programs talk.'),
      OS(l, 'cs-l02-console-output-i5', 't-print', LO, 2, 15, 'Arrange what happens, in order.', [
        'Console.Write("Score: ") runs',
        'Score: appears with no new line',
        'Console.WriteLine(50) runs',
        '50 appears right after Score:',
      ], 'Write prints Score: and stays on the line. WriteLine(50) then prints 50 and ends the line, so both share one row.'),
    ];
  },
  'l03-comments': (l) => {
    const LO = 'Write and locate comments, and predict what C# ignores.';
    return [
      TF(l, 'cs-l03-comments-i1', 't-comments', LO, 1, 10,
        'The computer runs the code written inside /* ... */.', false,
        'Everything between /* and */ is a comment - a note for humans. The computer skips it completely.'),
      A(l, 'cs-l03-comments-i2', 't-comments', LO, 'predict_output', 2, 10,
        'What does this program print?', [
          ['B', true], ['A then B', false], ['A only', false], ['Nothing', false],
        ], 'The first line starts with //, so C# treats it as a comment and skips it. Only the second WriteLine runs.',
        '// Console.WriteLine("A");\nConsole.WriteLine("B");'),
      WB(l, 'cs-l03-comments-i3', 't-comments', LO, 1, 10,
        'A one-line comment starts with ___.',
        ['//', '/*', '#', '--'], 0,
        'Two slashes // start a short note. The # comment belongs to Python, and C# does not understand it.'),
      PF(l, 'cs-l03-comments-i4', 't-comments', LO, 1, 10, '💬', 'A note the computer skips', 'yellow', [
        ['A comment', true], ['A loop', false], ['A variable', false], ['A method', false],
      ], 'Comments are notes for humans. // makes a one-line note and /* ... */ wraps a longer one.'),
      MP(l, 'cs-l03-comments-i5', 't-comments', LO, 1, 12, [
        ['//', 'starts a one-line comment'],
        ['/* ... */', 'wraps a multi-line comment'],
        ['Console.WriteLine', 'prints a line of text'],
      ], '// is a short note, /* ... */ stretches over lines, and Console.WriteLine prints - comments never run.'),
      SB(l, 'cs-l03-comments-i6', 't-comments', LO, 2, 12, 'Skipped by the computer or run by it?',
        ['Skipped', 'Run'], [
          ['// fix this later', 0], ['/* welcome note */', 0],
          ['Console.WriteLine("Go");', 1], ['int fuel = 2;', 1],
        ], 'Lines starting with // or wrapped in /* ... */ are comments and get skipped. Every other statement runs.'),
    ];
  },
  'l04-variables': (l) => {
    const LO = 'Create variables with types and read their values.';
    return [
      TF(l, 'cs-l04-variables-i2', 't-variables', LO, 1, 10,
        'The = sign copies the value on the right into the variable on the left.', true,
        'int level = 4; stores 4 inside level. Read it as "level becomes 4", not as "equals" like in math class.'),
      A(l, 'cs-l04-variables-i3', 't-variables', LO, 'find_error', 2, 15,
        'This program will not start. Which answer describes the bug?', [
          ['level is an int, but "five" is text', true], ['five must be written in capitals', false],
          ['WriteLine is spelled wrong', false], ['A semicolon is missing', false],
        ], 'Every value must fit its type. int holds whole numbers, so the text "five" cannot live in an int variable.',
        'int level = "five";\nConsole.WriteLine(level);'),
      WB(l, 'cs-l04-variables-i4', 't-variables', LO, 1, 10,
        'A ___ is a named box that stores one value.',
        ['variable', 'comment', 'loop', 'method'], 0,
        'A variable is a named box. Its type says what it can hold: string text, int whole numbers, double decimals, bool true/false.'),
      PF(l, 'cs-l04-variables-i5', 't-variables', LO, 1, 10, '📦', 'A named box for values', 'lavender', [
        ['A variable', true], ['A comment', false], ['A loop', false], ['A list', false],
      ], 'A variable is a named box. You fill it with = and read it back by using its name.'),
      SB(l, 'cs-l04-variables-i6', 't-variables', LO, 1, 12, 'Text or number?',
        ['Holds text', 'Holds a number'], [
          ['string name = "Ana";', 0], ['string city = "Cebu";', 0],
          ['int age = 12;', 1], ['double price = 9.5;', 1],
        ], 'string variables hold text in quotes. int and double variables hold numbers - no quotes allowed.'),
    ];
  },
  'l05-data-types': (l) => {
    const LO = 'Pick the right data type for a value.';
    return [
      TF(l, 'cs-l05-data-types-i1', 't-types', LO, 1, 10,
        'A string value needs quotes around it.', true,
        'Text values always wear quotes: "Maya". Quotes tell C# where the text starts and ends.'),
      A(l, 'cs-l05-data-types-i2', 't-types', LO, 'missing_code', 2, 12,
        'Pick the type that fits the value 1.75.', [
          ['double', true], ['int', false], ['string', false], ['bool', false],
        ], '1.75 has a decimal part, so it needs double. int only takes whole numbers, string wants quotes, bool wants true or false.',
        '___ height = 1.75;'),
      WB(l, 'cs-l05-data-types-i3', 't-types', LO, 1, 10,
        'true and false are the two ___ values.',
        ['bool', 'int', 'string', 'double'], 0,
        'A bool holds exactly one of two values: true or false. Comparisons like 5 > 2 produce bools too.'),
      PF(l, 'cs-l05-data-types-i4', 't-types', LO, 1, 10, '🔤', 'Text written in quotes', 'mint', [
        ['A string', true], ['An int', false], ['A bool', false], ['A double', false],
      ], 'string is the type for text. The value lives between quotes: "hello".'),
      SB(l, 'cs-l05-data-types-i5', 't-types', LO, 1, 12, 'int value or double value?',
        ['int', 'double'], [
          ['7', 0], ['42', 0], ['1.75', 1], ['0.5', 1],
        ], 'Whole numbers fit int. Numbers with a decimal point, like 1.75, need double.'),
    ];
  },
  'l06-arithmetic': (l) => {
    const LO = 'Use + - * / % and predict their results.';
    return [
      TF(l, 'cs-l06-arithmetic-i1', 't-operators', LO, 1, 10,
        '10 % 3 gives the remainder 1.', true,
        '% is the remainder operator. 10 divided by 3 is 3 with 1 left over, so 10 % 3 is 1.'),
      A(l, 'cs-l06-arithmetic-i2', 't-operators', LO, 'find_error', 3, 15,
        'The programmer expected 2.5. Which answer describes the bug?', [
          ['Both sides are ints, so C# drops the decimal part', true], ['10 and 4 are too small to divide', false],
          ['The / operator does not exist in C#', false], ['WriteLine cannot print decimals', false],
        ], 'When both sides of / are ints, C# does whole-number division: 10 / 4 is 2. Use doubles like 10.0 / 4 to get 2.5.',
        'Console.WriteLine(10 / 4);'),
      WB(l, 'cs-l06-arithmetic-i3', 't-operators', LO, 1, 10,
        'The ___ operator gives the remainder after division.',
        ['%', '/', '*', '-'], 0,
        '% returns what is left over: 10 % 4 is 2, because 10 = 2 x 4 + 2.'),
      PF(l, 'cs-l06-arithmetic-i4', 't-operators', LO, 1, 10, '➗', 'Splits and keeps the leftover', 'coral', [
        ['The % operator', true], ['The / operator', false], ['The + operator', false], ['The = operator', false],
      ], '% is the remainder operator. It answers "what is left after equal shares?"'),
      SB(l, 'cs-l06-arithmetic-i5', 't-operators', LO, 2, 12, 'Which result does each expression give?',
        ['Gives 2', 'Gives 5'], [
          ['4 / 2', 0], ['10 - 8', 0], ['2 + 3', 1], ['10 / 2', 1],
        ], 'Work each one out: 4 / 2 is 2, 10 - 8 is 2, 2 + 3 is 5 and 10 / 2 is 5.'),
    ];
  },
  'l07-comparisons': (l) => {
    const LO = 'Write comparisons that produce true or false.';
    return [
      TF(l, 'cs-l07-comparisons-i1', 't-comparisons', LO, 1, 10,
        '5 >= 5 is true.', true,
        '>= means "at least", so 5 >= 5 is true - the values are equal, which still counts.'),
      A(l, 'cs-l07-comparisons-i2', 't-comparisons', LO, 'predict_output', 2, 10,
        'What does this line print?', [
          ['False', true], ['True', false], ['3', false], ['7', false],
        ], '3 > 7 asks "is 3 bigger than 7?" - it is not, so the comparison produces false. C# prints bools as True and False with a capital letter.',
        'Console.WriteLine(3 > 7);'),
      WB(l, 'cs-l07-comparisons-i3', 't-comparisons', LO, 1, 10,
        '___ checks whether two values are equal.',
        ['==', '=', '!=', '>='], 0,
        '== asks "are these equal?". A single = stores a value instead, which is the classic beginner mix-up.'),
      PF(l, 'cs-l07-comparisons-i4', 't-comparisons', LO, 1, 10, '⚖️', 'Answers true or false', 'sky', [
        ['A comparison', true], ['A loop', false], ['A comment', false], ['A method', false],
      ], 'Comparisons like > == != weigh two values and always hand back a bool: true or false.'),
      SB(l, 'cs-l07-comparisons-i5', 't-comparisons', LO, 2, 12, 'True or false?',
        ['true', 'false'], [
          ['4 > 2', 0], ['10 == 10', 0], ['3 > 9', 1], ['5 != 5', 1],
        ], '4 > 2 is true and 10 == 10 is true. 3 > 9 is false, and 5 != 5 is false because 5 does equal 5.'),
    ];
  },
  'l08-if-else': (l) => {
    const LO = 'Read and write if / else branches.';
    return [
      TF(l, 'cs-l08-if-else-i2', 't-conditions', LO, 1, 10,
        'The else block runs when the if condition is false.', true,
        'The gate opens for true and runs the if block. When the check is false, the program takes the else path instead.'),
      A(l, 'cs-l08-if-else-i3', 't-conditions', LO, 'predict_output', 2, 10,
        'What does this program print?', [
          ['minor', true], ['adult', false], ['Nothing', false], ['16', false],
        ], 'The condition age >= 18 asks if 16 is at least 18 - it is not, so the gate stays shut and the else block prints minor.',
        'int age = 16;\nif (age >= 18)\n{\n    Console.WriteLine("adult");\n}\nelse\n{\n    Console.WriteLine("minor");\n}'),
      WB(l, 'cs-l08-if-else-i4', 't-conditions', LO, 1, 10,
        'An if gate only opens when its condition is ___.',
        ['true', 'false', 'empty', 'printed'], 0,
        'The condition between the round brackets must be true for the block inside the braces to run.'),
      PF(l, 'cs-l08-if-else-i5', 't-conditions', LO, 1, 10, '🔀', 'The program picks a path', 'lavender', [
        ['if / else', true], ['A for loop', false], ['A comment', false], ['A list', false],
      ], 'if / else lets the program choose: one path when the check is true, another when it is false.'),
      SB(l, 'cs-l08-if-else-i6', 't-conditions', LO, 2, 12,
        'This gate passes score >= 50. Which message does each score print?',
        ['Pass', 'Try again'], [
          ['score is 75', 0], ['score is 50', 0], ['score is 49', 1], ['score is 0', 1],
        ], '>= includes the boundary: 50 passes. Only scores below 50, like 49 or 0, fall through to Try again.'),
    ];
  },
  'l09-booleans': (l) => {
    const LO = 'Combine bools with && || and !.';
    return [
      TF(l, 'cs-l09-booleans-i1', 't-booleans', LO, 1, 10,
        'true && false is true.', false,
        '&& means and: both sides must be true. One false side is enough to make the whole answer false.'),
      A(l, 'cs-l09-booleans-i2', 't-booleans', LO, 'predict_output', 2, 10,
        'What does this program print?', [
          ['False', true], ['True', false], ['sunny', false], ['Nothing', false],
        ], '! means not - it flips the value. sunny is true, so !sunny is false, and C# prints False.',
        'bool sunny = true;\nConsole.WriteLine(!sunny);'),
      WB(l, 'cs-l09-booleans-i3', 't-booleans', LO, 1, 10,
        '___ means at least one side must be true.',
        ['||', '&&', '!', '=='], 0,
        '|| means or. true || false is true, because a single true side is enough.'),
      PF(l, 'cs-l09-booleans-i4', 't-booleans', LO, 1, 10, '🚦', 'Only two values exist', 'coral', [
        ['A bool', true], ['A string', false], ['A double', false], ['A list', false],
      ], 'A bool holds exactly true or false - like a traffic light that only knows go and stop.'),
      SB(l, 'cs-l09-booleans-i5', 't-booleans', LO, 2, 12, 'True or false?',
        ['true', 'false'], [
          ['true && true', 0], ['false || true', 0], ['!true', 1], ['false && false', 1],
        ], '&& needs both sides true, || needs one, and ! flips. So true && true and false || true are true; !true and false && false are false.'),
    ];
  },
  'l10-while-loops': (l) => {
    const LO = 'Trace and write while loops.';
    return [
      TF(l, 'cs-l10-while-loops-i1', 't-loops', LO, 1, 10,
        'A while loop checks its condition before every round.', true,
        'Each round starts with the check. If the condition is false the very first time, the body never runs at all.'),
      A(l, 'cs-l10-while-loops-i2', 't-loops', LO, 'predict_output', 2, 10,
        'What does this program print?', [
          ['2 then 1', true], ['1 then 2', false], ['2 forever', false], ['Nothing', false],
        ], 'Round 1: n is 2, prints 2, n becomes 1. Round 2: n is 1, prints 1, n becomes 0. Now 0 > 0 is false and the loop stops.',
        'int n = 2;\nwhile (n > 0)\n{\n    Console.WriteLine(n);\n    n--;\n}'),
      WB(l, 'cs-l10-while-loops-i3', 't-loops', LO, 1, 10,
        'A while loop repeats while its condition is ___.',
        ['true', 'false', 'printed', 'empty'], 0,
        'The loop keeps running rounds as long as the check between the brackets stays true.'),
      PF(l, 'cs-l10-while-loops-i4', 't-loops', LO, 1, 10, '🔁', 'Repeats while true', 'mint', [
        ['A while loop', true], ['A comment', false], ['A string', false], ['A method', false],
      ], 'A while loop is a spinning wheel: it repeats its block while the condition keeps being true.'),
      OS(l, 'cs-l10-while-loops-i5', 't-loops', LO, 2, 15, 'Arrange one round of the loop, in order.', [
        'Check the condition: fuel > 0',
        'It is true, so run the body',
        'Print launch, then fuel-- makes fuel 1',
        'Check again: fuel > 0 is false, so stop',
      ], 'While loops check first, run second. When fuel hits 0 the check fails and the loop finally stops.'),
    ];
  },
  'l11-for-loops': (l) => {
    const LO = 'Write for loops that count correctly.';
    return [
      TF(l, 'cs-l11-for-loops-i1', 't-loops', LO, 2, 10,
        'In for (int i = 0; i < 3; i++), the first value of i is 1.', false,
        'The counter starts at 0. The first round runs with i = 0, and i only becomes 1 after the first i++.'),
      A(l, 'cs-l11-for-loops-i2', 't-loops', LO, 'predict_output', 2, 10,
        'What does this loop print?', [
          ['1, 2 and 3', true], ['0, 1 and 2', false], ['Only 3', false], ['1 and 2', false],
        ], 'i starts at 1 and the loop runs while i <= 3, so it prints 1, then 2, then 3, and stops when i becomes 4.',
        'for (int i = 1; i <= 3; i++)\n{\n    Console.WriteLine(i);\n}'),
      WB(l, 'cs-l11-for-loops-i3', 't-loops', LO, 1, 10,
        'After each round, i++ ___ the counter by one.',
        ['increases', 'decreases', 'deletes', 'prints'], 0,
        'i++ is short for i = i + 1. It runs after every round and moves the counter toward the finish.'),
      PF(l, 'cs-l11-for-loops-i4', 't-loops', LO, 1, 10, '🔢', 'Counts the rounds for you', 'sky', [
        ['A for loop', true], ['A comment', false], ['A string', false], ['A bool', false],
      ], 'A for loop packs start, check and step into one line - perfect for counting rounds.'),
      SB(l, 'cs-l11-for-loops-i5', 't-loops', LO, 2, 12,
        'The loop starts at i = 0. How many rounds does each condition allow?',
        ['3 rounds', '2 rounds'], [
          ['i < 3', 0], ['i <= 2', 0], ['i < 2', 1], ['i <= 1', 1],
        ], 'From 0: i < 3 visits 0,1,2 and i <= 2 visits 0,1,2 - three rounds each. i < 2 and i <= 1 stop after two.'),
    ];
  },
  'l12-lists': (l) => {
    const LO = 'Create lists and use Add, Count and indexing.';
    return [
      TF(l, 'cs-l12-lists-i1', 't-lists', LO, 1, 10,
        'colors[0] is the first value in the list.', true,
        'Positions start counting at 0. That is why the first value lives at index 0, not 1.'),
      A(l, 'cs-l12-lists-i2', 't-lists', LO, 'predict_output', 2, 10,
        'What does this program print?', [
          ['2', true], ['cat', false], ['1', false], ['dog', false],
        ], 'Add put two values into the list, so Count is 2. The WriteLine shows the count, not the values.',
        'List<string> pets = new List<string>();\npets.Add("cat");\npets.Add("dog");\nConsole.WriteLine(pets.Count);'),
      WB(l, 'cs-l12-lists-i3', 't-lists', LO, 1, 10,
        '___ tells you how many values a list holds.',
        ['Count', 'Add', 'Length', 'Remove'], 0,
        'Count is the list property that answers "how many?". It updates itself as you Add and Remove.'),
      PF(l, 'cs-l12-lists-i4', 't-lists', LO, 1, 10, '📋', 'Many values, one list', 'yellow', [
        ['A list', true], ['A comment', false], ['A bool', false], ['A method', false],
      ], 'A List stores many values in order inside one variable, and it grows whenever you Add.'),
      SB(l, 'cs-l12-lists-i5', 't-lists', LO, 2, 12, 'A list of text or a list of numbers?',
        ['List<string>', 'List<int>'], [
          ['new List<string>()', 0], ['colors.Add("red");', 0],
          ['new List<int>()', 1], ['scores.Add(10);', 1],
        ], 'The type between the angle brackets decides what fits: List<string> for text, List<int> for whole numbers.'),
    ];
  },
  'l13-methods': (l) => {
    const LO = 'Define methods and call them by name.';
    return [
      TF(l, 'cs-l13-methods-i1', 't-functions', LO, 1, 10,
        'A method runs by itself as soon as the program starts.', false,
        'Defining a method only prepares it. Its code runs when you call it by name, like Cheer();'),
      A(l, 'cs-l13-methods-i2', 't-functions', LO, 'predict_output', 2, 10,
        'What does this program print?', [
          ['start then hi', true], ['hi then start', false], ['Only hi', false], ['Nothing', false],
        ], 'The program runs top to bottom: start prints first. Only then does the call Greet(); jump into the method and print hi.',
        'void Greet()\n{\n    Console.WriteLine("hi");\n}\nConsole.WriteLine("start");\nGreet();'),
      WB(l, 'cs-l13-methods-i3', 't-functions', LO, 1, 10,
        'You ___ a method by writing its name with round brackets.',
        ['call', 'delete', 'comment', 'close'], 0,
        'Calling looks like Cheer(); - the name plus brackets. That is the moment the method body finally runs.'),
      PF(l, 'cs-l13-methods-i4', 't-functions', LO, 1, 10, '🧩', 'A named block of code', 'lavender', [
        ['A method', true], ['A comment', false], ['A string', false], ['A bool', false],
      ], 'A method wraps code under a name. Define it once, call it any time.'),
      OS(l, 'cs-l13-methods-i5', 't-functions', LO, 2, 15, 'Arrange what happens, in order.', [
        'Define the method once: void Cheer() { ... }',
        'Call it by name: Cheer();',
        'The body runs and prints Go!',
        'The program continues after the call',
      ], 'Define first, call later. The call jumps into the body, runs it, then comes back to the line after the call.'),
    ];
  },
  'l14-debugging': (l) => {
    const LO = 'Find and fix common bugs.';
    return [
      TF(l, 'cs-l14-debugging-i1', 't-debugging', LO, 1, 10,
        'C# error messages include a line number to help you find the bug.', true,
        'The error names the line where C# gave up - always start fixing there, then check nearby lines too.'),
      A(l, 'cs-l14-debugging-i2', 't-debugging', LO, 'missing_code', 2, 12,
        'Fill the blank so the score and its label print as one line.', [
          ['+', true], ['-', false], ['==', false], ['%', false],
        ], '+ glues text and values together: "Score: " + score builds one string like "Score: 10".',
        'int score = 10;\nConsole.WriteLine("Score: " ___ score);'),
      WB(l, 'cs-l14-debugging-i3', 't-debugging', LO, 1, 10,
        'C# reports problems as ___ with a line number.',
        ['errors', 'comments', 'emojis', 'gifts'], 0,
        'Errors are messages that describe what went wrong and where. Reading them calmly is the first debugging skill.'),
      PF(l, 'cs-l14-debugging-i4', 't-debugging', LO, 1, 10, '🐞', 'A mistake in the code', 'coral', [
        ['A bug', true], ['A loop', false], ['A list', false], ['A method', false],
      ], 'A bug is any mistake that stops the program working as intended. Bugs are normal - finding them is a skill.'),
      SB(l, 'cs-l14-debugging-i5', 't-debugging', LO, 2, 12,
        'Will the program start, or run but print the wrong thing?',
        ['Will not start', 'Starts, wrong output'], [
          ['Console.WriteLine("Hi") - no semicolon', 0], ['int score = 10 - no semicolon', 0],
          ['Console.WriteLine("Helo"); - typo', 1], ['Console.WriteLine("Welcom"); - typo', 1],
        ], 'Missing semicolons stop the program before it starts. Spelling mistakes inside quotes still run - they just print the wrong text.'),
    ];
  },
  'l15-problem-solving': (l) => {
    const LO = 'Plan small programs and build them from pieces.';
    return [
      TF(l, 'cs-l15-problem-solving-i2', 't-problem-solving', LO, 1, 10,
        'Planning the steps before coding makes programs easier to build.', true,
        'A short plan turns a big problem into small pieces - then each piece becomes one or two lines of code.'),
      A(l, 'cs-l15-problem-solving-i3', 't-problem-solving', LO, 'predict_output', 2, 10,
        'What does this program print?', [
          ['3', true], ['0', false], ['4', false], ['stars', false],
        ], 'The loop runs 3 times, and each round adds 1 to stars. After the loop, stars holds 3.',
        'int stars = 0;\nfor (int i = 0; i < 3; i++)\n{\n    stars = stars + 1;\n}\nConsole.WriteLine(stars);'),
      WB(l, 'cs-l15-problem-solving-i4', 't-problem-solving', LO, 1, 10,
        '___ the steps before you write the code.',
        ['Plan', 'Delete', 'Skip', 'Guess'], 0,
        'Plan first: write the steps in plain words. Then translate each step into a line or two of code.'),
      PF(l, 'cs-l15-problem-solving-i5', 't-problem-solving', LO, 1, 10, '🗺️', 'Plan the route first', 'mint', [
        ['A plan', true], ['A bug', false], ['A comment', false], ['A list', false],
      ], 'Good programmers plan the steps before typing - like checking a map before driving.'),
      OS(l, 'cs-l15-problem-solving-i6', 't-problem-solving', LO, 1, 15,
        'Arrange the steps for building a small program.', [
          'Plan the steps on paper',
          'Store values in variables',
          'Repeat work with a loop',
          'Print the result',
        ], 'Plan, then build piece by piece: values first, repetition next, output last.'),
    ];
  },
};

let appendedCount = 0;
const newQIds = new Set();
for (const [lid, build] of Object.entries(append)) {
  const lesson = lessonById(lid);
  if (!lesson) throw new Error(`unknown lesson ${lid}`);
  const newQs = build(lesson);
  newQs.forEach((x) => newQIds.add(x.id));
  lesson.questions.push(...newQs);
  appendedCount += newQs.length;
}

// ---------------------------------------------------------------------------
// PART 2 - new modules m4 + m5 with 4 lessons each
// ---------------------------------------------------------------------------
const M4 = modById('m4') || {
  id: 'm4', title: 'Collections and Methods',
  description: 'Go deeper: update lists with methods, walk lists with loops, write methods that hand back answers, and unlock string powers.',
  accent: 'mint', lessons: [], objectives: [],
};
const M5 = modById('m5') || {
  id: 'm5', title: 'Smarter Programs',
  description: 'Read input from the player, convert between text and numbers, branch with else if chains, and build one small project that uses everything.',
  accent: 'coral', lessons: [], objectives: [],
};

function newLesson(id, moduleId, title, subtitle, body, code, output, cards) {
  return { id, moduleId, title, subtitle, intro: { body, code, output, cards }, questions: [] };
}

const newLessons = [];

// --------------------------- l16-lists-in-action ---------------------------
{
  const l = newLesson('l16-lists-in-action', 'm4', 'Lists in Action', 'Add, remove, search and update.',
    'Lists can grow and shrink while the program runs. Add puts a new value at the end, Remove takes out the first matching value, and Contains checks whether a value is already inside. You can also overwrite any position with square brackets: colors[0] = "blue"; replaces the first value. Count always tells you how many values are inside right now. These methods make lists perfect for shopping carts, playlists and score boards.',
    'List<string> cart = new List<string>();\ncart.Add("apples");\ncart.Add("bread");\ncart.Remove("apples");\nConsole.WriteLine(cart.Count);\nConsole.WriteLine(cart[0]);',
    '1\nbread',
    [
      { icon: 'list', text: 'Add puts a new value at the end of the list.', example: 'cart.Add("bread");' },
      { icon: 'close-circle', text: 'Remove takes out the first value that matches.', example: 'cart.Remove("apples");' },
      { icon: 'search', text: 'Contains asks if a value is already in the list.', example: 'cart.Contains("bread")' },
      { icon: 'pencil', text: 'Square brackets replace the value at a position.', example: 'cart[0] = "milk";' },
    ]);
  const LO = 'Add, remove, search and update values in a list.';
  l.questions.push(
    A(l, 'l16-lists-in-action-q1', 't-lists', LO, 'multiple_choice', 1, 10, 'What does cart.Add("bread") do?', [
      ['Puts "bread" at the end of the cart', true], ['Deletes "bread" from the cart', false],
      ['Counts the values in the cart', false], ['Prints "bread" on screen', false],
    ], 'Add grows the list: the new value joins at the end, and Count goes up by one.'),
    A(l, 'l16-lists-in-action-q2', 't-lists', LO, 'multiple_choice', 2, 10, 'After Add, Add, Remove, what does cart.Count show?', [
      ['1', true], ['2', false], ['0', false], ['3', false],
    ], 'Two Adds make Count 2, and Remove drops it back to 1. Count always shows the current size.'),
    SC(l, 'l16-lists-in-action-q3', 't-lists', LO, 2, 10, 'What is the best response?',
      'Your cart already holds "apples". Before charging the customer, you want to know whether "bread" is in the cart - without changing it.',
      [['cart.Contains("bread")', true], ['cart.Add("bread")', false], ['cart.Remove("bread")', false]],
      {
        'l16-lists-in-action-q3-a0': 'Contains only looks: it answers true or false and leaves the cart untouched.',
        'l16-lists-in-action-q3-a1': 'Add would put a second "bread" in the cart, so the customer pays twice for one loaf.',
        'l16-lists-in-action-q3-a2': 'Remove finds nothing to delete here - and the question was to check, not to change.',
      }, 'Contains asks a question about the list without changing it. Add and Remove both change the list.',
      'You are the one at the keyboard.'),
    MP(l, 'l16-lists-in-action-q4', 't-lists', LO, 2, 10, [
      ['Add', 'puts a value at the end'],
      ['Remove', 'takes out the first match'],
      ['Count', 'how many values inside'],
      ['Contains', 'is this value inside?'],
    ], 'Four list jobs: Add grows, Remove shrinks, Count measures, Contains asks.'),
    A(l, 'l16-lists-in-action-q5', 't-lists', LO, 'predict_output', 2, 10, 'What does this program print?', [
      ['1 then bread', true], ['2 then apples', false], ['1 then apples', false], ['2 then bread', false],
    ], 'Two Adds fill the cart, Remove takes out "apples", so Count is 1 and cart[0] - the first remaining value - is bread.',
      'List<string> cart = new List<string>();\ncart.Add("apples");\ncart.Add("bread");\ncart.Remove("apples");\nConsole.WriteLine(cart.Count);\nConsole.WriteLine(cart[0]);'),
    WB(l, 'cs-l16-lists-in-action-i1', 't-lists', LO, 1, 10,
      '___ takes the first matching value out of the list.',
      ['Remove', 'Add', 'Count', 'Contains'], 0,
      'Remove searches from the front and deletes the first value that matches the one you give it.'),
    TF(l, 'cs-l16-lists-in-action-i2', 't-lists', LO, 1, 10,
      'cart[0] = "milk"; changes the first value in the cart.', true,
      'Square brackets on the left of = overwrite the value at that position. The old value is gone.'),
    PF(l, 'cs-l16-lists-in-action-i3', 't-lists', LO, 1, 10, '🛒', 'A cart that grows and shrinks', 'sky', [
      ['A list', true], ['A comment', false], ['A bool', false], ['A string', false],
    ], 'Lists grow with Add and shrink with Remove - just like a shopping cart while you shop.'),
    UND(l, 'l16-lists-in-action-csxu1', 't-lists', LO, 2, 10,
      'List<string> cart = new List<string>();\ncart.Add("bread");\nConsole.WriteLine(cart.Count);',
      [
        { text: 'List<string>', kind: 'keyword', note: 'A list type: every value inside must be text.' },
        { text: 'cart', kind: 'variable', note: 'The list variable - one name for the whole cart.' },
        { text: 'new', kind: 'keyword', note: 'Creates a fresh, empty list in memory.' },
        { text: '.Add', kind: 'function', note: 'Puts a value at the end of the list.' },
        { text: '.Count', kind: 'function', note: 'How many values are inside right now.' },
      ],
      'A list starts empty with new. Add grows it, and Count measures it - all through the one variable name.'),
    TRACE(l, 'l16-lists-in-action-csxt1', 't-lists', LO, 2, 12,
      'Step through the cart program and watch the list change.',
      'List<string> cart = new List<string>();\ncart.Add("apples");\ncart.Add("bread");\ncart.Remove("apples");\nConsole.WriteLine(cart[0]);',
      [
        { line: 1, variables: { cart: '[ ]' }, explanation: 'The cart starts completely empty.' },
        { line: 2, variables: { cart: '[ apples ]' }, explanation: 'Add puts "apples" at the end - the first slot.' },
        { line: 3, variables: { cart: '[ apples, bread ]' }, explanation: 'Add puts "bread" after "apples".' },
        { line: 4, variables: { cart: '[ bread ]' }, explanation: 'Remove deletes the first "apples" it finds.' },
        { line: 5, variables: { cart: '[ bread ]' }, output: 'bread', explanation: 'cart[0] is the first remaining value: bread.' },
      ],
      'Add always joins at the end; Remove pulls out the first match. Index 0 is whatever is now first.'),
    A(l, 'l16-lists-in-action-q6', 't-lists', LO, 'correct_syntax', 2, 12, 'Which line correctly adds "milk" to the cart?', [
      ['cart.Add("milk");', true], ['cart.add("milk");', false], ['cart.Add["milk"];', false], ['Add(cart, "milk");', false],
    ], 'Method names are case-sensitive: Add with a capital A, round brackets, quotes around text, and a semicolon.'),
    SB(l, 'cs-l16-lists-in-action-i4', 't-lists', LO, 2, 12, 'Changes the list, or only asks a question?',
      ['Changes the list', 'Only asks'], [
        ['cart.Add("tea");', 0], ['cart.Remove("tea");', 0],
        ['cart.Count', 1], ['cart.Contains("tea")', 1],
      ], 'Add, Remove and bracket assignments change the list. Count and Contains only report back.'),
    ARR(l, 'l16-lists-in-action-csxa1', 't-lists', LO, 2, 12,
      'Put the lines in order: build the cart, fill it, then show how many items it holds.', [
        'List<string> cart = new List<string>();',
        'cart.Add("bread");',
        'cart.Add("milk");',
        'Console.WriteLine(cart.Count);',
      ], 'Create the list first, then Add values into it, and only then can Count report 2.'),
    COMP(l, 'l16-lists-in-action-csxc1', 't-lists', LO, 1, 12,
      'Complete the line so juice lands in the cart.',
      'List<string> cart = new List<string>();\ncart.___("juice");',
      ['Add'], ['Add', 'Remove', 'Count'],
      'Adding uses the Add method with the new value in round brackets.'),
    OS(l, 'cs-l16-lists-in-action-i5', 't-lists', LO, 1, 15, 'Arrange what happens, in order.', [
      'Create an empty list: new List<string>()',
      'Add "bread" - Count becomes 1',
      'Add "milk" - Count becomes 2',
      'Remove "bread" - Count becomes 1',
    ], 'Lists change step by step: each Add raises Count, each Remove lowers it.'),
    MINI(l, 'l16-lists-in-action-csxm1', 't-lists', LO, 2, 20,
      'Mini challenge: create a List<string> called cart, add two items, then print how many it holds.',
      [
        { id: 'c1', label: 'cart is created as a new List<string>', pattern: 'List<string>\\s+cart\\s*=\\s*new\\s+List<string>\\s*\\(\\s*\\)\\s*;', regex: true },
        { id: 'c2', label: 'two items are added with Add', pattern: 'cart\\.Add[\\s\\S]*cart\\.Add', regex: true },
        { id: 'c3', label: 'the Count is printed', pattern: 'Console\\.WriteLine\\s*\\(\\s*cart\\.Count\\s*\\)', regex: true },
      ],
      'List<string> cart = new List<string>();\ncart.Add("bread");\ncart.Add("milk");\nConsole.WriteLine(cart.Count);',
      '// create your cart below\n// add two items, then print the Count\n',
      'new List<string>() makes the empty cart, two Add calls fill it, and Count reports 2.'));
  newLessons.push(l);
}

// --------------------------- l17-loops-and-lists ---------------------------
{
  const l = newLesson('l17-loops-and-lists', 'm4', 'Loops Meet Lists', 'Visit every value with a loop.',
    'Loops and lists are best friends. A for loop can visit every position: for (int i = 0; i < fruits.Count; i++) runs the block once per value, and fruits[i] is the current one. This is how programs add up totals, find the biggest value, or print a numbered list. The counter starts at 0 and must stop before Count, so every value gets exactly one visit. Watch the condition carefully: i < Count visits all values, while i <= Count tries one step too far.',
    'List<int> marks = new List<int>();\nmarks.Add(4);\nmarks.Add(9);\nint total = 0;\nfor (int i = 0; i < marks.Count; i++)\n{\n    total = total + marks[i];\n}\nConsole.WriteLine(total);',
    '13',
    [
      { icon: 'repeat', text: 'A for loop can visit every position in a list.', example: 'for (int i = 0; i < list.Count; i++)' },
      { icon: 'list', text: 'list[i] is the value at position i.', example: 'fruits[0]' },
      { icon: 'calculator', text: 'Loops over lists can add up totals.', example: 'total = total + marks[i];' },
      { icon: 'alert-circle', text: 'Stop the counter before Count, not at it.', example: 'i < Count' },
    ]);
  const LO = 'Loop over every value in a list and build totals.';
  l.questions.push(
    A(l, 'l17-loops-and-lists-q1', 't-lists', LO, 'multiple_choice', 1, 10, 'What is fruits[i] inside the loop?', [
      ['The value at position i', true], ['How many values the list holds', false],
      ['The last value of the list', false], ['A brand new empty list', false],
    ], 'Square brackets read one position. As i counts 0, 1, 2..., fruits[i] becomes each value in turn.'),
    A(l, 'l17-loops-and-lists-q2', 't-lists', LO, 'multiple_choice', 2, 10, 'A list has 4 values. How many rounds does for (int i = 0; i < list.Count; i++) run?', [
      ['4', true], ['3', false], ['5', false], ['0', false],
    ], 'i takes the values 0, 1, 2, 3 - one round per value - and stops when i reaches Count.'),
    SC(l, 'l17-loops-and-lists-q3', 't-lists', LO, 2, 10, 'What is the best response?',
      'A cashier loop must add up every price in a List<int> called prices into the int total. One line is missing inside the loop body.',
      [['total = total + prices[i];', true], ['total = prices[i];', false], ['prices = total;', false]],
      {
        'l17-loops-and-lists-q3-a0': 'Each round adds the current price to the running total - after the loop, total is the full sum.',
        'l17-loops-and-lists-q3-a1': 'This throws the old total away every round, so only the last price survives.',
        'l17-loops-and-lists-q3-a2': 'Assigning to the list destroys it - and the total never gets built at all.',
      }, 'Building a total means adding every value onto the same variable: total = total + prices[i].',
      'You are the one at the keyboard.'),
    MP(l, 'l17-loops-and-lists-q4', 't-lists', LO, 2, 10, [
      ['list.Count', 'how many values inside'],
      ['list[i]', 'the value at position i'],
      ['i = 0', 'start at the first position'],
      ['i++', 'move to the next round'],
    ], 'The loop recipe: start at 0, read list[i], step with i++, and stop before Count.'),
    A(l, 'l17-loops-and-lists-q5', 't-lists', LO, 'predict_output', 2, 10, 'What does this program print?', [
      ['5', true], ['23', false], ['2', false], ['0', false],
    ], 'Round 1 adds 2 to total, round 2 adds 3. After the loop total holds 5.',
      'List<int> nums = new List<int>();\nnums.Add(2);\nnums.Add(3);\nint total = 0;\nfor (int i = 0; i < nums.Count; i++)\n{\n    total = total + nums[i];\n}\nConsole.WriteLine(total);'),
    WB(l, 'cs-l17-loops-and-lists-i1', 't-lists', LO, 2, 10,
      'The loop condition i < fruits.Count stops ___ Count.',
      ['before', 'after', 'at', 'inside'], 0,
      'i < Count is true for 0 up to Count - 1, so the loop ends right before it would read a missing value.'),
    TF(l, 'cs-l17-loops-and-lists-i2', 't-lists', LO, 2, 10,
      'Using i <= fruits.Count tries to visit one position too far.', true,
      'Positions end at Count - 1. When i equals Count, fruits[i] points past the last value and the program crashes.'),
    PF(l, 'cs-l17-loops-and-lists-i3', 't-lists', LO, 1, 10, '🔁📋', 'Visit every value once', 'lavender', [
      ['Loop over a list', true], ['A comment', false], ['A bug', false], ['A bool', false],
    ], 'A loop plus a list means every value gets one visit - the heart of totals and searches.'),
    UND(l, 'l17-loops-and-lists-csxu1', 't-lists', LO, 2, 10,
      'int total = 0;\nfor (int i = 0; i < marks.Count; i++)\n{\n    total = total + marks[i];\n}',
      [
        { text: 'total', kind: 'variable', note: 'The running sum - it grows with every round.' },
        { text: 'for', kind: 'keyword', note: 'Starts the counting loop with start, check and step.' },
        { text: 'i', kind: 'variable', note: 'The counter: 0, 1, 2 ... one visit per value.' },
        { text: 'marks.Count', kind: 'function', note: 'How many values the list holds right now.' },
        { text: 'marks[i]', kind: 'variable', note: 'The value at position i - the current visitor.' },
        { text: '+', kind: 'operator', note: 'Adds the current value onto the total.' },
      ],
      'total starts empty, and each round adds the current list value. When i reaches Count, total is complete.'),
    TRACE(l, 'l17-loops-and-lists-csxt1', 't-lists', LO, 2, 12,
      'Step through the loop with marks holding 4 and 9.',
      'int total = 0;\nfor (int i = 0; i < marks.Count; i++)\n{\n    total = total + marks[i];\n}\nConsole.WriteLine(total);',
      [
        { line: 1, variables: { total: '0' }, explanation: 'The total starts at 0 before any round.' },
        { line: 3, variables: { total: '0', i: '0' }, explanation: 'Check: 0 < 2 is true, so round 1 starts with marks[0] = 4.' },
        { line: 4, variables: { total: '4', i: '0' }, explanation: 'total becomes 0 + 4 = 4.' },
        { line: 4, variables: { total: '13', i: '1' }, explanation: 'Round 2: i is 1, marks[1] = 9, so total becomes 13.' },
        { line: 6, variables: { total: '13' }, output: '13', explanation: 'i reached Count, the loop ended, and total prints 13.' },
      ],
      'The counter climbs one position per round while the total collects every value it meets.'),
    A(l, 'l17-loops-and-lists-q6', 't-lists', LO, 'find_error', 3, 15,
      'This loop crashes. Which answer describes the bug?', [
        ['i <= Count visits one position too far', true], ['The loop must start at i = 1', false],
        ['i++ steps the wrong way', false], ['Count is spelled wrong', false],
      ], 'Valid positions end at Count - 1. Using <= lets i reach Count itself, where no value exists.',
      'for (int i = 0; i <= nums.Count; i++)\n{\n    Console.WriteLine(nums[i]);\n}'),
    SB(l, 'cs-l17-loops-and-lists-i4', 't-lists', LO, 2, 12, 'Inside the loop body, or outside it?',
      ['Runs every round', 'Runs once'], [
        ['total = total + nums[i];', 0], ['Console.WriteLine(nums[i]);', 0],
        ['int total = 0;', 1], ['Console.WriteLine(total);', 1],
      ], 'Lines inside the braces repeat each round. Setup and final answers belong outside the loop.'),
    ARR(l, 'l17-loops-and-lists-csxa1', 't-lists', LO, 2, 12,
      'Put the lines in order so the loop adds every value to total and then prints it.', [
        'int total = 0;',
        'for (int i = 0; i < marks.Count; i++)',
        '{    total = total + marks[i]; }',
        'Console.WriteLine(total);',
      ], 'Total starts at 0, the loop adds value by value, and the print comes after the loop.'),
    COMP(l, 'l17-loops-and-lists-csxc1', 't-lists', LO, 2, 12,
      'Complete the condition so the loop visits every value - and no more.',
      'for (int i = 0; i < fruits.___; i++)',
      ['Count'], ['Count', 'Length', 'Add'],
      'fruits.Count is the number of values. Paired with <, it stops the loop exactly after the last one.'),
    OS(l, 'cs-l17-loops-and-lists-i5', 't-lists', LO, 2, 15, 'Arrange one visit of the loop, in order.', [
      'i starts at 0',
      'Check: i < fruits.Count is true',
      'The body reads fruits[i]',
      'i++ moves the counter forward',
      'The check runs again for the next value',
    ], 'Each visit is check, read, step. The loop ends the moment the check turns false.'),
    MINI(l, 'l17-loops-and-lists-csxm1', 't-lists', LO, 3, 20,
      'Mini challenge: nums already holds values. Write a for loop that adds every value into total, then print total.',
      [
        { id: 'c1', label: 'the loop runs from 0 while i < nums.Count', pattern: 'for\\s*\\(\\s*int\\s+i\\s*=\\s*0\\s*;\\s*i\\s*<\\s*nums\\.Count', regex: true },
        { id: 'c2', label: 'each round adds nums[i] into total', pattern: 'total\\s*=\\s*total\\s*\\+\\s*nums\\[i\\]', regex: true },
        { id: 'c3', label: 'total is printed after the loop', pattern: 'Console\\.WriteLine\\s*\\(\\s*total\\s*\\)', regex: true },
      ],
      'for (int i = 0; i < nums.Count; i++)\n{\n    total = total + nums[i];\n}\nConsole.WriteLine(total);',
      'int total = 0;\n// write the for loop below\n// then print total\n',
      'Start total at 0, visit every position with i, add nums[i] each round, and print once at the end.'));
  newLessons.push(l);
}

// --------------------------- l18-return-values ---------------------------
{
  const l = newLesson('l18-return-values', 'm4', 'Methods That Return', 'Hand an answer back to the caller.',
    'A method can hand a value back to whoever called it. Write the type in front of the name - int Double(int n) - and use return to send the answer back: return n * 2;. The call Double(5) is replaced by the returned value, so int x = Double(5); stores 10 in x. void means the method gives nothing back - it just does its work. A return also ends the method right away, like a door straight out.',
    'int Double(int n)\n{\n    return n * 2;\n}\nint x = Double(5);\nConsole.WriteLine(x);',
    '10',
    [
      { icon: 'swap-horizontal', text: 'return sends a value back to the caller.', example: 'return n * 2;' },
      { icon: 'calculator', text: 'The type before the name is the return type.', example: 'int Double(int n)' },
      { icon: 'cube', text: 'A call is replaced by the value it returns.', example: 'int x = Double(5);' },
      { icon: 'information-circle', text: 'void methods return nothing at all.', example: 'void Cheer()' },
    ]);
  const LO = 'Write methods that return values and use their results.';
  l.questions.push(
    A(l, 'l18-return-values-q1', 't-functions', LO, 'multiple_choice', 1, 10, 'What does return do in a method?', [
      ['Sends a value back to the caller', true], ['Deletes the method from the program', false],
      ['Prints a value on the screen', false], ['Restarts the method from the top', false],
    ], 'return hands the finished answer back to the line that called the method - and ends the method right away.'),
    A(l, 'l18-return-values-q2', 't-functions', LO, 'multiple_choice', 2, 10, 'int x = Double(5); with return n * 2; - what is x?', [
      ['10', true], ['5', false], ['25', false], ['Nothing - it fails', false],
    ], 'Double(5) runs with n = 5, returns 5 * 2 = 10, and the call is replaced by 10, which is stored in x.'),
    SC(l, 'l18-return-values-q3', 't-functions', LO, 2, 10, 'What is the best response?',
      'Your store app needs a method that takes a price and hands back the price with 12% tax added, so other code can store the result.',
      [['double WithTax(double price) that returns price * 1.12', true], ['void WithTax(double price) that only prints it', false], ['void WithTax(double price) that forgets the result', false]],
      {
        'l18-return-values-q3-a0': 'A double return type hands the computed price back, so the caller can store it and use it later.',
        'l18-return-values-q3-a1': 'Printing shows the number once but gives nothing back - the caller cannot store or reuse it.',
        'l18-return-values-q3-a2': 'A void method returns nothing, so the calculated value would be lost the moment the method ends.',
      }, 'When other code needs the result, the method must return it: give it a return type and a return statement.',
      'You are the one at the keyboard.'),
    MP(l, 'l18-return-values-q4', 't-functions', LO, 2, 10, [
      ['return', 'sends the answer back'],
      ['void', 'returns nothing'],
      ['int', 'returns a whole number'],
      ['Double(5)', 'a call with the value 5'],
    ], 'The return type promises what comes back; void promises nothing; the call collects the promise.'),
    A(l, 'l18-return-values-q5', 't-functions', LO, 'predict_output', 2, 10, 'What does this program print?', [
      ['10', true], ['5', false], ['2', false], ['n', false],
    ], 'Double(5) runs the body with n = 5, returns 10, and x stores it. The last line prints 10.',
      'int Double(int n)\n{\n    return n * 2;\n}\nint x = Double(5);\nConsole.WriteLine(x);'),
    WB(l, 'cs-l18-return-values-i1', 't-functions', LO, 1, 10,
      'A method that gives nothing back is marked ___.',
      ['void', 'int', 'return', 'bool'], 0,
      'void is the return type for methods that only do their work - they hand back no value.'),
    TF(l, 'cs-l18-return-values-i2', 't-functions', LO, 2, 10,
      'return ends the method immediately.', true,
      'The moment return runs, the method is finished - even if more lines are waiting below it.'),
    PF(l, 'cs-l18-return-values-i3', 't-functions', LO, 1, 10, '🎁', 'Hands a value back', 'yellow', [
      ['return', true], ['A comment', false], ['A loop', false], ['A list', false],
    ], 'return is the gift box of a method: it wraps the answer and hands it to the caller.'),
    UND(l, 'l18-return-values-csxu1', 't-functions', LO, 2, 10,
      'int Double(int n)\n{\n    return n * 2;\n}\nint x = Double(5);',
      [
        { text: 'int', kind: 'keyword', note: 'The return type: this method hands back a whole number.' },
        { text: 'Double', kind: 'function', note: 'The method name you use to call it.' },
        { text: 'n', kind: 'variable', note: 'The parameter: a box that receives the value 5.' },
        { text: 'return', kind: 'keyword', note: 'Sends the result back and ends the method.' },
        { text: '*', kind: 'operator', note: 'Multiplies n by 2.' },
        { text: 'Double(5)', kind: 'function', note: 'The call - it becomes the returned value 10.' },
      ],
      'The header promises an int, the parameter receives 5, and return delivers 10 to the waiting variable x.'),
    TRACE(l, 'l18-return-values-csxt1', 't-functions', LO, 2, 12,
      'Step through the call Double(5).',
      'int Double(int n)\n{\n    return n * 2;\n}\nint x = Double(5);\nConsole.WriteLine(x);',
      [
        { line: 5, variables: { n: '5' }, explanation: 'The call starts: the value 5 is copied into the parameter n.' },
        { line: 3, variables: { n: '5' }, explanation: 'The body computes 5 * 2 and return sends 10 back.' },
        { line: 5, variables: { x: '10' }, explanation: 'The call is replaced by 10, which is stored in x.' },
        { line: 6, variables: { x: '10' }, output: '10', explanation: 'The last line prints what x holds: 10.' },
      ],
      'A call is a detour: jump in with the value, compute, return, and continue where you left off.'),
    A(l, 'l18-return-values-q6', 't-functions', LO, 'missing_code', 2, 12, 'Complete the method header.', [
      ['Double', true], ['void', false], ['return', false], ['Main', false],
    ], 'The name before the brackets is what callers write. void cannot work here - the method returns an int.',
      'int ___(int n)\n{\n    return n * 2;\n}'),
    SB(l, 'cs-l18-return-values-i4', 't-functions', LO, 2, 12, 'Returns a value, or returns nothing?',
      ['Returns a value', 'Returns nothing'], [
        ['return n * 2;', 0], ['return score;', 0],
        ['void Cheer() { ... }', 1], ['void Wave() { ... }', 1],
      ], 'A return line hands back a result. void methods skip return entirely - they only do their work.'),
    ARR(l, 'l18-return-values-csxa1', 't-functions', LO, 2, 12,
      'Put the lines in order: define the method, call it, print the result.', [
        'int Double(int n)',
        '{    return n * 2; }',
        'int x = Double(5);',
        'Console.WriteLine(x);',
      ], 'The method must exist before the call, and the print needs x to already hold the answer.'),
    COMP(l, 'l18-return-values-csxc1', 't-functions', LO, 2, 12,
      'Complete the body so the method hands back double the value.',
      'int Double(int n)\n{\n    ___ n * 2;\n}',
      ['return'], ['return', 'int', 'void'],
      'return sends n * 2 back to the caller - without it the method returns nothing and fails its promise.'),
    OS(l, 'cs-l18-return-values-i5', 't-functions', LO, 2, 15, 'Arrange what happens during one call, in order.', [
      'Double(5) is called',
      'n receives the value 5',
      'return sends back 10',
      'x stores the returned 10',
    ], 'Call, receive, compute and return: the answer travels back to the exact line that called.'),
    MINI(l, 'l18-return-values-csxm1', 't-functions', LO, 2, 20,
      'Mini challenge: write a method int Triple(int n) that returns n * 3, then print Triple(5).',
      [
        { id: 'c1', label: 'the header promises an int and takes int n', pattern: 'int\\s+Triple\\s*\\(\\s*int\\s+n\\s*\\)', regex: true },
        { id: 'c2', label: 'the body returns n * 3', pattern: 'return\\s+n\\s*\\*\\s*3\\s*;', regex: true },
        { id: 'c3', label: 'Triple is called with a number', pattern: 'Triple\\s*\\(\\s*[0-9]+\\s*\\)', regex: true },
      ],
      'int Triple(int n)\n{\n    return n * 3;\n}\nConsole.WriteLine(Triple(5));',
      '// write the Triple method below\n// then call it and print the result\n',
      'Promise an int, take n, return n * 3 - then the call Triple(5) becomes 15 for WriteLine to print.'));
  newLessons.push(l);
}

// --------------------------- l19-string-powers ---------------------------
{
  const l = newLesson('l19-string-powers', 'm4', 'String Powers', 'Length, joins and upper case.',
    'A string knows things about itself. name.Length counts its characters as an int, and + glues strings together: "hello" + "!" becomes hello!. Every string also carries ready-made methods: ToUpper() makes SHOUTING TEXT and ToLower() makes quiet text. Strings are everywhere - names, messages, answers typed by the player - so these powers appear in almost every real program. Remember: strings never change themselves; the methods hand back a fresh string instead.',
    'string name = "maya";\nConsole.WriteLine(name.Length);\nConsole.WriteLine(name.ToUpper());\nConsole.WriteLine("hi " + name);',
    '4\nMAYA\nhi maya',
    [
      { icon: 'stats-chart', text: '.Length counts the characters in a string.', example: 'name.Length' },
      { icon: 'swap-horizontal', text: '+ glues two strings together.', example: '"hi " + name' },
      { icon: 'megaphone', text: 'ToUpper() turns text into SHOUTING.', example: '"hi".ToUpper()' },
      { icon: 'mic', text: 'ToLower() turns text into whispering.', example: '"HEY".ToLower()' },
    ]);
  const LO = 'Use string powers: Length, joins and case methods.';
  l.questions.push(
    A(l, 'l19-string-powers-q1', 't-types', LO, 'multiple_choice', 1, 10, 'What is "mango".Length?', [
      ['5', true], ['"mango"', false], ['6', false], ['0', false],
    ], 'Length counts every character: m-a-n-g-o is 5 characters, so it hands back the int 5.'),
    A(l, 'l19-string-powers-q2', 't-types', LO, 'multiple_choice', 2, 10, 'What does "hi " + "there" build?', [
      ['hi there', true], ['hithere', false], ['hi + there', false], ['It fails', false],
    ], '+ joins strings exactly, space included: "hi " ends with a space, so the result is hi there.'),
    SC(l, 'l19-string-powers-q3', 't-types', LO, 2, 10, 'What is the best response?',
      'A login must compare the typed name with the stored name "ADA" - but players may type ada, ADA or Ada. The check should always succeed for the same letters.',
      [['Compare typed.ToLower() with "ada"', true], ['Compare typed with "ADA" as-is', false], ['Compare typed.ToUpper() with "ada"', false]],
      {
        'l19-string-powers-q3-a0': 'ToLower evens the field: both sides become lowercase, so ADA and ada finally match.',
        'l19-string-powers-q3-a1': 'Only players who type ADA exactly would pass - everyone else gets locked out.',
        'l19-string-powers-q3-a2': 'ToUpper makes ADA, but "ada" stays lowercase - the two sides can never be equal.',
      }, 'For letter-only comparisons, put both sides through ToLower() (or both through ToUpper()) first.',
      'You are the one at the keyboard.'),
    MP(l, 'l19-string-powers-q4', 't-types', LO, 2, 10, [
      ['name.Length', 'counts the characters'],
      ['+', 'glues strings together'],
      ['ToUpper()', 'makes SHOUTING text'],
      ['ToLower()', 'makes quiet text'],
    ], 'Four string powers: measure, join, shout, whisper.'),
    A(l, 'l19-string-powers-q5', 't-types', LO, 'predict_output', 2, 10, 'What does this program print?', [
      ['MAYA', true], ['maya', false], ['4', false], ['Maya', false],
    ], 'ToUpper() returns a fresh copy of the text with every letter capitalised: MAYA. The original name is untouched.',
      'string name = "maya";\nConsole.WriteLine(name.ToUpper());'),
    WB(l, 'cs-l19-string-powers-i1', 't-types', LO, 1, 10,
      '___ counts how many characters a string has.',
      ['Length', 'Count', 'ToUpper', 'Add'], 0,
      'name.Length gives the character count as an int. Lists use Count, strings use Length.'),
    TF(l, 'cs-l19-string-powers-i2', 't-types', LO, 2, 10,
      'name.Length is a string.', false,
      'Length counts characters, so it hands back an int - a number you can even do math with.'),
    PF(l, 'cs-l19-string-powers-i3', 't-types', LO, 1, 10, '📢', 'Turns text into SHOUTING', 'coral', [
      ['ToUpper()', true], ['ToLower()', false], ['Length', false], ['+', false],
    ], 'ToUpper() returns the text with every letter capitalised - perfect for warning messages.'),
    UND(l, 'l19-string-powers-csxu1', 't-types', LO, 2, 10,
      'string name = "maya";\nConsole.WriteLine(name.Length);\nConsole.WriteLine("hi " + name);',
      [
        { text: 'string', kind: 'keyword', note: 'The type for text values.' },
        { text: '"maya"', kind: 'value', note: 'The text value stored in name.' },
        { text: 'name.Length', kind: 'function', note: 'Counts the characters: 4.' },
        { text: '"hi "', kind: 'value', note: 'A text piece - note the space at the end.' },
        { text: '+', kind: 'operator', note: 'Glues the two text pieces into one string.' },
      ],
      'Strings carry data and powers: Length measures, + joins, and the pieces build friendlier messages.'),
    TRACE(l, 'l19-string-powers-csxt1', 't-types', LO, 2, 12,
      'Step through the string program.',
      'string name = "maya";\nConsole.WriteLine(name.Length);\nConsole.WriteLine(name.ToUpper());\nConsole.WriteLine("hi " + name);',
      [
        { line: 1, variables: { name: '"maya"' }, explanation: 'The text "maya" is stored in name.' },
        { line: 2, variables: { name: '"maya"' }, output: '4', explanation: 'Length counts m-a-y-a and prints 4.' },
        { line: 3, variables: { name: '"maya"' }, output: '4\nMAYA', explanation: 'ToUpper returns a shouting copy: MAYA.' },
        { line: 4, variables: { name: '"maya"' }, output: '4\nMAYA\nhi maya', explanation: '+ joins "hi " and "maya" into hi maya.' },
      ],
      'The original string never changes - Length, ToUpper and + all hand back fresh results.'),
    A(l, 'l19-string-powers-q6', 't-types', LO, 'correct_syntax', 2, 12, 'Which line prints how many letters word has?', [
      ['Console.WriteLine(word.Length);', true], ['Console.WriteLine(word.Length());', false], ['Console.WriteLine(Length(word));', false], ['Console.WriteLine("word").Length;', false],
    ], 'Length is a property, not a method: no round brackets. Write word.Length directly.'),
    SB(l, 'cs-l19-string-powers-i4', 't-types', LO, 2, 12, 'Gives a number, or gives text?',
      ['Gives a number', 'Gives text'], [
        ['name.Length', 0], ['cart.Count', 0],
        ['name.ToUpper()', 1], ['"hi " + name', 1],
      ], 'Length and Count measure - they return ints. ToUpper and + build strings - they return text.'),
    ARR(l, 'l19-string-powers-csxa1', 't-types', LO, 2, 12,
      'Put the lines in order: store the name, print its length, then print it shouting.', [
        'string name = "ada";',
        'Console.WriteLine(name.Length);',
        'Console.WriteLine(name.ToUpper());',
      ], 'The variable must exist first; only then can Length measure it and ToUpper shout it.'),
    COMP(l, 'l19-string-powers-csxc1', 't-types', LO, 2, 12,
      'Complete the line so it prints MAYA from the stored name.',
      'string name = "maya";\nConsole.WriteLine(name.___());',
      ['ToUpper', 'ToUpper()'], ['ToUpper', 'ToUpper()', 'ToLower', 'Length'],
      'ToUpper() returns the shouting copy. Without the round brackets C# sees a different thing entirely.'),
    OS(l, 'cs-l19-string-powers-i5', 't-types', LO, 2, 15, 'Arrange how "hi " + name is built, in order.', [
      'C# reads the text piece "hi "',
      'C# reads the value stored in name',
      '+ glues the pieces into one string',
      'WriteLine prints hi maya',
    ], '+ works left to right: collect both pieces, glue them, then the joined string is printed.'),
    MINI(l, 'l19-string-powers-csxm1', 't-types', LO, 2, 20,
      'Mini challenge: create a string word with the text csharp, then print how many characters it has.',
      [
        { id: 'c1', label: 'word is created as a string with "csharp"', pattern: 'string\\s+word\\s*=\\s*"csharp"\\s*;', regex: true },
        { id: 'c2', label: 'word.Length is printed', pattern: 'Console\\.WriteLine\\s*\\(\\s*word\\.Length\\s*\\)', regex: true },
      ],
      'string word = "csharp";\nConsole.WriteLine(word.Length);',
      '// create word below\n// then print its Length\n',
      'Store the text first, then word.Length counts the characters - 6 for csharp.'));
  newLessons.push(l);
}

// --------------------------- l20-player-input ---------------------------
{
  const l = newLesson('l20-player-input', 'm5', 'Talking to the Player', 'Read what the player types.',
    'Console.ReadLine() waits for the player to type something and press Enter, then hands you that text as a string. Store it right away: string name = Console.ReadLine();. Whatever the player typed arrives as text - even if they typed digits - so numbers need converting, which is the next lesson. Ask a question with WriteLine before you read, so the player knows what to type. Programs that read input feel alive: the program asks, listens, and answers back.',
    'Console.WriteLine("What is your name?");\nstring name = Console.ReadLine();\nConsole.WriteLine("Hello, " + name + "!");',
    'What is your name?\nHello, Maya!',
    [
      { icon: 'chatbubbles', text: 'Console.ReadLine() waits for the player to type.', example: 'string name = Console.ReadLine();' },
      { icon: 'chatbox', text: 'The typed text always arrives as a string.', example: '"23" not 23' },
      { icon: 'megaphone', text: 'Ask a question before you read.', example: 'Console.WriteLine("Name?");' },
      { icon: 'swap-horizontal', text: 'Build the reply with +.', example: '"Hello, " + name' },
    ]);
  const LO = 'Read player input with Console.ReadLine().';
  l.questions.push(
    A(l, 'l20-player-input-q1', 't-print', LO, 'multiple_choice', 1, 10, 'What does Console.ReadLine() give back?', [
      ['A string with what the player typed', true], ['A number ready for math', false],
      ['Nothing at all', false], ['A list of all answers', false],
    ], 'ReadLine always hands back a string, even when the player typed digits like 23.'),
    A(l, 'l20-player-input-q2', 't-print', LO, 'multiple_choice', 2, 10, 'Which line stores what the player typed in name?', [
      ['string name = Console.ReadLine();', true], ['Console.WriteLine(name);', false], ['string name = "Console.ReadLine()";', false], ['Console.ReadLine(name);', false],
    ], 'ReadLine returns the text, and = stores it. Quotes would store the literal words instead of the answer.'),
    SC(l, 'l20-player-input-q3', 't-print', LO, 2, 10, 'What is the best response?',
      'Your quiz asks "What is 2 + 3?" and must remember the answer to check it in the next lesson. Which line listens for it?',
      [['string answer = Console.ReadLine();', true], ['Console.WriteLine(answer);', false], ['string answer = "2 + 3";', false]],
      {
        'l20-player-input-q3-a0': 'ReadLine waits for the player, then stores whatever they typed in answer.',
        'l20-player-input-q3-a1': 'WriteLine only prints - and answer does not even exist yet, so this fails.',
        'l20-player-input-q3-a2': 'That stores the fixed text "2 + 3" - nobody typed anything, and no player is heard.',
      }, 'To hear the player, call Console.ReadLine() and store the returned string in a variable.',
      'You are the one at the keyboard.'),
    MP(l, 'l20-player-input-q4', 't-print', LO, 1, 10, [
      ['Console.ReadLine()', 'reads what the player typed'],
      ['Console.WriteLine', 'prints one line'],
      ['string', 'the type of typed text'],
      ['+', 'joins text pieces'],
    ], 'The conversation pair: WriteLine speaks, ReadLine listens.'),
    A(l, 'l20-player-input-q5', 't-print', LO, 'predict_output', 2, 10,
      'The player typed Maya. What does line 3 print?', [
        ['Hello, Maya!', true], ['Hello, name!', false], ['Hello, !', false], ['Maya', false],
      ], 'name holds "Maya", so + builds "Hello, " + "Maya" + "!" - the greeting includes what was typed.',
      'string name = Console.ReadLine();\n// player typed: Maya\nConsole.WriteLine("Hello, " + name + "!");'),
    WB(l, 'cs-l20-player-input-i1', 't-print', LO, 1, 10,
      'Console.___() waits until the player presses Enter.',
      ['ReadLine', 'WriteLine', 'Write', 'Length'], 0,
      'ReadLine pauses the program and listens. Only Enter makes it hand the typed line back.'),
    TF(l, 'cs-l20-player-input-i2', 't-print', LO, 2, 10,
      'Console.ReadLine() can give you an int directly.', false,
      'ReadLine only returns strings. To do math with typed digits you must convert them first - that is int.Parse, coming next lesson.'),
    PF(l, 'cs-l20-player-input-i3', 't-print', LO, 1, 10, '⌨️', 'Waits for typing', 'sky', [
      ['Console.ReadLine()', true], ['Console.WriteLine()', false], ['A comment', false], ['A loop', false],
    ], 'ReadLine is the listening ear of your program: it pauses, waits, and hands back the typed line.'),
    UND(l, 'l20-player-input-csxu1', 't-print', LO, 2, 10,
      'Console.WriteLine("What is your name?");\nstring name = Console.ReadLine();\nConsole.WriteLine("Hello, " + name + "!");',
      [
        { text: 'Console.WriteLine', kind: 'function', note: 'Prints the question so the player knows what to type.' },
        { text: 'Console.ReadLine', kind: 'function', note: 'Waits for typing and returns the line as a string.' },
        { text: 'name', kind: 'variable', note: 'Stores the typed answer for later use.' },
        { text: '"Hello, "', kind: 'value', note: 'The first piece of the reply text.' },
        { text: '+', kind: 'operator', note: 'Glues the reply pieces together with the name.' },
      ],
      'Ask with WriteLine, listen with ReadLine, then answer by joining text pieces around the stored name.'),
    TRACE(l, 'l20-player-input-csxt1', 't-print', LO, 2, 12,
      'Step through the greeting. The player types Maya.',
      'Console.WriteLine("What is your name?");\nstring name = Console.ReadLine();\nConsole.WriteLine("Hello, " + name + "!");',
      [
        { line: 1, variables: {}, output: 'What is your name?', explanation: 'The program asks its question and waits.' },
        { line: 2, variables: { name: '"Maya"' }, explanation: 'The player types Maya and presses Enter; ReadLine returns "Maya".' },
        { line: 3, variables: { name: '"Maya"' }, output: 'What is your name?\nHello, Maya!', explanation: '+ builds Hello, Maya! and WriteLine prints it.' },
      ],
      'The program speaks, pauses for the player, then speaks again using what it heard.'),
    A(l, 'l20-player-input-q6', 't-print', LO, 'missing_code', 2, 12, 'Complete the line that listens for the answer.', [
      ['ReadLine', true], ['WriteLine', false], ['Write', false], ['Length', false],
    ], 'ReadLine reads; WriteLine and Write print. The answer must be read, not printed.',
      'Console.WriteLine("Age?");\nstring ageText = Console.___();'),
    SB(l, 'cs-l20-player-input-i4', 't-print', LO, 1, 12, 'Reads from the player, or prints to the screen?',
      ['Reads input', 'Prints output'], [
        ['Console.ReadLine()', 0], ['string name = Console.ReadLine();', 0],
        ['Console.WriteLine("Hi");', 1], ['Console.Write("Age: ");', 1],
      ], 'Anything with ReadLine listens to the player. WriteLine and Write talk to the screen.'),
    ARR(l, 'l20-player-input-csxa1', 't-print', LO, 2, 12,
      'Put the conversation in order: ask, listen, reply.', [
        'Console.WriteLine("What is your name?");',
        'string name = Console.ReadLine();',
        'Console.WriteLine("Hello, " + name);',
      ], 'The question comes first, then the listen, and the reply needs the stored answer.'),
    COMP(l, 'l20-player-input-csxc1', 't-print', LO, 1, 12,
      'Complete the line so the program stores what the player typed.',
      'string name = Console.___();',
      ['ReadLine', 'ReadLine()'], ['ReadLine', 'ReadLine()', 'WriteLine', 'Write'],
      'ReadLine() waits for the player and returns the typed text, which = stores in name.'),
    OS(l, 'cs-l20-player-input-i5', 't-print', LO, 1, 15, 'Arrange the conversation, in order.', [
      'Print the question: What is your name?',
      'The player types Maya and presses Enter',
      'ReadLine hands back the text "Maya"',
      'name stores the text',
      'WriteLine greets: Hello, Maya!',
    ], 'Speak, listen, store, reply - the four beats of every input conversation.'),
    MINI(l, 'l20-player-input-csxm1', 't-print', LO, 2, 20,
      'Mini challenge: ask "What is your name?", store the answer in name, then print "Hello, " + name + "!"',
      [
        { id: 'c1', label: 'a question is printed first', pattern: 'Console\\.WriteLine\\s*\\(\\s*"What is your name\\?"\\s*\\)', regex: true },
        { id: 'c2', label: 'the typed answer is stored in name', pattern: 'string\\s+name\\s*=\\s*Console\\.ReadLine\\s*\\(\\s*\\)\\s*;', regex: true },
        { id: 'c3', label: 'the greeting uses name', pattern: 'Console\\.WriteLine[\\s\\S]*name', regex: true },
      ],
      'Console.WriteLine("What is your name?");\nstring name = Console.ReadLine();\nConsole.WriteLine("Hello, " + name + "!");',
      '// ask the question below\n// then listen and greet\n',
      'Ask first, read into name, then build the greeting with + around the stored answer.'));
  newLessons.push(l);
}

// --------------------------- l21-type-conversion ---------------------------
{
  const l = newLesson('l21-type-conversion', 'm5', 'Changing Types', 'Turn text into numbers and back.',
    'The player always types text, so programs convert. int.Parse("42") turns the text "42" into the number 42, and double.Parse("1.5") gives 1.5. Going the other way, .ToString() turns any number back into text: 42.ToString() is "42". Parse crashes if the text is not a real number - "five" has no digits to read. Rule of thumb: parse when you need math, ToString when you need to print and join.',
    'string text = "42";\nint number = int.Parse(text);\nConsole.WriteLine(number + 1);\nConsole.WriteLine(number.ToString() + "!");',
    '43\n42!',
    [
      { icon: 'calculator', text: 'int.Parse turns number text into an int.', example: 'int.Parse("42")' },
      { icon: 'scale', text: 'double.Parse reads decimal text.', example: 'double.Parse("1.5")' },
      { icon: 'swap-horizontal', text: '.ToString() turns a number back into text.', example: '42.ToString()' },
      { icon: 'alert-circle', text: 'Parse fails if the text has no digits.', example: 'int.Parse("five")' },
    ]);
  const LO = 'Convert between text and numbers safely.';
  l.questions.push(
    A(l, 'l21-type-conversion-q1', 't-types', LO, 'multiple_choice', 1, 10, 'What does int.Parse("42") give?', [
      ['The number 42', true], ['The text "42"', false], ['The number 4', false], ['Nothing - it fails', false],
    ], 'Parse reads the digits and returns a real int - finally ready for math like 42 + 1.'),
    A(l, 'l21-type-conversion-q2', 't-types', LO, 'multiple_choice', 2, 10, 'What is 42.ToString()?', [
      ['The text "42"', true], ['The number 42', false], ['The number 420', false], ['The text "forty-two"', false],
    ], 'ToString wraps the number in quotes for you: the digits become text, ready to be joined with +.'),
    SC(l, 'l21-type-conversion-q3', 't-types', LO, 2, 10, 'What is the best response?',
      'The player typed their age as text: string ageText = "25";. Your program must show how old they will be next year.',
      [['int age = int.Parse(ageText); then print age + 1', true], ['Print ageText + 1 directly', false], ['Store the answer in ageText again', false]],
      {
        'l21-type-conversion-q3-a0': 'Parsing first makes age a real number, so age + 1 computes 26 - exactly what you want to show.',
        'l21-type-conversion-q3-a1': 'Text plus a number joins instead of adds: ageText + 1 would print 251.',
        'l21-type-conversion-q3-a2': 'Storing back into the text variable changes nothing - the digits are still text and math still fails.',
      }, 'Typed values are text. Parse them into numbers before any math.',
      'You are the one at the keyboard.'),
    MP(l, 'l21-type-conversion-q4', 't-types', LO, 2, 10, [
      ['int.Parse', 'text to whole number'],
      ['double.Parse', 'text to decimal'],
      ['.ToString()', 'number to text'],
      ['+', 'joins text pieces'],
    ], 'Two parsers go from text to numbers; ToString goes back; + only ever joins text.'),
    A(l, 'l21-type-conversion-q5', 't-types', LO, 'predict_output', 2, 10, 'What does this program print?', [
      ['43 then 42!', true], ['421 then 42!', false], ['43 then 43!', false], ['42 then 43!', false],
    ], 'number is a real int, so number + 1 is 43. But number.ToString() is text, so + joins it with ! - 42!.',
      'string text = "42";\nint number = int.Parse(text);\nConsole.WriteLine(number + 1);\nConsole.WriteLine(number.ToString() + "!");'),
    WB(l, 'cs-l21-type-conversion-i1', 't-types', LO, 1, 10,
      '___ turns the text "7" into the number 7.',
      ['int.Parse', 'ToString', 'ReadLine', 'Console.Write'], 0,
      'int.Parse reads digit text and hands back a real int. Only then can the number take part in math.'),
    TF(l, 'cs-l21-type-conversion-i2', 't-types', LO, 2, 10,
      'double.Parse("1.5") gives 1.5.', true,
      'double.Parse works like int.Parse but keeps the decimal point - perfect for prices and heights.'),
    PF(l, 'cs-l21-type-conversion-i3', 't-types', LO, 1, 10, '🧮', 'Turns text into numbers', 'mint', [
      ['int.Parse', true], ['.ToString()', false], ['Console.Write', false], ['A comment', false],
    ], 'int.Parse is the translator: digits written as text become a number the computer can calculate with.'),
    UND(l, 'l21-type-conversion-csxu1', 't-types', LO, 2, 10,
      'string text = "42";\nint number = int.Parse(text);\nConsole.WriteLine(number + 1);',
      [
        { text: '"42"', kind: 'value', note: 'The typed digits - still just text.' },
        { text: 'text', kind: 'variable', note: 'Holds the text version of the number.' },
        { text: 'int.Parse', kind: 'function', note: 'Reads the digits and returns a real int.' },
        { text: 'number', kind: 'variable', note: 'Now holds the number 42 - ready for math.' },
        { text: '+', kind: 'operator', note: 'On numbers it adds: 42 + 1 = 43.' },
      ],
      'The same digits exist twice: text in text, number in number. Only the parsed one can do math.'),
    TRACE(l, 'l21-type-conversion-csxt1', 't-types', LO, 2, 12,
      'Step through the conversion program.',
      'string text = "42";\nint number = int.Parse(text);\nConsole.WriteLine(number + 1);\nConsole.WriteLine(number.ToString() + "!");',
      [
        { line: 1, variables: { text: '"42"' }, explanation: 'The digits arrive as text.' },
        { line: 2, variables: { text: '"42"', number: '42' }, explanation: 'int.Parse turns "42" into the number 42.' },
        { line: 3, variables: { number: '42' }, output: '43', explanation: 'Number plus number: real math gives 43.' },
        { line: 4, variables: { number: '42' }, output: '43\n42!', explanation: 'ToString makes text, so + joins it with the !.' },
      ],
      'Parse for math, ToString for joining - the same 42, two different costumes.'),
    A(l, 'l21-type-conversion-q6', 't-types', LO, 'find_error', 3, 15,
      'The programmer expected 21. What actually happens, and why?', [
        ['It prints 201 - age is text, so + joins', true], ['It prints 21 - the math just works', false],
        ['It crashes - WriteLine hates plus signs', false], ['It prints 20 - the 1 is dropped', false],
      ], 'age is still a string here. Text + number joins them character by character: "20" + 1 becomes "201".',
      'string age = "20";\nConsole.WriteLine(age + 1);'),
    SB(l, 'cs-l21-type-conversion-i4', 't-types', LO, 2, 12, 'Makes a number, or makes text?',
      ['Makes a number', 'Makes text'], [
        ['int.Parse("9")', 0], ['double.Parse("0.5")', 0],
        ['9.ToString()', 1], ['"hi " + 9', 1],
      ], 'Parse methods produce numbers. ToString and + with text produce text - even when digits are involved.'),
    ARR(l, 'l21-type-conversion-csxa1', 't-types', LO, 2, 12,
      'Put the lines in order: hold the text, convert it, then do the math.', [
        'string text = "42";',
        'int number = int.Parse(text);',
        'Console.WriteLine(number + 1);',
      ], 'The text must exist before Parse can read it, and the math needs the parsed number.'),
    COMP(l, 'l21-type-conversion-csxc1', 't-types', LO, 2, 12,
      'Complete the conversion so number can do math.',
      'string text = "42";\nint number = ___.Parse(text);',
      ['int'], ['int', 'double', 'string'],
      'int.Parse promises a whole number result. The parse type must match what the text holds.'),
    OS(l, 'cs-l21-type-conversion-i5', 't-types', LO, 2, 15, 'Arrange the journey of a typed number, in order.', [
      'The player types 42 on the keyboard',
      'ReadLine hands back the text "42"',
      'int.Parse turns it into the number 42',
      'Now math works: 42 + 1 gives 43',
    ], 'Typed digits start as text. Parse is the bridge that lets math finally happen.'),
    MINI(l, 'l21-type-conversion-csxm1', 't-types', LO, 2, 20,
      'Mini challenge: ageText holds "21". Convert it to a number and print the age next year (age + 1).',
      [
        { id: 'c1', label: 'ageText is parsed into an int', pattern: 'int\\s+age\\s*=\\s*int\\.Parse\\s*\\(\\s*ageText\\s*\\)', regex: true },
        { id: 'c2', label: 'age + 1 is printed', pattern: 'Console\\.WriteLine\\s*\\(\\s*age\\s*\\+\\s*1\\s*\\)', regex: true },
      ],
      'int age = int.Parse(ageText);\nConsole.WriteLine(age + 1);',
      'string ageText = "21";\n// convert ageText to a number\n// then print age + 1\n',
      'Parse the text into age, then age + 1 adds like real numbers - printing 22.'));
  newLessons.push(l);
}

// --------------------------- l22-else-if-chains ---------------------------
{
  const l = newLesson('l22-else-if-chains', 'm5', 'Multi-Way Choices', 'else if picks one of many paths.',
    'When there are more than two paths, chain else if blocks. The computer checks each condition from top to bottom and runs the FIRST block whose check is true - everything after is skipped. A final else catches every remaining case. Order matters: put the most specific check first, because if the first check is too broad, the later blocks never get a turn. Grading is the classic use: 90 and up is an A, then B, C, and finally else for keep trying.',
    'int score = 78;\nif (score >= 90)\n{\n    Console.WriteLine("A");\n}\nelse if (score >= 70)\n{\n    Console.WriteLine("B");\n}\nelse\n{\n    Console.WriteLine("keep trying");\n}',
    'B',
    [
      { icon: 'git-branch', text: 'else if chains check paths top to bottom.', example: 'if ... else if ... else' },
      { icon: 'checkmark-circle', text: 'Only the first true block runs.', example: 'score 78 prints B' },
      { icon: 'funnel', text: 'Order matters: specific checks go first.', example: 'check 90 before 70' },
      { icon: 'flag', text: 'The final else catches everything left.', example: 'else { ... }' },
    ]);
  const LO = 'Choose between many paths with else if chains.';
  l.questions.push(
    A(l, 'l22-else-if-chains-q1', 't-conditions', LO, 'multiple_choice', 1, 10, 'How many blocks of an else if chain run for one value?', [
      ['Exactly one', true], ['Every true block', false], ['None, ever', false], ['All of them in order', false],
    ], 'The chain stops at the first true check. One value, one path - everything after is skipped.'),
    A(l, 'l22-else-if-chains-q2', 't-conditions', LO, 'multiple_choice', 2, 10, 'score is 95 in the chain 90+, 70+, else. What prints?', [
      ['A', true], ['B', false], ['keep trying', false], ['A and B', false],
    ], '95 >= 90 is true at the very first check, so the A block runs and the rest of the chain is skipped.'),
    SC(l, 'l22-else-if-chains-q3', 't-conditions', LO, 2, 10, 'What is the best response?',
      'A grading app prints A for 90+, B for 70+, C for 50+, and keep trying below. One student has 64 - which structure handles every score cleanly?',
      [['A chain: if 90+, else if 70+, else if 50+, else', true], ['Five separate if statements in a row', false], ['One if for 90+ only', false]],
      {
        'l22-else-if-chains-q3-a0': 'The chain checks top to bottom and prints exactly one grade for any score, including 64 as C.',
        'l22-else-if-chains-q3-a1': 'Every if is checked, so a 95 would print A, B and C all at once - three report cards!',
        'l22-else-if-chains-q3-a2': 'Scores below 90 print nothing at all - most students would never see a grade.',
      }, 'For many ranges, one else if chain gives every value exactly one answer.',
      'You are the one at the keyboard.'),
    MP(l, 'l22-else-if-chains-q4', 't-conditions', LO, 2, 10, [
      ['if', 'the first check'],
      ['else if', 'the next check'],
      ['else', 'catches everything left'],
      ['{ }', 'the block that runs'],
    ], 'A chain is a staircase: if starts it, else if continues, else catches the fall.'),
    A(l, 'l22-else-if-chains-q5', 't-conditions', LO, 'predict_output', 2, 10, 'What does this program print?', [
      ['B', true], ['A', false], ['keep trying', false], ['78', false],
    ], '78 >= 90 fails, 78 >= 70 passes - so the B block runs. The else is skipped because a check already matched.',
      'int score = 78;\nif (score >= 90)\n{\n    Console.WriteLine("A");\n}\nelse if (score >= 70)\n{\n    Console.WriteLine("B");\n}\nelse\n{\n    Console.WriteLine("keep trying");\n}'),
    WB(l, 'cs-l22-else-if-chains-i1', 't-conditions', LO, 1, 10,
      'The computer runs the ___ block whose condition is true.',
      ['first', 'second', 'last', 'every'], 0,
      'Top to bottom, first match wins. After one block runs, the whole chain is done.'),
    TF(l, 'cs-l22-else-if-chains-i2', 't-conditions', LO, 2, 10,
      'In an else if chain, two blocks can run for one value.', false,
      'One value, one winner. The chain stops at the first true check and skips everything below it.'),
    PF(l, 'cs-l22-else-if-chains-i3', 't-conditions', LO, 1, 10, '🚦', 'Picks one path of many', 'lavender', [
      ['An else if chain', true], ['A for loop', false], ['A comment', false], ['A list', false],
    ], 'An else if chain is a traffic light with many lanes - exactly one lane lights up.'),
    UND(l, 'l22-else-if-chains-csxu1', 't-conditions', LO, 2, 10,
      'if (score >= 90)\n{\n    Console.WriteLine("A");\n}\nelse if (score >= 70)\n{\n    Console.WriteLine("B");\n}',
      [
        { text: 'if', kind: 'keyword', note: 'Starts the chain with the first check.' },
        { text: 'score', kind: 'variable', note: 'The value every check looks at.' },
        { text: '>=', kind: 'operator', note: 'At least - true when score reaches the bar.' },
        { text: 'else if', kind: 'keyword', note: 'The next check, only tried when the first failed.' },
        { text: '{ }', kind: 'syntax', note: 'The block that runs when its check is true.' },
      ],
      'Each level asks one question about score. The braces hold the reward for passing that question.'),
    TRACE(l, 'l22-else-if-chains-csxt1', 't-conditions', LO, 2, 12,
      'Step through the chain with score 78.',
      'int score = 78;\nif (score >= 90)\n{\n    Console.WriteLine("A");\n}\nelse if (score >= 70)\n{\n    Console.WriteLine("B");\n}\nelse\n{\n    Console.WriteLine("keep trying");\n}',
      [
        { line: 1, variables: { score: '78' }, explanation: 'score holds 78 before the chain starts.' },
        { line: 2, variables: { score: '78' }, explanation: 'First check: 78 >= 90 is false, so the A block is skipped.' },
        { line: 6, variables: { score: '78' }, explanation: 'Next check: 78 >= 70 is true - this path wins.' },
        { line: 8, variables: { score: '78' }, output: 'B', explanation: 'The B block prints. The final else is never even looked at.' },
      ],
      'The chain asks questions in order and quits asking the moment one is true.'),
    A(l, 'l22-else-if-chains-q6', 't-conditions', LO, 'missing_code', 2, 12, 'Complete the second check of the chain.', [
      ['else if', true], ['if', false], ['else', false], ['while', false],
    ], 'else if continues the chain. A plain if would start a fresh check that runs even after A printed.',
      'if (score >= 90)\n{\n    Console.WriteLine("A");\n}\n___ (score >= 70)\n{\n    Console.WriteLine("B");\n}'),
    SB(l, 'cs-l22-else-if-chains-i4', 't-conditions', LO, 2, 12,
      'The chain: 90+ prints A, 70+ prints B, else keep trying. What does each score print?',
      ['Prints A', 'Prints B'], [
        ['95', 0], ['90', 0], ['78', 1], ['71', 1],
      ], '90 and up reach the first bar. 70 to 89 pass the second check - so 78 and 71 print B.'),
    ARR(l, 'l22-else-if-chains-csxa1', 't-conditions', LO, 2, 12,
      'Put the chain in order: the strictest grade first, the fallback last.', [
        'int score = 78;',
        'if (score >= 90) { Console.WriteLine("A"); }',
        'else if (score >= 70) { Console.WriteLine("B"); }',
        'else { Console.WriteLine("keep trying"); }',
      ], 'The value comes first, then checks from strictest to loosest, with else catching the leftovers.'),
    COMP(l, 'l22-else-if-chains-csxc1', 't-conditions', LO, 2, 12,
      'Complete the chain so B is checked after A fails.',
      'if (score >= 90)\n{\n    Console.WriteLine("A");\n}\nelse ___ (score >= 70)\n{\n    Console.WriteLine("B");\n}',
      ['if'], ['if', 'else', 'while'],
      'else if glues the next check onto the chain. Without the if, else could not ask a question.'),
    OS(l, 'cs-l22-else-if-chains-i5', 't-conditions', LO, 2, 15, 'Arrange how the chain scores 78, in order.', [
      'Check score >= 90 - false',
      'Check score >= 70 - true',
      'Run the B block: print B',
      'Skip the rest of the chain',
    ], 'The chain walks down until a check passes, runs that block, and stops looking.'),
    MINI(l, 'l22-else-if-chains-csxm1', 't-conditions', LO, 2, 20,
      'Mini challenge: score holds 85. Write the chain: A at 90+, B at 70+, else keep trying.',
      [
        { id: 'c1', label: 'the first check is score >= 90', pattern: 'if\\s*\\(\\s*score\\s*>=\\s*90\\s*\\)', regex: true },
        { id: 'c2', label: 'an else if checks score >= 70', pattern: 'else\\s+if\\s*\\(\\s*score\\s*>=\\s*70\\s*\\)', regex: true },
        { id: 'c3', label: 'a final else catches the rest', pattern: 'else[\\s\\S]*\\{', regex: true },
      ],
      'if (score >= 90)\n{\n    Console.WriteLine("A");\n}\nelse if (score >= 70)\n{\n    Console.WriteLine("B");\n}\nelse\n{\n    Console.WriteLine("keep trying");\n}',
      'int score = 85;\n// write the chain below: A at 90, B at 70, else keep trying\n',
      'Strictest check first, looser checks next, plain else last - one grade, every time.'));
  newLessons.push(l);
}

// --------------------------- l23-quiz-project ---------------------------
{
  const l = newLesson('l23-quiz-project', 'm5', 'Build a Quiz Game', 'Plan it, build it, run it.',
    'Time to combine everything. A tiny quiz game: ask a question with WriteLine, read the answer with ReadLine, compare it with ==, and keep score in an int variable. A list can hold several questions and a loop can walk through them one by one. Plan the steps first - ask, read, check, score - then translate each step into one small piece of code. When something breaks, read the error line by line: every tool you have learned so far is on your bench.',
    'int score = 0;\nConsole.WriteLine("What is 2 + 3?");\nstring answer = Console.ReadLine();\nif (answer == "5")\n{\n    score = score + 1;\n}\nConsole.WriteLine("Score: " + score);',
    'What is 2 + 3?\nScore: 1',
    [
      { icon: 'clipboard', text: 'Plan the steps before writing any code.', example: 'ask, read, check, score' },
      { icon: 'chatbubbles', text: 'Ask with WriteLine, listen with ReadLine.', example: 'string answer = Console.ReadLine();' },
      { icon: 'checkmark-circle', text: 'Compare the answer with ==.', example: 'if (answer == "5")' },
      { icon: 'star', text: 'Keep score in a variable and update it.', example: 'score = score + 1;' },
    ]);
  const LO = 'Plan and build a small program that combines everything.';
  l.questions.push(
    A(l, 'l23-quiz-project-q1', 't-problem-solving', LO, 'multiple_choice', 1, 10, 'What is the smartest first step for building the quiz?', [
      ['Plan the steps in plain words', true], ['Type code as fast as possible', false],
      ['Delete old programs first', false], ['Start with the hardest feature', false],
    ], 'A short plan - ask, read, check, score - turns the quiz into four small, easy pieces of code.'),
    A(l, 'l23-quiz-project-q2', 't-problem-solving', LO, 'multiple_choice', 2, 10, 'What does if (answer == "5") check?', [
      ['Whether the typed answer is the text "5"', true], ['Whether answer becomes 5 later', false],
      ['Whether the player typed a 5-digit number', false], ['Whether answer is bigger than 5', false],
    ], '== compares the stored text with "5". One = would store instead of compare - a classic bug.'),
    SC(l, 'l23-quiz-project-q3', 't-problem-solving', LO, 2, 10, 'What is the best response?',
      'Your quiz always shows Score: 0, even for correct answers. Which piece is most likely missing?',
      [['score = score + 1; inside the if block', true], ['Console.WriteLine("Score: " + score);', false], ['string answer = Console.ReadLine();', false]],
      {
        'l23-quiz-project-q3-a0': 'Without the update line, score stays 0 forever - the point can never be counted.',
        'l23-quiz-project-q3-a1': 'The final print exists (it shows Score: 0) - the missing part is the counting itself.',
        'l23-quiz-project-q3-a2': 'The answer is being read fine; the problem starts after the check.',
      }, 'A score that never changes means the + 1 update inside the winning branch is missing.',
      'You are the one at the keyboard.'),
    MP(l, 'l23-quiz-project-q4', 't-problem-solving', LO, 2, 10, [
      ['Console.WriteLine', 'asks the question'],
      ['Console.ReadLine', 'hears the answer'],
      ['==', 'checks the answer'],
      ['score = score + 1', 'counts a point'],
    ], 'The quiz loop in four moves: ask, hear, check, score.'),
    A(l, 'l23-quiz-project-q5', 't-problem-solving', LO, 'predict_output', 2, 10,
      'The player types 5. What does the last line print?', [
        ['Score: 1', true], ['Score: 0', false], ['Score: 5', false], ['1', false],
      ], 'answer is "5", the check passes, score becomes 1, and the final line prints Score: 1.',
      'int score = 0;\nstring answer = Console.ReadLine();\n// player typed: 5\nif (answer == "5")\n{\n    score = score + 1;\n}\nConsole.WriteLine("Score: " + score);'),
    WB(l, 'cs-l23-quiz-project-i1', 't-problem-solving', LO, 1, 10,
      'The quiz compares the typed answer with the correct one using ___.',
      ['==', '=', '>=', '%'], 0,
      '== asks "are these equal?". A single = would overwrite the answer instead of checking it.'),
    TF(l, 'cs-l23-quiz-project-i2', 't-problem-solving', LO, 1, 10,
      'score = score + 1 adds one point to the score.', true,
      'The right side is worked out first (score + 1), then stored back into score - the classic counter move.'),
    PF(l, 'cs-l23-quiz-project-i3', 't-problem-solving', LO, 1, 10, '🏆', 'Counts correct answers', 'yellow', [
      ['A score variable', true], ['A comment', false], ['A loop', false], ['A string', false],
    ], 'An int variable plus score = score + 1 keeps the game score climbing.'),
    UND(l, 'l23-quiz-project-csxu1', 't-problem-solving', LO, 2, 10,
      'int score = 0;\nstring answer = Console.ReadLine();\nif (answer == "5")\n{\n    score = score + 1;\n}\nConsole.WriteLine("Score: " + score);',
      [
        { text: 'int score = 0', kind: 'keyword', note: 'The scoreboard starts at zero.' },
        { text: 'answer', kind: 'variable', note: 'Holds exactly what the player typed.' },
        { text: 'Console.ReadLine', kind: 'function', note: 'Listens for the typed answer.' },
        { text: '==', kind: 'operator', note: 'Compares the answer with the correct text.' },
        { text: '"5"', kind: 'value', note: 'The correct answer, written as text.' },
        { text: 'score = score + 1', kind: 'variable', note: 'The point counter: old score plus one.' },
      ],
      'Four tools in five lines: a scoreboard, a listener, a comparison and a counter update.'),
    TRACE(l, 'l23-quiz-project-csxt1', 't-problem-solving', LO, 2, 12,
      'Step through the quiz. The player types 5.',
      'int score = 0;\nConsole.WriteLine("What is 2 + 3?");\nstring answer = Console.ReadLine();\nif (answer == "5")\n{\n    score = score + 1;\n}\nConsole.WriteLine("Score: " + score);',
      [
        { line: 1, variables: { score: '0' }, explanation: 'The scoreboard starts at 0.' },
        { line: 2, variables: { score: '0' }, output: 'What is 2 + 3?', explanation: 'The question is asked.' },
        { line: 3, variables: { score: '0', answer: '"5"' }, explanation: 'The player types 5; answer stores the text "5".' },
        { line: 4, variables: { score: '0', answer: '"5"' }, explanation: 'The check "5" == "5" is true, so the block runs.' },
        { line: 6, variables: { score: '1', answer: '"5"' }, explanation: 'score becomes 0 + 1 = 1.' },
        { line: 8, variables: { score: '1' }, output: 'What is 2 + 3?\nScore: 1', explanation: 'The final line joins "Score: " with 1 and prints Score: 1.' },
      ],
      'Ask, hear, check, score, report - the whole game in five beats.'),
    A(l, 'l23-quiz-project-q6', 't-problem-solving', LO, 'find_error', 3, 15,
      'This check always scores a point, even for wrong answers. Which answer describes the bug?', [
      ['= stores instead of comparing - use ==', true], ['"5" must be written without quotes', false],
      ['The if needs a semicolon', false], ['answer is spelled wrong', false],
    ], 'A single = assigns: the condition becomes the text "5", which C# treats as true. Comparing needs ==.',
      'string answer = Console.ReadLine();\nif (answer = "5")\n{\n    score = score + 1;\n}'),
    SB(l, 'cs-l23-quiz-project-i4', 't-problem-solving', LO, 2, 12,
      'One quiz question: which job happens once, and which happens per question?',
      ['Happens once', 'Happens per question'], [
        ['create the score variable', 0], ['print the final score', 0],
        ['ask the question', 1], ['check the answer', 1],
      ], 'Setup and the final report happen once. Asking, reading, checking and scoring repeat for every question.'),
    ARR(l, 'l23-quiz-project-csxa1', 't-problem-solving', LO, 2, 12,
      'Put the quiz beats in order (score starts at 0).', [
        'Console.WriteLine("What is 2 + 3?");',
        'string answer = Console.ReadLine();',
        'if (answer == "5") { score = score + 1; }',
        'Console.WriteLine("Score: " + score);',
      ], 'Ask, listen, check and score, then report - in that order, or the game falls apart.'),
    COMP(l, 'l23-quiz-project-csxc1', 't-problem-solving', LO, 2, 12,
      'Complete the check so a typed 5 wins the point.',
      'string answer = Console.ReadLine();\nif (answer ___ "5")\n{\n    score = score + 1;\n}',
      ['=='], ['==', '=', '!='],
      '== compares text with text. = would overwrite the answer; != checks for "not equal" - the opposite.'),
    OS(l, 'cs-l23-quiz-project-i5', 't-problem-solving', LO, 1, 15, 'Arrange the game loop for one question, in order.', [
      'Ask with WriteLine',
      'Hear the answer with ReadLine',
      'Compare answer == "5"',
      'Add a point when the check is true',
      'Print the score',
    ], 'Five beats: ask, hear, check, score, report.'),
    MINI(l, 'l23-quiz-project-csxm1', 't-problem-solving', LO, 3, 20,
      'Mini challenge: finish the quiz - read the answer, give a point when it equals "5", then print the score.',
      [
        { id: 'c1', label: 'the answer is read into a string variable', pattern: 'string\\s+answer\\s*=\\s*Console\\.ReadLine\\s*\\(\\s*\\)', regex: true },
        { id: 'c2', label: 'the answer is compared with ==', pattern: 'answer\\s*==\\s*"5"', regex: true },
        { id: 'c3', label: 'score is increased by one', pattern: 'score\\s*=\\s*score\\s*\\+\\s*1', regex: true },
        { id: 'c4', label: 'the score is printed at the end', pattern: 'Console\\.WriteLine[\\s\\S]*score', regex: true },
      ],
      'string answer = Console.ReadLine();\nif (answer == "5")\n{\n    score = score + 1;\n}\nConsole.WriteLine("Score: " + score);',
      'int score = 0;\nConsole.WriteLine("What is 2 + 3?");\n// read the answer below\n// check it and add a point\n// then print the score\n',
      'Read, compare with ==, add the point inside the if, and report the score at the very end.'));
  newLessons.push(l);
}

// register the new lessons + modules
course.lessons.push(...newLessons);
M4.lessons = newLessons.filter((l) => l.moduleId === 'm4').map((l) => l.id);
M5.lessons = newLessons.filter((l) => l.moduleId === 'm5').map((l) => l.id);
M4.objectives = [
  'Add, remove, search and update values in lists',
  'Loop over lists to visit every value and build totals',
  'Write methods that take values and return results',
];
M5.objectives = [
  'Read player input with Console.ReadLine()',
  'Convert between text and numbers safely',
  'Choose between many paths with else if chains',
  'Plan and build a small program that combines everything',
];
if (!course.modules.some((m) => m.id === 'm4')) course.modules.push(M4);
if (!course.modules.some((m) => m.id === 'm5')) course.modules.push(M5);

// ---------------------------------------------------------------------------
// PART 3 - exam blueprints for the new modules (auto-computed, sum = 10)
// ---------------------------------------------------------------------------
function buildExam(mod) {
  const bank = mod.lessons.flatMap((lid) => course.lessons.find((l) => l.id === lid)?.questions ?? []);
  const examLegal = bank.filter((q2) => !INTERACTIVE.has(q2.type));
  const perTopic = new Map();
  for (const q2 of examLegal) perTopic.set(q2.topicId, (perTopic.get(q2.topicId) ?? 0) + 1);
  const topics = [...perTopic.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const counts = new Map(topics.map(([t]) => [t, 0]));
  let remaining = 10;
  let guard = 0;
  while (remaining > 0) {
    for (const [t, avail] of topics) {
      if (remaining === 0) break;
      const used = counts.get(t);
      if (used < avail) { counts.set(t, used + 1); remaining -= 1; }
    }
    guard += 1;
    if (guard > 50) throw new Error(`m${mod.id}: not enough exam-legal questions`);
  }
  const blueprint = [...counts.entries()].filter(([, c]) => c > 0).map(([topicId, count]) => ({ topicId, count }));
  return { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint };
}
M4.exam = buildExam(M4);
M5.exam = buildExam(M5);

// ---------------------------------------------------------------------------
// PART 4 - self checks
// ---------------------------------------------------------------------------
const problems = [];
const allowedTopics = new Set(['t-syntax', 't-print', 't-comments', 't-variables', 't-types', 't-operators',
  't-comparisons', 't-conditions', 't-booleans', 't-loops', 't-lists', 't-functions', 't-debugging', 't-problem-solving']);
const qids = new Set();
for (const l of course.lessons) {
  for (const q2 of l.questions) {
    if (qids.has(q2.id)) problems.push(`duplicate question id ${q2.id}`);
    qids.add(q2.id);
    const isNew = newQIds.has(q2.id) || l.id >= 'l16';
    if (!isNew) continue; // pre-existing questions are out of scope
    if (!allowedTopics.has(q2.topicId)) problems.push(`bad topic ${q2.topicId} in ${q2.id}`);
    if (q2.xp < 10 || q2.xp > 20) problems.push(`bad xp ${q2.xp} in ${q2.id}`);
    if (![1, 2, 3].includes(q2.difficulty)) problems.push(`bad difficulty in ${q2.id}`);
    if (!q2.learningObjective) problems.push(`no objective in ${q2.id}`);
    if (WC(q2.prompt) > 28) problems.push(`prompt ${WC(q2.prompt)}w in ${q2.id}`);
    if (WC(q2.explanation) > 40) problems.push(`explanation ${WC(q2.explanation)}w in ${q2.id}`);
    if (CHOICE.has(q2.type) && (q2.answers?.length !== 4)) problems.push(`answers != 4 in ${q2.id}`);
    for (const a of (q2.type === 'word_bank' ? q2.bank : (q2.answers ?? []))) {
      if (a && WC(a.text) > 14) problems.push(`answer ${WC(a.text)}w in ${q2.id}`);
    }
    if (q2.type === 'word_bank') {
      if (WC(q2.sentence) > 12) problems.push(`sentence ${WC(q2.sentence)}w in ${q2.id}`);
      if ((q2.sentence.match(/___/g) ?? []).length !== 1) problems.push(`bad blank in ${q2.id}`);
    }
    if (q2.type === 'picture_flashcard') {
      if (![...q2.emoji].length || [...q2.emoji].length > 3) problems.push(`bad emoji in ${q2.id}`);
      if (!['mint', 'lavender', 'yellow', 'coral', 'sky'].includes(q2.scene)) problems.push(`bad scene in ${q2.id}`);
      if (WC(q2.caption) > 8) problems.push(`caption ${WC(q2.caption)}w in ${q2.id}`);
    }
    if (q2.type === 'match_pairs' && (q2.left.length < 2 || q2.left.length > 4)) problems.push(`pairs ${q2.left.length} in ${q2.id}`);
    if (q2.type === 'sort_buckets') {
      if (q2.buckets.length < 2 || q2.buckets.length > 3) problems.push(`buckets ${q2.buckets.length} in ${q2.id}`);
      if (q2.items.length < 4 || q2.items.length > 6) problems.push(`items ${q2.items.length} in ${q2.id}`);
      const per = new Map();
      for (const it of q2.items) per.set(it.bucketId, (per.get(it.bucketId) ?? 0) + 1);
      for (const [b, n] of per) if (n < 2) problems.push(`bucket ${b} has ${n} items in ${q2.id}`);
    }
    if (q2.type === 'order_steps' && (q2.steps.length < 4 || q2.steps.length > 5)) problems.push(`steps ${q2.steps.length} in ${q2.id}`);
    if (q2.type === 'scenario_choice') {
      for (const a of q2.answers) if (!q2.consequences[a.id]) problems.push(`missing consequence in ${q2.id}`);
    }
  }
  // mix rules (whole lesson)
  const types = l.questions.map((x) => x.type);
  const n = types.length;
  const mc = types.filter((t) => t === 'multiple_choice').length;
  const inter = types.filter((t) => INTERACTIVE.has(t)).length;
  if (n < 15 || n > 20) problems.push(`${l.id}: ${n} questions`);
  if (mc > 3) problems.push(`${l.id}: ${mc} multiple_choice`);
  if (inter / n < 0.4) problems.push(`${l.id}: interactive ${(100 * inter / n).toFixed(0)}%`);
  if (!types.includes('match_pairs')) problems.push(`${l.id}: no match_pairs`);
  if (!types.includes('word_bank')) problems.push(`${l.id}: no word_bank`);
  if (!types.includes('picture_flashcard')) problems.push(`${l.id}: no picture_flashcard`);
  if (!types.some((t) => ['order_steps', 'sort_buckets', 'scenario_choice', 'true_false'].includes(t))) {
    problems.push(`${l.id}: no order_steps/sort_buckets/scenario/true_false`);
  }
  let run = 0;
  for (const t of types) { run = CHOICE.has(t) ? run + 1 : 0; if (run > 2) problems.push(`${l.id}: ${run} choice in a row`); }
  const miniCount = types.filter((t) => t === 'mini_challenge').length;
  if (miniCount > 1) problems.push(`${l.id}: ${miniCount} mini_challenge`);
  // intro checks for new lessons
  if (l.id >= 'l16') {
    const bw = WC(l.intro.body);
    if (bw < 55 || bw > 140) problems.push(`${l.id}: intro body ${bw}w`);
    const cards = l.intro.cards;
    if (cards.length < 3 || cards.length > 4) problems.push(`${l.id}: ${cards.length} cards`);
    for (const c of cards) {
      if (WC(c.text) > 28) problems.push(`${l.id}: card text ${WC(c.text)}w`);
      if (c.example && WC(c.example) > 14) problems.push(`${l.id}: card example ${WC(c.example)}w`);
    }
  }
}
// new module exam sanity
for (const mod of [M4, M5]) {
  const sum = mod.exam.blueprint.reduce((s, b) => s + b.count, 0);
  if (sum !== 10) problems.push(`${mod.id}: blueprint sums to ${sum}`);
  const bank = mod.lessons.flatMap((lid) => course.lessons.find((l) => l.id === lid).questions);
  const legal = bank.filter((x) => !INTERACTIVE.has(x.type));
  if (legal.length < 10) problems.push(`${mod.id}: only ${legal.length} exam-legal`);
  for (const b of mod.exam.blueprint) {
    const avail = legal.filter((x) => x.topicId === b.topicId).length;
    if (b.count > avail) problems.push(`${mod.id}: blueprint wants ${b.count} ${b.topicId}, pool has ${avail}`);
  }
}

if (problems.length > 0) {
  console.error('SELF-CHECK FAILURES:');
  for (const p of problems) console.error(' - ' + p);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// PART 5 - write files
// ---------------------------------------------------------------------------
writeFileSync(PATH, JSON.stringify(course, null, 2) + '\n');

const report = {
  courseId: CID,
  modules: course.modules.map((m) => ({ id: m.id, lessons: [...m.lessons] })),
  lessonCount: course.lessons.length,
};
writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');

// summary
const typeCount = {};
for (const l of course.lessons) for (const x of l.questions) typeCount[x.type] = (typeCount[x.type] ?? 0) + 1;
console.log('PATCH OK');
console.log('appended questions:', appendedCount);
console.log('new lessons:', newLessons.map((l) => l.id).join(', '));
console.log('total lessons:', course.lessons.length, '| total questions:', course.lessons.reduce((s, l) => s + l.questions.length, 0));
console.log('type mix:', JSON.stringify(typeCount));
console.log('m4 exam:', JSON.stringify(M4.exam.blueprint));
console.log('m5 exam:', JSON.stringify(M5.exam.blueprint));
