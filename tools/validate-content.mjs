#!/usr/bin/env node
/**
 * Validates data/python-lessons.json against the CodeQuest content contract.
 * Usage: bun tools/validate-content.mjs   (or node tools/validate-content.mjs)
 * Exits non-zero when any error is found.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, 'data', 'python-lessons.json');

const VALID_TYPES = new Set([
  'multiple_choice',
  'predict_output',
  'missing_code',
  'correct_syntax',
  'find_error',
]);
const VALID_ACCENTS = new Set(['blue', 'lavender', 'mint']);

const errors = [];
const warnings = [];

function err(msg) {
  errors.push(msg);
}
function warn(msg) {
  warnings.push(msg);
}

let data;
try {
  data = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.error('FATAL: cannot parse JSON:', e.message);
  process.exit(1);
}

// ---- course level ----------------------------------------------------------
if (data.id !== 'python-basics') err('course.id must be "python-basics"');
if (data.language !== 'python') err('course.language must be "python"');
if (typeof data.title !== 'string' || !data.title) err('course.title missing');
if (typeof data.description !== 'string' || data.description.length < 10) {
  err('course.description too short');
}
if (!Array.isArray(data.modules) || data.modules.length !== 3) {
  err('course.modules must contain exactly 3 modules');
}
if (!Array.isArray(data.lessons) || data.lessons.length !== 15) {
  err('course.lessons must contain exactly 15 lessons');
}

// ---- modules ---------------------------------------------------------------
const moduleIds = new Set();
const moduleLessonRefs = new Map();
for (const m of data.modules ?? []) {
  if (!m.id || moduleIds.has(m.id)) err(`module id missing or duplicated: "${m.id}"`);
  moduleIds.add(m.id);
  if (!m.title) err(`module ${m.id}: title missing`);
  if (!m.description || m.description.length < 10) err(`module ${m.id}: description too short`);
  if (!VALID_ACCENTS.has(m.accent)) err(`module ${m.id}: accent must be blue|lavender|mint`);
  if (!Array.isArray(m.lessons) || m.lessons.length !== 5) {
    err(`module ${m.id}: lessons must list exactly 5 lesson ids`);
  }
  moduleLessonRefs.set(m.id, new Set(m.lessons ?? []));
}

// ---- lessons ---------------------------------------------------------------
const lessonIds = new Set();
const questionIds = new Set();
const typeCounts = new Map();
let questionTotal = 0;

for (const l of data.lessons ?? []) {
  const tag = `lesson ${l.id}`;
  if (!l.id || lessonIds.has(l.id)) err(`${tag}: id missing or duplicated`);
  lessonIds.add(l.id);
  if (!moduleIds.has(l.moduleId)) err(`${tag}: moduleId "${l.moduleId}" is not a known module`);
  const refs = moduleLessonRefs.get(l.moduleId);
  if (refs && !refs.has(l.id)) err(`${tag}: not listed in module "${l.moduleId}".lessons`);
  if (!l.title || typeof l.title !== 'string') err(`${tag}: title missing`);
  if (!l.subtitle || typeof l.subtitle !== 'string') err(`${tag}: subtitle missing`);
  if (!l.intro || typeof l.intro.body !== 'string' || l.intro.body.length < 40) {
    err(`${tag}: intro.body must be at least 40 chars`);
  }
  if (l.intro && l.intro.body && l.intro.body.length > 700) {
    warn(`${tag}: intro.body longer than 700 chars`);
  }
  if (l.intro?.output && !l.intro?.code) {
    err(`${tag}: intro.output set but intro.code missing`);
  }
  for (const field of ['body', 'code', 'output', 'prompt', 'explanation', 'title', 'subtitle']) {
    // Walk all strings of the lesson to reject emoji characters.
    const values = [];
    if (typeof l[field] === 'string') values.push(l[field]);
    if (l.intro && typeof l.intro[field] === 'string') values.push(l.intro[field]);
    for (const v of values) {
      if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(v)) {
        err(`${tag}: emojis are not allowed (${field})`);
      }
    }
  }
  if (!Array.isArray(l.questions) || l.questions.length !== 5) {
    err(`${tag}: must have exactly 5 questions`);
    continue;
  }

  const typesInLesson = new Set();
  for (const q of l.questions) {
    questionTotal++;
    const qtag = `question ${q.id || '(no id)'}`;
    if (!q.id || questionIds.has(q.id)) err(`${qtag}: id missing or duplicated`);
    questionIds.add(q.id);
    if (q.lessonId !== l.id) err(`${qtag}: lessonId "${q.lessonId}" does not match parent "${l.id}"`);
    if (!VALID_TYPES.has(q.type)) err(`${qtag}: invalid type "${q.type}"`);
    typesInLesson.add(q.type);
    typeCounts.set(q.type, (typeCounts.get(q.type) ?? 0) + 1);
    if (typeof q.prompt !== 'string' || q.prompt.length < 8) err(`${qtag}: prompt too short`);
    if (!Array.isArray(q.choices) || q.choices.length < 3 || q.choices.length > 5) {
      err(`${qtag}: must have 3-5 choices`);
    } else {
      const unique = new Set(q.choices.map((c) => String(c)));
      if (unique.size !== q.choices.length) err(`${qtag}: duplicate choices`);
      for (const c of q.choices) {
        if (typeof c !== 'string' || c.trim().length === 0) err(`${qtag}: empty choice`);
      }
      if (/all of the above/i.test(q.choices.join(' '))) {
        err(`${qtag}: "All of the above" choices are not allowed`);
      }
      if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= q.choices.length) {
        err(`${qtag}: correctIndex out of range`);
      }
    }
    if (typeof q.explanation !== 'string' || q.explanation.length < 25) {
      err(`${qtag}: explanation too short (min 25 chars)`);
    }
    if (typeof q.code === 'string') {
      for (const line of q.code.split('\n')) {
        if (line.length > 52) warn(`${qtag}: long code line (${line.length} chars)`);
      }
      if (/\beval\s*\(|\bexec\s*\(/.test(q.code)) err(`${qtag}: eval/exec forbidden in content`);
    }
    if (![10, 12, 15].includes(q.xp)) err(`${qtag}: xp must be 10, 12 or 15`);
    if (q.type === 'find_error' && q.xp !== 15) err(`${qtag}: find_error questions must award 15 xp`);
    if (q.type === 'missing_code' && !(typeof q.code === 'string' && q.code.includes('___'))) {
      err(`${qtag}: missing_code question must contain "___" in its code`);
    }
    if (q.type === 'predict_output' && typeof q.code !== 'string') {
      err(`${qtag}: predict_output requires a code snippet`);
    }
    // Emoji check for question strings.
    for (const v of [q.prompt, q.explanation, ...(q.choices ?? [])]) {
      if (typeof v === 'string' && /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(v)) {
        err(`${qtag}: emojis are not allowed`);
      }
    }
  }
  if (typesInLesson.size < 3) {
    err(`${tag}: needs at least 3 different exercise types, found ${typesInLesson.size}`);
  }
}

// Module lesson refs must all exist as lessons.
for (const [mid, refs] of moduleLessonRefs) {
  for (const id of refs) {
    if (!lessonIds.has(id)) err(`module ${mid} references unknown lesson "${id}"`);
  }
}

// Coverage requirements: every exercise type at least 8 times across the course.
for (const t of VALID_TYPES) {
  const n = typeCounts.get(t) ?? 0;
  if (n < 8) err(`coverage: type "${t}" used only ${n} times (min 8)`);
}

// Distractor sanity: correct answers should not always be the same index.
const indexHistogram = new Map();
for (const l of data.lessons ?? []) {
  for (const q of l.questions ?? []) {
    indexHistogram.set(q.correctIndex, (indexHistogram.get(q.correctIndex) ?? 0) + 1);
  }
}
const total = questionTotal || 1;
for (const [idx, n] of indexHistogram) {
  if (n / total > 0.45) {
    warn(`correctIndex ${idx} used for ${n}/${questionTotal} questions; spread answers more evenly`);
  }
}

// ---- report ----------------------------------------------------------------
console.log('---------------------------------------------');
console.log(`Course: ${data.title}`);
console.log(`Modules: ${data.modules?.length ?? 0}, lessons: ${data.lessons?.length ?? 0}, questions: ${questionTotal}`);
for (const t of [...typeCounts.keys()].sort()) {
  console.log(`  ${t.padEnd(16)} x${typeCounts.get(t)}`);
}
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
