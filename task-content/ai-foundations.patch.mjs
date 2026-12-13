#!/usr/bin/env node
/**
 * Task 1b-B content patch: ai-foundations.
 *
 * - Appends 3-6 Duolingo-style questions to EVERY existing lesson (ids continue
 *   the lesson's qN numbering; existing questions are never touched).
 * - Adds modules m4 "AI Around You" (l16, l17) and m5 "Think Like a Builder"
 *   (l18, l19), each new lesson carrying 15 questions + 4 learn cards.
 * - Self-validates with the same structural rules as tools/validate-courses.mjs
 *   before writing back (JSON.stringify(course, null, 2) + "\n").
 *
 * Run: node task-content/ai-foundations.patch.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const FILE = `${ROOT}data/courses/ai-foundations.json`;
const COURSE_ID = 'ai-foundations';
const course = JSON.parse(readFileSync(FILE, 'utf8'));

const problems = [];
const assert = (cond, msg) => { if (!cond) problems.push(msg); };

// ---------------------------------------------------------------------------
// Question builders (shapes copied from the existing course data)
// ---------------------------------------------------------------------------
const lessonById = (id) => course.lessons.find((l) => l.id === id);

/** Next free qN number for a lesson (continues existing numbering). */
function nextQNum(lesson) {
  let max = 0;
  for (const q of lesson.questions) {
    const m = /^q(\d+)$/.exec(q.id.slice(lesson.id.length + 1));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

function base(lesson, n, s) {
  const id = `${lesson.id}-q${n}`;
  NEW_IDS.add(id);
  return {
    id,
    courseId: COURSE_ID,
    moduleId: lesson.moduleId,
    lessonId: lesson.id,
    topicId: s.topicId,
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

/** Ids of questions created by this patch (word limits are only enforced on these). */
const NEW_IDS = new Set();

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
const T = { C: 't-ai-concepts', L: 't-ai-learning', R: 't-ai-responsibility' };

const appendsByLesson = {
  'l01-what-is-ai': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.C, obj: 'Explain what AI is and what it is not.', prompt: 'Complete the sentence about AI.', sentence: 'AI is software that learns from ___ instead of fixed rules.', bank: ['examples', 'robots', 'batteries', 'passwords'], correct: 0, explanation: 'AI programs improve by studying examples; ordinary software only follows exact rules a person wrote.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.C, obj: 'Explain what AI is and what it is not.', prompt: 'Which term matches the picture?', emoji: '🤖', caption: 'software that learns from examples', scene: 'mint', answers: ['Artificial intelligence', 'A computer chip', 'A battery pack', 'A password'], correct: 0, explanation: 'The robot stands for AI: software doing tasks we used to think needed human thinking.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.C, obj: 'Explain what AI is and what it is not.', prompt: 'AI is a robot brain with real feelings.', correct: false, explanation: 'AI is math and code running very fast - no feelings, no robot brain required.' }),
  ],
  'l02-ai-vs-ml': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.C, obj: 'Tell AI, machine learning and deep learning apart.', prompt: 'Complete the sentence about the three boxes.', sentence: 'Deep learning sits inside machine learning, and machine learning sits inside ___.', bank: ['AI', 'WiFi', 'Java', 'hardware'], correct: 0, explanation: 'The boxes nest: deep learning inside machine learning, machine learning inside the AI umbrella.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.C, obj: 'Tell AI, machine learning and deep learning apart.', prompt: 'Which term matches the picture?', emoji: '🧠', caption: 'layered networks, rich patterns', scene: 'lavender', answers: ['Deep learning', 'A calculator', 'A modem', 'A password'], correct: 0, explanation: "Layered networks are deep learning's signature - image and speech recognition run on them." }),
    (l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: T.C, obj: 'Explain what machine learning means.', prompt: 'Sort each item into its bucket. Tap an item, then the bucket it belongs to.', buckets: [['ml', 'Machine learning'], ['rules', 'Fixed rules only']], items: [['Learns behavior from examples', 'ml'], ['Deep learning with many layers', 'ml'], ['Prints Hello when word is hi', 'rules'], ['A calculator adding 2 + 2', 'rules']], explanation: 'Machine learning builds behavior from examples; fixed-rule software follows steps a person wrote.' }),
  ],
  'l03-learning-from-data': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.L, obj: 'Describe the learning loop: guess, measure, adjust.', prompt: 'Complete the learning loop.', sentence: 'The program guesses, measures its error, and ___ itself slightly.', bank: ['adjusts', 'deletes', 'downloads', 'restarts'], correct: 0, explanation: 'Learning is a loop: guess, check how wrong, adjust a little, repeat many times.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.L, obj: 'Explain why many examples are needed.', prompt: 'Which term matches the picture?', emoji: '📊', caption: 'thousands of examples teach the model', scene: 'sky', answers: ['Training data', 'A battery', 'A ringtone', 'A password'], correct: 0, explanation: 'Many examples of inputs and answers are what teach a machine learning program.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.L, obj: 'Describe the learning loop: guess, measure, adjust.', prompt: 'A model can improve without a person rewriting its rules.', correct: true, explanation: 'That is the point of learning from data: adjustments come from examples, not rewrites.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.L, obj: 'Describe the learning loop: guess, measure, adjust.', prompt: 'Match each part of learning to its meaning. Tap a card on the left, then its match on the right.', left: ['Training data', 'Guess', 'Error'], right: ['examples the model studies', "the model's first try", 'how wrong the guess was'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Data is the teacher, the guess is the attempt, and error measures how wrong it was.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: T.L, obj: 'Describe the learning loop: guess, measure, adjust.', prompt: 'What should the team do first?', scenario: 'A photo model calls every cat a dog. Following the learning loop, what should the team do first?', answers: ['Show it more labeled cat and dog examples', 'Delete the model and buy new phones', 'Rename all the cats to dogs'], correct: 0, consequences: ['Right - the loop learns from better examples: guess, measure error, adjust.', 'New phones do not teach the model anything; the examples are the teacher.', 'Wrong labels teach wrong patterns - the loop needs honest data.'], explanation: 'The loop needs better examples: guess, measure error, adjust - data drives the fix.' }),
  ],
  'l04-training-vs-using': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.L, obj: 'Separate the training phase from the using phase.', prompt: 'Complete the sentence about the two phases.', sentence: 'Using a trained model to answer is also called ___.', bank: ['inference', 'training', 'charging', 'rebooting'], correct: 0, explanation: 'Inference is the answering phase: one new input in, a fast prediction out, no changes.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.L, obj: 'Separate the training phase from the using phase.', prompt: 'Which phase matches the picture?', emoji: '📚', caption: 'the heavy study phase', scene: 'yellow', answers: ['Training', 'Inference', 'Charging', 'Printing'], correct: 0, explanation: 'Training sees many examples and takes the most computing power; it happens first.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.L, obj: 'Separate the training phase from the using phase.', prompt: 'You train once, then use the trained model many times.', correct: true, explanation: 'Training is the expensive one-time study phase; using the result is fast and repeatable.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.L, obj: 'Separate the training phase from the using phase.', prompt: 'Match each term to its phase. Tap a card on the left, then its match on the right.', left: ['Training', 'Inference', 'Weights'], right: ['study phase with many examples', 'fast prediction on one new input', 'numbers adjusted during training'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Train first, use many times; weights are what training actually tunes.' }),
    (l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: T.L, obj: 'Separate the training phase from the using phase.', prompt: 'Sort each item into its bucket. Tap an item, then the bucket it belongs to.', buckets: [['train', 'Training phase'], ['use', 'Using phase']], items: [['Takes the most computing power', 'train'], ['Model adjusts its own behavior', 'train'], ['Answers one new input quickly', 'use'], ['Model stays exactly the same', 'use']], explanation: 'Training studies and changes the model; inference answers fast without changing anything.' }),
  ],
  'l05-ai-everyday': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.C, obj: 'Recognize how AI appears in everyday apps.', prompt: 'Complete the sentence about your keyboard.', sentence: 'Your keyboard predicts the next ___ from millions of typed sentences.', bank: ['word', 'battery', 'price', 'password'], correct: 0, explanation: 'Next-word suggestion is a trained model predicting what you usually type.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.C, obj: 'Recognize how AI appears in everyday apps.', prompt: 'Which app matches the picture?', emoji: '🗺️', caption: 'predicts travel time from traffic', scene: 'sky', answers: ['Maps app', 'Calculator app', 'Clock app', 'Flashlight'], correct: 0, explanation: 'Travel-time prediction is a model trained on traffic patterns - a classic everyday AI feature.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.C, obj: 'Recognize how AI appears in everyday apps.', prompt: 'AI features only exist in robots and research labs.', correct: false, explanation: 'Maps, cameras, keyboards and shops all run trained models in everyday apps.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.C, obj: 'Recognize how AI appears in everyday apps.', prompt: 'Match each app feature to what it predicts. Tap a card on the left, then its match on the right.', left: ['Photo face grouping', 'Shop recommendations', 'Spam filter'], right: ['recognizes faces to sort pictures', 'predicts items you may want', 'learns from reported messages'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Each feature predicts something useful from learned examples - the shared recipe.' }),
    (l, n) => orderSteps(l, n, { type: 'order_steps', topicId: T.C, obj: 'Recognize how AI appears in everyday apps.', prompt: 'Arrange the recipe behind everyday AI features.', steps: ['Collect many examples', 'Train a model on them', 'Predict something useful', 'Improve with feedback over time'], correctOrder: [0, 1, 2, 3], explanation: 'Every everyday AI feature follows the recipe: examples, training, prediction, feedback.' }),
  ],
  'l06-data-and-labels': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.L, obj: 'Explain inputs, labels and labeled examples.', prompt: 'Complete the sentence about training examples.', sentence: 'Input plus label makes one ___ example.', bank: ['labeled', 'secret', 'rented', 'broken'], correct: 0, explanation: 'One labeled example is the input with its correct answer attached, like a photo plus dog.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.L, obj: 'Explain inputs, labels and labeled examples.', prompt: 'Which term matches the picture?', emoji: '🏷️', caption: 'the correct answer attached to input', scene: 'mint', answers: ['A label', 'A password', 'A receipt', 'A ringtone'], correct: 0, explanation: 'The label is the right answer attached to each training input, like dog or positive.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.L, obj: 'Explain inputs, labels and labeled examples.', prompt: 'If two people would label one photo differently, the model will be confused too.', correct: true, explanation: 'Clear, consistent labels matter: disagreement in labels becomes confusion in the model.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.L, obj: 'Explain inputs, labels and labeled examples.', prompt: 'Match each term to its meaning. Tap a card on the left, then its match on the right.', left: ['Input', 'Label', 'Training set'], right: ['what the model sees, like a photo', 'the correct answer attached to it', 'thousands of labeled examples'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Inputs are what the model sees; labels are answers; a training set is many of both.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: T.L, obj: 'Explain inputs, labels and labeled examples.', prompt: 'What is the best next move?', scenario: "Two helpers label street photos: one marks 'jeepney', the other 'bus', for the same photo. Best next move?", answers: ['Agree on clear labeling rules, then relabel', 'Keep both labels, the model will cope', 'Delete all the street photos'], correct: 0, consequences: ['Right - consistent labels first: disagreement teaches the model confusion.', 'Conflicting labels confuse the model exactly like they confuse people.', 'Throwing away good data wastes examples; fix the labels instead.'], explanation: 'Consistent labels first: disagreement teaches the model confusion, so fix the rules and relabel.' }),
  ],
  'l07-finding-patterns': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.L, obj: 'Describe weights in plain words.', prompt: 'Complete the sentence about patterns.', sentence: 'Strong patterns get large ___ tuned during training.', bank: ['weights', 'labels', 'screens', 'cables'], correct: 0, explanation: 'Weights are numbers in the model; training tunes them up for strong, reliable patterns.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.L, obj: 'Explain what a learned pattern is.', prompt: 'Which term matches the picture?', emoji: '🔍', caption: 'boils examples down to one pattern', scene: 'yellow', answers: ['Finding patterns', 'A password', 'A receipt', 'A battery'], correct: 0, explanation: 'A model compresses thousands of examples into the pattern they share.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.L, obj: 'Explain what a learned pattern is.', prompt: 'A model can use patterns that never appeared in its training data.', correct: false, explanation: 'The model only knows the patterns its training data contained - nothing else.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.L, obj: 'Explain what a learned pattern is.', prompt: 'Match each term to its meaning. Tap a card on the left, then its match on the right.', left: ['Compression', 'Weights', 'Feature'], right: ['boiling examples into one shared pattern', 'numbers holding pattern strength', 'a clue like floppy ears or fur'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Compression finds the shared pattern; features are the clues; weights say how strong each is.' }),
    (l, n) => orderSteps(l, n, { type: 'order_steps', topicId: T.L, obj: 'Explain what a learned pattern is.', prompt: 'Arrange the pattern steps in order.', steps: ['See many labeled examples', 'Tune weights for shared features', 'A new input arrives', 'Combine learned patterns into a prediction'], correctOrder: [0, 1, 2, 3], explanation: 'Examples tune the weights first; prediction combines them when new input arrives.' }),
    (l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: T.L, obj: 'Explain what a learned pattern is.', prompt: 'Which clues become strong patterns? Sort them.', buckets: [['strong', 'Strong pattern'], ['weak', 'Weak pattern']], items: [['Floppy ears appear in most dog photos', 'strong'], ['Fur shows up in nearly all dog photos', 'strong'], ['One photo has a red collar', 'weak'], ['A shadow crosses a single picture', 'weak']], explanation: 'Patterns shared by most examples get strong weights; one-off quirks stay weak.' }),
  ],
  'l08-neural-networks': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.L, obj: 'Describe neural networks in plain words.', prompt: 'Complete the sentence about networks.', sentence: 'A neural network is built from layers of tiny pattern ___.', bank: ['spotters', 'printers', 'chargers', 'folders'], correct: 0, explanation: "Each layer holds small pattern spotters; their combined clues become the network's answer." }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.L, obj: 'Describe neural networks in plain words.', prompt: 'Which term matches the picture?', emoji: '🪜', caption: 'layers combine simple clues', scene: 'lavender', answers: ['A neural network', 'A calculator', 'A battery', 'A password'], correct: 0, explanation: "Stacked layers are the network's shape: simple spotters first, bigger ideas later." }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.L, obj: 'Explain what layers do.', prompt: 'Deep learning means the network has many stacked layers.', correct: true, explanation: "'Deep' describes depth - many stacked layers that learn rich patterns." }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.L, obj: 'Explain what layers do.', prompt: 'Match each layer group to its job. Tap a card on the left, then its match on the right.', left: ['First layer', 'Middle layers', 'Last layer'], right: ['spots simple shapes or word clues', 'combine clues into bigger ideas', 'turns everything into an answer'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Simple to complex: early layers see edges and clues; later layers decide dog or cat.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: T.L, obj: 'Explain what layers do.', prompt: 'What is the likely cause?', scenario: "A network keeps calling Husky dogs 'wolves'. All its training photos were taken in snow. Likely cause?", answers: ['It learned the snowy background as the wolf pattern', 'Dogs and wolves are exactly identical', 'The layers are too simple to matter'], correct: 0, consequences: ['Right - it latched onto background clues, not animal features. Varied scenes fix this.', 'Dogs and wolves differ; the network just found the wrong clue to study.', 'Layers matter, but the real bug is what the examples taught it to spot.'], explanation: 'The network latched onto background clues, not dog features - a classic pattern mix-up.' }),
  ],
  'l09-overfitting': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.L, obj: 'Recognize overfitting and generalization.', prompt: 'Complete the sentence about overfitting.', sentence: 'Overfitting means the model ___ quirks of the exact training set.', bank: ['memorizes', 'deletes', 'downloads', 'ignores'], correct: 0, explanation: 'Memorized quirks ace practice but fail on new data; real patterns generalize.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.L, obj: 'Recognize overfitting and generalization.', prompt: 'Which term matches the picture?', emoji: '📄', caption: 'aced the practice sheet, failed the exam', scene: 'coral', answers: ['Overfitting', 'Generalizing', 'Charging', 'Downloading'], correct: 0, explanation: 'Perfect on studied examples, weak on new ones - the overfitting signature.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.L, obj: 'Explain why we test on unseen data.', prompt: 'Testing on data the model never studied gives an honest score.', correct: true, explanation: 'Unseen test data exposes memorization; a big score drop reveals overfitting.' }),
  ],
  'l10-measuring-predictions': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.L, obj: 'Compute and question accuracy.', prompt: 'Complete the definition.', sentence: 'Accuracy is the share of ___ predictions.', bank: ['correct', 'fast', 'random', 'longest'], correct: 0, explanation: 'Accuracy counts how often predictions match known labels - correct over total.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.L, obj: 'Compute and question accuracy.', prompt: 'Which term matches the picture?', emoji: '🧮', caption: 'scores predictions against known answers', scene: 'sky', answers: ['Measuring accuracy', 'A password', 'A ringtone', 'A wallpaper'], correct: 0, explanation: 'Scoring compares predictions with known answers to measure the model.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.L, obj: 'Explain why accuracy is not everything.', prompt: 'A wrong dog-breed guess and a wrong medical result matter equally.', correct: false, explanation: 'Mistakes differ in cost; a medical error can be serious, breed trivia is not.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.L, obj: 'Compute and question accuracy.', prompt: 'Match each scoring term to its meaning. Tap a card on the left, then its match on the right.', left: ['Accuracy', 'Test set', 'Costly mistake'], right: ['share of correct predictions', 'examples with known answers', 'a wrong call with real consequences'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Accuracy is one score; always ask what the mistake costs before trusting it.' }),
    (l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: T.L, obj: 'Explain why accuracy is not everything.', prompt: 'Sort these wrong predictions by their cost.', buckets: [['serious', 'Serious mistake'], ['small', 'Small mistake']], items: [['Medical test flags a healthy patient', 'serious'], ['Spam filter hides an urgent school email', 'serious'], ['Photo filter picks an odd tint', 'small'], ['Breed quiz says beagle, it is a pug', 'small']], explanation: 'Same accuracy number, different stakes - always weigh what each wrong prediction costs.' }),
  ],
  'l11-bias-in-data': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.R, obj: 'Explain how biased data leads to biased models.', prompt: 'Complete the fairness rule.', sentence: 'A model is never more fair than the ___ it learned from.', bank: ['data', 'price', 'battery', 'logo'], correct: 0, explanation: 'The model copies the world its examples describe; unbalanced data teaches unfair preference.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.R, obj: 'Explain how biased data leads to biased models.', prompt: 'Which term matches the picture?', emoji: '⚖️', caption: 'copies the world its examples describe', scene: 'coral', answers: ['Data bias', 'A battery', 'A password', 'A calculator'], correct: 0, explanation: 'Bias arrives through examples, not decisions - the data taught it.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.R, obj: 'Check a dataset for balance.', prompt: 'Balanced, varied, fairly collected examples are the main defense against bias.', correct: true, explanation: 'Fair data plus group-by-group testing before launch keeps models fairer.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.R, obj: 'Check a dataset for balance.', prompt: 'Match each term to its meaning. Tap a card on the left, then its match on the right.', left: ['Data bias', 'Balanced data', 'Fairness check'], right: ['unfairness copied from unbalanced examples', 'varied examples for every group', 'testing how each group is treated'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Bias is copied from data; balance and pre-launch group checks are the defenses.' }),
    (l, n) => orderSteps(l, n, { type: 'order_steps', topicId: T.R, obj: 'Check a dataset for balance.', prompt: 'Arrange the fairness defense in order.', steps: ['Collect varied examples for every group', 'Check who is missing from the data', 'Test how the model treats each group', 'Fix gaps, retrain and re-test'], correctOrder: [0, 1, 2, 3], explanation: 'Defense runs in order: varied data, missing-group checks, group tests, then fixes.' }),
  ],
  'l12-hallucinations': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.R, obj: 'Explain hallucinations and verify AI answers.', prompt: 'Complete the definition.', sentence: 'A hallucination sounds right but is simply ___.', bank: ['invented', 'verified', 'printed', 'shortened'], correct: 0, explanation: 'When real knowledge runs out, the model fills the gap with fluent, invented text.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.R, obj: 'Explain hallucinations and verify AI answers.', prompt: 'Which term matches the picture?', emoji: '🎭', caption: 'fluent, confident and wrong', scene: 'coral', answers: ['A hallucination', 'A fact-check', 'A password', 'A receipt'], correct: 0, explanation: 'Hallucinated answers sound confident and polished - exactly what makes them risky.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.R, obj: 'Verify AI answers before using them.', prompt: 'Treat every AI answer as a draft until you verify the facts.', correct: true, explanation: 'You are the fact-checker: confirm important claims against trusted sources.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.R, obj: 'Verify AI answers before using them.', prompt: 'Match each move to its meaning. Tap a card on the left, then its match on the right.', left: ['Hallucination', 'Verify', 'Show your reasoning'], right: ['confident but invented answer', 'check facts with trusted sources', 'ask the model to expose its steps'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Name the risk, then defend: verification and visible reasoning catch invented answers.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: T.R, obj: 'Verify AI answers before using them.', prompt: 'What should the group do?', scenario: "An AI gives your group a history date that no textbook lists. The answer sounds very confident. What now?", answers: ['Check the date in the textbook before using it', 'Use it, confidence means correct', 'Swap it for a nicer-looking date'], correct: 0, consequences: ['Right - verification catches hallucinations before they reach your report.', 'Confidence is not correctness; fluent invented answers sound sure.', 'Guessing another date invents history too - check a trusted source.'], explanation: 'Confidence is not correctness - hallucinations sound sure. Verify against trusted sources first.' }),
  ],
  'l13-privacy': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.R, obj: 'Recognize data that must stay private.', prompt: 'Complete the privacy habit.', sentence: 'Treat prompts like ___, not diaries: assume they can be stored.', bank: ['postcards', 'novels', 'recipes', 'tickets'], correct: 0, explanation: 'What you type can be stored or reviewed later, so share like a postcard.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.R, obj: 'Recognize data that must stay private.', prompt: 'Which habit matches the picture?', emoji: '🔒', caption: 'never paste secrets into prompts', scene: 'sky', answers: ['Privacy care', 'A battery', 'A ringtone', 'A receipt'], correct: 0, explanation: 'Passwords, bank details and addresses never belong in a prompt.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.R, obj: 'Apply the safe-paste checklist.', prompt: 'Sharing the minimum needed for the task is good privacy hygiene.', correct: true, explanation: 'Share less: remove names and numbers that the task does not need.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.R, obj: 'Apply the safe-paste checklist.', prompt: 'Match each checklist move to its items. Tap a card on the left, then its match on the right.', left: ['Never paste', 'Remove', 'Check first'], right: ['passwords, bank details, full addresses', 'names and numbers you do not need', "the tool's data rules"], pairs: [[0, 0], [1, 1], [2, 2]], explanation: "The habit: skip secrets, trim extras, read the tool's data rules before sensitive work." }),
    (l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: T.R, obj: 'Recognize data that must stay private.', prompt: 'Which lines are safe to type into an AI tool? Sort them.', buckets: [['safe', 'Safe to type'], ['never', 'Never type']], items: [['Help me summarize this public story', 'safe'], ['My favorite subject is science', 'safe'], ['My password is 123456', 'never'], ['Our bank account number is 1234567890', 'never']], explanation: 'Public or invented details are fine; passwords, accounts and addresses never go in.' }),
  ],
  'l14-human-in-the-loop': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.R, obj: 'Explain human-in-the-loop review.', prompt: 'Complete the division of labor.', sentence: 'The model drafts; the ___ judges before anything is sent.', bank: ['human', 'server', 'battery', 'robot'], correct: 0, explanation: 'Human in the loop means a person reviews output before it is sent, published or decided.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.R, obj: 'Explain human-in-the-loop review.', prompt: 'Which term matches the picture?', emoji: '👀', caption: 'a person reviews before it matters', scene: 'mint', answers: ['Human review', 'Full autopilot', 'A battery', 'A password'], correct: 0, explanation: 'The model drafts, the human judges - that division catches hallucinations and bias.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.R, obj: 'Route high-stakes output through review.', prompt: 'Responsibility transfers to the model once it drafts the answer.', correct: false, explanation: 'Responsibility never transfers to the model; the human reviewer stays accountable.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.R, obj: 'Route high-stakes output through review.', prompt: 'Match each term to its meaning. Tap a card on the left, then its match on the right.', left: ['Human in the loop', 'Draft', 'Escalate'], right: ['a person reviews before it matters', "the model's suggested output", 'send hard edge cases to a person'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Models suggest, people decide; the bigger the consequence, the more review it deserves.' }),
    (l, n) => orderSteps(l, n, { type: 'order_steps', topicId: T.R, obj: 'Route high-stakes output through review.', prompt: 'Arrange the review loop in order.', steps: ['Model drafts the answer', 'Human reads and checks facts', 'Fix or reject the problems', 'Human approves and sends'], correctOrder: [0, 1, 2, 3], explanation: 'Draft, review, fix, approve: the loop that keeps AI output responsible.' }),
  ],
  'l15-capstone-evaluate': [
    (l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.R, obj: 'Apply the four evaluation checks.', prompt: 'Complete the four checks.', sentence: 'The four checks: accurate, reasoning shown, fair, and nothing ___ shared.', bank: ['private', 'funny', 'colorful', 'cheap'], correct: 0, explanation: 'Accuracy, shown reasoning, fairness, privacy: run all four before using an AI answer.' }),
    (l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.R, obj: 'Evaluate an AI answer end to end.', prompt: 'Which role matches the picture?', emoji: '🕵️', caption: 'judge the answer like a reviewer', scene: 'yellow', answers: ['AI reviewer', 'A robot', 'A password', 'A receipt'], correct: 0, explanation: 'An AI reviewer checks claims, reasoning, fairness and risk before trusting output.' }),
    (l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.R, obj: 'Apply the four evaluation checks.', prompt: 'An AI reviewer runs the four checks: accuracy, reasoning, fairness, privacy.', correct: true, explanation: 'Those four questions turn a user into a reviewer.' }),
    (l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.R, obj: 'Apply the four evaluation checks.', prompt: 'Match each check to how you run it. Tap a card on the left, then its match on the right.', left: ['Is it accurate?', 'Is the reasoning shown?', 'Is it fair?', 'Is anything risky?'], right: ['compare claims with trusted sources', 'ask the model to explain its steps', 'watch for bias against any group', 'look for private or unsafe details'], pairs: [[0, 0], [1, 1], [2, 2], [3, 3]], explanation: 'Four questions, one pass: accuracy, reasoning, fairness, risk.' }),
    (l, n) => scenario(l, n, { type: 'scenario_choice', topicId: T.R, obj: 'Decide: use, edit or reject an answer.', prompt: 'What is your best advice?', scenario: "Your classmate plans to post the AI's science answer untouched. You have two minutes. Best advice?", answers: ['Run the four checks, then edit what fails', 'Post it, AI is always right', "Post it with 'AI wrote this' as the only edit"], correct: 0, consequences: ['Right - a fast review pass catches invented or unfair content before it spreads.', 'AI answers are drafts; posting unchecked risks hallucinations going public.', 'A label is honest but does not fix wrong claims - still run the checks.'], explanation: 'Reviewing takes minutes and catches invented or unfair content before it spreads.' }),
  ],
};

