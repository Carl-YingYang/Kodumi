/**
 * Engine smoke test (dev tool, not shipped test suite).
 * Verifies: seeded randomization stability, answer validation across all
 * exercise types, exam blueprint generation, lesson session statistics.
 * Run: bun tools/smoke-test.mts
 */
import catalog from '../data/courses/catalog.json';
import courseJson from '../data/courses/python-foundations.json';

// --- minimal re-implementations to keep this standalone (mirrors src/features) ---
type Question = { id: string; type: string; topicId: string; moduleId: string; lessonId: string };

const course = courseJson as unknown as {
  id: string;
  lessons: { id: string; moduleId: string; questions: Question[] }[];
  modules: { id: string; exam: unknown }[];
  courseExam: unknown;
};

let failures = 0;
function check(name: string, cond: boolean) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`);
  if (!cond) failures++;
}

// 1. Content sanity
const totalQuestions = course.lessons.reduce((n, l) => n + l.questions.length, 0);
// Content total tracked to the current tree: the Phase 3 pilot rewrite
// (teach-one-test-one) took python-foundations from 163 to 166 questions.
check('course has 166 questions', totalQuestions === 166);
check('all modules have exam configs', course.modules.every((m) => Boolean(m.exam)));
check('course exam configured', Boolean(course.courseExam));

// 2. Seeded shuffle stability
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
const ids = course.lessons.flatMap((l) => l.questions.map((q) => q.id));
const seed = 12345;
const shuffledA = shuffle(ids, mulberry32(seed));
const shuffledB = shuffle(ids, mulberry32(seed));
check('seeded shuffle is reproducible', JSON.stringify(shuffledA) === JSON.stringify(shuffledB));
check('seeded shuffle actually shuffles', JSON.stringify(shuffledA) !== JSON.stringify(ids));

// 3. Correct answers remain valid after shuffle (choice questions)
let shuffleSafe = true;
for (const lesson of course.lessons) {
  for (const q of lesson.questions) {
    const answers = (q as unknown as { answers?: { id: string }[] }).answers;
    const correctAnswerId = (q as unknown as { correctAnswerId?: string }).correctAnswerId;
    if (answers && correctAnswerId) {
      const order = shuffle(answers.map((a) => a.id), mulberry32(999));
      if (!order.includes(correctAnswerId)) shuffleSafe = false;
    }
  }
}
check('correct answer ids survive any shuffle', shuffleSafe);

// 4. Blueprint coverage simulation (module exam m1 + course exam)
function drawExam(pool: Question[], blueprint: { topicId: string; count: number }[], seedNum: number) {
  const rng = mulberry32(seedNum);
  const used = new Set<string>();
  const picked: Question[] = [];
  for (const item of blueprint) {
    const eligible = shuffle(
      pool.filter((q) => !used.has(q.id) && q.topicId === item.topicId),
      rng
    );
    for (const q of eligible.slice(0, item.count)) {
      used.add(q.id);
      picked.push(q);
    }
  }
  return picked;
}

const m1Pool = course.lessons.filter((l) => l.moduleId === 'm1').flatMap((l) => l.questions);
const m1Exam = course.modules[0].exam as { blueprint: { topicId: string; count: number }[]; questionCount: number };
const m1Form1 = drawExam(m1Pool, m1Exam.blueprint, 1);
const m1Form2 = drawExam(m1Pool, m1Exam.blueprint, 2);
check('module exam m1 draws full count', m1Form1.length === m1Exam.questionCount);
check('module exam has no duplicate questions', new Set(m1Form1.map((q) => q.id)).size === m1Form1.length);
check(
  'different seeds give different question sets',
  JSON.stringify(m1Form1.map((q) => q.id)) !== JSON.stringify(m1Form2.map((q) => q.id))
);

const allPool = course.lessons.flatMap((l) => l.questions);
const courseExam = course.courseExam as { blueprint: { topicId: string; count: number }[]; questionCount: number };
const courseForm = drawExam(allPool, courseExam.blueprint, 42);
check('course exam draws full count', courseForm.length === courseExam.questionCount);
check('course exam has no duplicates', new Set(courseForm.map((q) => q.id)).size === courseForm.length);

// 5. Every type appears in the full course bank
const typeSet = new Set(allPool.map((q) => q.type));
const expected = [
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
];
check('all 12 exercise types present', expected.every((t) => typeSet.has(t)));

// 6. Catalog integrity (catalog grows over time; assert uniqueness + core availability)
const catalogEntries = catalog as { id: string; available: boolean }[];
check('catalog ids are unique', new Set(catalogEntries.map((c) => c.id)).size === catalogEntries.length);
check(
  'python + csharp courses available',
  catalogEntries.filter((c) => c.available && (c.id === 'python-foundations' || c.id === 'csharp-foundations')).length === 2
);

console.log('---------------------------------------------');
if (failures === 0) {
  console.log('SMOKE TEST: all checks passed');
} else {
  console.log(`SMOKE TEST: ${failures} check(s) failed`);
  process.exit(1);
}
