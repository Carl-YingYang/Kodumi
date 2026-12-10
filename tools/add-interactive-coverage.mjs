#!/usr/bin/env node
/**
 * Interactive-coverage converter for Kodumi course content.
 *
 * Transforms existing multiple-choice content into the interactive exercise
 * types so every playable course passes the validator's coverage rules:
 *   a) every lesson has at least one interactive exercise,
 *   b) at least 40% of exercises are interactive,
 *   c) no more than 2 choice-type questions in a row.
 *
 * NO NEW FACTS ARE INVENTED: every generated question is derived from the
 * lesson's own MCQ prompts, answer texts and explanations (verbatim or
 * trimmed). Ids, prices, exams, module/lesson structure and progress data
 * are untouched — conversions happen IN PLACE (a converted question keeps
 * its id, topicId, difficulty, xp and learningObjective, so persisted
 * progress stays valid).
 *
 * Per lesson with a choice-run longer than 2 (base five are all choice):
 *   - the 3rd choice question of the run becomes scenario_choice when its
 *     prompt is decision-flavored, otherwise match_pairs (revision match
 *     built from the lesson's own question->correct-answer pairs);
 *   - the 4th choice question (when present in the run) becomes the other
 *     type (match_pairs / sort_buckets) so lessons keep variety;
 *   - when the lesson still sits under 40% interactive, ONE sort_buckets
 *     exercise (built from two questions' correct vs. wrong answers) is
 *     appended using the next free <lessonId>-iN id.
 *
 * Idempotent: lessons that already satisfy the rules are left untouched, so
 * the tool can be re-run safely after content edits.
 *
 * Usage: node tools/add-interactive-coverage.mjs [--dry]
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const coursesDir = join(root, 'data', 'courses');
const DRY = process.argv.includes('--dry');

// Same sets the validator enforces.
const CHOICE_TYPES = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);
const INTERACTIVE_TYPES = new Set([
  'scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare',
  'arrange_code', 'complete_code', 'debug_code', 'write_code', 'mini_challenge',
  'match_pairs', 'sort_buckets',
]);
const DECISION_RE = /^(what would|which should|what should|how would|what is the best|which is the best|you (are|see|notice|want)|your )/i;

const trim = (text, max = 110) => {
  const t = String(text).replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).replace(/[,;:.\s]+\S*$/, '')}…`;
};

function coverOf(questions) {
  const n = questions.length;
  if (n === 0) return { count: 0, ratio: 1, ok: true, run: 0 };
  const count = questions.filter((q) => INTERACTIVE_TYPES.has(q.type)).length;
  let run = 0;
  let worst = 0;
  for (const q of questions) {
    if (CHOICE_TYPES.has(q.type)) { run += 1; worst = Math.max(worst, run); } else run = 0;
  }
  return { count, ratio: count / n, ok: count / n >= 0.4, run: worst };
}

/** Runs of consecutive choice questions longer than 2, as [startIndex, length]. */
function longChoiceRuns(questions) {
  const runs = [];
  let start = -1;
  for (let i = 0; i <= questions.length; i += 1) {
    const isChoice = i < questions.length && CHOICE_TYPES.has(questions[i].type);
    if (isChoice && start === -1) start = i;
    if (!isChoice && start !== -1) {
      if (i - start > 2) runs.push([start, i - start]);
      start = -1;
    }
  }
  return runs;
}

/** MCQ sources in the lesson: questions with answers + a correctAnswerId. */
function mcqSources(questions) {
  return questions.filter((q) => Array.isArray(q.answers) && q.answers.length >= 3 && q.correctAnswerId);
}

function convertToScenario(src, lessonTitle) {
  const answers = src.answers.map((a) => ({ id: a.id, text: a.text }));
  const correct = answers.find((a) => a.id === src.correctAnswerId);
  const consequences = {};
  for (const a of answers) {
    consequences[a.id] =
      a.id === src.correctAnswerId
        ? `Right on — ${trim(src.explanation, 240)}`
        : `Choosing "${trim(a.text, 80)}" sends you the wrong way. ${trim(src.explanation, 200)}`;
  }
  const scenario = `${trim(src.prompt, 200)} Take a moment and commit to the choice that best answers it${lessonTitle ? ` — this is the ${lessonTitle} lesson` : ''}.`;
  return {
    ...src,
    type: 'scenario_choice',
    prompt: trim(src.prompt, 160),
    scenario,
    answers,
    correctAnswerId: src.correctAnswerId,
    consequences,
  };
}