// ---------------------------------------------------------------------------
// NEW MODULES + LESSONS (m4, m5)
// ---------------------------------------------------------------------------
const m4Lessons = [
  {
    id: 'l16-ai-in-your-phone',
    moduleId: 'm4',
    title: 'AI in Your Phone',
    subtitle: 'Spot trained models in the apps you already use.',
    objectives: ['Spot AI features in everyday apps', 'Explain what each feature predicts', 'Tell AI features apart from plain settings'],
    intro: {
      body: 'AI is not just in labs - it is in your pocket. Autocorrect and keyboard suggestions learn from millions of typed sentences. Photo apps group faces and places so you can search your gallery. Maps predicts travel time from live traffic patterns, and spam filters learn from messages people report. Voice assistants turn spoken words into commands. Every one of them follows the recipe you already know: collect examples, train a model, predict something useful. Spotting that recipe in daily apps tells you which features truly learn and which are just fixed settings.',
      code: 'photo = camera.capture()\nlabel = model.predict(photo)\nprint(label)',
      output: 'a dog at the beach',
      cards: [
        { text: 'Your keyboard and autocorrect learn from millions of typed sentences to suggest your next word.', icon: 'create', example: "Type 'Salamat p' and it suggests 'po'." },
        { text: 'Photo apps group faces and places so you can search your gallery by who or where.', icon: 'image', example: "Search 'beach' and old trips appear." },
        { text: 'Maps predicts travel time from live traffic; spam filters learn from messages people report.', icon: 'map', example: 'ETA turns red when traffic builds.' },
        { text: 'Every feature follows one recipe: collect examples, train a model, predict something useful.', icon: 'hardware-chip', example: 'Same recipe, different app.' },
      ],
    },
  },
  {
    id: 'l17-pick-the-right-tool',
    moduleId: 'm4',
    title: 'Pick the Right Tool',
    subtitle: 'AI helps most on fuzzy tasks with honest stakes.',
    objectives: ['Choose AI for fuzzy, example-rich tasks', 'Prefer plain rules for exact tasks', 'Match human review to the stakes'],
    intro: {
      body: 'AI is powerful, but it is not always the right tool. A calculator adds exactly, and a fixed rule works offline for free. AI earns its keep on fuzzy tasks: understanding messy handwriting, recommending songs, answering free-form questions. Choosing well means asking three questions: Is the task fuzzy or exact? Do we have good examples to learn from? What happens if the prediction is wrong? Exact tasks are cheaper and safer with plain rules. Fuzzy tasks with small mistakes suit AI - and when mistakes are serious, keep a human in the loop.',
      code: 'fuzzy = True\ntool = "ai model" if fuzzy else "plain rule"\nprint(tool)',
      output: 'ai model',
      cards: [
        { text: 'Exact tasks like adding or sorting by date are cheaper and safer with plain fixed rules.', icon: 'calculator', example: 'A calculator never misadds 2 + 2.' },
        { text: 'Fuzzy tasks like messy handwriting or song recommendations are where AI shines.', icon: 'sparkles', example: 'Reading a doctor\u2019s handwriting needs learning.' },
        { text: 'Before choosing AI, ask: is the task fuzzy, do we have examples, what if it is wrong?', icon: 'help-circle', example: 'Three questions, one clear choice.' },
        { text: 'When a wrong prediction costs a lot, keep a human in the loop.', icon: 'shield-checkmark', example: 'A person checks before it matters.' },
      ],
    },
  },
];

