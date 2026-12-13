#!/usr/bin/env node
/**
 * Task 1b-B content patch: prompt-engineering.
 *
 * - Appends 3-5 Duolingo-style questions to EVERY existing lesson (ids continue
 *   the lesson's qN numbering; existing questions are never touched).
 * - Adds modules m3 "Prompts for School and Life" (l11, l12) and m4 "Your
 *   Prompt Playbook" (l13, l14), each new lesson carrying 15 questions + cards.
 * - Self-validates with the same structural rules as tools/validate-courses.mjs
 *   before writing back (JSON.stringify(course, null, 2) + "\n").
 *
 * Run: node task-content/prompt-engineering.patch.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const FILE = `${ROOT}data/courses/prompt-engineering.json`;
const COURSE_ID = 'prompt-engineering';
const course = JSON.parse(readFileSync(FILE, 'utf8'));

const problems = [];
const assert = (cond, msg) => { if (!cond) problems.push(msg); };

// ---------------------------------------------------------------------------
// Question builders (shapes copied from the existing course data)
// ---------------------------------------------------------------------------
const lessonById = (id) => course.lessons.find((l) => l.id === id);

function nextQNum(lesson) {
  let max = 0;
  for (const q of lesson.questions) {
    const m = /^q(\d+)$/.exec(q.id.slice(lesson.id.length + 1));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

/** Ids of questions created by this patch (word limits are only enforced on these). */
const NEW_IDS = new Set();

function base(lesson, n, s) {
  const id = `${lesson.id}-q${n}`;
  NEW_IDS.add(id);
  return {
    id,
    courseId: COURSE_ID,
    moduleId: lesson.moduleId,
    lessonId: lesson.id,
    topicId: 't-prompting',
    learningObjective: s.obj,
    type: s.type,
    difficulty: s.difficulty ?? 1,
    prompt: s.prompt,
    explanation: s.explanation,
    xp: s.xp ?? 10,
  };
}

const mc = (lesson, n, s) => ({
  ...base(lesson, n, s),
  answers: s.answers.map((text, k) => ({ id: `${lesson.id}-q${n}-a${k}`, text })),
  correctAnswerId: `${lesson.id}-q${n}-a${s.correct ?? 0}`,
});

const predict = (lesson, n, s) => ({ ...mc(lesson, n, s), code: s.code });
const missing = (lesson, n, s) => ({ ...mc(lesson, n, s), code: s.code });
const syntax = (lesson, n, s) => ({ ...mc(lesson, n, s), code: s.code });

const trueFalse = (lesson, n, s) => ({ ...base(lesson, n, s), correctAnswer: s.correct });

const wordBank = (lesson, n, s) => ({
  ...base(lesson, n, s),
  sentence: s.sentence,
  bank: s.bank.map((text, k) => ({ id: `${lesson.id}-q${n}-w${k}`, text })),
  correctWordIds: [`${lesson.id}-q${n}-w${s.correct ?? 0}`],
});

const picture = (lesson, n, s) => ({
  ...base(lesson, n, s),
  emoji: s.emoji,
  caption: s.caption,
  scene: s.scene,
  answers: s.answers.map((text, k) => ({ id: `${lesson.id}-q${n}-a${k}`, text })),
  correctAnswerId: `${lesson.id}-q${n}-a${s.correct ?? 0}`,
});

const matchPairs = (lesson, n, s) => ({
  ...base(lesson, n, s),
  left: s.left.map((text, k) => ({ id: `${lesson.id}-q${n}-l${k}`, text })),
  right: s.right.map((text, k) => ({ id: `${lesson.id}-q${n}-r${k}`, text })),
  correctPairs: s.pairs.map(([li, ri]) => ({ leftId: `${lesson.id}-q${n}-l${li}`, rightId: `${lesson.id}-q${n}-r${ri}` })),
});

const sortBuckets = (lesson, n, s) => ({
  ...base(lesson, n, s),
  buckets: s.buckets.map(([id, label]) => ({ id, label })),
  items: s.items.map(([text, bucketId], k) => ({ id: `${lesson.id}-q${n}-it${k}`, text, bucketId })),
});

const orderSteps = (lesson, n, s) => ({
  ...base(lesson, n, s),
  steps: s.steps.map((text, k) => ({ id: `${lesson.id}-q${n}-s${k}`, text })),
  correctOrder: s.correctOrder.map((k) => `${lesson.id}-q${n}-s${k}`),
});

const scenario = (lesson, n, s) => {
  const answers = s.answers.map((text, k) => ({ id: `${lesson.id}-q${n}-a${k}`, text }));
  const consequences = {};
  answers.forEach((a, k) => { consequences[a.id] = s.consequences[k]; });
  return { ...base(lesson, n, s), answers, correctAnswerId: `${lesson.id}-q${n}-a${s.correct ?? 0}`, scenario: s.scenario, consequences };
};

const swipeCards = (lesson, n, s) => ({
  ...base(lesson, n, s),
  leftLabel: s.leftLabel,
  rightLabel: s.rightLabel,
  cards: s.cards.map(([text, correct], k) => ({ id: `${lesson.id}-q${n}-c${k}`, text, correct })),
});

const chatReply = (lesson, n, s) => {
  const options = s.options.map((text, k) => ({ id: `${lesson.id}-q${n}-o${k}`, text }));
  const consequences = {};
  options.forEach((o, k) => { consequences[o.id] = s.consequences[k]; });
  return { ...base(lesson, n, s), messages: s.messages, options, correctAnswerId: `${lesson.id}-q${n}-o${s.correct ?? 0}`, consequences };
};

const spotIssue = (lesson, n, s) => ({
  ...base(lesson, n, s),
  chunks: s.chunks.map(([text, isIssue], k) => ({ id: `${lesson.id}-q${n}-ch${k}`, text, isIssue })),
});

const traceCode = (lesson, n, s) => ({ ...base(lesson, n, s), code: s.code, steps: s.steps });
const understandCode = (lesson, n, s) => ({ ...base(lesson, n, s), code: s.code, tokens: s.tokens });