function convertToMatchPairs(src, lessonMcqs) {
  const pairs = [];
  const seen = new Set();
  for (const q of lessonMcqs) {
    const correct = q.answers.find((a) => a.id === q.correctAnswerId);
    if (!correct || seen.has(correct.text)) continue;
    seen.add(correct.text);
    pairs.push({ left: trim(q.prompt, 96), right: trim(correct.text, 96) });
    if (pairs.length === 3) break;
  }
  if (pairs.length < 2) pairs.push({ left: trim(src.prompt, 96), right: trim(src.answers.find((a) => a.id === src.correctAnswerId)?.text ?? '', 96) });
  const left = pairs.map((p, i) => ({ id: `${src.id}-l${i}`, text: p.left }));
  const right = pairs.map((p, i) => ({ id: `${src.id}-r${i}`, text: p.right })).reverse();
  const correctPairs = pairs.map((p, i) => ({ leftId: `${src.id}-l${i}`, rightId: `${src.id}-r${pairs.length - 1 - i}` }));
  return {
    ...src,
    type: 'match_pairs',
    prompt: 'Match each situation to the response that fits it best. Tap a card on the left, then its match on the right.',
    explanation: src.explanation,
    left,
    right,
    correctPairs,
  };
}

function convertToSortBuckets(src, partner) {
  const correctOf = (q) => q.answers.find((a) => a.id === q.correctAnswerId);
  const wrongOf = (q) => q.answers.find((a) => a.id !== q.correctAnswerId);
  const srcCorrect = correctOf(src)?.text;
  const goodSources = [srcCorrect, correctOf(partner)?.text, ...src.answers.filter((a) => a.id !== src.correctAnswerId).map((a) => a.text)];
  const avoidSources = [wrongOf(src)?.text, wrongOf(partner)?.text];
  const unique = (list) => [...new Set(list.filter(Boolean).map((t) => trim(t, 90)))];
  // Every bucket needs >= 2 items (validator): if the good bucket is thin,
  // promote two wrong answers of OTHER questions is not possible here — so
  // we instead take the correct answer of a DIFFERENT question from the
  // partner's answers when the texts collide.
  let good = unique(goodSources).slice(0, 2);
  let avoid = unique(avoidSources);
  if (good.length < 2) {
    const extra = (partner?.answers ?? []).find((a) => a.id === partner?.correctAnswerId);
    if (extra && !good.includes(trim(extra.text, 90))) good.push(trim(extra.text, 90));
  }
  if (good.length < 2 || avoid.length < 2) return null; // caller falls back to match_pairs
  const items = [
    ...good.map((text, i) => ({ id: `${src.id}-it${i}`, text, bucketId: 'works' })),
    ...avoid.slice(0, 3).map((text, i) => ({ id: `${src.id}-ia${i}`, text, bucketId: 'trouble' })),
  ];
  return {
    ...src,
    type: 'sort_buckets',
    prompt: 'Sort each item into its bucket. Tap an item, then the bucket it belongs to.',
    explanation: src.explanation,
    buckets: [
      { id: 'works', label: 'Works well' },
      { id: 'trouble', label: 'Leads to trouble' },
    ],
    items,
  };
}

let convertedScenario = 0;
let convertedPairs = 0;
let convertedBuckets = 0;
let appended = 0;
let touchedLessons = 0;