const m5Lessons = [
  {
    id: 'l18-good-training-data',
    moduleId: 'm5',
    title: 'Good Training Data',
    subtitle: 'Balanced, varied and honestly labeled examples.',
    objectives: ['Name the four marks of good training data', 'Spot what a dataset is missing', 'Fix datasets before training'],
    intro: {
      body: 'A model is only as good as its examples. Good training data has four marks. Quantity: enough examples for the pattern to appear. Variety: different lighting, accents and backgrounds, not one narrow slice. Accurate labels: every answer checked, because a wrong label teaches a wrong pattern. Balance: every group appears fairly, so the model does not favor the majority. Skip one mark and the model inherits the flaw - too few examples and it guesses, narrow variety and it fails on anything new, sloppy labels and it learns mistakes, unbalanced groups and it turns unfair. Data work decides everything.',
      code: 'examples = 50\nif examples < 1000:\n    print("collect more")\nelse:\n    print("start training")',
      output: 'collect more',
      cards: [
        { text: 'Quantity means enough examples for the pattern to actually appear.', icon: 'stats-chart', example: '50 photos cannot teach every breed.' },
        { text: 'Variety means different lighting, accents and backgrounds - not one narrow slice.', icon: 'color-palette', example: 'Add rainy-day and night photos too.' },
        { text: 'Accurate labels teach true patterns; a wrong label teaches a wrong pattern.', icon: 'checkmark-circle', example: 'Check every label twice.' },
        { text: 'Balance means every group appears fairly, so the model stays fair.', icon: 'scale', example: 'Both markets, both neighborhoods.' },
      ],
    },
    questions: 'l18',
  },
  {
    id: 'l19-capstone-ai-project',
    moduleId: 'm5',
    title: 'Capstone: Plan an AI Project',
    subtitle: 'From fuzzy problem to checked prediction.',
    objectives: ['Order the five moves of a small AI project', 'Score a model honestly on unseen data', 'Keep humans responsible for outcomes'],
    intro: {
      body: 'Time to use the whole toolkit. A small AI project runs in five moves. Pick a fuzzy problem worth solving, like predicting which jeepney route gets crowded. Collect balanced, varied examples with checked labels. Train the model and watch its error drop. Test on data it never saw and score it honestly. Finally, decide how humans stay in the loop: who reviews wrong predictions, and who is responsible when it matters? A project that skips a move fails in that exact spot. Plan all five and even a small project can be trusted.',
      code: 'train, test = split(examples)\nmodel = train_model(train)\nprint(model.score(test))',
      output: '0.86',
      cards: [
        { text: 'Start from a fuzzy problem worth predicting, not exact math a calculator already does.', icon: 'compass', example: 'Which route gets crowded today?' },
        { text: 'Collect balanced examples with checked labels, then train and watch the error drop.', icon: 'stats-chart', example: 'Error falling means it is learning.' },
        { text: 'Test on data the model never studied and score it honestly.', icon: 'clipboard', example: 'The test set stays sealed until scoring.' },
        { text: 'Decide who reviews wrong predictions - responsibility stays with people.', icon: 'shield-checkmark', example: 'A human checks every flag-up.' },
      ],
    },
  },
];