// ---------------------------------------------------------------------------
// APPENDS: every existing lesson gains word_bank + picture_flashcard + more
// ---------------------------------------------------------------------------
const appendsByLesson = {
  'l01-anatomy-of-a-prompt': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Name the four parts of a strong prompt.', prompt: 'Complete the four parts.', sentence: 'A strong prompt states the task, context, format and ___.', bank: ['tone', 'price', 'battery', 'password'], correct: 0, explanation: 'Task, context, format and tone: check all four and hoping becomes engineering.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Name the four parts of a strong prompt.', prompt: 'Which term matches the picture?', emoji: '💬', caption: 'the instruction you give an AI', scene: 'sky', answers: ['A prompt', 'A battery', 'A receipt', 'A password'], correct: 0, explanation: 'The prompt is your instruction; its four parts decide how well the AI answers.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Name the four parts of a strong prompt.', prompt: 'You must include all four prompt parts every single time.', correct: false, explanation: 'You rarely need all four - but checking for them catches what is missing.' }),
  ],
  'l02-be-specific': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Find the vague words in any prompt.', prompt: 'Complete the debugging habit.', sentence: 'When an answer disappoints, look for the ___ words first.', bank: ['vague', 'longest', 'newest', 'foreign'], correct: 0, explanation: 'Vague words leave every detail to the model, so results wander generic.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Turn vague prompts into specific ones.', prompt: 'Which habit matches the picture?', emoji: '🎯', caption: 'pin down the details that matter', scene: 'mint', answers: ['Being specific', 'A password', 'A receipt', 'A battery'], correct: 0, explanation: 'Specific prompts make the key decisions up front, so answers cannot wander far.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Turn vague prompts into specific ones.', prompt: "'Write about dogs' is a specific prompt.", correct: false, explanation: 'It fixes no length, audience or angle - a classic vague request.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Turn vague prompts into specific ones.', prompt: 'Match each label to its example. Tap a card on the left, then its match on the right.', left: ['Vague', 'Specific', 'Audience'], right: ["'write about dogs'", "'three funny sentences about a tiny dog'", 'who the answer is for'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Specific means deciding what, how much and for whom before you send.' }),
    (l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: 't-prompting', obj: 'Turn vague prompts into specific ones.', prompt: 'Clear prompt or vague prompt? Sort them.', buckets: [['clear', 'Clear prompt'], ['vague', 'Vague prompt']], items: [['Write three funny sentences about a tiny dog', 'clear'], ['Write about dogs', 'vague'], ['List five budget meals for a student', 'clear'], ['Give me food ideas', 'vague']], explanation: 'Clear prompts fix what, how many and for whom; vague ones fix nothing.' }),
  ],
  'l03-context-and-role': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Tell role sentences and context sentences apart.', prompt: 'Complete the role sentence.', sentence: 'A role answers who the model should ___.', bank: ['be', 'pay', 'save', 'print'], correct: 0, explanation: "'You are a friendly math tutor' is a role: it changes word choice and patience." }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Add roles and context to prompts.', prompt: 'Which part matches the picture?', emoji: '🧑‍🏫', caption: 'you are a friendly math tutor', scene: 'lavender', answers: ['A role', 'A battery', 'A receipt', 'A password'], correct: 0, explanation: 'A role sentence shifts examples, tone and patience more than almost any edit.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Add roles and context to prompts.', prompt: 'Roles and context usually cost only one sentence each.', correct: true, explanation: 'Cheap to add, big impact: one sentence for who, one for what is going on.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Add roles and context to prompts.', prompt: 'Match each part to its question. Tap a card on the left, then its match on the right.', left: ['Context', 'Role', 'Audience'], right: ['what is going on', 'who the model should be', 'who will read the answer'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Context sets the situation, the role sets identity, the audience sets the level.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: 't-prompting', obj: 'Add roles and context to prompts.', prompt: 'What is the smallest fix?', scenario: 'You asked for a summary but got hard jargon - it is for your Grade 5 brother. Smallest fix?', answers: ['Add context: for a Grade 5 beginner', 'Ask for a longer summary', 'Send the same prompt again'], correct: 0, consequences: ['Right - off-target usually means missing context: say who it is for.', 'Longer does not fix jargon; the audience is the missing lever.', 'The same prompt gives the same off-target answer.'], explanation: 'Off-target usually means missing context: say who it is for and why.' }),
  ],
  'l04-ask-for-a-format': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Use formats to verify answers quickly.', prompt: 'Complete the checking rule.', sentence: 'Asking for a format makes answers easier to ___.', bank: ['check', 'delete', 'burn', 'hide'], correct: 0, explanation: 'A three-item list either has three items or it does not - formats make checking instant.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Request output formats on purpose.', prompt: 'Which term matches the picture?', emoji: '📋', caption: 'list, table or one paragraph', scene: 'yellow', answers: ['A format', 'A battery', 'A password', 'A receipt'], correct: 0, explanation: 'Requesting numbered lists, tables or templates fixes the answer shape up front.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Request output formats on purpose.', prompt: 'Left alone, a model may answer a table request with a wall of text.', correct: true, explanation: 'The model picks its own layout unless you request one.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Request output formats on purpose.', prompt: 'Match each format to its best use. Tap a card on the left, then its match on the right.', left: ['Numbered list', 'Table', 'Key-value pairs'], right: ['steps in order', 'facts in rows and columns', 'labeled fields like Name and Price'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Pick the shape first: lists for steps, tables for facts, templates for reuse.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: 't-prompting', obj: 'Request output formats on purpose.', prompt: 'Which prompt works best?', scenario: 'You need shop prices pasted into a spreadsheet without cleanup. Which prompt works best?', answers: ['List each item as Name: value, Price: value', 'Tell me about prices in the shop', 'Write a story about shopping'], correct: 0, consequences: ['Right - key-value format drops straight into a sheet with no cleanup.', 'A chatty answer needs manual reformatting before it fits the sheet.', 'A story cannot be pasted into columns at all.'], explanation: 'Key-value format drops straight into a sheet - no reformatting later.' }),
  ],
  'l05-show-examples': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Add example pairs to prompts.', prompt: 'Complete the few-shot recipe.', sentence: 'Show pairs of input and the ___ you would love.', bank: ['output', 'price', 'code', 'receipt'], correct: 0, explanation: 'Few-shot means showing the exact output pattern you want the model to copy.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Add example pairs to prompts.', prompt: 'Which term matches the picture?', emoji: '🧾', caption: 'show the pattern to copy', scene: 'lavender', answers: ['An example', 'A password', 'A battery', 'A ringtone'], correct: 0, explanation: 'Examples remove ambiguity entirely - the model copies style, length and format.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Pick examples that cover tricky cases.', prompt: 'Two or three well-chosen examples are usually enough.', correct: true, explanation: 'A few examples that cover tricky cases beat a long description.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Pick examples that cover tricky cases.', prompt: 'Match each term to its meaning. Tap a card on the left, then its match on the right.', left: ['Few-shot', 'Input', 'Tricky case'], right: ['showing examples inside your prompt', 'what you give the model', 'like handling an empty field'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Few-shot prompting shows the pattern; tricky examples teach the exceptions.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: 't-prompting', obj: 'Add example pairs to prompts.', prompt: 'What is the best move?', scenario: 'Your product captions keep coming out too long. You have two perfect short captions already written. Best move?', answers: ['Paste both captions into the prompt as examples', "Describe 'keep it short' and hope", 'Ask for a longer one'], correct: 0, consequences: ['Right - showing the exact length and style beats describing it.', 'Descriptions leave room to drift; examples pin the pattern down.', 'Longer captions move away from what you actually want.'], explanation: 'Showing the exact length and style beats describing it - the model copies the pattern.' }),
  ],
  'l06-step-by-step-thinking': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Ask for checkable reasoning.', prompt: 'Complete the verification win.', sentence: 'Written reasoning gives you ___ you can verify one by one.', bank: ['checkpoints', 'shortcuts', 'jokes', 'stickers'], correct: 0, explanation: 'Step-by-step answers create checkpoints; if one step is wrong, you can fix it there.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Ask for checkable reasoning.', prompt: 'Which term matches the picture?', emoji: '🪜', caption: 'work through the parts in order', scene: 'sky', answers: ['Step-by-step thinking', 'A password', 'A receipt', 'A battery'], correct: 0, explanation: 'Asking the model to reason in order turns a guess into checkable steps.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Ask for checkable reasoning.', prompt: 'For simple one-line questions, skip step-by-step thinking.', correct: true, explanation: 'Written reasoning is longer - use it when correctness matters more than speed.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Ask for checkable reasoning.', prompt: 'Match each term to its meaning. Tap a card on the left, then its match on the right.', left: ['Step-by-step', 'Checkpoint', 'Best use'], right: ['ask the model to work in order', 'a step you can verify', 'multi-step math or planning'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Reasoning in order gives checkpoints; multi-step problems gain the most.' }),
    (l, n) => orderSteps(l, n, { type: 'order_steps', topicId: 't-prompting', obj: 'Verify step-by-step answers.', prompt: 'Arrange the verification loop in order.', steps: ['Ask the model to think step by step', 'Read each checkpoint as it comes', 'Point at the wrong step', 'Ask for a fix right there'], correctOrder: [0, 1, 2, 3], explanation: 'The checkpoints let you catch and fix errors at the exact step.' }),
  ],
  'l07-iterate-and-refine': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Change one lever at a time.', prompt: 'Complete the refining rule.', sentence: 'Each round should move one ___: length, detail, style or format.', bank: ['lever', 'coin', 'battery', 'label'], correct: 0, explanation: 'One focused change per round teaches you which wording actually steers the model.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Refine prompts round by round.', prompt: 'Which habit matches the picture?', emoji: '🔁', caption: 'read, name the gap, refine', scene: 'mint', answers: ['Iterating', 'A password', 'A receipt', 'A battery'], correct: 0, explanation: 'Professionals read the result, name what is off, and refine the same prompt.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Refine prompts round by round.', prompt: 'Two or three focused rounds usually beat one giant prompt.', correct: true, explanation: 'Focused rounds move one lever each and teach you what works.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Refine prompts round by round.', prompt: 'Match each move to its meaning. Tap a card on the left, then its match on the right.', left: ['Iterate', 'Refine', 'New request each time'], right: ['read the result, name what is off', 'adjust one lever at a time', 'a habit to avoid'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Iterating builds on the last answer; starting fresh throws away what worked.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: 't-prompting', obj: 'Refine prompts round by round.', prompt: 'What is the smallest good edit?', scenario: 'The draft is too long but the table format is perfect. Smallest good edit?', answers: ['Make it shorter, keep the table format', 'Start over with a new topic', 'Ask for prose instead'], correct: 0, consequences: ['Right - name the gap, change one lever: shorter text, same format.', 'A new topic throws away the perfect format you already got.', 'Prose changes two levers at once and loses the table.'], explanation: 'Name the gap, change one lever: shorter text, same format.' }),
  ],
  'l08-constraints-and-tone': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Set constraints and tone on purpose.', prompt: 'Complete the positive rule.', sentence: "State constraints positively: 'use plain words' beats 'do not use ___'.", bank: ['jargon', 'money', 'emojis', 'answers'], correct: 0, explanation: 'Positive rules work better: say what to do, not only what to avoid.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Set constraints and tone on purpose.', prompt: 'Which term matches the picture?', emoji: '🚧', caption: 'rules the answer must obey', scene: 'yellow', answers: ['Constraints', 'A battery', 'A receipt', 'A password'], correct: 0, explanation: 'Constraints fence the answer in: word limits, exact numbers, plain words.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Check answers against the guardrails.', prompt: 'Constraints make checking easy: the answer fits the fence or it does not.', correct: true, explanation: 'A 50-word limit either holds or it does not - instantly verifiable.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Set constraints and tone on purpose.', prompt: 'Match each term to its meaning. Tap a card on the left, then its match on the right.', left: ['Constraint', 'Tone', 'Plain words rule'], right: ['a rule the answer must obey', 'how the answer should sound', 'a positive way to ban jargon'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Constraints fence the content; tone matches the audience; positive phrasing wins.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: 't-prompting', obj: 'Set constraints and tone on purpose.', prompt: 'Which instruction fits?', scenario: 'You need an announcement for the school club that feels fun. Which instruction fits?', answers: ['Keep it playful and encouraging', 'Use strict legal language', 'No tone instruction at all'], correct: 0, consequences: ['Right - playful and encouraging matches a fun club announcement.', 'Legal language would chill the fun the announcement needs.', 'Left alone, the tone is a coin flip - choose it on purpose.'], explanation: 'Tone is chosen on purpose: playful fits a club announcement; legal language does not.' }),
  ],
  'l09-fix-a-broken-prompt': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Diagnose common prompt failures.', prompt: 'Complete the diagnosis habit.', sentence: 'Read the bad answer like a ___, match it to the disease.', bank: ['symptom', 'prize', 'ticket', 'gift'], correct: 0, explanation: 'The broken answer points at the missing prompt part: diagnosis first, edit second.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Diagnose common prompt failures.', prompt: 'Which role matches the picture?', emoji: '🩺', caption: 'diagnose the prompt, then cure it', scene: 'coral', answers: ['Prompt doctor', 'A battery', 'A password', 'A receipt'], correct: 0, explanation: 'Match the symptom to the disease: vague, no context, no format, or conflicting rules.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Diagnose common prompt failures.', prompt: "'Make it short AND cover everything' is a conflicting rule.", correct: true, explanation: 'Two impossible demands; drop the half you need less.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Repair a prompt with one targeted edit.', prompt: 'Match each failure to its one-line cure. Tap a card on the left, then its match on the right.', left: ['Too vague', 'No context', 'No format', 'Conflicting rules'], right: ['add specifics', 'add who and why', 'request a shape', 'drop the impossible half'], pairs: [[0, 0], [1, 1], [2, 2], [3, 3]], explanation: 'Each failure has a one-line cure; match the symptom to it.' }),
    (l, n) => spotIssue(l, n, { type: 'spot_the_issue', topicId: 't-prompting', obj: 'Diagnose common prompt failures.', prompt: 'Tap the flawed parts of this prompt.', chunks: [
      ['Write about our school fair', true],
      ['for parents visiting on Friday', false],
      ['make it 10 words AND explain every booth', true],
      ['friendly tone please', false],
    ], explanation: 'The topic is too vague, and 10 words cannot explain every booth - conflicting rules.' }),
  ],
  'l10-capstone-prompt-checklist': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Run a personal pre-send checklist.', prompt: 'Complete the checklist habit.', sentence: 'Run your checklist before sending any ___ prompt.', bank: ['important', 'funny', 'random', 'borrowed'], correct: 0, explanation: 'Five checks, thirty seconds: task, context, format, tone and constraints.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Run a personal pre-send checklist.', prompt: 'Which term matches the picture?', emoji: '✅', caption: 'five checks, thirty seconds', scene: 'mint', answers: ['A prompt checklist', 'A battery', 'A receipt', 'A password'], correct: 0, explanation: 'The checklist habit turns strong prompting into a reflex you keep upgrading.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Keep improving the checklist over time.', prompt: 'Upgrade your checklist every time an answer surprises you.', correct: true, explanation: 'Surprises are lessons: add the missed check so it never slips again.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Run a personal pre-send checklist.', prompt: 'Match each check to what it asks. Tap a card on the left, then its match on the right.', left: ['Task', 'Context', 'Format', 'Constraints'], right: ['state it exactly', 'who and what for', 'the shape of the answer', 'the fence the answer obeys'], pairs: [[0, 0], [1, 1], [2, 2], [3, 3]], explanation: 'Four of the five checks; the fifth is step-by-step thinking with examples.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: 't-prompting', obj: 'Run a personal pre-send checklist.', prompt: 'Which setup gives the best shot?', scenario: "Tomorrow's assignment is a tricky multi-step problem. Which prompt setup gives the best shot?", answers: ['Add context, ask for step-by-step, show one example', "Type 'solve it' and pray", 'Skip the checklist, it wastes time'], correct: 0, consequences: ['Right - tricky jobs earn the full checklist: context, step-by-step, an example.', "A two-word prompt leaves every decision to chance.", 'The checklist is thirty seconds that saves a whole redo.'], explanation: 'Tricky jobs earn the full checklist: context, step-by-step reasoning, an example.' }),
  ],
};