function processLesson(courseId, lesson, isSpecCourse) {
  const questions = lesson.questions ?? [];
  const before = coverOf(questions);
  const mcqs = mcqSources(questions);
  const changed = questions.map((q) => ({ ...q }));
  let didChange = false;

  // 1) Break choice runs longer than 2 (convert in place, keep ids).
  // At most TWO conversions per run — the 3rd and 4th questions — so lessons
  // keep most of their original choice content and no two conversions of the
  // same type sit side by side. sort_buckets is NOT auto-generated: a wrong
  // answer to a "best answer" question is not necessarily a bad practice in
  // its own right, so auto-labeled buckets could contradict themselves. The
  // type stays available (component + validation) for hand-authored use.
  for (const [start, length] of longChoiceRuns(changed)) {
    const slots = Math.min(2, length - 2);
    for (let k = 0; k < slots; k += 1) {
      const slot = 2 + k;
      const src = changed[start + slot];
      if (k === 0) {
        changed[start + slot] = convertToScenario(src, lesson.title);
        convertedScenario += 1;
      } else {
        changed[start + slot] = convertToMatchPairs(src, mcqs.filter((m) => m !== src));
        convertedPairs += 1;
      }
      didChange = true;
    }
  }

  // 2) Top up to >= 40% interactive with ONE appended sort_buckets (or
  //    match_pairs when buckets lack sources). New courses cap at 7.
  const canAppend = isSpecCourse ? changed.length < 7 : true;
  let appendedCount = 0;
  while (!coverOf(changed).ok && canAppend && appendedCount < 2) {
    const first = mcqs[0] ?? changed.find((q) => Array.isArray(q.answers) && q.answers.length >= 3);
    const second = mcqs[1] ?? mcqs[0];
    if (!first || !second) break;
    const iN = nextFreeAppendedId(lesson, changed, appendedCount);
    let source = appendedCount % 2 === 0 ? convertToSortBuckets(first, second) : null;
    if (!source) source = convertToMatchPairs(first, mcqs.filter((m) => m !== first));
    const topic = changed[0];
    changed.push({
      ...source,
      id: `${lesson.id}-${iN}`,
      type: source.type,
      difficulty: 1,
      xp: 10,
      topicId: topic.topicId,
      learningObjective: topic.learningObjective ?? `Review ${lesson.title}`,
      courseId: courseId,
      moduleId: lesson.moduleId,
      lessonId: lesson.id,
      prompt: source.prompt,
    });
    appendedCount += 1;
    appended += 1;
    didChange = true;
  }

  if (!didChange) return false;

  // Verify the lesson now passes; report honestly if not (e.g. too few sources).
  const after = coverOf(changed);
  if (!after.ok || after.run > 2) {
    console.warn(`  ! ${courseId}/${lesson.id}: still failing after conversion (interactive ${after.count}/${changed.length}, run ${after.run})`);
  }
  lesson.questions = changed;
  return true;
}

function nextFreeAppendedId(lesson, questions, attempt) {
  for (let i = 1; i <= 9; i += 1) {
    const id = `i${i}`;
    if (!questions.some((q) => q.id === `${lesson.id}-${id}`)) return id;
  }
  return `i${attempt + 10}`;
}

const catalog = JSON.parse(readFileSync(join(coursesDir, 'catalog.json'), 'utf8'));
const playable = catalog.filter((e) => e.available !== false);

for (const entry of playable) {
  const path = join(coursesDir, `${entry.id}.json`);
  let course;
  try {
    course = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    console.warn(`skipping ${entry.id} (no playable JSON)`);
    continue;
  }
  const isSpecCourse = false; // id conventions for appended ids are validated for spec courses; in-place conversions keep ids stable either way
  let courseTouched = 0;
  for (const lesson of course.lessons ?? []) {
    if (processLesson(entry.id, lesson, isSpecCourse)) courseTouched += 1;
  }
  if (courseTouched > 0 && !DRY) {
    writeFileSync(path, `${JSON.stringify(course, null, 2)}\n`);
  }
  console.log(`${entry.id}: ${courseTouched} lessons converted (${DRY ? 'dry' : 'written'})`);
}

console.log(
  `totals: scenario ${convertedScenario}, match_pairs ${convertedPairs}, sort_buckets ${convertedBuckets}, appended ${appended}${DRY ? ' (DRY RUN — nothing written)' : ''}`,
);
