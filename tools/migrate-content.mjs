#!/usr/bin/env node
/**
 * Kodumi content migration tool.
 *
 * Reads the legacy single-course file `data/python-lessons.json` and converts it
 * into the new multi-course content model:
 *
 *   data/courses/catalog.json                 - course catalog (available + coming soon)
 *   data/courses/python-foundations.json      - the full migrated + extended Python course
 *
 * The converter:
 *   1. Renames the course to its permanent id `python-foundations`.
 *   2. Keeps every existing lesson / question id stable (l01-..., l01-q1).
 *   3. Converts every legacy `choices + correctIndex` question into the
 *      shuffled-safe `answers + correctAnswerId` model with stable answer ids.
 *   4. Attaches courseId / moduleId / topicId / learningObjective / difficulty
 *      metadata to every question (required by the exam blueprint system).
 *   5. Injects the hand-authored interactive exercises (understand, trace,
 *      arrange, complete, debug, write, mini challenge) plus one fresh
 *      multiple-choice question per lesson.
 *   6. Adds module examination + course examination blueprints.
 *
 * Usage: node tools/migrate-content.mjs
 * The output is deterministic; the script can be re-run safely.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const legacy = JSON.parse(readFileSync(join(root, 'data', 'python-lessons.json'), 'utf8'));

const COURSE_ID = 'python-foundations';

/** Permanent topic per lesson (exam blueprint taxonomy). */
const LESSON_TOPICS = {
  'l01-what-is-python': 't-syntax',
  'l02-using-print': 't-print',
  'l03-comments': 't-comments',
  'l04-variables': 't-variables',
  'l05-data-types': 't-types',
  'l06-arithmetic': 't-operators',
  'l07-comparisons': 't-comparisons',
  'l08-if-else': 't-conditions',
  'l09-booleans': 't-booleans',
  'l10-while-loops': 't-loops',
  'l11-for-loops': 't-loops',
  'l12-lists': 't-lists',
  'l13-functions': 't-functions',
  'l14-debugging': 't-debugging',
  'l15-problem-solving': 't-problem-solving',
};

/** Learning objective per lesson (attached to every question of the lesson). */
const LESSON_OBJECTIVES = {
  'l01-what-is-python': 'Explain what a program is and recognize valid Python syntax.',
  'l02-using-print': 'Use print() with text, numbers and several values.',
  'l03-comments': 'Write and locate comments, and predict what Python ignores.',
  'l04-variables': 'Create variables with = and predict reassigned values.',
  'l05-data-types': 'Distinguish int, float, str and bool values.',
  'l06-arithmetic': 'Compute results with + - * / // % and **.',
  'l07-comparisons': 'Evaluate comparison expressions to True or False.',
  'l08-if-else': 'Trace and construct if / else branches with correct indentation.',
  'l09-booleans': 'Combine boolean values with and, or and not.',
  'l10-while-loops': 'Trace while loops and predict their full output.',
  'l11-for-loops': 'Trace for loops over range() and lists.',
  'l12-lists': 'Create lists, read items by index and grow them with append.',
  'l13-functions': 'Define functions with def, call them and follow return values.',
  'l14-debugging': 'Match common Python errors to their causes and fix them.',
  'l15-problem-solving': 'Combine loops, conditions and lists to solve small problems.',
};

/** Difficulty derived from the legacy XP weights (10 -> 1, 12 -> 2, 15 -> 3). */
function difficultyFromXp(xp) {
  if (xp >= 15) return 3;
  if (xp >= 12) return 2;
  return 1;
}

// ---------------------------------------------------------------------------
// Step 1 - convert legacy questions
// ---------------------------------------------------------------------------
const convertedLessons = legacy.lessons.map((lesson) => {
  const moduleId = lesson.moduleId;
  const topicId = LESSON_TOPICS[lesson.id];
  const objective = LESSON_OBJECTIVES[lesson.id];
  const questions = lesson.questions.map((q) => {
    const answers = q.choices.map((text, i) => ({ id: `${q.id}-a${i}`, text }));
    const correct = answers[q.correctIndex];
    if (!correct) throw new Error(`Bad correctIndex in ${q.id}`);
    return {
      id: q.id,
      courseId: COURSE_ID,
      moduleId,
      lessonId: lesson.id,
      topicId,
      learningObjective: objective,
      type: q.type,
      difficulty: difficultyFromXp(q.xp),
      prompt: q.prompt,
      ...(q.code ? { code: q.code } : {}),
      answers,
      correctAnswerId: correct.id,
      explanation: q.explanation,
      xp: q.xp,
    };
  });
  return { ...lesson, questions };
});

// ---------------------------------------------------------------------------
// Step 2 - hand-authored interactive exercises (one bundle per lesson)
// ---------------------------------------------------------------------------
const xp = {
  understand: 10,
  trace: 12,
  arrange: 12,
  complete: 12,
  debug: 15,
  write: 15,
  mini: 20,
  extraMc: 10,
};

function base(idSuffix, lessonId, moduleId, topicId, type, difficulty, xpValue, prompt, explanation, answers, correctAnswerId) {
  const out = {
    id: `${lessonId}-${idSuffix}`,
    courseId: COURSE_ID,
    moduleId,
    lessonId,
    topicId,
    learningObjective: LESSON_OBJECTIVES[lessonId],
    type,
    difficulty,
    prompt,
    explanation,
    xp: xpValue,
  };
  if (answers && correctAnswerId) {
    out.answers = answers;
    out.correctAnswerId = correctAnswerId;
  }
  return out;
}