// ---------------------------------------------------------------------------
// Question factories for the new lessons
// ---------------------------------------------------------------------------
function buildL16(l, start) {
  let k = 0;
  const q = (s) => { const qn = start + k; k += 1; return s(l, qn); };
  return [
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: T.C, obj: 'Spot AI features in everyday apps.', prompt: 'Which phone feature most clearly uses a trained model?', answers: ['Keyboard suggesting your next word', 'An alarm ringing at 6:00', 'A brightness slider', 'A calculator summing prices'], correct: 0, explanation: 'Suggestions come from a model trained on typed sentences; the rest are fixed rules.' })),
    q((l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.C, obj: 'Spot AI features in everyday apps.', prompt: 'Complete the sentence about maps.', sentence: 'Maps predicts your ___ time from live traffic patterns.', bank: ['travel', 'battery', 'screen', 'load'], correct: 0, explanation: 'Travel-time prediction is a model trained on traffic patterns.' })),
    q((l, n) => missing(l, n, { type: 'missing_code', topicId: T.C, obj: 'Explain what each feature predicts.', prompt: 'Complete the line so the prediction lands in label.', code: 'photo = camera.capture()\n___ = model.predict(photo)\nprint(label)', answers: ['label', 'model', 'photo', 'print'], correct: 0, explanation: 'Store the prediction in label, then print it - same shape as the models you traced.' })),
    q((l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.C, obj: 'Explain what each feature predicts.', prompt: 'Match each app feature to what it predicts. Tap a card on the left, then its match on the right.', left: ['Keyboard suggestions', 'Face grouping', 'Spam filter'], right: ['predicting your next word', 'recognizing faces in photos', 'learning from reported messages'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Each feature predicts something useful from examples it learned.' })),
    q((l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.C, obj: 'Tell AI features apart from plain settings.', prompt: 'A brightness slider is a trained AI model.', correct: false, explanation: 'A slider follows a fixed rule you set - no examples, no learning.' })),
    q((l, n) => predict(l, n, { type: 'predict_output', topicId: T.C, obj: 'Spot AI features in everyday apps.', prompt: 'What does this program print?', code: 'app = "Maps"\nfeature = "travel time"\nprint(app + " predicts " + feature)', answers: ['Maps predicts travel time', 'app predicts feature', '"Maps" predicts "travel time"', 'Maps+predicts+travel time'], correct: 0, explanation: 'The pieces join with spaces exactly as written: Maps predicts travel time.' })),
    q((l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.C, obj: 'Spot AI features in everyday apps.', prompt: 'Which term matches the picture?', emoji: '⌨️', caption: 'suggests your next word', scene: 'sky', answers: ['Keyboard suggestions', 'A calculator', 'A wallpaper', 'A ringtone'], correct: 0, explanation: 'Next-word suggestions are a trained model at work.' })),
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: T.C, obj: 'Explain what each feature predicts.', prompt: 'What does a spam filter mainly learn from?', answers: ['Messages people report as spam', 'The phone battery level', 'Your screen brightness', 'The weather forecast'], correct: 0, explanation: 'Reports teach the filter which patterns people consider spam.' })),
    q((l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: T.C, obj: 'Tell AI features apart from plain settings.', prompt: 'AI feature or plain setting? Sort them.', buckets: [['ai', 'AI feature'], ['setting', 'Plain setting']], items: [['Next-word suggestions', 'ai'], ['Face grouping in photos', 'ai'], ['Turning WiFi on', 'setting'], ['Setting an alarm', 'setting']], explanation: 'AI features learn from examples; plain settings follow fixed rules.' })),
    q((l, n) => traceCode(l, n, { type: 'trace_code', topicId: T.C, obj: 'Explain what each feature predicts.', prompt: 'Step through this program one line at a time and watch what changes.', code: 'photo = camera.capture()\nlabel = model.predict(photo)\nprint(label)', steps: [
      { line: 1, variables: { photo: 'the new photo' }, explanation: 'Line 1 captures a photo - this is the fresh input for the model.' },
      { line: 2, variables: { photo: 'the new photo', label: '"a dog at the beach"' }, explanation: 'Line 2 asks the trained model to predict what the photo shows.' },
      { line: 3, variables: { photo: 'the new photo', label: '"a dog at the beach"' }, explanation: 'Line 3 prints the label, so the screen shows a dog at the beach.', output: 'a dog at the beach' },
    ], explanation: 'One input in, one prediction out - inference, exactly like the training-vs-using lesson.' })),
    q((l, n) => scenario(l, n, { type: 'scenario_choice', topicId: T.C, obj: 'Tell AI features apart from plain settings.', prompt: 'What should you tell your friend?', scenario: "Your friend says: 'My alarm is AI - it's so smart to ring at 6.' What should you tell them?", answers: ['Alarms follow a fixed rule, no learning involved', 'Yes, the alarm learned from your sleep', 'Alarms use a model trained on clocks'], correct: 0, consequences: ['Right - a fixed 6:00 rule needs no examples and never improves from them.', 'No learning happens: the alarm rings because a rule says 6:00.', 'No model is involved; it is one written rule doing exactly its job.'], explanation: 'Fixed rules do exactly what they say; learning from examples is the AI part.' })),
    q((l, n) => syntax(l, n, { type: 'correct_syntax', topicId: T.C, obj: 'Explain what each feature predicts.', prompt: 'Which line asks a trained model for a prediction?', answers: ['photo == model.predict()', 'model.predict(label) = photo', 'predict(photo) = model(label)', 'label = model.predict(photo)'], correct: 3, explanation: 'The prediction is stored in a variable: label = model.predict(photo).' })),
    q((l, n) => swipeCards(l, n, { type: 'swipe_cards', topicId: T.C, obj: 'Tell AI features apart from plain settings.', prompt: 'Real AI feature or plain rule? Sort them.', leftLabel: 'Plain rule', rightLabel: 'AI feature', cards: [["Autocorrect fixing 'teh' from typed examples", true], ['Volume buttons changing loudness', false], ['Maps ETA updating from traffic patterns', true], ['Calculator showing 2 + 2 = 4', false], ['Voice assistant answering a spoken question', true]], explanation: 'Features that learn from examples are AI; fixed responses are plain rules.' })),
    q((l, n) => understandCode(l, n, { type: 'understand_code', topicId: T.C, obj: 'Explain what each feature predicts.', prompt: 'Tap each highlighted piece to learn what it does.', code: 'photo = camera.capture()\nlabel = model.predict(photo)\nprint(label)', tokens: [
      { text: 'photo', kind: 'variable', note: 'Holds the fresh input captured by the camera.' },
      { text: 'camera.capture()', kind: 'function', note: 'Takes the picture that the model will read.' },
      { text: 'model', kind: 'variable', note: 'The trained part of the app - it learned from many labeled photos.' },
      { text: '.predict(photo)', kind: 'function', note: 'Asks the model for its prediction on this one input.' },
      { text: 'label', kind: 'variable', note: 'Stores the prediction, like "a dog at the beach".' },
      { text: 'print()', kind: 'function', note: 'Shows the label on the screen.' },
    ], explanation: 'Capture, predict, show: the three-line shape behind countless app features.' })),
    q((l, n) => orderSteps(l, n, { type: 'order_steps', topicId: T.C, obj: 'Spot AI features in everyday apps.', prompt: 'Arrange the recipe every AI feature follows.', steps: ['Collect many examples', 'Train a model on them', 'Use it to predict', 'Improve with feedback'], correctOrder: [0, 1, 2, 3], explanation: 'Examples, training, prediction, feedback - the shared recipe.' })),
  ];
}