// ---------------------------------------------------------------------------
// NEW MODULES + LESSONS (m3, m4)
// ---------------------------------------------------------------------------
const m3Lessons = [
  {
    id: 'l11-study-prompts',
    moduleId: 'm3',
    title: 'Prompts for Studying',
    subtitle: 'Use AI to learn, not to copy.',
    objectives: ['Turn AI into a tutor with the right prompt', 'Check AI study help against your textbook', 'Keep submitted work your own'],
    intro: {
      body: 'AI can be the best study partner you own - if you prompt it like a tutor. Ask it to explain a concept in plain words, quiz you with five questions, or summarize a chapter into key points. Add context: your grade level, the subject, the exam date. Then check: does the answer match your textbook? The line you never cross is submitting AI output as your own work. Use AI to understand, practice and review, then write the final answer yourself. That is not just honesty - practice is what makes the learning stick for the exam.',
      code: 'prompt = "Quiz me on photosynthesis"\nprompt += " with 5 questions, Grade 8"\nprint(prompt)',
      output: 'Quiz me on photosynthesis with 5 questions, Grade 8',
      cards: [
        { text: 'Prompt like a tutor: explain simply, quiz me, summarize into key points.', icon: 'school', example: "'Quiz me with 5 questions on photosynthesis'." },
        { text: 'Add context so answers fit you: grade level, subject, exam date.', icon: 'calendar', example: 'Mention the quiz is on Friday.' },
        { text: 'Check every answer against your textbook before trusting it.', icon: 'book', example: 'Textbook wins over AI guess.' },
        { text: 'Use AI to learn and practice; write submitted work yourself.', icon: 'pencil', example: 'Practice quiz: yes. Copied essay: no.' },
      ],
    },
  },
  {
    id: 'l12-prompt-templates',
    moduleId: 'm3',
    title: 'Prompt Templates',
    subtitle: 'Reusable skeletons with blanks you fill.',
    objectives: ['Read a template as labeled blanks', 'Fill template blanks for each new job', 'Fix templates when results drift'],
    intro: {
      body: 'A template is a prompt with the variable parts left blank. One good template serves you all year: Act as [role]. Help me [task] for [audience], in [format], with a [tone] tone. Fill the blanks and you get a strong prompt in seconds; reuse it and your results become consistent. Templates also teach the anatomy you learned: role, task, audience, format and tone are just labeled blanks. Keep three or four for your common jobs - studying, emails, summaries - and swap the blanks each time. When a template stops working, fix the template, not just one prompt.',
      code: 'template = "Summarize [chapter] in [n] key points"\nprint(template.replace("[n]", "5"))',
      output: 'Summarize [chapter] in 5 key points',
      cards: [
        { text: 'A template is a prompt with blanks: role, task, audience, format, tone.', icon: 'clipboard', example: 'Act as [role]. Help me [task].' },
        { text: 'Fill every blank for the job at hand before you send.', icon: 'pencil', example: '[task] becomes "quiz me on verbs".' },
        { text: 'Reuse brings consistency: same shape, fresh details each time.', icon: 'repeat', example: 'Weekly quiz prompt, new topic.' },
        { text: 'When results drift, fix the template once - every future prompt improves.', icon: 'build', example: 'Add a format blank, save again.' },
      ],
    },
  },
];