/** Per-lesson interactive exercise bundles. */
const NEW_EXERCISES = {
  'l01-what-is-python': [
    {
      ...base('xu1', 'l01-what-is-python', 'm1', 't-syntax', 'understand_code', 1, xp.understand,
        'Tap each highlighted piece of the code to learn what it does.',
        'A program stores values in variables and uses print() to show them. name and age are variables, = stores a value, "Carl" and 20 are values, and print() displays things on screen.'),
      code: 'name = "Carl"\nage = 20\nprint(name)',
      tokens: [
        { text: 'name', kind: 'variable', note: 'A variable: a named box that stores the text "Carl".' },
        { text: '=', kind: 'operator', note: 'The assignment operator: it stores the value on the right into the variable on the left.' },
        { text: '"Carl"', kind: 'value', note: 'A string value - text wrapped in quotes.' },
        { text: 'age', kind: 'variable', note: 'Another variable. This one stores a number.' },
        { text: '20', kind: 'value', note: 'An integer value - a whole number, written without quotes.' },
        { text: 'print()', kind: 'function', note: 'A function that displays values on the screen. Whatever you put between the brackets gets shown.' },
        { text: 'line numbers', kind: 'syntax', note: 'Python runs the lines from top to bottom: name first, then age, then the print.' },
      ],
    },
    {
      ...base('xt1', 'l01-what-is-python', 'm1', 't-syntax', 'trace_code', 1, xp.trace,
        'Step through this program one line at a time and watch the output grow.',
        'The computer runs the lines strictly from top to bottom, so the output is A, then B, then C - each print adds its text right after the previous one.'),
      code: 'print("A")\nprint("B")\nprint("C")',
      steps: [
        { line: 1, variables: {}, output: 'A', explanation: 'Line 1 runs first and prints A.' },
        { line: 2, variables: {}, output: 'A\nB', explanation: 'Line 2 runs next and prints B under the A.' },
        { line: 3, variables: {}, output: 'A\nB\nC', explanation: 'Line 3 runs last and prints C. The program is finished.' },
      ],
    },
    {
      ...base('xa1', 'l01-what-is-python', 'm1', 't-syntax', 'arrange_code', 1, xp.arrange,
        'Put the lines in the right order so the program prints Luna and then Welcome!',
        'A variable must be created before it is used. print("Welcome!") comes first, then name is stored, then print(name) can show it.'),
      blocks: ['print("Welcome!")', 'name = "Luna"', 'print(name)'],
    },
    {
      ...base('xc1', 'l01-what-is-python', 'm1', 't-syntax', 'complete_code', 1, xp.complete,
        'Complete the second line so it prints Ready!',
        'The missing piece is the same print() function used on line 1. Both lines display text, so both calls use print(...).'),
      code: 'print("Kodumi")\n____("Ready!")',
      acceptedAnswers: ['print'],
      hintBank: ['print', 'input', 'if'],
    },
    {
      ...base('xm1', 'l01-what-is-python', 'm1', 't-syntax', 'mini_challenge', 1, xp.mini,
        'Mini challenge: create a variable hero with the text Kodumi, then print it.',
        'A variable is created with = and text needs quotes. print(hero) without quotes shows the stored text.'),
      checks: [
        { id: 'c1', label: 'hero stores the text "Kodumi"', pattern: 'hero\\s*=\\s*["\']Kodumi["\']', regex: true },
        { id: 'c2', label: 'print() is used to show it', pattern: 'print\\s*\\(', regex: true },
      ],
      sampleSolution: 'hero = "Kodumi"\nprint(hero)',
    },
    {
      ...base('xq1', 'l01-what-is-python', 'm1', 't-syntax', 'multiple_choice', 1, xp.extraMc,
        'In what order does Python run the lines of a simple program?',
        'A simple Python program runs one line at a time, strictly from the top of the file to the bottom. That is why a variable must exist before a later line uses it.',
        [
          { id: 'xq1-a0', text: 'From top to bottom' },
          { id: 'xq1-a1', text: 'From bottom to top' },
          { id: 'xq1-a2', text: 'In a random order' },
          { id: 'xq1-a3', text: 'All lines at the same time' },
        ],
        'xq1-a0'),
    },
  ],

  'l02-using-print': [
    {
      ...base('xu1', 'l02-using-print', 'm1', 't-print', 'understand_code', 1, xp.understand,
        'Tap each piece of the code to see how print() works.',
        'print() can show text and numbers. Text needs quotes. A comma inside print() joins several values with a space.'),
      code: 'print("Hello!")\nprint("I am", 7)',
      tokens: [
        { text: 'print()', kind: 'function', note: 'The display function. It shows whatever is between the brackets.' },
        { text: '"Hello!"', kind: 'value', note: 'A string - text in quotes. print() shows it exactly as written.' },
        { text: ',', kind: 'operator', note: 'A comma separates several values. print() joins them with a single space.' },
        { text: '"I am"', kind: 'value', note: 'A string. Quotes are required for text.' },
        { text: '7', kind: 'value', note: 'A number without quotes. print() calculates nothing here - it just shows 7.' },
        { text: 'two lines', kind: 'syntax', note: 'Each print() call writes on a new line by default.' },
      ],
    },
    {
      ...base('xt1', 'l02-using-print', 'm1', 't-print', 'trace_code', 1, xp.trace,
        'Step through the program and watch the console fill up.',
        'Every print() call writes one full line. Three calls produce three lines of output.'),
      code: 'print("Sun")\nprint("Moon")\nprint("Sun Moon")',
      steps: [
        { line: 1, variables: {}, output: 'Sun', explanation: 'Line 1 prints Sun.' },
        { line: 2, variables: {}, output: 'Sun\nMoon', explanation: 'Line 2 prints Moon on a new line.' },
        { line: 3, variables: {}, output: 'Sun\nMoon\nSun Moon', explanation: 'Line 3 prints its text the same way. The program is done.' },
      ],
    },
    {
      ...base('xa1', 'l02-using-print', 'm1', 't-print', 'arrange_code', 2, xp.arrange,
        'Order the lines so the output is exactly:\nHi\nBye Kodumi',
        'Each print shows the value stored at that moment. The first assignment and print produce Hi, then msg changes and the second print shows the new value.'),
      blocks: ['msg = "Hi"', 'print(msg)', 'msg = "Bye"', 'print(msg, "Kodumi")'],
    },
    {
      ...base('xc1', 'l02-using-print', 'm1', 't-print', 'complete_code', 2, xp.complete,
        'Fill in the blank so the program shows the text Kodumi rocks. Remember the quotes!',
        'To print text you must wrap it in quotes, so the blank needs "Kodumi rocks" (or the single-quote version). Without quotes Python would look for a variable with that name and crash.'),
      code: 'print(____)',
      acceptedAnswers: ['"Kodumi rocks"', "'Kodumi rocks'"],
      hintBank: ['Kodumi rocks', '"Kodumi rocks"', 'print'],
    },
    {
      ...base('xd1', 'l02-using-print', 'm1', 't-print', 'debug_code', 2, xp.debug,
        'This program crashes with a SyntaxError. Tap the broken line, then pick the fix.',
        'Line 1 opens a quote but never closes it, so Python cannot read the line. Adding the closing quote fixes it.'),
      code: 'print("Hello)\nprint("World")',
      buggyLine: 1,
      fixes: [
        { id: 'xd1-f0', text: 'print("Hello")' },
        { id: 'xd1-f1', text: 'print(Hello)' },
        { id: 'xd1-f2', text: 'print["Hello"]' },
      ],
      correctFixId: 'xd1-f0',
    },
    {
      ...base('xq1', 'l02-using-print', 'm1', 't-print', 'multiple_choice', 2, xp.extraMc,
        'What does print("2 + 3") display?',
        'The quotes make "2 + 3" a piece of text, so print() shows the characters 2 + 3 instead of calculating the sum. Only print(2 + 3) would show 5.',
        [
          { id: 'xq1-a0', text: '5' },
          { id: 'xq1-a1', text: '2 + 3' },
          { id: 'xq1-a2', text: '"2 + 3"' },
          { id: 'xq1-a3', text: 'It crashes' },
        ],
        'xq1-a1'),
    },
  ],

  'l03-comments': [
    {
      ...base('xu1', 'l03-comments', 'm1', 't-comments', 'understand_code', 1, xp.understand,
        'Tap the pieces of this program to see which parts Python actually runs.',
        'Comments start with # and are ignored by Python. They are notes for humans. Everything else - like the print() call - runs normally.'),
      code: '# Greet the player\nprint("Hi")  # this runs too',
      tokens: [
        { text: '# Greet the player', kind: 'syntax', note: 'A whole-line comment. Python skips it completely.' },
        { text: 'print()', kind: 'function', note: 'Not a comment - this really runs and shows Hi.' },
        { text: '"Hi"', kind: 'value', note: 'The string that gets printed.' },
        { text: '# this runs too', kind: 'syntax', note: 'A comment at the end of a code line. Python still runs the print(), then ignores the rest of the line.' },
      ],
    },
    {
      ...base('xt1', 'l03-comments', 'm1', 't-comments', 'trace_code', 1, xp.trace,
        'Step through the program. Watch which lines run and which are skipped.',
        'Line 2 starts with #, so Python treats it as a comment and skips it - even though it looks like a print. Only lines 1 and 3 produce output.'),
      code: 'print("Go")\n# print("Stop")\nprint("Run")',
      steps: [
        { line: 1, variables: {}, output: 'Go', explanation: 'Line 1 runs and prints Go.' },
        { line: 2, variables: {}, output: 'Go', explanation: 'Line 2 starts with # - it is a comment, so Python skips it and nothing is printed.' },
        { line: 3, variables: {}, output: 'Go\nRun', explanation: 'Line 3 runs and prints Run. The commented-out print never happens.' },
      ],
    },
    {
      ...base('xa1', 'l03-comments', 'm1', 't-comments', 'arrange_code', 1, xp.arrange,
        'Order the lines so the comment explains the code and the program prints 10.',
        'A comment usually sits right above the code it describes. The variable must be created before print(score) uses it.'),
      blocks: ['# Show the score', 'score = 10', 'print(score)'],
    },
    {
      ...base('xc1', 'l03-comments', 'm1', 't-comments', 'complete_code', 1, xp.complete,
        'Add the missing symbol so line 1 becomes a comment.',
        'In Python a comment starts with the hash symbol #. The other symbols belong to other languages and would crash Python.'),
      code: '____ This line explains the code below\nprint("Done")',
      acceptedAnswers: ['#'],
      hintBank: ['#', '//', '<!--'],
    },
    {
      ...base('xq1', 'l03-comments', 'm1', 't-comments', 'multiple_choice', 1, xp.extraMc,
        'What does Python do with a line that starts with #?',
        'Comments exist only for human readers. Python skips them completely - they never run and never appear in the output.',
        [
          { id: 'xq1-a0', text: 'Runs it twice' },
          { id: 'xq1-a1', text: 'Ignores it completely' },
          { id: 'xq1-a2', text: 'Shows it on the screen' },
          { id: 'xq1-a3', text: 'Stops the program' },
        ],
        'xq1-a1'),
    },
  ],

  'l04-variables': [
    {
      ...base('xu1', 'l04-variables', 'm1', 't-variables', 'understand_code', 1, xp.understand,
        'Tap each piece to see how the variable is created and used.',
        'score = 7 creates a variable called score and stores 7 inside it. Later lines can use the name score instead of typing 7 again.'),
      code: 'score = 7\nprint(score)',
      tokens: [
        { text: 'score', kind: 'variable', note: 'The variable name. You choose it - short and clear is best.' },
        { text: '=', kind: 'operator', note: 'Assignment: stores the right-hand value into the left-hand variable.' },
        { text: '7', kind: 'value', note: 'The value being stored - an integer.' },
        { text: 'print(score)', kind: 'function', note: 'Uses the variable. Python looks inside the box and prints 7, not the word score.' },
        { text: 'no quotes', kind: 'syntax', note: 'score without quotes means the variable. "score" in quotes would print the word itself.' },
      ],
    },
    {
      ...base('xt1', 'l04-variables', 'm1', 't-variables', 'trace_code', 2, xp.trace,
        'Step through the program and watch the variable change.',
        'Storing a new value in the same variable replaces the old one. coins starts at 3, becomes 7, and that is what gets printed.'),
      code: 'coins = 3\ncoins = coins + 4\nprint(coins)',
      steps: [
        { line: 1, variables: { coins: '3' }, explanation: 'Line 1 creates coins and stores 3.' },
        { line: 2, variables: { coins: '7' }, explanation: 'Line 2 reads coins (3), adds 4, and stores 7 back into coins. The old value is replaced.' },
        { line: 3, variables: { coins: '7' }, output: '7', explanation: 'Line 3 prints the current value of coins, which is now 7.' },
      ],
    },
    {
      ...base('xa1', 'l04-variables', 'm1', 't-variables', 'arrange_code', 2, xp.arrange,
        'Order the lines so the program prints 2.',
        'lives starts at 3, then a line takes one life away, and only then can print(lives) show the result 2. Each line depends on the one before it.'),
      blocks: ['lives = 3', 'lives = lives - 1', 'print(lives)'],
    },
    {
      ...base('xc1', 'l04-variables', 'm1', 't-variables', 'complete_code', 1, xp.complete,
        'Fill in the blank so the program prints the value 20 - not the word age.',
        'Inside print() the name age (without quotes) means "the value stored in age", which is 20. "age" with quotes would print the letters a-g-e instead.'),
      code: 'age = 20\nprint(____)',
      acceptedAnswers: ['age'],
      hintBank: ['age', '"age"', '20'],
    },
    {
      ...base('xq1', 'l04-variables', 'm1', 't-variables', 'multiple_choice', 1, xp.extraMc,
        'Which line stores the number 5 in a variable called stars?',
        'Variables are created with a single equals sign: the name on the left, the value on the right. stars == 5 is a comparison, not storage.',
        [
          { id: 'xq1-a0', text: 'stars == 5' },
          { id: 'xq1-a1', text: 'stars = 5' },
          { id: 'xq1-a2', text: '5 = stars' },
          { id: 'xq1-a3', text: 'stars -> 5' },
        ],
        'xq1-a1'),
    },
  ],

  'l05-data-types': [
    {
      ...base('xu1', 'l05-data-types', 'm1', 't-types', 'understand_code', 1, xp.understand,
        'Tap each line to see which data type it stores.',
        'The same = sign can store different types: text in quotes is a str, whole numbers are int, and True / False are bool values.'),
      code: 'name = "Ivy"\nage = 9\nwizard = True',
      tokens: [
        { text: '"Ivy"', kind: 'value', note: 'A str (string): text in quotes.' },
        { text: 'age = 9', kind: 'value', note: 'An int (integer): a whole number without quotes or decimals.' },
        { text: 'True', kind: 'value', note: 'A bool: one of the two special values True or False, written with a capital first letter.' },
        { text: 'name, age, wizard', kind: 'variable', note: 'Three variables, each holding a value of a different type.' },
        { text: '"9" vs 9', kind: 'syntax', note: '"9" in quotes is text; 9 without quotes is a number. They look alike but behave differently.' },
      ],
    },
    {
      ...base('xt1', 'l05-data-types', 'm1', 't-types', 'trace_code', 2, xp.trace,
        'Step through the program. One plus is math, the other joins text.',
        '5 + 5 uses two ints, so the result is the number 10. "5" + "5" uses two strings, so they are glued together into "55". The type decides the behaviour.'),
      code: 'x = 5 + 5\ny = "5" + "5"\nprint(x)\nprint(y)',
      steps: [
        { line: 1, variables: { x: '10' }, explanation: 'Both values are ints, so + adds them: x becomes 10.' },
        { line: 2, variables: { x: '10', y: '"55"' }, explanation: 'Both values are strings, so + glues them together: y becomes "55".' },
        { line: 3, variables: { x: '10', y: '"55"' }, output: '10', explanation: 'print(x) shows the number 10.' },
        { line: 4, variables: { x: '10', y: '"55"' }, output: '10\n55', explanation: 'print(y) shows 55 - the glued text, which looks like a number but is a string.' },
      ],
    },
    {
      ...base('xa1', 'l05-data-types', 'm1', 't-types', 'arrange_code', 2, xp.arrange,
        'Order the lines so the program prints 5.',
        'Each line uses the variables created before it: price and tax first, then total combines them, and finally print(total) shows 5.'),
      blocks: ['price = 4', 'tax = 1', 'total = price + tax', 'print(total)'],
    },
    {
      ...base('xc1', 'l05-data-types', 'm1', 't-types', 'complete_code', 2, xp.complete,
        'Fill in the blank so the program prints <class \'int\'>.',
        'type(age) asks for the type of the value inside age. age stores a whole number, so the answer is age - no quotes, because "age" would be a string.'),
      code: 'age = 12\nprint(type(____))',
      acceptedAnswers: ['age'],
      hintBank: ['age', '"age"', 'type'],
    },
    {
      ...base('xm1', 'l05-data-types', 'm1', 't-types', 'mini_challenge', 2, xp.mini,
        'Mini challenge: create a variable pet with the text "dragon", a variable age with the number 100, and print both on one line.',
        'Strings need quotes; numbers do not. print(pet, age) joins the two values with a space and prints: dragon 100.'),
      checks: [
        { id: 'c1', label: 'pet stores the text "dragon"', pattern: 'pet\\s*=\\s*["\']dragon["\']', regex: true },
        { id: 'c2', label: 'age stores the number 100', pattern: 'age\\s*=\\s*100\\b', regex: true },
        { id: 'c3', label: 'print() is used to show the values', pattern: 'print\\s*\\(', regex: true },
      ],
      sampleSolution: 'pet = "dragon"\nage = 100\nprint(pet, age)',
    },
    {
      ...base('xq1', 'l05-data-types', 'm1', 't-types', 'multiple_choice', 1, xp.extraMc,
        'Which of these values is a string (text)?',
        'Strings are always wrapped in quotes. "42" is text that looks like a number, while 42 without quotes is an int.',
        [
          { id: 'xq1-a0', text: '42' },
          { id: 'xq1-a1', text: '"42"' },
          { id: 'xq1-a2', text: 'True' },
          { id: 'xq1-a3', text: '4.2' },
        ],
        'xq1-a1'),
    },
  ],

  'l06-arithmetic': [
    {
      ...base('xu1', 'l06-arithmetic', 'm2', 't-operators', 'understand_code', 1, xp.understand,
        'Tap each piece to see the math operators at work.',
        'Python calculates the right-hand side first, then stores the result. * multiplies and - subtracts.'),
      code: 'apples = 3 * 4\nprint(apples - 2)',
      tokens: [
        { text: '3 * 4', kind: 'operator', note: '* multiplies. Python computes 3 times 4 = 12 before storing anything.' },
        { text: 'apples', kind: 'variable', note: 'Stores the result of the math, which is 12.' },
        { text: 'apples - 2', kind: 'operator', note: 'Reads apples (12) and subtracts 2, so print() shows 10.' },
        { text: 'order', kind: 'syntax', note: 'The calculation happens first; print() only sees the finished result.' },
      ],
    },
    {
      ...base('xt1', 'l06-arithmetic', 'm2', 't-operators', 'trace_code', 2, xp.trace,
        'Step through the program and watch x change after every line.',
        'Each line uses the current value of x and stores the new result back. 10 -> 7 -> 14, so the final print shows 14.'),
      code: 'x = 10\nx = x - 3\nx = x * 2\nprint(x)',
      steps: [
        { line: 1, variables: { x: '10' }, explanation: 'x starts at 10.' },
        { line: 2, variables: { x: '7' }, explanation: '10 - 3 = 7, and the 7 is stored back into x.' },
        { line: 3, variables: { x: '14' }, explanation: 'The current x (7) is multiplied by 2 and stored back: 14.' },
        { line: 4, variables: { x: '14' }, output: '14', explanation: 'print(x) shows the final value 14.' },
      ],
    },
    {
      ...base('xa1', 'l06-arithmetic', 'm2', 't-operators', 'arrange_code', 2, xp.arrange,
        'Order the lines so the program prints 10.',
        'total is calculated first, then share takes half of it with integer division //, and print(share) shows 10. Every line needs the ones above it.'),
      blocks: ['total = 5 * 4', 'share = total // 2', 'print(share)'],
    },
    {
      ...base('xc1', 'l06-arithmetic', 'm2', 't-operators', 'complete_code', 2, xp.complete,
        'Fill in the operator so the program prints 1 - the remainder of 7 divided by 2.',
        'The % operator gives the remainder after division. 7 % 2 is 1, because 7 = 3 * 2 with 1 left over. / would give 3.5 and // would give 3.'),
      code: 'print(7 ____ 2)',
      acceptedAnswers: ['%'],
      hintBank: ['%', '/', '//'],
    },
    {
      ...base('xd1', 'l06-arithmetic', 'm2', 't-operators', 'debug_code', 2, xp.debug,
        'This program crashes with a SyntaxError. Tap the broken line, then pick the fix.',
        'Every opening bracket needs a closing bracket. Line 1 opens ( but never closes it, so Python cannot read the line.'),
      code: 'double = 2 * (3 + 4\nprint(double)',
      buggyLine: 1,
      fixes: [
        { id: 'xd1-f0', text: 'double = 2 * (3 + 4)' },
        { id: 'xd1-f1', text: 'double = 2 * 3 + 4' },
        { id: 'xd1-f2', text: 'double = (2 * 3 + 4' },
      ],
      correctFixId: 'xd1-f0',
    },
    {
      ...base('xq1', 'l06-arithmetic', 'm2', 't-operators', 'multiple_choice', 2, xp.extraMc,
        'What is 2 ** 3 in Python?',
        'The ** operator raises a number to a power: 2 ** 3 means 2 * 2 * 2 = 8. It is not 2 * 3.',
        [
          { id: 'xq1-a0', text: '6' },
          { id: 'xq1-a1', text: '8' },
          { id: 'xq1-a2', text: '9' },
          { id: 'xq1-a3', text: '23' },
        ],
        'xq1-a1'),
    },
  ],

  'l07-comparisons': [
    {
      ...base('xu1', 'l07-comparisons', 'm2', 't-comparisons', 'understand_code', 1, xp.understand,
        'Tap each piece to see how a comparison works.',
        'A comparison always produces a bool: True or False. age >= 10 asks "is age 10 or more?" - and 12 is, so the answer is True.'),
      code: 'age = 12\nprint(age >= 10)',
      tokens: [
        { text: '>=', kind: 'operator', note: 'Greater than or equal. True when the left value is at least the right one.' },
        { text: 'age >= 10', kind: 'operator', note: 'A comparison expression. It does not change age - it just asks a question.' },
        { text: 'True', kind: 'value', note: 'The bool answer the comparison produces. Here 12 >= 10 is True.' },
        { text: 'print(...)', kind: 'function', note: 'Shows the bool itself: the output is the word True.' },
      ],
    },
    {
      ...base('xt1', 'l07-comparisons', 'm2', 't-comparisons', 'trace_code', 2, xp.trace,
        'Step through the program and watch each comparison answer.',
        'score is 7, so score > 10 is False and score == 7 is True. The == operator checks equality while = changes a variable.'),
      code: 'score = 7\nprint(score > 10)\nprint(score == 7)',
      steps: [
        { line: 1, variables: { score: '7' }, explanation: 'score starts at 7.' },
        { line: 2, variables: { score: '7' }, output: 'False', explanation: '7 > 10 is false, so the comparison gives False and print() shows it.' },
        { line: 3, variables: { score: '7' }, output: 'False\nTrue', explanation: 'score == 7 checks equality: 7 equals 7, so this prints True.' },
      ],
    },
    {
      ...base('xa1', 'l07-comparisons', 'm2', 't-comparisons', 'arrange_code', 2, xp.arrange,
        'Order the lines so the program prints True.',
        'guess starts at 3, is increased by 2 to become 5, and then guess == 5 compares the new value and prints True.'),
      blocks: ['guess = 3', 'guess = guess + 2', 'print(guess == 5)'],
    },
    {
      ...base('xc1', 'l07-comparisons', 'm2', 't-comparisons', 'complete_code', 2, xp.complete,
        'age is 15. Fill in ONE comparison operator so the program prints False.',
        '15 is smaller than 16, so any operator that asks "is age below 16?" or "is age different from 16?" gives False: <, <= or != all work here.'),
      code: 'age = 15\nprint(age ____ 16)',
      acceptedAnswers: ['<', '<=', '!='],
      hintBank: ['>', '<', '==', '!=', '>='],
    },
    {
      ...base('xd1', 'l07-comparisons', 'm2', 't-comparisons', 'debug_code', 2, xp.debug,
        'This program crashes with a SyntaxError. Tap the broken line, then pick the fix.',
        'There is no > = operator in Python. The "greater or equal" operator is written as the two characters >= with no space between them.'),
      code: 'print(5 > = 3)',
      buggyLine: 1,
      fixes: [
        { id: 'xd1-f0', text: 'print(5 >= 3)' },
        { id: 'xd1-f1', text: 'print(5 = > 3)' },
        { id: 'xd1-f2', text: 'print(5 > > 3)' },
      ],
      correctFixId: 'xd1-f0',
    },
    {
      ...base('xq1', 'l07-comparisons', 'm2', 't-comparisons', 'multiple_choice', 1, xp.extraMc,
        'Which operator checks whether two values are equal?',
        'A single = stores a value. The double equals == asks a question: "are these two values equal?". != asks the opposite.',
        [
          { id: 'xq1-a0', text: '=' },
          { id: 'xq1-a1', text: '==' },
          { id: 'xq1-a2', text: '=>' },
          { id: 'xq1-a3', text: '!=' },
        ],
        'xq1-a1'),
    },
  ],

  'l08-if-else': [
    {
      ...base('xu1', 'l08-if-else', 'm2', 't-conditions', 'understand_code', 1, xp.understand,
        'Tap each piece to see how the branch is built.',
        'if asks a question; the indented block under it runs only when the answer is True. else provides the fallback that runs when the answer is False. The colon ends the if line.'),
      code: 'temp = 30\nif temp > 25:\n    print("Hot")\nelse:\n    print("Nice")',
      tokens: [
        { text: 'if', kind: 'keyword', note: 'Starts the question. Python only runs the indented block below when the condition is True.' },
        { text: 'temp > 25', kind: 'operator', note: 'The condition - a comparison that gives True or False.' },
        { text: ':', kind: 'syntax', note: 'A colon must end every if and else line. Missing it is a classic SyntaxError.' },
        { text: 'indented print', kind: 'syntax', note: 'The 4 spaces matter! Indentation shows Python which lines belong to the branch.' },
        { text: 'else:', kind: 'keyword', note: 'The alternative branch: runs only when the if condition was False.' },
      ],
    },
    {
      ...base('xt1', 'l08-if-else', 'm2', 't-conditions', 'trace_code', 2, xp.trace,
        'Step through the program. Which branch runs?',
        'score is 4, so score >= 5 is False. Python skips the if block and jumps to the else branch, printing Try again.'),
      code: 'score = 4\nif score >= 5:\n    print("Passed")\nelse:\n    print("Try again")',
      steps: [
        { line: 1, variables: { score: '4' }, explanation: 'score starts at 4.' },
        { line: 2, variables: { score: '4' }, explanation: 'The condition checks 4 >= 5. That is False, so Python skips the indented if block.' },
        { line: 5, variables: { score: '4' }, output: 'Try again', explanation: 'Because the condition was False, the else block runs and prints Try again.' },
      ],
    },
    {
      ...base('xa1', 'l08-if-else', 'm2', 't-conditions', 'arrange_code', 2, xp.arrange,
        'Order the lines so a complete if / else statement is formed.',
        'A full branch needs: the variable first, then the if line ending with a colon, the indented block, then else:, then its indented block.'),
      blocks: ['temp = 30', 'if temp > 25:', '    print("Hot")', 'else:', '    print("Nice")'],
    },
    {
      ...base('xc1', 'l08-if-else', 'm2', 't-conditions', 'complete_code', 1, xp.complete,
        'Fill in the missing keyword so line 2 becomes a working if statement.',
        'The if keyword starts every conditional. if coins >= 5: asks whether coins is at least 5.'),
      code: 'coins = 10\n____ coins >= 5:\n    print("Rich")',
      acceptedAnswers: ['if'],
      hintBank: ['if', 'else', 'while'],
    },
    {
      ...base('xd1', 'l08-if-else', 'm2', 't-conditions', 'debug_code', 2, xp.debug,
        'This program crashes with a SyntaxError. Tap the broken line, then pick the fix.',
        'The if line must end with a colon. Without it Python cannot tell where the condition stops and the block begins.'),
      code: 'x = 5\nif x > 3\n    print("Big")',
      buggyLine: 2,
      fixes: [
        { id: 'xd1-f0', text: 'if x > 3:' },
        { id: 'xd1-f1', text: 'if x > 3,' },
        { id: 'xd1-f2', text: 'if (x > 3)' },
      ],
      correctFixId: 'xd1-f0',
    },
    {
      ...base('xq1', 'l08-if-else', 'm2', 't-conditions', 'multiple_choice', 2, xp.extraMc,
        'temp is 10. What does this program print?\n\nif temp > 25:\n    print("Hot")\nelse:\n    print("Cold")',
        '10 > 25 is False, so the if block is skipped and the else block runs, printing Cold.',
        [
          { id: 'xq1-a0', text: 'Hot' },
          { id: 'xq1-a1', text: 'Cold' },
          { id: 'xq1-a2', text: 'Nothing' },
          { id: 'xq1-a3', text: 'An error' },
        ],
        'xq1-a1'),
    },
  ],

  'l09-booleans': [
    {
      ...base('xu1', 'l09-booleans', 'm2', 't-booleans', 'understand_code', 1, xp.understand,
        'Tap each piece to see how booleans combine.',
        'and needs both sides True, or needs at least one True, and not flips a value. Here have_key is True and not False is True, so the whole expression is True.'),
      code: 'have_key = True\nhave_map = False\nprint(have_key and not have_map)',
      tokens: [
        { text: 'True', kind: 'value', note: 'A bool value. Booleans are written with a capital first letter.' },
        { text: 'False', kind: 'value', note: 'The other bool value. have_map stores False.' },
        { text: 'and', kind: 'keyword', note: 'Gives True only when BOTH sides are True.' },
        { text: 'not', kind: 'keyword', note: 'Flips the value: not False becomes True.' },
        { text: 'have_key and not have_map', kind: 'operator', note: 'True and (not False) = True and True = True.' },
      ],
    },
    {
      ...base('xt1', 'l09-booleans', 'm2', 't-booleans', 'trace_code', 2, xp.trace,
        'Step through the program and compare or with and.',
        'sunny or weekend is True because sunny is True (or needs only one True). sunny and weekend is False because and needs both to be True and weekend is False.'),
      code: 'sunny = True\nweekend = False\nprint(sunny or weekend)\nprint(sunny and weekend)',
      steps: [
        { line: 1, variables: { sunny: 'True', weekend: 'False' }, explanation: 'sunny stores True.' },
        { line: 2, variables: { sunny: 'True', weekend: 'False' }, explanation: 'weekend stores False.' },
        { line: 3, variables: { sunny: 'True', weekend: 'False' }, output: 'True', explanation: 'or is True when at least one side is True. sunny is True, so the result is True.' },
        { line: 4, variables: { sunny: 'True', weekend: 'False' }, output: 'True\nFalse', explanation: 'and needs both sides True. weekend is False, so the result is False.' },
      ],
    },
    {
      ...base('xa1', 'l09-booleans', 'm2', 't-booleans', 'arrange_code', 2, xp.arrange,
        'Order the lines so the program prints True.',
        'Both variables must exist before the final print can combine them with and.'),
      blocks: ['age = 20', 'has_ticket = True', 'print(age >= 12 and has_ticket)'],
    },
    {
      ...base('xc1', 'l09-booleans', 'm2', 't-booleans', 'complete_code', 2, xp.complete,
        'raining is False. Fill in the blank so the program prints True.',
        'not flips a value. not False is True, so the blank must hold the variable name raining. "raining" in quotes would be text, not the variable.'),
      code: 'raining = False\nprint(not ____)',
      acceptedAnswers: ['raining'],
      hintBank: ['raining', '"raining"', 'False'],
    },
    {
      ...base('xd1', 'l09-booleans', 'm2', 't-booleans', 'debug_code', 2, xp.debug,
        'This program crashes with a SyntaxError. Tap the broken line, then pick the fix.',
        'The or operator needs a value on its right side. Ending the line with a bare or leaves the expression unfinished.'),
      code: 'print(True and False or)',
      buggyLine: 1,
      fixes: [
        { id: 'xd1-f0', text: 'print(True and False or True)' },
        { id: 'xd1-f1', text: 'print(True and False or)' },
        { id: 'xd1-f2', text: 'print(True and False, or)' },
      ],
      correctFixId: 'xd1-f0',
    },
    {
      ...base('xq1', 'l09-booleans', 'm2', 't-booleans', 'multiple_choice', 1, xp.extraMc,
        'What is not False?',
        'not flips a boolean. Flipping False once gives True.',
        [
          { id: 'xq1-a0', text: 'True' },
          { id: 'xq1-a1', text: 'False' },
          { id: 'xq1-a2', text: '0' },
          { id: 'xq1-a3', text: 'It crashes' },
        ],
        'xq1-a0'),
    },
  ],

  'l10-while-loops': [
    {
      ...base('xu1', 'l10-while-loops', 'm2', 't-loops', 'understand_code', 1, xp.understand,
        'Tap each piece to see how the while loop is built.',
        'The while line asks a question before every round. As long as the condition is True the indented block repeats - and count = count + 1 is what moves the loop towards its end.'),
      code: 'count = 1\nwhile count <= 3:\n    print(count)\n    count = count + 1',
      tokens: [
        { text: 'while', kind: 'keyword', note: 'Starts the loop. Before every round Python checks the condition.' },
        { text: 'count <= 3', kind: 'operator', note: 'The loop condition. The block repeats while it stays True.' },
        { text: 'print(count)', kind: 'function', note: 'The loop body: runs once per round and shows the current count.' },
        { text: 'count = count + 1', kind: 'operator', note: 'The update line. Without it the condition would stay True forever - an infinite loop!' },
        { text: 'indent', kind: 'syntax', note: 'Both indented lines belong to the loop body and run on every round.' },
      ],
    },
    {
      ...base('xt1', 'l10-while-loops', 'm2', 't-loops', 'trace_code', 2, xp.trace,
        'Step through every round of the while loop.',
        'The loop runs while count is at most 3: it prints 1, 2, 3, and after count becomes 4 the condition is False and the loop ends.'),
      code: 'count = 1\nwhile count <= 3:\n    print(count)\n    count = count + 1',
      steps: [
        { line: 1, variables: { count: '1' }, explanation: 'count starts at 1.' },
        { line: 2, variables: { count: '1' }, explanation: 'Check: 1 <= 3 is True, so the loop body runs.' },
        { line: 3, variables: { count: '1' }, output: '1', explanation: 'Round 1: print(count) shows 1.' },
        { line: 4, variables: { count: '2' }, explanation: 'count becomes 2, then Python jumps back to the while line.' },
        { line: 3, variables: { count: '2' }, output: '1\n2', explanation: 'Round 2: 2 <= 3 is still True, so 2 is printed.' },
        { line: 4, variables: { count: '3' }, explanation: 'count becomes 3 and the loop checks again.' },
        { line: 3, variables: { count: '3' }, output: '1\n2\n3', explanation: 'Round 3: 3 <= 3 is True, so 3 is printed.' },
        { line: 4, variables: { count: '4' }, explanation: 'count becomes 4. One more check... 4 <= 3 is False now.' },
        { line: 2, variables: { count: '4' }, output: '1\n2\n3', explanation: 'The condition fails, so the loop ends. The program continues after the loop - and there is nothing left to run.' },
      ],
    },
    {
      ...base('xa1', 'l10-while-loops', 'm2', 't-loops', 'arrange_code', 2, xp.arrange,
        'Order the lines so the loop prints 1 and 2 and then stops.',
        'Create the counter, write the while condition ending with a colon, then indent the body: print first, update last.'),
      blocks: ['n = 1', 'while n <= 2:', '    print(n)', '    n = n + 1'],
    },
    {
      ...base('xc1', 'l10-while-loops', 'm2', 't-loops', 'complete_code', 2, xp.complete,
        'Fill in the missing operator so the loop runs exactly twice and then stops.',
        'fuel starts at 2. The body must reduce fuel by 1 each round: fuel = fuel - 1. After two rounds fuel is 0, the condition fuel > 0 fails, and the loop stops.'),
      code: 'fuel = 2\nwhile fuel > 0:\n    print("Vroom")\n    fuel = fuel ____ 1',
      acceptedAnswers: ['-'],
      hintBank: ['+', '-', '*'],
    },
    {
      ...base('xm1', 'l10-while-loops', 'm2', 't-loops', 'mini_challenge', 2, xp.mini,
        'Mini challenge: write a while loop that prints the numbers 1, 2 and 3. Remember to update the counter!',
        'Start a counter at 1, loop while it is at most 3, print it, and add 1 every round so the loop can end.'),
      checks: [
        { id: 'c1', label: 'A while statement with a condition is used', pattern: 'while\\s+.*:', regex: true },
        { id: 'c2', label: 'print() appears inside the loop', pattern: 'print\\s*\\(', regex: true },
        { id: 'c3', label: 'The counter is updated (something + 1)', pattern: '=\\s*\\w+\\s*\\+\\s*1', regex: true },
      ],
      sampleSolution: 'n = 1\nwhile n <= 3:\n    print(n)\n    n = n + 1',
    },
    {
      ...base('xq1', 'l10-while-loops', 'm2', 't-loops', 'multiple_choice', 2, xp.extraMc,
        'What happens if the while condition never becomes False?',
        'A while loop keeps repeating while its condition is True. If nothing inside the loop changes the condition, it runs forever - that is an infinite loop.',
        [
          { id: 'xq1-a0', text: 'The loop runs once and stops' },
          { id: 'xq1-a1', text: 'The loop runs forever' },
          { id: 'xq1-a2', text: 'Python shows a random error' },
          { id: 'xq1-a3', text: 'Python asks you to continue' },
        ],
        'xq1-a1'),
    },
  ],

  'l11-for-loops': [
    {
      ...base('xu1', 'l11-for-loops', 'm3', 't-loops', 'understand_code', 1, xp.understand,
        'Tap each piece to see how the for loop works.',
        'range(3) produces the values 0, 1 and 2. The loop variable i takes each value in turn, and the indented body runs once per value.'),
      code: 'for i in range(3):\n    print(i)',
      tokens: [
        { text: 'for', kind: 'keyword', note: 'Starts a loop that repeats the body once for every value in a sequence.' },
        { text: 'i', kind: 'variable', note: 'The loop variable. It automatically takes each value from the sequence, one round at a time.' },
        { text: 'in', kind: 'keyword', note: 'Connects the loop variable with the sequence it repeats over.' },
        { text: 'range(3)', kind: 'function', note: 'Produces 0, 1, 2 - three values, so the body runs three times. Note: it starts at 0 and stops before 3.' },
        { text: ':', kind: 'syntax', note: 'Ends the for line, just like an if line.' },
        { text: 'indent', kind: 'syntax', note: 'The indented print is the loop body - it runs once per round.' },
      ],
    },
    {
      ...base('xt1', 'l11-for-loops', 'm3', 't-loops', 'trace_code', 2, xp.trace,
        'Step through the loop and watch total grow.',
        'The loop adds each list value to total: 0 -> 1 -> 3 -> 6. After the loop, print(total) shows 6.'),
      code: 'total = 0\nfor n in [1, 2, 3]:\n    total = total + n\nprint(total)',
      steps: [
        { line: 1, variables: { total: '0' }, explanation: 'total starts at 0.' },
        { line: 3, variables: { total: '1', n: '1' }, explanation: 'Round 1: n is 1, so total becomes 0 + 1 = 1.' },
        { line: 3, variables: { total: '3', n: '2' }, explanation: 'Round 2: n is 2, so total becomes 1 + 2 = 3.' },
        { line: 3, variables: { total: '6', n: '3' }, explanation: 'Round 3: n is 3, so total becomes 3 + 3 = 6. The list is used up.' },
        { line: 4, variables: { total: '6' }, output: '6', explanation: 'After the loop, print(total) shows 6.' },
      ],
    },
    {
      ...base('xa1', 'l11-for-loops', 'm3', 't-loops', 'arrange_code', 2, xp.arrange,
        'Order the lines so the program prints cat and then dog.',
        'The list must exist first, then the for line with its colon, then the indented body that prints each pet.'),
      blocks: ['pets = ["cat", "dog"]', 'for pet in pets:', '    print(pet)'],
    },
    {
      ...base('xc1', 'l11-for-loops', 'm3', 't-loops', 'complete_code', 1, xp.complete,
        'Fill in the missing function so the loop prints 0, 1, 2 and 3.',
        'range(4) produces 0, 1, 2 and 3 - four values. The for loop runs its body once per value.'),
      code: 'for i in ____(4):\n    print(i)',
      acceptedAnswers: ['range'],
      hintBank: ['range', 'print', 'len'],
    },
    {
      ...base('xw1', 'l11-for-loops', 'm3', 't-loops', 'write_code', 2, xp.write,
        'Write a for loop that prints every color in the list. Type your code, then check it.',
        'The loop variable takes each item of colors in turn: first red, then blue. print(color) inside the indented body shows both.'),
      starter: 'colors = ["red", "blue"]\n# write your loop below\n',
      checks: [
        { id: 'c1', label: 'A for loop over colors with a colon', pattern: 'for\\s+\\w+\\s+in\\s+colors\\s*:', regex: true },
        { id: 'c2', label: 'print() is called inside the loop', pattern: 'print\\s*\\(\\s*\\w*\\s*\\)', regex: true },
      ],
      sampleSolution: 'colors = ["red", "blue"]\nfor color in colors:\n    print(color)',
    },
    {
      ...base('xq1', 'l11-for-loops', 'm3', 't-loops', 'multiple_choice', 1, xp.extraMc,
        'How many times does the loop body run: for i in range(4):?',
        'range(4) produces four values: 0, 1, 2 and 3. One round per value means four rounds.',
        [
          { id: 'xq1-a0', text: '3 times' },
          { id: 'xq1-a1', text: '4 times' },
          { id: 'xq1-a2', text: '5 times' },
          { id: 'xq1-a3', text: 'Forever' },
        ],
        'xq1-a1'),
    },
  ],

  'l12-lists': [
    {
      ...base('xu1', 'l12-lists', 'm3', 't-lists', 'understand_code', 1, xp.understand,
        'Tap each piece to see how lists and indexes work.',
        'A list keeps several values in order. Indexes count from 0, so snacks[0] is the first item - not the second!'),
      code: 'snacks = ["chips", "cookies"]\nprint(snacks[0])',
      tokens: [
        { text: '["chips", "cookies"]', kind: 'value', note: 'A list: several values in order, separated by commas inside square brackets.' },
        { text: 'snacks', kind: 'variable', note: 'The variable that stores the whole list.' },
        { text: '[0]', kind: 'operator', note: 'The index. 0 means the first item, 1 the second, and so on.' },
        { text: 'snacks[0]', kind: 'operator', note: 'Reads the first item: "chips". That is what gets printed.' },
        { text: 'start at 0', kind: 'syntax', note: 'List counting starts at 0 everywhere in Python - a very common surprise for beginners.' },
      ],
    },
    {
      ...base('xt1', 'l12-lists', 'm3', 't-lists', 'trace_code', 2, xp.trace,
        'Step through the program and watch the list change.',
        'append() adds an item at the end. After appending rope the list has 3 items, bag[1] is still "map", and len(bag) is 3.'),
      code: 'bag = ["hat", "map"]\nbag.append("rope")\nprint(bag[1])\nprint(len(bag))',
      steps: [
        { line: 1, variables: { bag: '["hat", "map"]' }, explanation: 'bag starts with two items.' },
        { line: 2, variables: { bag: '["hat", "map", "rope"]' }, explanation: 'append("rope") adds rope at the end. The list now has 3 items.' },
        { line: 3, variables: { bag: '["hat", "map", "rope"]' }, output: 'map', explanation: 'Index 1 is the second item: "map".' },
        { line: 4, variables: { bag: '["hat", "map", "rope"]' }, output: 'map\n3', explanation: 'len() counts the items - there are 3 now.' },
      ],
    },
    {
      ...base('xa1', 'l12-lists', 'm3', 't-lists', 'arrange_code', 2, xp.arrange,
        'Order the lines so the program prints all three fruits: apple, kiwi and plum.',
        'Create the list, append the new fruit, and only then print the whole list - the order of these actions decides the output.'),
      blocks: ['fruits = ["apple", "kiwi"]', 'fruits.append("plum")', 'print(fruits)'],
    },
    {
      ...base('xc1', 'l12-lists', 'm3', 't-lists', 'complete_code', 2, xp.complete,
        'Fill in the missing index so the program prints 8.',
        'Indexes start at 0: nums[0] is 4, nums[1] is 8 and nums[2] is 2. To show 8 the blank needs 1.'),
      code: 'nums = [4, 8, 2]\nprint(nums[____])',
      acceptedAnswers: ['1'],
      hintBank: ['0', '1', '2'],
    },
    {
      ...base('xw1', 'l12-lists', 'm3', 't-lists', 'write_code', 2, xp.write,
        'Make a list called team with three names and print the first one. Type your code, then check it.',
        'Build the list with three strings in brackets, then read the first item with team[0] - index 0 means first.'),
      starter: '# build your list, then print its first item\n',
      checks: [
        { id: 'c1', label: 'A list called team with at least 3 items', pattern: 'team\\s*=\\s*\\[.*,.*,', regex: true },
        { id: 'c2', label: 'The first item is printed with team[0]', pattern: 'print\\s*\\(\\s*team\\s*\\[\\s*0\\s*\\]\\s*\\)', regex: true },
      ],
      sampleSolution: 'team = ["Ana", "Bo", "Cy"]\nprint(team[0])',
    },
    {
      ...base('xq1', 'l12-lists', 'm3', 't-lists', 'multiple_choice', 1, xp.extraMc,
        'pets = ["cat", "dog"]. What is pets[0]?',
        'The first item has index 0, so pets[0] is "cat". pets[1] would be "dog".',
        [
          { id: 'xq1-a0', text: '"cat"' },
          { id: 'xq1-a1', text: '"dog"' },
          { id: 'xq1-a2', text: 'An error' },
          { id: 'xq1-a3', text: '0' },
        ],
        'xq1-a0'),
    },
  ],

  'l13-functions': [
    {
      ...base('xu1', 'l13-functions', 'm3', 't-functions', 'understand_code', 1, xp.understand,
        'Tap each piece to see how a function is defined and called.',
        'def creates the function but does not run it. The indented body runs only when the function is called - here by cheer("Team").'),
      code: 'def cheer(name):\n    print("Go", name)\n\ncheer("Team")',
      tokens: [
        { text: 'def', kind: 'keyword', note: 'Starts a function definition. It stores the code under a name without running it yet.' },
        { text: 'cheer', kind: 'variable', note: 'The function name you choose for calling it later.' },
        { text: '(name)', kind: 'syntax', note: 'A parameter: an input the function receives when it is called. Here name becomes "Team".' },
        { text: 'print("Go", name)', kind: 'function', note: 'The function body (indented). It runs once per call.' },
        { text: 'cheer("Team")', kind: 'function', note: 'The call! This line actually runs the function body, with name set to "Team".' },
      ],
    },
    {
      ...base('xt1', 'l13-functions', 'm3', 't-functions', 'trace_code', 2, xp.trace,
        'Step through the program and follow the value into the function and back.',
        'Defining double stores it for later. The call double(4) runs the body with n = 4, returns 8, and that value lands in result.'),
      code: 'def double(n):\n    return n * 2\n\nresult = double(4)\nprint(result)',
      steps: [
        { line: 1, variables: {}, explanation: 'Python reads the def line and stores the function. Nothing inside runs yet.' },
        { line: 4, variables: {}, explanation: 'Execution jumps straight to line 4, which calls double(4).' },
        { line: 2, variables: { n: '4' }, explanation: 'Inside the function, n receives 4. The body computes 4 * 2 and returns 8.' },
        { line: 4, variables: { result: '8' }, explanation: 'The returned value 8 is stored in result.' },
        { line: 5, variables: { result: '8' }, output: '8', explanation: 'print(result) shows 8.' },
      ],
    },
    {
      ...base('xa1', 'l13-functions', 'm3', 't-functions', 'arrange_code', 2, xp.arrange,
        'Order the lines so the function is defined correctly and then used.',
        'First the def line with its parameters and colon, then the indented return, and finally a call that uses the function.'),
      blocks: ['def add(a, b):', '    return a + b', 'print(add(2, 3))'],
    },
    {
      ...base('xc1', 'l13-functions', 'm3', 't-functions', 'complete_code', 2, xp.complete,
        'Fill in the missing keyword so square(5) can send the result back to print().',
        'return sends a value from the function back to wherever it was called. print(result) then shows 25.'),
      code: 'def square(x):\n    ____ x * x\n\nprint(square(5))',
      acceptedAnswers: ['return'],
      hintBank: ['return', 'print', 'def'],
    },
    {
      ...base('xw1', 'l13-functions', 'm3', 't-functions', 'write_code', 2, xp.write,
        'Define a function called hello() that prints Hi, then call it. Type your code, then check it.',
        'A function with no inputs still needs empty brackets. After the def block, write hello() on its own line to actually run it.'),
      starter: '# define hello() below, then call it\n',
      checks: [
        { id: 'c1', label: 'A function named hello is defined with def hello():', pattern: 'def\\s+hello\\s*\\(\\s*\\)\\s*:', regex: true },
        { id: 'c2', label: 'The function prints Hi', pattern: 'print\\s*\\(\\s*["\']Hi["\']\\s*\\)', regex: true },
        { id: 'c3', label: 'The function is called with hello()', pattern: '^\\s*hello\\s*\\(\\s*\\)\\s*$', regex: true, multiline: true },
      ],
      sampleSolution: 'def hello():\n    print("Hi")\n\nhello()',
    },
    {
      ...base('xq1', 'l13-functions', 'm3', 't-functions', 'multiple_choice', 2, xp.extraMc,
        'What does return do inside a function?',
        'return sends a value back to the line that called the function. Printing shows a value on screen; returning hands it back to the caller.',
        [
          { id: 'xq1-a0', text: 'It prints a value on the screen' },
          { id: 'xq1-a1', text: 'It sends a value back to the caller' },
          { id: 'xq1-a2', text: 'It stops the whole computer' },
          { id: 'xq1-a3', text: 'It deletes a variable' },
        ],
        'xq1-a1'),
    },
  ],

  'l14-debugging': [
    {
      ...base('xu1', 'l14-debugging', 'm3', 't-debugging', 'understand_code', 2, xp.understand,
        'Tap each piece to spot the difference between the two names.',
        'The variable is called msg but line 2 asks for mssg. Python has no box called mssg, so running this program ends with a NameError.'),
      code: 'msg = "Hi"\nprint(mssg)',
      tokens: [
        { text: 'msg', kind: 'variable', note: 'The variable that actually exists. Line 1 creates it.' },
        { text: 'mssg', kind: 'syntax', note: 'A typo! No variable with this name was ever created.' },
        { text: 'NameError', kind: 'syntax', note: 'The error you get for using a name Python does not know. The message even tells you the missing name.' },
        { text: 'fix', kind: 'syntax', note: 'Read the error, find the misspelled name, and make the spellings match.' },
      ],
    },
    {
      ...base('xt1', 'l14-debugging', 'm3', 't-debugging', 'trace_code', 2, xp.trace,
        'Step through the program. Everything is fine until one line breaks it.',
        'x is defined and prints fine, but y was never created. Python stops with a NameError and the lines after it never run.'),
      code: 'x = 5\nprint(x)\nprint(y)',
      steps: [
        { line: 1, variables: { x: '5' }, explanation: 'x starts at 5.' },
        { line: 2, variables: { x: '5' }, output: '5', explanation: 'print(x) works: 5 appears on screen.' },
        { line: 3, variables: { x: '5' }, output: '5\nNameError: name \'y\' is not defined', explanation: 'print(y) asks for a variable that does not exist. Python stops with a NameError and shows the exact name it is missing.' },
      ],
    },
    {
      ...base('xa1', 'l14-debugging', 'm3', 't-debugging', 'arrange_code', 2, xp.arrange,
        'Order the lines so this little program is correct and prints Hello Sam.',
        'Comments usually sit above the code they describe, the variable must be created before it is printed, and the print uses the correct spelling.'),
      blocks: ['# Greet the user', 'name = "Sam"', 'print("Hello", name)'],
    },
    {
      ...base('xc1', 'l14-debugging', 'm3', 't-debugging', 'complete_code', 2, xp.complete,
        'The variable is spelled colour. Complete line 2 so it prints red instead of crashing.',
        'The print must use exactly the same spelling as the variable: colour. Writing color would raise a NameError.'),
      code: 'colour = "red"\nprint(____)',
      acceptedAnswers: ['colour'],
      hintBank: ['colour', 'color', '"red"'],
    },
    {
      ...base('xw1', 'l14-debugging', 'm3', 't-debugging', 'write_code', 2, xp.write,
        'This counting loop never starts. Write the full corrected loop: n starts at 1, while n is at most 3 print n and increase n by 1.',
        'A working while loop needs three parts: a starting value, a condition, and an update line that moves the counter towards the end.'),
      starter: 'while n <= 3:\n    print(n)\n',
      checks: [
        { id: 'c1', label: 'n is created before the loop (n = 1)', pattern: 'n\\s*=\\s*1', regex: true },
        { id: 'c2', label: 'A while statement with a condition is used', pattern: 'while\\s+n\\s*<=\\s*3\\s*:', regex: true },
        { id: 'c3', label: 'print(n) appears in the loop body', pattern: 'print\\s*\\(\\s*n\\s*\\)', regex: true },
        { id: 'c4', label: 'The counter is increased inside the loop', pattern: '=\\s*n\\s*\\+\\s*1', regex: true },
      ],
      sampleSolution: 'n = 1\nwhile n <= 3:\n    print(n)\n    n = n + 1',
    },
    {
      ...base('xq1', 'l14-debugging', 'm3', 't-debugging', 'multiple_choice', 2, xp.extraMc,
        'Which error do you get when you use a variable before creating it?',
        'A NameError means Python met a name it does not know - usually a typo or a variable used too early.',
        [
          { id: 'xq1-a0', text: 'SyntaxError' },
          { id: 'xq1-a1', text: 'NameError' },
          { id: 'xq1-a2', text: 'TypeError' },
          { id: 'xq1-a3', text: 'IndexError' },
        ],
        'xq1-a1'),
    },
  ],

  'l15-problem-solving': [
    {
      ...base('xu1', 'l15-problem-solving', 'm3', 't-problem-solving', 'understand_code', 2, xp.understand,
        'Tap each piece to see how the pieces cooperate to find the biggest score.',
        'This tiny program combines a list, a loop and a condition: best starts at 0, and every bigger score replaces it.'),
      code: 'scores = [3, 9, 6]\nbest = 0\nfor s in scores:\n    if s > best:\n        best = s\nprint(best)',
      tokens: [
        { text: 'scores = [3, 9, 6]', kind: 'value', note: 'The data: a list with three numbers to search through.' },
        { text: 'best = 0', kind: 'variable', note: 'The running champion. It starts at 0 and may be replaced by bigger values.' },
        { text: 'for s in scores:', kind: 'keyword', note: 'Visit every score in turn. s is 3, then 9, then 6.' },
        { text: 'if s > best:', kind: 'keyword', note: 'Only when the current score beats the champion does the next line run.' },
        { text: 'best = s', kind: 'operator', note: 'Crown a new champion: store the bigger score in best.' },
        { text: 'print(best)', kind: 'function', note: 'After the loop, best holds the biggest value: 9.' },
      ],
    },
    {
      ...base('xt1', 'l15-problem-solving', 'm3', 't-problem-solving', 'trace_code', 3, xp.trace,
        'Step through the search loop and watch the champion change.',
        'best only changes when the current score is bigger: 3 beats 0, 9 beats 3, and 6 does not beat 9. The final print shows 9.'),
      code: 'scores = [3, 9, 6]\nbest = 0\nfor s in scores:\n    if s > best:\n        best = s\nprint(best)',
      steps: [
        { line: 2, variables: { best: '0', scores: '[3, 9, 6]' }, explanation: 'best starts at 0.' },
        { line: 4, variables: { best: '3', s: '3' }, explanation: 'Round 1: s is 3. Is 3 > 0? Yes - best becomes 3.' },
        { line: 4, variables: { best: '9', s: '9' }, explanation: 'Round 2: s is 9. Is 9 > 3? Yes - best becomes 9.' },
        { line: 4, variables: { best: '9', s: '6' }, explanation: 'Round 3: s is 6. Is 6 > 9? No - best stays 9.' },
        { line: 6, variables: { best: '9' }, output: '9', explanation: 'The loop is done, so print(best) shows the biggest score: 9.' },
      ],
    },
    {
      ...base('xa1', 'l15-problem-solving', 'm3', 't-problem-solving', 'arrange_code', 2, xp.arrange,
        'Order the lines so the program adds up the list and prints 5.',
        'Start the total at 0, write the for line with its colon, indent the adding step, and print only after the loop is finished.'),
      blocks: ['total = 0', 'for n in [2, 3]:', '    total = total + n', 'print(total)'],
    },
    {
      ...base('xc1', 'l15-problem-solving', 'm3', 't-problem-solving', 'complete_code', 2, xp.complete,
        'Fill in the missing operator so the loop adds every number and prints 6.',
        'Adding is done with +: total = total + n collects 1, then 3, then 6. Any other operator would give a different final total.'),
      code: 'nums = [1, 2, 3]\ntotal = 0\nfor n in nums:\n    total = total ____ n\nprint(total)',
      acceptedAnswers: ['+'],
      hintBank: ['+', '-', '*'],
    },
    {
      ...base('xm1', 'l15-problem-solving', 'm3', 't-problem-solving', 'mini_challenge', 3, xp.mini,
        'Mini challenge: for each number in [1, 2, 3] print the number - but print Boom instead of the number 2.',
        'Loop over the list, use if to catch the special value 2 and print Boom, and use else to print every other number.'),
      checks: [
        { id: 'c1', label: 'A for loop over [1, 2, 3] (or range) is used', pattern: 'for\\s+\\w+\\s+in\\s+', regex: true },
        { id: 'c2', label: 'An if statement checks for the value 2', pattern: 'if\\s+.*\\b2\\b', regex: true },
        { id: 'c3', label: 'Boom is printed as text', pattern: 'print\\s*\\(\\s*["\']Boom["\']\\s*\\)', regex: true },
        { id: 'c4', label: 'Other numbers are printed too', pattern: 'print\\s*\\(', regex: true },
      ],
      sampleSolution: 'for n in [1, 2, 3]:\n    if n == 2:\n        print("Boom")\n    else:\n        print(n)',
    },
    {
      ...base('xq1', 'l15-problem-solving', 'm3', 't-problem-solving', 'multiple_choice', 2, xp.extraMc,
        'You must print the 5 times table (5, 10, 15... up to 25). What is the smartest first step?',
        'Whenever the same action repeats with a changing number, a loop over a range is the right tool. Writing every line by hand is slow and easy to get wrong.',
        [
          { id: 'xq1-a0', text: 'Write all five print lines by hand' },
          { id: 'xq1-a1', text: 'Use a loop from 1 to 5 that prints n * 5' },
          { id: 'xq1-a2', text: 'Delete Python and start again' },
          { id: 'xq1-a3', text: 'Ask the printer to do the math' },
        ],
        'xq1-a1'),
    },
  ],
};