function buildL17(l, start) {
  let k = 0;
  const q = (s) => { const qn = start + k; k += 1; return s(l, qn); };
  return [
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: T.R, obj: 'Choose AI for fuzzy, example-rich tasks.', prompt: 'Which task fits AI best?', answers: ['Understanding messy handwriting on a form', 'Adding prices in a spreadsheet', 'Sorting files by date', 'Printing a receipt'], correct: 0, explanation: 'Messy handwriting is fuzzy - perfect for a model; the rest are exact tasks.' })),
    q((l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.R, obj: 'Prefer plain rules for exact tasks.', prompt: 'Complete the choosing rule.', sentence: 'For an exact task like adding numbers, a plain ___ is cheaper and safer.', bank: ['rule', 'robot', 'selfie', 'ringtone'], correct: 0, explanation: 'Exact tasks never need learning - fixed rules are cheaper and never guess.' })),
    q((l, n) => missing(l, n, { type: 'missing_code', topicId: T.R, obj: 'Prefer plain rules for exact tasks.', prompt: 'Complete the choice so exact tasks pick a plain rule.', code: 'fuzzy = False\nchoice = "ai model" if fuzzy else "___"\nprint(choice)', answers: ['plain rule', 'ai model', 'battery', 'cloud'], correct: 0, explanation: 'fuzzy is False, so the else side runs and picks the plain rule.' })),
    q((l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.R, obj: 'Match human review to the stakes.', prompt: 'Match each situation to its best tool. Tap a card on the left, then its match on the right.', left: ['Exact task', 'Fuzzy task', 'Serious stakes'], right: ['add prices in a spreadsheet', 'understand messy handwriting', 'keep a human in the loop'], pairs: [[0, 0], [1, 1], [2, 2]], explanation: 'Exact goes to rules, fuzzy to AI, and high stakes always keep a human check.' })),
    q((l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.R, obj: 'Choose AI for fuzzy, example-rich tasks.', prompt: 'AI is always the cheapest option for any job.', correct: false, explanation: 'Training and running models costs money and power; exact tasks do not need it.' })),
    q((l, n) => predict(l, n, { type: 'predict_output', topicId: T.R, obj: 'Prefer plain rules for exact tasks.', prompt: 'What does this program print?', code: 'fuzzy = True\ntool = "ai model" if fuzzy else "plain rule"\nprint(tool)', answers: ['ai model', 'plain rule', 'fuzzy', 'True'], correct: 0, explanation: 'fuzzy is True, so the if-side wins: ai model.' })),
    q((l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.R, obj: 'Prefer plain rules for exact tasks.', prompt: 'Which tool matches the picture?', emoji: '🧮', caption: 'exact math needs no learning', scene: 'yellow', answers: ['A calculator', 'A chatbot', 'A drone', 'A selfie stick'], correct: 0, explanation: 'Adding numbers is exact - a plain calculator beats any model.' })),
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: T.R, obj: 'Match human review to the stakes.', prompt: 'Which question should you ask before choosing AI?', answers: ['Is the task fuzzy and do we have examples?', 'Does AI look the most impressive?', 'Can AI replace every worker?', 'Is AI the most expensive option?'], correct: 0, explanation: 'Fuzziness and examples decide fit; cost and stakes decide safety.' })),
    q((l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: T.R, obj: 'Choose AI for fuzzy, example-rich tasks.', prompt: 'Good use of AI or better with plain rules? Sort them.', buckets: [['ai', 'Good use of AI'], ['rules', 'Better with rules']], items: [['Recommending songs from listening history', 'ai'], ['Understanding voice commands', 'ai'], ['Multiplying two numbers', 'rules'], ['Locking your phone with a PIN', 'rules']], explanation: 'Fuzzy predictions suit AI; exact, fixed behavior suits plain rules.' })),
    q((l, n) => traceCode(l, n, { type: 'trace_code', topicId: T.R, obj: 'Prefer plain rules for exact tasks.', prompt: 'Step through this program one line at a time and watch what changes.', code: 'fuzzy = False\ntool = "ai model" if fuzzy else "plain rule"\nprint(tool)', steps: [
      { line: 1, variables: { fuzzy: 'False' }, explanation: 'Line 1 marks the task as exact, not fuzzy.' },
      { line: 2, variables: { fuzzy: 'False', tool: '"plain rule"' }, explanation: 'The condition is False, so the else-side picks the plain rule.' },
      { line: 3, variables: { fuzzy: 'False', tool: '"plain rule"' }, explanation: 'Line 3 prints the chosen tool: plain rule.', output: 'plain rule' },
    ], explanation: 'The choice follows the task: exact work goes to plain rules.' })),
    q((l, n) => scenario(l, n, { type: 'scenario_choice', topicId: T.R, obj: 'Choose AI for fuzzy, example-rich tasks.', prompt: 'Which job should get the AI model?', scenario: 'A sari-sari store wants help: sum daily sales exactly, or predict which goods to stock next week. Which job should get the AI model?', answers: ['Predicting which goods to stock', 'Summing the daily sales', 'Both jobs need AI equally'], correct: 0, consequences: ['Right - stocking is fuzzy and learns from past sales; sums stay on a calculator.', 'Sums are exact; a calculator is cheaper and never wrong.', 'Split them: exact sums to rules, fuzzy stocking to AI.'], explanation: 'Fuzzy predictions with good past examples earn the model; exact sums do not.' })),
    q((l, n) => syntax(l, n, { type: 'correct_syntax', topicId: T.R, obj: 'Prefer plain rules for exact tasks.', prompt: 'Which line picks a tool based on fuzziness?', answers: ['tool == "ai" if fuzzy else "rule"', 'if tool = fuzzy then "ai"', '"ai" = tool else fuzzy "rule"', 'tool = "ai" if fuzzy else "rule"'], correct: 3, explanation: 'Assignment with a conditional expression: tool = value_if_true if condition else value_if_false.' })),
    q((l, n) => chatReply(l, n, { type: 'chat_reply', topicId: T.R, obj: 'Prefer plain rules for exact tasks.', prompt: "Classmate: 'Why not use AI for everything, even 2 + 2?'", messages: [{ from: 'Classmate', text: "Why not use AI for everything, even 2 + 2?" }], options: ['Exact tasks are cheaper and safer with plain rules', 'You are right, AI for everything', 'Only use AI on weekends'], correct: 0, consequences: ['Right - exact work never needs learning; save AI for fuzzy jobs.', 'AI for 2 + 2 wastes power and can even guess wrong.', 'Day of the week has nothing to do with task fit.'], explanation: 'Fit the tool to the task: exact to rules, fuzzy to AI, stakes to humans.' })),
    q((l, n) => understandCode(l, n, { type: 'understand_code', topicId: T.R, obj: 'Prefer plain rules for exact tasks.', prompt: 'Tap each highlighted piece to learn what it does.', code: 'fuzzy = False\ntool = "ai model" if fuzzy else "plain rule"\nprint(tool)', tokens: [
      { text: 'fuzzy', kind: 'variable', note: 'Marks whether the task needs learning (True) or is exact (False).' },
      { text: 'False', kind: 'value', note: 'An exact task: plain rules will do.' },
      { text: '"ai model" if fuzzy else "plain rule"', kind: 'syntax', note: 'A conditional expression: pick the AI only when the task is fuzzy.' },
      { text: 'tool', kind: 'variable', note: 'Stores whichever tool the condition chose.' },
      { text: 'print()', kind: 'function', note: 'Shows the chosen tool.' },
    ], explanation: 'One variable, one choice: the code mirrors the decision you learned to make.' })),
    q((l, n) => spotIssue(l, n, { type: 'spot_the_issue', topicId: T.R, obj: 'Match human review to the stakes.', prompt: 'Tap the flawed steps in this plan.', chunks: [
      ['Use AI to read handwritten survey forms', false],
      ['Use AI to add 2 + 2', true],
      ['Review AI stock predictions weekly', false],
      ['Trust AI stock picks blindly, no review', true],
    ], explanation: 'AI on exact math is wasted power, and skipping review on risky calls breaks the stakes rule.' })),
  ];
}