const m4Lessons = [
  {
    id: 'l13-image-prompts',
    moduleId: 'm4',
    title: 'Prompts for Images',
    subtitle: 'Subject, style, details, mood.',
    objectives: ['Name the four picture words of an image prompt', 'Diagnose flat or wild images by the missing part', 'Change one image lever at a time'],
    intro: {
      body: 'Image tools need the same engineering, with picture words. A strong image prompt names the subject (what the picture shows), the style (photo, cartoon, watercolor), the key details (colors, setting, time of day) and the mood. A dog gives the model every decision; a small brown dog catching a ball at a Manila beach, cartoon style, bright noon gives it almost none. Skip the mood and you get a flat scene; skip the style and you get the tool\u2019s default taste. When the result is off, change one lever at a time, exactly like refining text prompts.',
      code: 'parts = ["small brown dog", "cartoon style"]\nprint("A " + parts[0] + ", " + parts[1])',
      output: 'A small brown dog, cartoon style',
      cards: [
        { text: 'Name the subject first: the one thing the picture is about.', icon: 'image', example: 'A small brown dog with a ball.' },
        { text: 'Choose the style: photo, cartoon or watercolor changes everything.', icon: 'color-palette', example: 'Watercolor turns edges soft.' },
        { text: 'Details pin it down: colors, setting, time of day.', icon: 'search', example: 'Manila beach, bright noon.' },
        { text: 'Set the mood, or the scene comes back flat.', icon: 'sparkles', example: 'Sunny, cheerful, warm colors.' },
      ],
    },
  },
  {
    id: 'l14-capstone-prompt-coach',
    moduleId: 'm4',
    title: 'Capstone: Prompt Coach',
    subtitle: 'Diagnose, rewrite, check - like a coach.',
    objectives: ['Diagnose the missing part of a weak prompt', 'Apply the smallest edit that fixes it', 'Run the full checklist before sending'],
    intro: {
      body: 'A prompt coach does three things well. Diagnose: read the weak answer and name the missing part - specificity, context, format, tone or reasoning. Rewrite: apply the one-line cure, changing one lever at a time. Check: run the five-point checklist before calling it done - task, context, format, tone and constraints, plus an example or step-by-step thinking for tricky jobs. Coach a friend\u2019s prompt the same way: point at the gap, suggest the smallest edit, verify the result. Do this a few times and strong prompting stops being a lesson and becomes a reflex.',
      code: 'def coach(prompt):\n    return prompt + " for Grade 8, 5 bullets"\nprint(coach("Explain photosynthesis"))',
      output: 'Explain photosynthesis for Grade 8, 5 bullets',
      cards: [
        { text: 'Diagnose first: read the weak answer and name what the prompt missed.', icon: 'search', example: 'Generic answer means missing specifics.' },
        { text: 'Rewrite with the smallest edit: one lever per round.', icon: 'pencil', example: 'Add the audience, keep the rest.' },
        { text: 'Check before sending: task, context, format, tone, constraints.', icon: 'checkmark-circle', example: 'Five checks, thirty seconds.' },
        { text: 'Coach others: point at the gap, suggest one fix, verify together.', icon: 'people', example: "Friend's prompt gets one cure." },
      ],
    },
  },
];

// ---------------------------------------------------------------------------
// Question factories for the new lessons
// ---------------------------------------------------------------------------
function buildL11(l, start) {
  let k = 0;
  const q = (s) => { const qn = start + k; k += 1; return s(l, qn); };
  return [
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: 't-prompting', obj: 'Turn AI into a tutor with the right prompt.', prompt: 'Which prompt uses AI like a tutor?', answers: ['Quiz me with five questions about photosynthesis', 'Write my essay for me', 'Do my homework for me', 'Answer my test for me'], correct: 0, explanation: 'A quiz prompt makes you practice - the others skip the learning entirely.' })),
    q((l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Turn AI into a tutor with the right prompt.', prompt: 'Complete the study move.', sentence: 'Ask AI to ___ a chapter into key points before you read.', bank: ['summarize', 'delete', 'sell', 'print'], correct: 0, explanation: 'A summary gives you the map before the full read.' })),
    q((l, n) => missing(l, n, { type: 'missing_code', topicId: 't-prompting', obj: 'Build prompts piece by piece.', prompt: 'Complete the quiz prompt with its context.', code: 'prompt = "Quiz me on photosynthesis"\nprompt += " with 5 questions, ___ 8"\nprint(prompt)', answers: ['Grade', 'Size', 'Room', 'Speed'], correct: 0, explanation: 'Grade 8 is the context that sizes the questions for you.' })),
    q((l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Turn AI into a tutor with the right prompt.', prompt: 'Match each tutor move to its gift. Tap a card on the left, then its match on the right.', left: ['Explain simply', 'Quiz me', 'Summarize'], right: ['plain words at your grade level', 'practice questions with answers', 'key points of a long chapter'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Explain, quiz, summarize: the three moves of an AI tutor.' })),
    q((l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Keep submitted work your own.', prompt: 'Submitting AI output as your own work is honest use.', correct: false, explanation: 'AI is for understanding and practice; submitted work must be yours.' })),
    q((l, n) => predict(l, n, { type: 'predict_output', topicId: 't-prompting', obj: 'Build prompts piece by piece.', prompt: 'What does this program print?', code: 'prompt = "Explain fractions"\nprompt += " for a Grade 4 student"\nprint(prompt)', answers: ['Explain fractions for a Grade 4 student', 'prompt for a Grade 4 student', '"Explain fractions" for a Grade 4 student', 'ExplainfractionsforaGrade4student'], correct: 0, explanation: 'The two pieces join with a space: Explain fractions for a Grade 4 student.' })),
    q((l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Keep submitted work your own.', prompt: 'Which habit matches the picture?', emoji: '📚', caption: 'learn it, then write it yourself', scene: 'yellow', answers: ['Study practice', 'A copy shop', 'A ringtone', 'A screen'], correct: 0, explanation: 'Practice is what makes learning stick - copying skips it.' })),
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: 't-prompting', obj: 'Check AI study help against your textbook.', prompt: 'Your AI summary contradicts the textbook. First move?', answers: ['Re-check the textbook and re-ask', 'Trust the AI, it sounds sure', 'Trust nothing and give up', 'Post it online for points'], correct: 0, explanation: 'The textbook is the trusted source: verify, then re-ask with it quoted.' })),
    q((l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: 't-prompting', obj: 'Keep submitted work your own.', prompt: 'Learning use or cheating use? Sort them.', buckets: [['learn', 'Learning use'], ['cheat', 'Cheating use']], items: [['Ask for a practice quiz', 'learn'], ['Copy the essay it wrote', 'cheat'], ['Ask it to explain a step', 'learn'], ['Submit its summary as your report', 'cheat']], explanation: 'Understanding and practice are learning uses; submitting its output is cheating.' })),
    q((l, n) => traceCode(l, n, { type: 'trace_code', topicId: 't-prompting', obj: 'Build prompts piece by piece.', prompt: 'Step through this program one line at a time and watch what changes.', code: 'prompt = "Explain fractions"\nprompt += " for a Grade 4 student"\nprint(prompt)', steps: [
      { line: 1, variables: { prompt: '"Explain fractions"' }, explanation: 'Line 1 starts the prompt with the task.' },
      { line: 2, variables: { prompt: '"Explain fractions for a Grade 4 student"' }, explanation: 'Line 2 appends the context: who the answer is for.' },
      { line: 3, variables: { prompt: '"Explain fractions for a Grade 4 student"' }, explanation: 'Line 3 prints the finished prompt, context included.', output: 'Explain fractions for a Grade 4 student' },
    ], explanation: 'Build the prompt like code: task first, context appended.' })),
    q((l, n) => scenario(l, n, { type: 'scenario_choice', topicId: 't-prompting', obj: 'Turn AI into a tutor with the right prompt.', prompt: 'Which prompt should you send?', scenario: 'The exam is tomorrow and the topic is still fuzzy. Which prompt should you send?', answers: ['Act as a patient tutor: explain it for Grade 8, then quiz me with 3 questions', 'Just give me all the answers', 'Explain it like a university professor'], correct: 0, consequences: ['Right - a tutor role, your level, and a quiz: learn and practice in one prompt.', 'Answers without understanding collapse the moment the exam rephrases them.', 'Professor-level jargon at exam eve makes the fuzz worse, not better.'], explanation: 'Role, level and a quiz turn AI into a tutor the night before an exam.' })),
    q((l, n) => syntax(l, n, { type: 'correct_syntax', topicId: 't-prompting', obj: 'Build prompts piece by piece.', prompt: 'Which line adds context to a prompt correctly?', answers: ['prompt == " for Grade 8"', '" for Grade 8" = prompt', 'prompt(" for Grade 8")', 'prompt += " for Grade 8"'], correct: 3, explanation: '+= appends the context sentence to the existing prompt string.' })),
    q((l, n) => chatReply(l, n, { type: 'chat_reply', topicId: 't-prompting', obj: 'Keep submitted work your own.', prompt: "How do you reply?", messages: [{ from: 'Friend', text: "AI wrote my whole essay. Teacher won't know, right?" }], options: ['Use it to learn, then write your own draft', "Send it, teachers never check", "Ask AI to write it slower next time"], correct: 0, consequences: ['Right - learn from AI, submit your own; that is the honest line.', 'Teachers do check, and copying teaches you nothing for the exam.', 'Speed was never the problem - submitting AI work is.'], explanation: 'AI is for understanding; the submitted work stays yours.' })),
    q((l, n) => understandCode(l, n, { type: 'understand_code', topicId: 't-prompting', obj: 'Build prompts piece by piece.', prompt: 'Tap each highlighted piece to learn what it does.', code: 'prompt = "Quiz me on photosynthesis"\nprompt += " with 5 questions, Grade 8"\nprint(prompt)', tokens: [
      { text: 'prompt', kind: 'variable', note: 'Holds the instruction you are building for the AI.' },
      { text: '"Quiz me on photosynthesis"', kind: 'value', note: 'The task: what you want the AI to do.' },
      { text: '+=', kind: 'operator', note: 'Appends more text to the prompt instead of replacing it.' },
      { text: '" with 5 questions, Grade 8"', kind: 'value', note: 'Format and context: how many, and for whom.' },
      { text: 'print()', kind: 'function', note: 'Shows the finished prompt you would copy into the AI tool.' },
    ], explanation: 'Task, format and context assembled one piece at a time.' })),
    q((l, n) => orderSteps(l, n, { type: 'order_steps', topicId: 't-prompting', obj: 'Turn AI into a tutor with the right prompt.', prompt: 'Arrange the study flow in order.', steps: ['Read the topic once yourself', 'Ask AI to explain it simply', 'Ask for a practice quiz', 'Write your final answer alone'], correctOrder: [0, 1, 2, 3], explanation: 'Read, get it explained, practice, then prove it alone.' })),
  ];
}