// ---------------------------------------------------------------------------
// Step 3 - inject the new exercises and assemble the course
// ---------------------------------------------------------------------------
const finalLessons = convertedLessons.map((lesson) => {
  const extras = NEW_EXERCISES[lesson.id];
  if (!extras) throw new Error(`No authored exercises for ${lesson.id}`);
  // Deterministic interleave: keep legacy question order, then append extras.
  return { ...lesson, questions: [...lesson.questions, ...extras] };
});

const course = {
  id: COURSE_ID,
  title: 'Python Foundations',
  language: 'python',
  description:
    'Learn Python from zero with short, friendly lessons. Read real code, trace how it runs, build it yourself, fix broken programs, and prove your skills with randomized module and course examinations.',
  difficulty: 'beginner',
  available: true,
  accent: 'blue',
  objectives: [
    'Read and explain real Python code',
    'Trace how a program runs step by step',
    'Write and arrange your own code',
    'Find and fix common bugs',
    'Pass randomized module and course examinations',
  ],
  modules: legacy.modules.map((m) => ({
    ...m,
    objectives:
      m.id === 'm1'
        ? ['Run and read simple programs', 'Store values in variables', 'Tell data types apart']
        : m.id === 'm2'
          ? ['Do math with operators', 'Branch with if / else', 'Repeat work with loops']
          : ['Loop over lists', 'Write your own functions', 'Find and fix bugs'],
    exam:
      m.id === 'm1'
        ? {
            questionCount: 10,
            durationMinutes: 10,
            passScore: 70,
            passBonusXp: 40,
            blueprint: [
              { topicId: 't-syntax', count: 2 },
              { topicId: 't-print', count: 2 },
              { topicId: 't-comments', count: 2 },
              { topicId: 't-variables', count: 2 },
              { topicId: 't-types', count: 2 },
            ],
          }
        : m.id === 'm2'
          ? {
              questionCount: 10,
              durationMinutes: 10,
              passScore: 70,
              passBonusXp: 40,
              blueprint: [
                { topicId: 't-operators', count: 2 },
                { topicId: 't-comparisons', count: 2 },
                { topicId: 't-conditions', count: 2 },
                { topicId: 't-booleans', count: 2 },
                { topicId: 't-loops', count: 2 },
              ],
            }
          : {
              questionCount: 12,
              durationMinutes: 12,
              passScore: 70,
              passBonusXp: 40,
              blueprint: [
                { topicId: 't-loops', count: 2 },
                { topicId: 't-lists', count: 3 },
                { topicId: 't-functions', count: 3 },
                { topicId: 't-debugging', count: 2 },
                { topicId: 't-problem-solving', count: 2 },
              ],
            },
  })),
  lessons: finalLessons,
  courseExam: {
    questionCount: 16,
    durationMinutes: 25,
    passScore: 70,
    passBonusXp: 100,
    blueprint: [
      { topicId: 't-syntax', count: 1 },
      { topicId: 't-print', count: 1 },
      { topicId: 't-comments', count: 1 },
      { topicId: 't-variables', count: 1 },
      { topicId: 't-types', count: 1 },
      { topicId: 't-operators', count: 1 },
      { topicId: 't-comparisons', count: 1 },
      { topicId: 't-conditions', count: 2 },
      { topicId: 't-booleans', count: 1 },
      { topicId: 't-loops', count: 2 },
      { topicId: 't-lists', count: 1 },
      { topicId: 't-functions', count: 1 },
      { topicId: 't-debugging', count: 1 },
      { topicId: 't-problem-solving', count: 1 },
    ],
  },
};