function buildL18(l, start) {
  let k = 0;
  const q = (s) => { const qn = start + k; k += 1; return s(l, qn); };
  return [
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: T.L, obj: 'Name the four marks of good training data.', prompt: 'Which training set teaches the best dog recognizer?', answers: ['5,000 photos of many breeds, places and lighting', '50 photos of one white dog', '5,000 blurry photos', '5,000 photos labeled at random'], correct: 0, explanation: 'Quantity, variety and honest labels together - the other sets each miss a mark.' })),
    q((l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.L, obj: 'Name the four marks of good training data.', prompt: 'Complete the balance mark.', sentence: '___ data gives every group a fair share of examples.', bank: ['Balanced', 'Secret', 'Expensive', 'Random'], correct: 0, explanation: 'Balance keeps the model from favoring whichever group appeared most.' })),
    q((l, n) => missing(l, n, { type: 'missing_code', topicId: T.L, obj: 'Spot what a dataset is missing.', prompt: 'Complete the quality check for unchecked labels.', code: 'label_checked = False\nquality = "trustworthy" if label_checked else "___"\nprint(quality)', answers: ['sloppy', 'perfect', 'fast', 'final'], correct: 0, explanation: 'Unchecked labels are sloppy - and sloppy labels teach wrong patterns.' })),
    q((l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.L, obj: 'Name the four marks of good training data.', prompt: 'Match each mark to its meaning. Tap a card on the left, then its match on the right.', left: ['Quantity', 'Variety', 'Accurate labels', 'Balance'], right: ['enough examples for the pattern to show', 'different lighting, accents, backgrounds', 'every answer checked', 'every group fairly represented'], pairs: [[0, 0], [1, 1], [2, 2], [3, 3]], explanation: 'Four marks: enough, varied, honest, fair.' })),
    q((l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.L, obj: 'Fix datasets before training.', prompt: 'A wrong label teaches the model a wrong pattern.', correct: true, explanation: 'Labels are the teacher\u2019s answers - wrong answers teach wrong lessons.' })),
    q((l, n) => predict(l, n, { type: 'predict_output', topicId: T.L, obj: 'Name the four marks of good training data.', prompt: 'What does this program print?', code: 'examples = 50\nif examples < 1000:\n    print("collect more")\nelse:\n    print("start training")', answers: ['collect more', 'start training', '50', '1000'], correct: 0, explanation: '50 is less than 1000, so the if-side prints collect more.' })),
    q((l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.L, obj: 'Name the four marks of good training data.', prompt: 'Which term matches the picture?', emoji: '📊', caption: 'many varied, balanced examples', scene: 'mint', answers: ['Training data', 'A password', 'A ringtone', 'A screen'], correct: 0, explanation: 'The chart of examples is the training data - the model\u2019s textbook.' })),
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: T.L, obj: 'Spot what a dataset is missing.', prompt: 'A face filter trained only on sunny photos fails at night. What is missing?', answers: ['Variety of lighting', 'A faster chip', 'More passwords', 'A longer filename'], correct: 0, explanation: 'All-sunny training lacks variety, so night scenes fall outside the learned pattern.' })),
    q((l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: T.L, obj: 'Fix datasets before training.', prompt: 'Good data habit or data flaw? Sort them.', buckets: [['good', 'Good data habit'], ['flaw', 'Data flaw']], items: [['Check each label twice', 'good'], ['One narrow group only', 'flaw'], ['Include rainy-day photos too', 'good'], ['Label photos unchecked while sleepy', 'flaw']], explanation: 'Checking and variety build trust; narrow slices and sloppy labels plant flaws.' })),
    q((l, n) => traceCode(l, n, { type: 'trace_code', topicId: T.L, obj: 'Name the four marks of good training data.', prompt: 'Step through this program one line at a time and watch what changes.', code: 'examples = 50\nif examples < 1000:\n    print("collect more")\nelse:\n    print("start training")', steps: [
      { line: 1, variables: { examples: '50' }, explanation: 'Line 1 counts the collected examples - only 50 so far.' },
      { line: 2, variables: { examples: '50' }, explanation: 'Line 2 checks the quantity mark: is 50 below 1000?' },
      { line: 3, variables: { examples: '50' }, explanation: 'Yes - the if-side runs and the screen shows collect more.', output: 'collect more' },
    ], explanation: 'The quantity mark is code: too few examples means collect more before training.' })),
    q((l, n) => scenario(l, n, { type: 'scenario_choice', topicId: T.L, obj: 'Fix datasets before training.', prompt: 'What should the team collect first?', scenario: 'A team is classifying sari-sari store receipts, but all 200 came from one city branch. What should they collect first?', answers: ['Receipts from many branches and regions', '200 more receipts from the same branch', 'Receipts from a different country only'], correct: 0, consequences: ['Right - variety across branches teaches a pattern that travels.', 'More of the same slice adds quantity but not variety.', 'A different country swings too far; match where the model will work.'], explanation: 'One narrow slice fails outside it - variety means many branches, accents and formats.' })),
    q((l, n) => syntax(l, n, { type: 'correct_syntax', topicId: T.L, obj: 'Fix datasets before training.', prompt: 'Which line attaches a label to an input correctly?', answers: ['example = [input photo label dog]', 'label.example(photo, "dog") = input', 'example(photo) -> label dog input', 'example = {"input": photo, "label": "dog"}'], correct: 3, explanation: 'A labeled example pairs the input with its answer in one dictionary.' })),
    q((l, n) => swipeCards(l, n, { type: 'swipe_cards', topicId: T.L, obj: 'Spot what a dataset is missing.', prompt: 'Healthy dataset or flawed dataset? Sort them.', leftLabel: 'Flawed', rightLabel: 'Healthy', cards: [['3,000 photos across 30 breeds', true], ['All photos taken on one sunny day', false], ['Labels double-checked by two people', true], ['Half the labels were guessed', false], ['Both urban and rural shops included', true]], explanation: 'Variety and checked labels make a dataset healthy; narrow slices and guesses plant flaws.' })),
    q((l, n) => understandCode(l, n, { type: 'understand_code', topicId: T.L, obj: 'Fix datasets before training.', prompt: 'Tap each highlighted piece to learn what it does.', code: 'example = {"input": photo, "label": "dog"}\ntraining_set.append(example)', tokens: [
      { text: 'example', kind: 'variable', note: 'One labeled example, ready to join the training set.' },
      { text: '{"input": photo, "label": "dog"}', kind: 'value', note: 'A dictionary pairing what the model sees with the right answer.' },
      { text: '"input"', kind: 'keyword', note: 'The key for what the model sees - here the photo.' },
      { text: '"label"', kind: 'keyword', note: 'The key for the correct answer - what training teaches.' },
      { text: 'training_set.append(example)', kind: 'function', note: 'Adds the labeled example to the growing training set.' },
    ], explanation: 'Input plus label makes one example; many examples make the training set.' })),
    q((l, n) => orderSteps(l, n, { type: 'order_steps', topicId: T.L, obj: 'Fix datasets before training.', prompt: 'Arrange the dataset build in order.', steps: ['Decide the question the model answers', 'Collect varied, balanced examples', 'Check and fix the labels', 'Split some aside for testing'], correctOrder: [0, 1, 2, 3], explanation: 'Question first, then varied data, honest labels, and a sealed test slice.' })),
  ];
}