function buildL12(l, start) {
  let k = 0;
  const q = (s) => { const qn = start + k; k += 1; return s(l, qn); };
  return [
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: 't-prompting', obj: 'Read a template as labeled blanks.', prompt: 'What makes a template different from a normal prompt?', answers: ['It has blanks you fill each time', 'It is always much longer', 'It never needs context', 'It works without a task'], correct: 0, explanation: 'The labeled blanks are the variables; everything else stays fixed.' })),
    q((l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Fill template blanks for each new job.', prompt: 'Complete the template habit.', sentence: 'Fill each ___ with the details for this job.', bank: ['blank', 'battery', 'price', 'sticker'], correct: 0, explanation: 'Every blank filled, every decision made - before you send.' })),
    q((l, n) => missing(l, n, { type: 'missing_code', topicId: 't-prompting', obj: 'Read a template as labeled blanks.', prompt: 'Complete the template with the audience blank.', code: 'template = "Act as a math tutor. Explain [topic] for [___]."\nprint(template)', answers: ['audience', 'price', 'password', 'battery'], correct: 0, explanation: '[audience] is who the explanation is for - like Grade 4 students.' })),
    q((l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Read a template as labeled blanks.', prompt: 'Match each blank to what you fill in. Tap a card on the left, then its match on the right.', left: ['[role]', '[task]', '[audience]', '[format]'], right: ['who the model should be', 'what to do', 'who it is for', 'the shape of the answer'], pairs: [[0, 0], [1, 1], [2, 2], [3, 3]], explanation: 'Four labeled blanks, one strong prompt.' })),
    q((l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Fix templates when results drift.', prompt: 'When a template stops working, fix the template, not just one prompt.', correct: true, explanation: 'Fix the skeleton once and every future prompt improves with it.' })),
    q((l, n) => predict(l, n, { type: 'predict_output', topicId: 't-prompting', obj: 'Fill template blanks for each new job.', prompt: 'What does this program print?', code: 'template = "Summarize [chapter] in [n] key points"\nprint(template.replace("[n]", "5"))', answers: ['Summarize [chapter] in 5 key points', 'Summarize [chapter] in [n] key points', 'Summarize 5 in [n] key points', 'template 5'], correct: 0, explanation: 'replace swaps only the [n] blank; [chapter] stays for the next fill.' })),
    q((l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Read a template as labeled blanks.', prompt: 'Which term matches the picture?', emoji: '🧩', caption: 'fill the blanks, reuse forever', scene: 'lavender', answers: ['A template', 'A password', 'A battery', 'A ticket'], correct: 0, explanation: 'The puzzle piece is the fill-in blank that makes a template reusable.' })),
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: 't-prompting', obj: 'Fill template blanks for each new job.', prompt: 'Which job deserves its own saved template?', answers: ['Your weekly study quiz', 'A one-time greeting', 'A random one-off question', 'A joke you ask once'], correct: 0, explanation: 'Repeated jobs earn templates; one-offs do not need the overhead.' })),
    q((l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: 't-prompting', obj: 'Read a template as labeled blanks.', prompt: 'Ready-to-use template or needs fixing? Sort them.', buckets: [['ready', 'Ready to use'], ['fix', 'Needs fixing']], items: [['Act as a tutor. Quiz me on [topic] with [n] questions.', 'ready'], ['Help me with stuff.', 'fix'], ['Summarize [chapter] for [audience] in bullets.', 'ready'], ['Do the thing, you know.', 'fix']], explanation: 'Ready templates have labeled blanks; vague ones have no structure at all.' })),
    q((l, n) => traceCode(l, n, { type: 'trace_code', topicId: 't-prompting', obj: 'Fill template blanks for each new job.', prompt: 'Step through this program one line at a time and watch what changes.', code: 'template = "Summarize [chapter] in [n] key points"\nprint(template.replace("[n]", "5"))', steps: [
      { line: 1, variables: { template: '"Summarize [chapter] in [n] key points"' }, explanation: 'Line 1 stores the template with both blanks still open.' },
      { line: 2, variables: { template: '"Summarize [chapter] in [n] key points"' }, explanation: 'Line 2 fills the [n] blank with 5; [chapter] waits for its own fill.', output: 'Summarize [chapter] in 5 key points' },
    ], explanation: 'One replace call fills one blank - that is how templates get customized.' })),
    q((l, n) => scenario(l, n, { type: 'scenario_choice', topicId: 't-prompting', obj: 'Fix templates when results drift.', prompt: 'Which blank should you fix?', scenario: 'You reused your email template but every reply feels cold and stiff. Which blank should you fix?', answers: ['[tone]', '[task]', '[audience]'], correct: 0, consequences: ['Right - cold and stiff is a tone problem: switch the tone blank to warm.', 'The task is fine; the emails do what they should, just uncomfortably.', 'The audience blank is filled correctly - the feeling is the tone.'], explanation: 'Name the gap: feeling cold is the tone blank talking.' })),
    q((l, n) => syntax(l, n, { type: 'correct_syntax', topicId: 't-prompting', obj: 'Fill template blanks for each new job.', prompt: 'Which line fills the [topic] blank correctly?', answers: ['template.replace("[topic]")', 'replace(template, fractions)', 'template = fractions.replace', 'template.replace("[topic]", "fractions")'], correct: 3, explanation: 'replace takes the blank to find and the value to put in.' })),
    q((l, n) => spotIssue(l, n, { type: 'spot_the_issue', topicId: 't-prompting', obj: 'Fix templates when results drift.', prompt: 'Tap the conflicting parts of this filled template.', chunks: [
      ['Act as a friendly tutor', false],
      ['Explain fractions for Grade 4', false],
      ['in exactly 5 words', true],
      ['and cover every chapter detail', true],
    ], explanation: 'Five words cannot cover every detail - the two constraints fight each other.' })),
    q((l, n) => understandCode(l, n, { type: 'understand_code', topicId: 't-prompting', obj: 'Fill template blanks for each new job.', prompt: 'Tap each highlighted piece to learn what it does.', code: 'template = "Summarize [chapter] in [n] key points"\nprint(template.replace("[n]", "5"))', tokens: [
      { text: 'template', kind: 'variable', note: 'The reusable skeleton with blanks still open.' },
      { text: '"Summarize [chapter] in [n] key points"', kind: 'value', note: 'The fixed wording with two labeled blanks: [chapter] and [n].' },
      { text: '.replace("[n]", "5")', kind: 'function', note: 'Finds one blank and fills it with this job\u2019s value.' },
      { text: '"5"', kind: 'value', note: 'This job\u2019s fill for the [n] blank.' },
    ], explanation: 'Fixed skeleton, filled blanks: a template in action.' })),
    q((l, n) => orderSteps(l, n, { type: 'order_steps', topicId: 't-prompting', obj: 'Fill template blanks for each new job.', prompt: 'Arrange the template workflow in order.', steps: ['Pick the saved template', 'Fill each blank for this job', 'Send the prompt', 'Fix the template if results drift'], correctOrder: [0, 1, 2, 3], explanation: 'Pick, fill, send - and repair the skeleton when it drifts.' })),
  ];
}

function buildL13(l, start) {
  let k = 0;
  const q = (s) => { const qn = start + k; k += 1; return s(l, qn); };
  return [
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'Which image prompt gives the model the least freedom to wander?', answers: ['A brown dog catching a ball, cartoon style, noon', 'A dog', 'Draw something nice', 'Any animal is fine'], correct: 0, explanation: 'Subject, detail, style and time of day are all pinned down.' })),
    q((l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'Complete the style word.', sentence: 'Photo, cartoon or watercolor names the image\u2019s ___.', bank: ['style', 'battery', 'password', 'receipt'], correct: 0, explanation: 'The style word decides the whole look of the picture.' })),
    q((l, n) => missing(l, n, { type: 'missing_code', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'Complete the image prompt with its style.', code: 'image_prompt = "A small brown dog, ___ style, bright noon"\nprint(image_prompt)', answers: ['cartoon', 'secret', 'deleted', 'loading'], correct: 0, explanation: 'Cartoon is the style word; noon is the time-of-day detail.' })),
    q((l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'Match each picture word to what it sets. Tap a card on the left, then its match on the right.', left: ['Subject', 'Style', 'Details', 'Mood'], right: ['what the picture shows', 'photo, cartoon or watercolor', 'colors, setting, time of day', 'the feeling of the scene'], pairs: [[0, 0], [1, 1], [2, 2], [3, 3]], explanation: 'Four picture words: subject, style, details, mood.' })),
    q((l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Change one image lever at a time.', prompt: 'When an image is off, change every setting at once.', correct: false, explanation: 'Change one lever per round, like refining text prompts - or you learn nothing.' })),
    q((l, n) => predict(l, n, { type: 'predict_output', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'What does this program print?', code: 'parts = ["small brown dog", "cartoon style"]\nprint("A " + parts[0] + ", " + parts[1])', answers: ['A small brown dog, cartoon style', 'A parts[0], parts[1]', 'A [0], [1]', 'A small brown dogcartoon style'], correct: 0, explanation: 'The pieces join with ", " between them: A small brown dog, cartoon style.' })),
    q((l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'Which picture word matches the picture?', emoji: '🎨', caption: 'name the style you want', scene: 'coral', answers: ['Art style', 'A password', 'A battery', 'A ringtone'], correct: 0, explanation: 'The palette is the style word: photo, cartoon or watercolor.' })),
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: 't-prompting', obj: 'Diagnose flat or wild images by the missing part.', prompt: 'The image came back flat and lifeless. Which lever first?', answers: ['Add the mood words', 'Delete the whole prompt', 'Add ten more subjects', 'Make it twice as long'], correct: 0, explanation: 'Flat usually means the mood was missing - one lever fixes it.' })),
    q((l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'Detailed image prompt or vague? Sort them.', buckets: [['detail', 'Detailed'], ['vague', 'Vague']], items: [['A jeepney at dusk, watercolor, warm mood', 'detail'], ['Draw a vehicle', 'vague'], ['A busy market, photo style, morning light', 'detail'], ['Make a picture', 'vague']], explanation: 'Detailed prompts name subject, style, time and mood; vague ones name almost nothing.' })),
    q((l, n) => traceCode(l, n, { type: 'trace_code', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'Step through this program one line at a time and watch what changes.', code: 'parts = ["small brown dog", "cartoon style"]\nprint("A " + parts[0] + ", " + parts[1])', steps: [
      { line: 1, variables: { parts: '["small brown dog", "cartoon style"]' }, explanation: 'Line 1 stores the subject and style words in a list.' },
      { line: 2, variables: { parts: '["small brown dog", "cartoon style"]' }, explanation: 'Line 2 joins them into the image prompt, ready to send.', output: 'A small brown dog, cartoon style' },
    ], explanation: 'Build image prompts like strings: pieces joined in order.' })),
    q((l, n) => scenario(l, n, { type: 'scenario_choice', topicId: 't-prompting', obj: 'Diagnose flat or wild images by the missing part.', prompt: 'Which mood words should you add?', scenario: 'You need a poster image for the school fair that feels sunny and happy. Which mood words should you add?', answers: ['Sunny, cheerful, bright colors', 'Dark, stormy, mysterious', 'No mood words needed'], correct: 0, consequences: ['Right - those mood words match the sunny, happy feeling you want.', 'Stormy and mysterious is the opposite mood of a fun fair.', 'Skipping mood is exactly how flat images happen.'], explanation: 'The mood words must match the feeling the poster needs.' })),
    q((l, n) => syntax(l, n, { type: 'correct_syntax', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'Which line builds the prompt string correctly?', answers: ['prompt = subject + ", " + style', 'prompt = subject - style', 'prompt = subject style ", "', '", " = subject + style'], correct: 0, explanation: 'Join the pieces with a comma and space between them.' })),
    q((l, n) => swipeCards(l, n, { type: 'swipe_cards', topicId: 't-prompting', obj: 'Diagnose flat or wild images by the missing part.', prompt: 'Strong image prompt or weak? Sort them.', leftLabel: 'Weak', rightLabel: 'Strong', cards: [['Names the style clearly', true], ["'Draw something nice'", false], ['Sets the time of day', true], ['Ten unrelated subjects at once', false], ['Describes the mood', true]], explanation: 'Strong prompts pin the four picture words; weak ones leave everything to chance.' })),
    q((l, n) => understandCode(l, n, { type: 'understand_code', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'Tap each highlighted piece to learn what it does.', code: 'parts = ["small brown dog", "cartoon style"]\nprint("A " + parts[0] + ", " + parts[1])', tokens: [
      { text: 'parts', kind: 'variable', note: 'A list holding the pieces of the image prompt.' },
      { text: '["small brown dog", "cartoon style"]', kind: 'value', note: 'Subject first, style second - the order you will join them.' },
      { text: 'parts[0]', kind: 'syntax', note: 'The first list item: the subject.' },
      { text: 'parts[1]', kind: 'syntax', note: 'The second list item: the style.' },
      { text: '+', kind: 'operator', note: 'Glues the strings together with the separators.' },
    ], explanation: 'The list keeps prompt pieces organized; joining builds the final prompt.' })),
    q((l, n) => orderSteps(l, n, { type: 'order_steps', topicId: 't-prompting', obj: 'Name the four picture words of an image prompt.', prompt: 'Arrange the image prompt build in order.', steps: ['Name the subject', 'Choose the style', 'Add key details', 'Set the mood'], correctOrder: [0, 1, 2, 3], explanation: 'Subject, style, details, mood: the four picture words in order.' })),
  ];
}