// ---------------------------------------------------------------------------
// Step 4 - course catalog
// ---------------------------------------------------------------------------
const catalog = [
  {
    id: 'python-foundations',
    title: 'Python Foundations',
    language: 'python',
    difficulty: 'beginner',
    description:
      'Start coding in Python: read real code, trace it, build it and fix it across 15 lessons and 3 modules.',
    available: true,
    accent: 'blue',
    icon: 'logo-python',
  },
  {
    id: 'csharp-foundations',
    title: 'C# Foundations',
    language: 'csharp',
    difficulty: 'beginner',
    description:
      'Meet the language behind games and apps. Variables, conditions, loops and classes - the Kodumi way.',
    available: false,
    accent: 'lavender',
    icon: 'terminal',
    statusNote: 'In development',
  },
  {
    id: 'javascript-basics',
    title: 'JavaScript Basics',
    language: 'javascript',
    difficulty: 'beginner',
    description:
      'Make web pages come alive. Print, react to clicks and build tiny interactive programs.',
    available: false,
    accent: 'mint',
    icon: 'logo-javascript',
    statusNote: 'Coming soon',
  },
  {
    id: 'sql-fundamentals',
    title: 'SQL Fundamentals',
    language: 'sql',
    difficulty: 'beginner',
    description:
      'Ask databases questions with SELECT, filter with WHERE and organize data like a pro.',
    available: false,
    accent: 'coral',
    icon: 'server',
    statusNote: 'Planned',
  },
];

// ---------------------------------------------------------------------------
// Step 5 - write outputs
// ---------------------------------------------------------------------------
const outDir = join(root, 'data', 'courses');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'python-foundations.json'), JSON.stringify(course, null, 2) + '\n');
writeFileSync(join(outDir, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');

// Summary
const byType = {};
let qTotal = 0;
for (const l of course.lessons) {
  for (const q of l.questions) {
    qTotal++;
    byType[q.type] = (byType[q.type] ?? 0) + 1;
  }
}
console.log(`Migrated course "${course.id}": ${course.lessons.length} lessons, ${qTotal} questions`);
for (const t of Object.keys(byType).sort()) console.log(`  ${t.padEnd(18)} x${byType[t]}`);
console.log('Wrote data/courses/python-foundations.json and data/courses/catalog.json');