function buildL19(l, start) {
  let k = 0;
  const q = (s) => { const qn = start + k; k += 1; return s(l, qn); };
  return [
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: T.L, obj: 'Order the five moves of a small AI project.', prompt: 'Which problem is a good AI project?', answers: ['Predicting which route gets crowded', 'Computing exact change for a fare', 'Storing files in a folder', 'Printing bus tickets'], correct: 0, explanation: 'Crowding is fuzzy and worth predicting; the rest are exact tasks for plain rules.' })),
    q((l, n) => wordBank(l, n, { type: 'word_bank', topicId: T.R, obj: 'Keep humans responsible for outcomes.', prompt: 'Complete the responsibility rule.', sentence: 'Decide early who ___ the model\u2019s predictions before they matter.', bank: ['reviews', 'pays', 'prints', 'deletes'], correct: 0, explanation: 'Human in the loop is planned from day one, not bolted on after failures.' })),
    q((l, n) => missing(l, n, { type: 'missing_code', topicId: T.L, obj: 'Score a model honestly on unseen data.', prompt: 'Complete the line so the score is honest.', code: 'train, test = split(examples)\nmodel = train_model(train)\nscore = model.score(___)\nprint(score)', answers: ['test', 'train', 'examples', 'model'], correct: 0, explanation: 'Score on the test set - data the model never studied - for an honest number.' })),
    q((l, n) => matchPairs(l, n, { type: 'match_pairs', topicId: T.L, obj: 'Order the five moves of a small AI project.', prompt: 'Match each project move to what it means. Tap a card on the left, then its match on the right.', left: ['Pick a fuzzy problem', 'Train', 'Test', 'Human in the loop'], right: ['worth predicting, not exact math', 'watch the error drop on examples', 'score on data it never saw', 'someone reviews wrong predictions'], pairs: [[0, 0], [1, 1], [2, 2], [3, 3]], explanation: 'Problem, training, honest testing, human review - the project skeleton.' })),
    q((l, n) => trueFalse(l, n, { type: 'true_false', topicId: T.R, obj: 'Keep humans responsible for outcomes.', prompt: 'Responsibility for a wrong prediction stays with the team, not the model.', correct: true, explanation: 'Models are tools; people own the decisions and the outcomes.' })),
    q((l, n) => predict(l, n, { type: 'predict_output', topicId: T.L, obj: 'Order the five moves of a small AI project.', prompt: 'What does this program print?', code: 'steps = ["collect", "train", "test"]\nprint(steps[-1])', answers: ['test', 'train', 'collect', '["collect", "train", "test"]'], correct: 0, explanation: 'steps[-1] is the last item of the list: test.' })),
    q((l, n) => picture(l, n, { type: 'picture_flashcard', topicId: T.R, obj: 'Keep humans responsible for outcomes.', prompt: 'Which term matches the picture?', emoji: '🛡️', caption: 'a person checks before it matters', scene: 'coral', answers: ['Human review', 'Auto-publish', 'A battery', 'A password'], correct: 0, explanation: 'The shield is the human check that keeps risky predictions responsible.' })),
    q((l, n) => mc(l, n, { type: 'multiple_choice', topicId: T.R, obj: 'Keep humans responsible for outcomes.', prompt: 'Your route model is wrong 2 mornings in 10. Best response?', answers: ['Add human review and collect more data', 'Publish it anyway, close enough', 'Blame the model and move on', 'Delete the whole project instantly'], correct: 0, explanation: 'Review catches wrong calls now; more data shrinks the error over time.' })),
    q((l, n) => sortBuckets(l, n, { type: 'sort_buckets', topicId: T.L, obj: 'Score a model honestly on unseen data.', prompt: 'Train step or test step? Sort them.', buckets: [['train', 'Train step'], ['test', 'Test step']], items: [['Model adjusts its weights', 'train'], ['Uses the examples it studies', 'train'], ['Scores on unseen data', 'test'], ['The honest check for generalizing', 'test']], explanation: 'Training studies and changes the model; testing judges it on fresh data.' })),
    q((l, n) => traceCode(l, n, { type: 'trace_code', topicId: T.R, obj: 'Keep humans responsible for outcomes.', prompt: 'Step through this review program one line at a time.', code: 'flag = model.predict(new_day)\nif flag:\n    print("human review")', steps: [
      { line: 1, variables: { flag: 'True' }, explanation: 'Line 1 asks the model to predict crowding; today it raises a flag.' },
      { line: 2, variables: { flag: 'True' }, explanation: 'Line 2 checks the flag - it is True, so the if-body runs.' },
      { line: 3, variables: { flag: 'True' }, explanation: 'Line 3 hands the flagged prediction to a person: human review.', output: 'human review' },
    ], explanation: 'Flagged predictions go to people - the loop that keeps the project responsible.' })),
    q((l, n) => scenario(l, n, { type: 'scenario_choice', topicId: T.R, obj: 'Keep humans responsible for outcomes.', prompt: 'What should you do first?', scenario: 'Your school\u2019s AI attendance predictor flags a student absent, but classmates saw her present. You are the reviewer. First move?', answers: ['Double-check the logs before any mark is recorded', 'Trust the model, it is usually right', 'Mark her absent to teach the model'], correct: 0, consequences: ['Right - people verify before consequences land; the model only suggests.', 'A wrong flag can cost her privileges - review exists for this.', 'Feeding wrong data on purpose corrupts the training set.'], explanation: 'The bigger the consequence, the more human review it deserves.' })),
    q((l, n) => syntax(l, n, { type: 'correct_syntax', topicId: T.L, obj: 'Score a model honestly on unseen data.', prompt: 'Which line scores on the test set?', answers: ['score = model.score(train)', 'model.score(test) = score', 'score(test) = model.train', 'score = model.score(test)'], correct: 3, explanation: 'Score with the test set and store the result in score.' })),
    q((l, n) => swipeCards(l, n, { type: 'swipe_cards', topicId: T.R, obj: 'Keep humans responsible for outcomes.', prompt: 'Trustworthy project habit or risky shortcut? Sort them.', leftLabel: 'Risky', rightLabel: 'Trustworthy', cards: [['Test set kept unseen until scoring', true], ['Trained on one neighborhood only', false], ['A human reviews every flag-up', true], ['Predictions auto-punish students', false], ['Team documents who is responsible', true]], explanation: 'Sealed tests, human review and clear ownership build trust; shortcuts plant risk.' })),
    q((l, n) => understandCode(l, n, { type: 'understand_code', topicId: T.R, obj: 'Keep humans responsible for outcomes.', prompt: 'Tap each highlighted piece to learn what it does.', code: 'flag = model.predict(new_day)\nif flag:\n    print("human review")', tokens: [
      { text: 'flag', kind: 'variable', note: 'Stores the model\u2019s prediction for the new day.' },
      { text: 'model.predict(new_day)', kind: 'function', note: 'Inference: one new input, one prediction, model unchanged.' },
      { text: 'if flag:', kind: 'keyword', note: 'Only flagged predictions need the extra check.' },
      { text: 'print("human review")', kind: 'function', note: 'Sends the case to a person before anything happens.' },
    ], explanation: 'The flag routes risky output to people - human in the loop as code.' })),
    q((l, n) => orderSteps(l, n, { type: 'order_steps', topicId: T.L, obj: 'Order the five moves of a small AI project.', prompt: 'Arrange the five moves of the project.', steps: ['Pick a fuzzy problem', 'Collect balanced examples', 'Train and watch the error', 'Test on unseen data', 'Keep humans in the loop'], correctOrder: [0, 1, 2, 3, 4], explanation: 'Problem, data, training, honest testing, human oversight - all five or it fails there.' })),
  ];
}