function buildL14(l, start) {
  let k = 0;
  const q = (s) => { const qn = start + k; k += 1; return s(l, qn); };
  return [
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: 't-prompting', obj: 'Diagnose the missing part of a weak prompt.', prompt: 'An answer came back generic and vague. First diagnosis?', answers: ['Missing specifics', 'Wrong app', 'Bad internet', 'Too many examples'], correct: 0, explanation: 'Generic results trace back to vague words in the prompt.' })),
    q((l, n) => wordBank(l, n, { type: 'word_bank', topicId: 't-prompting', obj: 'Apply the smallest edit that fixes it.', prompt: 'Complete the coach order.', sentence: 'Diagnose first, then apply the one-line ___.', bank: ['cure', 'price', 'joke', 'pause'], correct: 0, explanation: 'One targeted edit per diagnosis - that is the coach move.' })),
    q((l, n) => missing(l, n, { type: 'missing_code', topicId: 't-prompting', obj: 'Apply the smallest edit that fixes it.', prompt: 'Complete the rewrite that adds specifics.', code: 'prompt = "Write about dogs"\nprompt += " - ___ funny sentences about a tiny dog"\nprint(prompt)', answers: ['three', 'purple', 'deleted', 'zero'], correct: 0, explanation: 'The cure names what and how many: three funny sentences.' })),
    q((l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: 't-prompting', obj: 'Diagnose the missing part of a weak prompt.', prompt: 'Match each symptom to its cure. Tap a card on the left, then its match on the right.', left: ['Generic answer', 'Misses the audience', 'Wall of text', 'Conflicting rules'], right: ['add specifics', 'add who and why', 'request a shape', 'drop the impossible half'], pairs: [[0, 0], [1, 1], [2, 2], [3, 3]], explanation: 'Four symptoms, four one-line cures.' })),
    q((l, n) => trueFalse(l, n, { type: 'true_false', topicId: 't-prompting', obj: 'Apply the smallest edit that fixes it.', prompt: 'A coach changes one lever at a time when rewriting.', correct: true, explanation: 'One lever per round keeps the lesson learnable.' })),
    q((l, n) => predict(l, n, { type: 'predict_output', topicId: 't-prompting', obj: 'Apply the smallest edit that fixes it.', prompt: 'What does this program print?', code: 'def coach(prompt):\n    return prompt + " for Grade 8, 5 bullets"\nprint(coach("Explain photosynthesis"))', answers: ['Explain photosynthesis for Grade 8, 5 bullets', 'prompt for Grade 8, 5 bullets', 'Explain photosynthesis', 'coach for Grade 8'], correct: 0, explanation: 'coach appends the audience and format cure to the original task.' })),
    q((l, n) => picture(l, n, { type: 'picture_flashcard', topicId: 't-prompting', obj: 'Run the full checklist before sending.', prompt: 'Which habit matches the picture?', emoji: '🧭', caption: 'checklist before you send', scene: 'mint', answers: ['Prompt checklist', 'A password', 'A battery', 'A map app'], correct: 0, explanation: 'The compass is the checklist habit: five checks before any send.' })),
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: 't-prompting', obj: 'Run the full checklist before sending.', prompt: 'Which is the final step of the coach loop?', answers: ['Run the five-point checklist', 'Send immediately', 'Delete the draft', 'Start a new chat blindly'], correct: 0, explanation: 'Diagnose, rewrite, check: the checklist always comes last.' })),
    q((l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: 't-prompting', obj: 'Diagnose the missing part of a weak prompt.', prompt: 'Coach move or bad habit? Sort them.', buckets: [['coach', 'Coach move'], ['bad', 'Bad habit']], items: [['Name the missing part', 'coach'], ['Rewrite one lever at a time', 'coach'], ['Start a totally new request each time', 'bad'], ['Accept the first draft blindly', 'bad']], explanation: 'Coaches diagnose and make small edits; blind acceptance and restarts waste rounds.' })),
    q((l, n) => traceCode(l, n, { type: 'trace_code', topicId: 't-prompting', obj: 'Apply the smallest edit that fixes it.', prompt: 'Step through this program one line at a time and watch what changes.', code: 'def coach(prompt):\n    return prompt + " for Grade 8, 5 bullets"\nprint(coach("Explain photosynthesis"))', steps: [
      { line: 1, variables: { }, explanation: 'Line 1 defines coach, a function that rewrites prompts.' },
      { line: 2, variables: { return: '"Explain photosynthesis for Grade 8, 5 bullets"' }, explanation: 'Line 2 appends the cure: audience and format, nothing else changed.' },
      { line: 3, variables: { output: '"Explain photosynthesis for Grade 8, 5 bullets"' }, explanation: 'Line 3 calls coach and prints the rewritten prompt.', output: 'Explain photosynthesis for Grade 8, 5 bullets' },
    ], explanation: 'The cure is small and targeted: audience plus format, task untouched.' })),
    q((l, n) => scenario(l, n, { type: 'scenario_choice', topicId: 't-prompting', obj: 'Apply the smallest edit that fixes it.', prompt: "What is the smallest good edit?", scenario: "A friend's prompt just says 'make my report good'. What is the smallest good edit?", answers: ['Add task, audience and format: summarize my flood report in 5 bullets for classmates', 'Delete the prompt and start over', 'Add ten more words of praise'], correct: 0, consequences: ['Right - one edit adds the task, the audience and the shape.', "Starting over is not an edit - 'good' still means nothing.", 'Praise does not steer the model; missing parts do.'], explanation: "The smallest edit fills the missing parts: task, audience, format." })),
    q((l, n) => syntax(l, n, { type: 'correct_syntax', topicId: 't-prompting', obj: 'Apply the smallest edit that fixes it.', prompt: 'Which line appends the cure to the prompt?', answers: ['prompt == " for Grade 8, 5 bullets"', '" for Grade 8, 5 bullets" = prompt', 'prompt(" for Grade 8, 5 bullets")', 'prompt += " for Grade 8, 5 bullets"'], correct: 3, explanation: '+= appends the cure while keeping the original task.' })),
    q((l, n) => chatReply(l, n, { type: 'chat_reply', topicId: 't-prompting', obj: 'Diagnose the missing part of a weak prompt.', prompt: 'How do you coach them?', messages: [{ from: 'Classmate', text: "Best prompt ever: 'do my project'. Why is my result junk?" }], options: ["It's vague - name the project, audience and format", "AI is broken, try another tool", "Type it in capitals for better results"], correct: 0, consequences: ['Right - the diagnosis is vagueness: say what, for whom, in what shape.', 'The tool is fine; the prompt left every decision open.', 'Caps change nothing - specificity does the steering.'], explanation: 'Junk results usually trace to a two-word prompt: diagnose the vagueness.' })),
    q((l, n) => understandCode(l, n, { type: 'understand_code', topicId: 't-prompting', obj: 'Apply the smallest edit that fixes it.', prompt: 'Tap each highlighted piece to learn what it does.', code: 'def coach(prompt):\n    return prompt + " for Grade 8, 5 bullets"\nprint(coach("Explain photosynthesis"))', tokens: [
      { text: 'def coach(prompt):', kind: 'keyword', note: 'Defines a function named coach that takes the raw prompt.' },
      { text: 'return', kind: 'keyword', note: 'Hands back the rewritten prompt to the caller.' },
      { text: 'prompt + " for Grade 8, 5 bullets"', kind: 'value', note: 'The smallest cure: audience and format appended to the task.' },
      { text: 'coach("Explain photosynthesis")', kind: 'function', note: 'Calls the rewrite with the weak prompt as input.' },
    ], explanation: 'A coach function: weak prompt in, one-cure stronger prompt out.' })),
    q((l, n) => orderSteps(l, n, { type: 'order_steps', topicId: 't-prompting', obj: 'Run the full checklist before sending.', prompt: 'Arrange the coach loop in order.', steps: ['Read the weak answer', 'Name the missing part', 'Apply the smallest edit', 'Run the checklist'], correctOrder: [0, 1, 2, 3], explanation: 'Read, diagnose, fix, check: the full coach loop.' })),
  ];
}

