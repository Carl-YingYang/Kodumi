#!/usr/bin/env node
/**
 * Validates the Kodumi multi-course content contract:
 *   data/courses/catalog.json
 *   data/courses/<courseId>.json for every available catalog entry
 *
 * Detects duplicate ids, missing references, invalid answer ids, empty prompts,
 * missing explanations, invalid module/lesson relationships, unsupported
 * exercise types, missing exam metadata and incorrect coverage assignments.
 *
 * Usage: node tools/validate-content.mjs    (exits non-zero on errors)
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const coursesDir = join(root, 'data', 'courses');

const VALID_TYPES = new Set([
  'multiple_choice',
  'predict_output',
  'missing_code',
  'correct_syntax',
  'find_error',
  'understand_code',
  'trace_code',
  'arrange_code',
  'complete_code',
  'debug_code',
  'write_code',
  'mini_challenge',
]);
const CHOICE_TYPES = new Set([
  'multiple_choice',
  'predict_output',
  'missing_code',
  'correct_syntax',
  'find_error',
]);
// Legacy accents (blue/lavender/mint/yellow/coral) map to muted hues at render time;
// new content should prefer the muted set directly.
const VALID_ACCENTS = new Set(['blue', 'lavender', 'mint', 'yellow', 'coral', 'teal', 'green', 'amber', 'orange', 'gray']);
const VALID_TOPICS = new Set([
  't-syntax', 't-print', 't-comments', 't-variables', 't-types', 't-operators',
  't-comparisons', 't-conditions', 't-booleans', 't-loops', 't-lists',
  't-functions', 't-debugging', 't-problem-solving',
]);
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;

const errors = [];
const warnings = [];

function err(msg) { errors.push(msg); }
function warn(msg) { warnings.push(msg); }

function checkEmoji(tag, value) {
  if (typeof value === 'string' && EMOJI_RE.test(value)) err(`${tag}: emojis are not allowed`);
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------
let catalog;
try {
  catalog = JSON.parse(readFileSync(join(coursesDir, 'catalog.json'), 'utf8'));
} catch (e) {
  console.error('FATAL: cannot parse catalog.json:', e.message);
  process.exit(1);
}
if (!Array.isArray(catalog) || catalog.length === 0) err('catalog.json must be a non-empty array');
const catalogIds = new Set();
for (const entry of catalog) {
  const tag = `catalog ${entry.id ?? '(no id)'}`;
  if (!entry.id || catalogIds.has(entry.id)) err(`${tag}: id missing or duplicated`);
  catalogIds.add(entry.id);
  if (!entry.title) err(`${tag}: title missing`);
  if (!entry.language) err(`${tag}: language missing`);
  if (!['beginner', 'intermediate', 'advanced'].includes(entry.difficulty)) err(`${tag}: invalid difficulty`);
  if (!entry.description || entry.description.length < 20) err(`${tag}: description too short`);
  if (!VALID_ACCENTS.has(entry.accent)) err(`${tag}: invalid accent`);
  if (typeof entry.icon !== 'string') err(`${tag}: icon missing`);
  if (typeof entry.available !== 'boolean') err(`${tag}: available must be boolean`);
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------
const globalQuestionIds = new Set();
const typeCounts = new Map();
let questionTotal = 0;
let coursesChecked = 0;

for (const entry of catalog) {
  if (!entry.available) continue; // Coming-soon entries have no content file yet.
  const file = join(coursesDir, `${entry.id}.json`);
  if (!existsSync(file)) {
    err(`catalog entry "${entry.id}" is available but ${entry.id}.json is missing`);
    continue;
  }
  let course;
  try {
    course = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    err(`${entry.id}: cannot parse JSON: ${e.message}`);
    continue;
  }
  coursesChecked++;
  const ctag = `course ${course.id}`;

  if (course.id !== entry.id) err(`${ctag}: course.id must match catalog id "${entry.id}"`);
  if (course.title !== entry.title) warn(`${ctag}: title differs from catalog title`);
  if (typeof course.description !== 'string' || course.description.length < 20) err(`${ctag}: description too short`);
  if (course.language !== entry.language) err(`${ctag}: language mismatch with catalog`);
  if (!['beginner', 'intermediate', 'advanced'].includes(course.difficulty)) err(`${ctag}: invalid difficulty`);
  if (!Array.isArray(course.objectives) || course.objectives.length < 3) err(`${ctag}: needs at least 3 course objectives`);
  checkEmoji(ctag, course.description);

  // ---- modules -------------------------------------------------------------
  const moduleIds = new Set();
  const moduleLessonRefs = new Map();
  if (!Array.isArray(course.modules) || course.modules.length === 0) {
    err(`${ctag}: must contain modules`);
  }
  for (const m of course.modules ?? []) {
    const tag = `${ctag} module ${m.id ?? '(no id)'}`;
    if (!m.id || moduleIds.has(m.id)) err(`${tag}: id missing or duplicated`);
    moduleIds.add(m.id);
    if (!m.title) err(`${tag}: title missing`);
    if (!m.description || m.description.length < 10) err(`${tag}: description too short`);
    if (!VALID_ACCENTS.has(m.accent)) err(`${tag}: accent invalid`);
    if (!Array.isArray(m.lessons) || m.lessons.length === 0) err(`${tag}: lessons list empty`);
    if (!Array.isArray(m.objectives) || m.objectives.length < 2) err(`${tag}: needs module objectives`);
    if (!m.exam) err(`${tag}: exam metadata missing (questionCount/durationMinutes/passScore/blueprint)`);
    else {
      const ex = m.exam;
      if (!Number.isInteger(ex.questionCount) || ex.questionCount < 5) err(`${tag}: exam.questionCount must be >= 5`);
      if (!Number.isInteger(ex.durationMinutes) || ex.durationMinutes < 5) err(`${tag}: exam.durationMinutes must be >= 5`);
      if (!(ex.passScore >= 50 && ex.passScore <= 95)) err(`${tag}: exam.passScore must be 50-95`);
      if (!Array.isArray(ex.blueprint) || ex.blueprint.length === 0) err(`${tag}: exam.blueprint empty`);
      else {
        let sum = 0;
        for (const b of ex.blueprint) {
          sum += b.count ?? 0;
          if (!VALID_TOPICS.has(b.topicId)) err(`${tag}: blueprint topic "${b.topicId}" invalid`);
          if (!Number.isInteger(b.count) || b.count < 1) err(`${tag}: blueprint count invalid for ${b.topicId}`);
        }
        if (sum !== ex.questionCount) {
          err(`${tag}: blueprint counts (${sum}) must sum to exam.questionCount (${ex.questionCount})`);
        }
      }
    }
    moduleLessonRefs.set(m.id, new Set(m.lessons ?? []));
  }

  // ---- lessons + questions -------------------------------------------------
  const lessonIds = new Set();
  const courseQuestionIds = new Set();
  const indexHistogram = new Map();

  if (!Array.isArray(course.lessons) || course.lessons.length === 0) err(`${ctag}: must contain lessons`);
  for (const l of course.lessons ?? []) {
    const tag = `${ctag} lesson ${l.id ?? '(no id)'}`;
    if (!l.id || lessonIds.has(l.id)) err(`${tag}: id missing or duplicated`);
    lessonIds.add(l.id);
    if (!moduleIds.has(l.moduleId)) err(`${tag}: moduleId "${l.moduleId}" is not a known module`);
    const refs = moduleLessonRefs.get(l.moduleId);
    if (refs && !refs.has(l.id)) err(`${tag}: not listed in module "${l.moduleId}".lessons`);
    if (!l.title) err(`${tag}: title missing`);
    if (!l.subtitle) err(`${tag}: subtitle missing`);
    if (!l.intro || typeof l.intro.body !== 'string' || l.intro.body.length < 40) err(`${tag}: intro.body too short`);
    if (l.intro?.output && !l.intro?.code) err(`${tag}: intro.output set but intro.code missing`);
    for (const v of [l.title, l.subtitle, l.intro?.body, l.intro?.code, l.intro?.output]) checkEmoji(tag, v);
    if (!Array.isArray(l.questions) || l.questions.length < 4) {
      err(`${tag}: needs at least 4 questions`);
      continue;
    }

    const typesInLesson = new Set();
    for (const q of l.questions) {
      questionTotal++;
      const qtag = `${ctag} question ${q.id || '(no id)'}`;
      if (!q.id || courseQuestionIds.has(q.id)) err(`${qtag}: id missing or duplicated within course`);
      if (globalQuestionIds.has(q.id)) err(`${qtag}: id duplicated across all courses`);
      courseQuestionIds.add(q.id);
      globalQuestionIds.add(q.id);
      if (q.lessonId !== l.id) err(`${qtag}: lessonId mismatch`);
      if (q.courseId !== course.id) err(`${qtag}: courseId mismatch`);
      if (!moduleIds.has(q.moduleId)) err(`${qtag}: moduleId unknown`);
      if (!VALID_TOPICS.has(q.topicId)) err(`${qtag}: topicId "${q.topicId}" invalid`);
      if (typeof q.learningObjective !== 'string' || q.learningObjective.length < 10) err(`${qtag}: learningObjective too short`);
      if (!VALID_TYPES.has(q.type)) err(`${qtag}: unsupported type "${q.type}"`);
      if (![1, 2, 3].includes(q.difficulty)) err(`${qtag}: difficulty must be 1, 2 or 3`);
      if (typeof q.prompt !== 'string' || q.prompt.length < 8) err(`${qtag}: prompt too short`);
      if (typeof q.explanation !== 'string' || q.explanation.length < 25) err(`${qtag}: explanation too short`);
      if (![10, 12, 15, 20].includes(q.xp)) err(`${qtag}: xp must be 10, 12, 15 or 20`);
      checkEmoji(qtag, q.prompt);
      checkEmoji(qtag, q.explanation);
      checkEmoji(qtag, q.code);
      typesInLesson.add(q.type);
      typeCounts.set(q.type, (typeCounts.get(q.type) ?? 0) + 1);

      if (typeof q.code === 'string') {
        for (const line of q.code.split('\n')) {
          if (line.length > 52) warn(`${qtag}: long code line (${line.length} chars)`);
        }
        if (/\beval\s*\(|\bexec\s*\(/.test(q.code)) err(`${qtag}: eval/exec forbidden in content`);
      }

      if (CHOICE_TYPES.has(q.type)) {
        if (!Array.isArray(q.answers) || q.answers.length < 3 || q.answers.length > 5) {
          err(`${qtag}: choice questions need 3-5 answers`);
        } else {
          const ids = new Set();
          for (const a of q.answers) {
            if (!a.id || ids.has(a.id)) err(`${qtag}: answer id missing or duplicated`);
            ids.add(a.id);
            if (typeof a.text !== 'string' || a.text.trim().length === 0) err(`${qtag}: empty answer text`);
            checkEmoji(qtag, a.text);
          }
          if (!ids.has(q.correctAnswerId)) err(`${qtag}: correctAnswerId does not match any answer id`);
          if (/all of the above/i.test(q.answers.map((a) => a.text).join(' '))) {
            err(`${qtag}: "All of the above" answers are not allowed`);
          }
          const correct = q.answers.find((a) => a.id === q.correctAnswerId);
          if (correct) {
            const idx = q.answers.indexOf(correct);
            indexHistogram.set(idx, (indexHistogram.get(idx) ?? 0) + 1);
          }
        }
        if (q.type === 'missing_code' && !(typeof q.code === 'string' && q.code.includes('___'))) {
          err(`${qtag}: missing_code must contain "___" in its code`);
        }
        if (q.type === 'predict_output' && typeof q.code !== 'string') {
          err(`${qtag}: predict_output requires a code snippet`);
        }
      } else if (q.type === 'understand_code') {
        if (typeof q.code !== 'string') err(`${qtag}: understand_code requires code`);
        if (!Array.isArray(q.tokens) || q.tokens.length < 3) err(`${qtag}: understand_code needs at least 3 tokens`);
        else {
          for (const t of q.tokens) {
            if (!t.text || !t.note) err(`${qtag}: token text/note missing`);
            if (!['variable', 'value', 'operator', 'function', 'keyword', 'syntax'].includes(t.kind)) {
              err(`${qtag}: token kind "${t.kind}" invalid`);
            }
            checkEmoji(qtag, t.note);
          }
        }
      } else if (q.type === 'trace_code') {
        if (typeof q.code !== 'string') err(`${qtag}: trace_code requires code`);
        if (!Array.isArray(q.steps) || q.steps.length < 2) err(`${qtag}: trace_code needs at least 2 steps`);
        else {
          for (const st of q.steps) {
            if (!Number.isInteger(st.line) || st.line < 1) err(`${qtag}: step line must be a 1-based number`);
            if (typeof st.explanation !== 'string' || st.explanation.length < 10) err(`${qtag}: step explanation too short`);
            if (typeof st.variables !== 'object' || st.variables === null) err(`${qtag}: step.variables must be an object`);
            checkEmoji(qtag, st.explanation);
          }
        }
      } else if (q.type === 'arrange_code') {
        if (!Array.isArray(q.blocks) || q.blocks.length < 3) err(`${qtag}: arrange_code needs at least 3 blocks`);
        else {
          const unique = new Set(q.blocks);
          if (unique.size !== q.blocks.length) err(`${qtag}: arrange_code blocks must be unique`);
          for (const b of q.blocks) if (typeof b !== 'string' || !b.trim()) err(`${qtag}: empty arrange block`);
        }
      } else if (q.type === 'complete_code') {
        if (typeof q.code !== 'string' || !(q.code.match(/____/g) ?? []).length) {
          err(`${qtag}: complete_code code must contain "____"`);
        }
        if ((q.code ?? '').match(/____/g)?.length > 1) err(`${qtag}: complete_code supports exactly one blank`);
        if (!Array.isArray(q.acceptedAnswers) || q.acceptedAnswers.length === 0) err(`${qtag}: acceptedAnswers missing`);
        for (const a of q.acceptedAnswers ?? []) if (typeof a !== 'string' || !a.trim()) err(`${qtag}: empty acceptedAnswers entry`);
      } else if (q.type === 'debug_code') {
        if (typeof q.code !== 'string') err(`${qtag}: debug_code requires code`);
        if (!Number.isInteger(q.buggyLine) || q.buggyLine < 1 || q.buggyLine > (q.code ?? '').split('\n').length) {
          err(`${qtag}: buggyLine out of range`);
        }
        if (!Array.isArray(q.fixes) || q.fixes.length < 2) err(`${qtag}: debug_code needs at least 2 fixes`);
        else {
          const ids = new Set();
          for (const fx of q.fixes) {
            if (!fx.id || ids.has(fx.id)) err(`${qtag}: fix id missing or duplicated`);
            ids.add(fx.id);
            if (typeof fx.text !== 'string' || !fx.text.trim()) err(`${qtag}: empty fix text`);
          }
          if (!ids.has(q.correctFixId)) err(`${qtag}: correctFixId does not match any fix id`);
        }
      } else if (q.type === 'write_code' || q.type === 'mini_challenge') {
        if (!Array.isArray(q.checks) || q.checks.length < 2) err(`${qtag}: ${q.type} needs at least 2 checks`);
        else {
          const ids = new Set();
          for (const c of q.checks) {
            if (!c.id || ids.has(c.id)) err(`${qtag}: check id missing or duplicated`);
            ids.add(c.id);
            if (!c.label) err(`${qtag}: check label missing`);
            if (typeof c.pattern !== 'string' || !c.pattern) err(`${qtag}: check pattern missing`);
            if (c.regex) {
              try { new RegExp(c.pattern, c.multiline ? 'm' : ''); } catch {
                err(`${qtag}: check pattern "${c.pattern}" is not a valid regex`);
              }
            }
            checkEmoji(qtag, c.label);
          }
        }
        if (typeof q.sampleSolution !== 'string' || q.sampleSolution.length < 5) err(`${qtag}: sampleSolution missing`);
      }
    }
    if (typesInLesson.size < 3) err(`${tag}: needs at least 3 different exercise types`);
  }

  // Module lesson refs must exist.
  for (const [mid, refs] of moduleLessonRefs) {
    for (const id of refs) if (!lessonIds.has(id)) err(`${ctag} module ${mid} references unknown lesson "${id}"`);
  }

  // ---- course exam ---------------------------------------------------------
  if (!course.courseExam) err(`${ctag}: courseExam metadata missing`);
  else {
    const ex = course.courseExam;
    if (!Number.isInteger(ex.questionCount) || ex.questionCount < 10) err(`${ctag}: courseExam.questionCount must be >= 10`);
    if (!Number.isInteger(ex.durationMinutes) || ex.durationMinutes < 10) err(`${ctag}: courseExam.durationMinutes must be >= 10`);
    if (!(ex.passScore >= 50 && ex.passScore <= 95)) err(`${ctag}: courseExam.passScore must be 50-95`);
    if (![20, 40, 50, 100, 150, 200].includes(ex.passBonusXp)) warn(`${ctag}: courseExam.passBonusXp is unusual (${ex.passBonusXp})`);
    if (!Array.isArray(ex.blueprint) || ex.blueprint.length === 0) err(`${ctag}: courseExam.blueprint empty`);
    else {
      let sum = 0;
      for (const b of ex.blueprint) {
        sum += b.count ?? 0;
        if (!VALID_TOPICS.has(b.topicId)) err(`${ctag}: courseExam blueprint topic "${b.topicId}" invalid`);
      }
      if (sum !== ex.questionCount) err(`${ctag}: courseExam blueprint sums to ${sum}, expected ${ex.questionCount}`);
    }
  }

  // Coverage: every type at least 4 times across an available course.
  for (const t of VALID_TYPES) {
    const n = typeCounts.get(t) ?? 0;
    if (n < 4) err(`${ctag}: coverage: type "${t}" used only ${n} times (min 4)`);
  }

  // Blueprint topics must exist in the course question bank.
  const topicsInBank = new Set((course.lessons ?? []).flatMap((l) => l.questions.map((q) => q.topicId)));
  for (const m of course.modules ?? []) {
    for (const b of m.exam?.blueprint ?? []) {
      if (!topicsInBank.has(b.topicId)) err(`${ctag} module ${m.id}: blueprint topic "${b.topicId}" has no questions`);
    }
  }
  for (const b of course.courseExam?.blueprint ?? []) {
    if (!topicsInBank.has(b.topicId)) err(`${ctag}: courseExam blueprint topic "${b.topicId}" has no questions`);
  }

  // Distractor sanity report.
  const totalChoices = [...indexHistogram.values()].reduce((a, b) => a + b, 0) || 1;
  for (const [idx, n] of indexHistogram) {
    if (n / totalChoices > 0.45) {
      warn(`${ctag}: legacy answer position ${idx} used for ${n}/${totalChoices} choice questions (options get shuffled at runtime)`);
    }
  }

  console.log('---------------------------------------------');
  console.log(`Course: ${course.title} (${course.id})`);
  console.log(`Modules: ${course.modules?.length ?? 0}, lessons: ${course.lessons?.length ?? 0}, questions: ${(course.lessons ?? []).reduce((n, l) => n + l.questions.length, 0)}`);
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
console.log('---------------------------------------------');
console.log(`Courses checked: ${coursesChecked}, total questions: ${questionTotal}`);
for (const t of [...typeCounts.keys()].sort()) console.log(`  ${t.padEnd(18)} x${typeCounts.get(t)}`);
if (warnings.length) {
  console.log('\nWarnings:');
  for (const w of warnings) console.log(`  [warn] ${w}`);
}
if (errors.length) {
  console.log(`\n${errors.length} error(s):`);
  for (const e of errors) console.log(`  [err] ${e}`);
  process.exit(1);
}
console.log('\nOK: content contract satisfied.');