const NEW_LESSON_BUILDERS = { 'l16-ai-in-your-phone': buildL16, 'l17-pick-the-right-tool': buildL17, 'l18-good-training-data': buildL18, 'l19-capstone-ai-project': buildL19 };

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
    id: 'm4',
    title: 'AI Around You',
    description: 'Find the trained models hiding in your phone, and learn when AI is the right tool - and when a plain rule wins.',
    accent: 'blue',
    lessons: ['l16-ai-in-your-phone', 'l17-pick-the-right-tool'],
    objectives: ['Spot AI features in the apps you already use', 'Choose between AI and plain rules by task fit', 'Match the amount of human review to the stakes'],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: T.C, count: 5 }, { topicId: T.R, count: 5 }] },
  },
  {
    id: 'm5',
    title: 'Think Like a Builder',
    description: 'Judge training data like a practitioner, then plan a small AI project end to end - data, training, honest testing and human oversight.',
    accent: 'lavender',
    lessons: ['l18-good-training-data', 'l19-capstone-ai-project'],
    objectives: ['Name the four marks of good training data', 'Score a model honestly on unseen data', 'Plan a small AI project with human oversight'],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: T.L, count: 7 }, { topicId: T.R, count: 3 }] },
  },
];

const INTERACTIVE = new Set(['scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare', 'arrange_code', 'complete_code', 'debug_code', 'write_code', 'mini_challenge', 'match_pairs', 'sort_buckets', 'true_false', 'word_bank', 'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard']);

for (const mod of newModules) {
  // Build each lesson object: spec -> full lesson with generated questions.
  const lessonObjs = [];
  for (const lessonId of mod.lessons) {
    const spec = m4Lessons.concat(m5Lessons).find((s) => s.id === lessonId);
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
    lessonObjs.push(lesson);
    course.lessons.push(lesson);
  }
  course.modules.push(mod);
}

// ---------------------------------------------------------------------------
// Self-validation (mirrors tools/validate-courses.mjs for THIS course)
// ---------------------------------------------------------------------------
const wc = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
const CHOICE = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);
const ICONS = new Set(['book', 'school', 'bulb', 'options', 'cash', 'time', 'pulse', 'people', 'pricetag', 'cart', 'chatbubbles', 'briefcase', 'calculator', 'pie-chart', 'wallet', 'card', 'stats-chart', 'home', 'business', 'create', 'image', 'camera', 'videocam', 'document-text', 'megaphone', 'mic', 'layers', 'color-palette', 'flash', 'checkmark-circle', 'help-circle', 'information-circle', 'star', 'trophy', 'flag', 'map', 'compass', 'key', 'lock-open', 'rocket', 'thumbs-up', 'hand-left', 'git-branch', 'repeat', 'swap-horizontal', 'funnel', 'list', 'grid', 'cloud', 'globe', 'shield-checkmark', 'cube', 'build', 'hardware-chip', 'code-slash', 'terminal', 'search', 'speedometer', 'trending-up', 'trending-down', 'alert-circle', 'close-circle', 'calendar', 'person', 'ribbon', 'medal', 'sparkles', 'gift', 'heart', 'planet', 'scale', 'timer', 'eye', 'chatbox', 'clipboard', 'pencil', 'location', 'albums', 'archive']);
const TOPICS = new Set(['t-ai-concepts', 't-ai-learning', 't-ai-responsibility']);

// Global id uniqueness within this course.
const seenQ = new Set();
const seenL = new Set();
const allQ = [];
for (const lesson of course.lessons) {
  assert(!seenL.has(lesson.id), `duplicate lesson id ${lesson.id}`);
  seenL.add(lesson.id);
  const mod = course.modules.find((m) => m.id === lesson.moduleId);
  assert(mod && mod.lessons.includes(lesson.id), `lesson ${lesson.id} not listed in module ${lesson.moduleId}`);
  let run = 0;
  let worst = 0;
  let inter = 0;
  let mcCount = 0;
  for (const q of lesson.questions) {
    assert(!seenQ.has(q.id), `duplicate question id ${q.id}`);
    seenQ.add(q.id);
    allQ.push(q);
    assert(q.courseId === COURSE_ID && q.lessonId === lesson.id && q.moduleId === lesson.moduleId, `parent refs wrong on ${q.id}`);
    assert(TOPICS.has(q.topicId), `bad topicId on ${q.id}`);
    assert(q.learningObjective && q.prompt && q.explanation, `empty core field on ${q.id}`);
    assert([1, 2, 3].includes(q.difficulty), `bad difficulty on ${q.id}`);
    assert(q.xp >= 10 && q.xp <= 20, `xp ${q.xp} out of 10-20 on ${q.id}`);
    const isNew = NEW_IDS.has(q.id);
    if (isNew) {
      assert(wc(q.prompt) <= 28, `prompt over 28 words on ${q.id}`);
      assert(wc(q.prompt) <= 20, `prompt over 20-word target on ${q.id}`);
      assert(wc(q.explanation) <= 30, `explanation over 30 words on ${q.id}`);
      assert(q.learningObjective.length > 0, `empty learningObjective on ${q.id}`);
    }
    if (CHOICE.has(q.type)) {
      run += 1;
      assert(q.answers.length === 4, `not 4 answers on ${q.id}`);
      if (isNew) assert(q.answers.every((a) => wc(a.text) <= 10), `answer over 10-word target on ${q.id}`);
      assert(q.answers.some((a) => a.id === q.correctAnswerId), `correctAnswerId mismatch on ${q.id}`);
    } else run = 0;
    worst = Math.max(worst, run);
    if (INTERACTIVE.has(q.type)) inter += 1;
    if (q.type === 'multiple_choice') mcCount += 1;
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
  const legal = bank.filter((q) => !INTERACTIVE.has(q.type));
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
console.log(`ai-foundations patched: ${course.modules.length} modules, ${course.lessons.length} lessons, ${totalQ} questions.`);