const NEW_LESSON_BUILDERS = { 'l11-study-prompts': buildL11, 'l12-prompt-templates': buildL12, 'l13-image-prompts': buildL13, 'l14-capstone-prompt-coach': buildL14 };

// ---------------------------------------------------------------------------
// Apply appends
// ---------------------------------------------------------------------------
for (const [lessonId, builders] of Object.entries(appendsByLesson)) {
  const lesson = lessonById(lessonId);
  assert(lesson, `append target lesson missing: ${lessonId}`);
  if (!lesson) continue;
  let n = nextQNum(lesson);
  for (const build of builders) {
    lesson.questions.push(build(lesson, n));
    n += 1;
  }
}

// ---------------------------------------------------------------------------
// Apply new modules
// ---------------------------------------------------------------------------
const newModules = [
  {
    id: 'm3',
    title: 'Prompts for School and Life',
    description: 'Take prompting beyond demos: tutor-style study prompts you can trust, and reusable templates that keep results consistent.',
    accent: 'blue',
    lessons: ['l11-study-prompts', 'l12-prompt-templates'],
    objectives: ['Use AI as a study tutor without crossing the honesty line', 'Turn recurring prompts into reusable templates', 'Fill and fix template blanks with intention'],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: 't-prompting', count: 10 }] },
  },
  {
    id: 'm4',
    title: 'Your Prompt Playbook',
    description: 'Picture prompts for image tools, then the capstone: coach weak prompts with diagnosis, one-lever rewrites and a final checklist.',
    accent: 'lavender',
    lessons: ['l13-image-prompts', 'l14-capstone-prompt-coach'],
    objectives: ['Write image prompts with subject, style, details and mood', 'Diagnose weak prompts and apply one-line cures', 'Run the full pre-send checklist as a habit'],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: 't-prompting', count: 10 }] },
  },
];

for (const mod of newModules) {
  for (const lessonId of mod.lessons) {
    const spec = m3Lessons.concat(m4Lessons).find((s) => s.id === lessonId);
    assert(spec, `new lesson spec missing: ${lessonId}`);
    const lesson = {
      id: spec.id,
      moduleId: spec.moduleId,
      title: spec.title,
      subtitle: spec.subtitle,
      objectives: spec.objectives,
      intro: { body: spec.intro.body, code: spec.intro.code, output: spec.intro.output, cards: spec.intro.cards },
      questions: NEW_LESSON_BUILDERS[spec.id](spec, 1),
    };
    course.lessons.push(lesson);
  }
  course.modules.push(mod);
}

// ---------------------------------------------------------------------------
// Self-validation (mirrors tools/validate-courses.mjs for THIS course)
// ---------------------------------------------------------------------------
const wc = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
const CHOICE = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);
const INTERACTIVE_SET = new Set(['scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare', 'arrange_code', 'complete_code', 'debug_code', 'write_code', 'mini_challenge', 'match_pairs', 'sort_buckets', 'true_false', 'word_bank', 'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard']);
const ICONS = new Set(['book', 'school', 'bulb', 'options', 'cash', 'time', 'pulse', 'people', 'pricetag', 'cart', 'chatbubbles', 'briefcase', 'calculator', 'pie-chart', 'wallet', 'card', 'stats-chart', 'home', 'business', 'create', 'image', 'camera', 'videocam', 'document-text', 'megaphone', 'mic', 'layers', 'color-palette', 'flash', 'checkmark-circle', 'help-circle', 'information-circle', 'star', 'trophy', 'flag', 'map', 'compass', 'key', 'lock-open', 'rocket', 'thumbs-up', 'hand-left', 'git-branch', 'repeat', 'swap-horizontal', 'funnel', 'list', 'grid', 'cloud', 'globe', 'shield-checkmark', 'cube', 'build', 'hardware-chip', 'code-slash', 'terminal', 'search', 'speedometer', 'trending-up', 'trending-down', 'alert-circle', 'close-circle', 'calendar', 'person', 'ribbon', 'medal', 'sparkles', 'gift', 'heart', 'planet', 'scale', 'timer', 'eye', 'chatbox', 'clipboard', 'pencil', 'location', 'albums', 'archive']);

const seenQ = new Set();
const seenL = new Set();
for (const lesson of course.lessons) {
  assert(!seenL.has(lesson.id), `duplicate lesson id ${lesson.id}`);
  seenL.add(lesson.id);
  const mod = course.modules.find((m) => m.id === lesson.moduleId);
  assert(mod && mod.lessons.includes(lesson.id), `lesson ${lesson.id} not listed in module ${lesson.moduleId}`);
  let run = 0;
  let worst = 0;
  let inter = 0;
  for (const q of lesson.questions) {
    assert(!seenQ.has(q.id), `duplicate question id ${q.id}`);
    seenQ.add(q.id);
    assert(q.courseId === COURSE_ID && q.lessonId === lesson.id && q.moduleId === lesson.moduleId, `parent refs wrong on ${q.id}`);
    assert(q.topicId === 't-prompting', `bad topicId on ${q.id}`);
    assert(q.learningObjective && q.prompt && q.explanation, `empty core field on ${q.id}`);
    assert([1, 2, 3].includes(q.difficulty), `bad difficulty on ${q.id}`);
    assert(q.xp >= 10 && q.xp <= 20, `xp ${q.xp} out of 10-20 on ${q.id}`);
    const isNew = NEW_IDS.has(q.id);
    if (isNew) {
      assert(wc(q.prompt) <= 20, `prompt over 20-word target on ${q.id}`);
      assert(wc(q.explanation) <= 30, `explanation over 30 words on ${q.id}`);
    }
    if (CHOICE.has(q.type)) {
      run += 1;
      assert(q.answers.length === 4, `not 4 answers on ${q.id}`);
      if (isNew) assert(q.answers.every((a) => wc(a.text) <= 10), `answer over 10-word target on ${q.id}`);
      assert(q.answers.some((a) => a.id === q.correctAnswerId), `correctAnswerId mismatch on ${q.id}`);
    } else run = 0;
    worst = Math.max(worst, run);
    if (INTERACTIVE_SET.has(q.type)) inter += 1;
    if (q.type === 'word_bank') {
      assert((q.sentence.match(/___/g) ?? []).length === 1, `word_bank blank issue ${q.id}`);
      assert(wc(q.sentence) <= 14, `word_bank sentence long ${q.id}`);
      assert(q.bank.length >= 4 && q.bank.length <= 6, `word_bank bank size ${q.id}`);
      assert(q.correctWordIds.every((id) => q.bank.some((b) => b.id === id)), `word_bank correct id ${q.id}`);
    }
    if (q.type === 'picture_flashcard') {
      assert(q.answers.length >= 3 && q.answers.length <= 4, `picture answers ${q.id}`);
      assert(q.answers.every((a) => wc(a.text) <= 3), `picture answer words ${q.id}`);
      assert(['mint', 'lavender', 'yellow', 'coral', 'sky'].includes(q.scene), `picture scene ${q.id}`);
      assert(wc(q.caption ?? '') <= 8, `picture caption ${q.id}`);
      assert(q.answers.some((a) => a.id === q.correctAnswerId), `picture correct id ${q.id}`);
    }
    if (q.type === 'match_pairs') {
      assert(q.left.length >= 2 && q.left.length <= 4, `match_pairs left size ${q.id}`);
      assert(q.right.length === q.left.length && q.correctPairs.length === q.left.length, `match_pairs shape ${q.id}`);
    }
    if (q.type === 'sort_buckets') {
      assert(q.buckets.length >= 2 && q.buckets.length <= 3, `sort buckets ${q.id}`);
      assert(q.items.length >= 4 && q.items.length <= 6, `sort items ${q.id}`);
      const per = new Map();
      for (const it of q.items) per.set(it.bucketId, (per.get(it.bucketId) ?? 0) + 1);
      for (const [, n2] of per) assert(n2 >= 2, `bucket under 2 items ${q.id}`);
    }
    if (q.type === 'order_steps') {
      assert(q.steps.length >= 4 && q.steps.length <= 5, `steps size ${q.id}`);
      assert([...q.correctOrder].sort().join('|') === q.steps.map((s) => s.id).sort().join('|'), `correctOrder mismatch ${q.id}`);
    }
    if (q.type === 'scenario_choice') {
      assert(q.answers.length >= 3 && q.answers.length <= 4, `scenario answers ${q.id}`);
      for (const a of q.answers) assert(q.consequences[a.id], `missing consequence ${q.id}/${a.id}`);
      assert(q.answers.some((a) => a.id === q.correctAnswerId), `scenario correct ${q.id}`);
    }
    if (q.type === 'swipe_cards') {
      assert(q.cards.length >= 5 && q.cards.length <= 6, `swipe cards ${q.id}`);
      assert(q.leftLabel && q.rightLabel, `swipe labels ${q.id}`);
      assert(q.cards.every((c) => typeof c.correct === 'boolean'), `swipe flags ${q.id}`);
    }
    if (q.type === 'chat_reply') {
      assert(q.options.length === 3, `chat options ${q.id}`);
      assert(q.messages.length >= 1 && q.messages.length <= 3, `chat messages ${q.id}`);
      assert(q.options.some((o) => o.id === q.correctAnswerId), `chat correct ${q.id}`);
    }
    if (q.type === 'spot_the_issue') {
      const issues = q.chunks.filter((c) => c.isIssue).length;
      assert(q.chunks.length >= 3 && q.chunks.length <= 6, `spot chunks ${q.id}`);
      assert(issues >= 1 && issues < q.chunks.length, `spot issue count ${q.id}`);
    }
    if (q.type === 'true_false') assert(typeof q.correctAnswer === 'boolean', `tf flag ${q.id}`);
  }
  assert(inter / lesson.questions.length >= 0.4, `interactive coverage low on ${lesson.id}`);
  assert(worst <= 2, `choice run >2 on ${lesson.id}`);
  assert(lesson.questions.length >= 15 && lesson.questions.length <= 20, `question count off on ${lesson.id} (${lesson.questions.length})`);
  const cards = lesson.intro.cards;
  if (cards) {
    assert(cards.length >= 3 && cards.length <= 4, `card count on ${lesson.id}`);
    for (const c of cards) {
      assert(wc(c.text) <= 28, `card text long on ${lesson.id}`);
      assert(c.example === undefined || wc(c.example) <= 14, `card example long on ${lesson.id}`);
      assert(!c.icon || ICONS.has(c.icon), `card icon "${c.icon}" not whitelisted on ${lesson.id}`);
    }
  }
}

// New module exam blueprints: counts must fit the exam-legal bank.
for (const mod of course.modules) {
  const bank = mod.lessons.flatMap((lid) => course.lessons.find((l) => l.id === lid)?.questions ?? []);
  const legal = bank.filter((q) => !INTERACTIVE_SET.has(q.type));
  let sum = 0;
  for (const item of mod.exam.blueprint) {
    sum += item.count;
    const avail = legal.filter((q) => q.topicId === item.topicId).length;
    assert(item.count <= avail, `blueprint ${mod.id}/${item.topicId} wants ${item.count}, pool has ${avail}`);
  }
  assert(sum === mod.exam.questionCount, `blueprint sum != questionCount in ${mod.id}`);
  assert(mod.exam.questionCount <= legal.length, `exam wants more than legal pool in ${mod.id}`);
}

if (problems.length > 0) {
  console.error(`PATCH SELF-CHECK FAILED (${problems.length}):`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}

writeFileSync(FILE, JSON.stringify(course, null, 2) + '\n');
const totalQ = course.lessons.reduce((s, l) => s + l.questions.length, 0);
console.log(`prompt-engineering patched: ${course.modules.length} modules, ${course.lessons.length} lessons, ${totalQ} questions.`);
