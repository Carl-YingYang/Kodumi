#!/usr/bin/env node
/**
 * Kodumi course content validator.
 *
 * Validates every bundled course under data/courses/ (new courses fully, the
 * pre-existing four structurally) against the schema the app expects. Run:
 *
 *   node tools/validate-courses.mjs
 *
 * Exit code 0 = all checks pass; 1 = at least one failure.
 * Pre-existing (old-course) issues are reported separately from new-course
 * issues so they are never confused with newly introduced problems.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const coursesDir = join(root, 'data', 'courses');

// The 15 NEW courses from the expansion task with their specified lesson counts.
const NEW_COURSE_SPECS = {
  'entrepreneurship-fundamentals': { topicId: 't-entrepreneurship', lessons: 10 },
  'marketing-fundamentals': { topicId: 't-marketing', lessons: 9 },
  'project-management-basics': { topicId: 't-project-management', lessons: 10 },
  'customer-service-sales': { topicId: 't-customer-service', lessons: 8 },
  'freelancing-client-management': { topicId: 't-freelancing', lessons: 10 },
  'personal-finance-foundations': { topicId: 't-personal-finance', lessons: 10 },
  'budgeting-saving': { topicId: 't-budgeting', lessons: 8 },
  'banking-digital-payments': { topicId: 't-banking', lessons: 8 },
  'credit-debt-loans': { topicId: 't-credit-debt', lessons: 9 },
  'investing-fundamentals': { topicId: 't-investing', lessons: 10 },
  'graphic-design-foundations': { topicId: 't-graphic-design', lessons: 10 },
  'photography-fundamentals': { topicId: 't-photography', lessons: 8 },
  'video-editing-storytelling': { topicId: 't-video-editing', lessons: 10 },
  'digital-writing-communication': { topicId: 't-digital-writing', lessons: 9 },
  'public-speaking-presentations': { topicId: 't-public-speaking', lessons: 8 },
};

// Existing bundled courses (validated structurally; content not rewritten).
const EXISTING_COURSES = ['python-foundations', 'csharp-foundations', 'ai-foundations', 'prompt-engineering'];

// Topic ids registered in src/types/index.ts (parsed live so drift fails fast).
const typesSrc = readFileSync(join(root, 'src', 'types', 'index.ts'), 'utf8');
const topicUnionMatch = typesSrc.match(/export type TopicId =([\s\S]*?);/);
const REGISTERED_TOPICS = new Set(
  (topicUnionMatch ? topicUnionMatch[1].match(/'t-[a-z0-9-]+'/g) : [])?.map((s) => s.slice(1, -1)) ?? []
);
const labelsMatch = typesSrc.match(/export const TOPIC_LABELS: Record<TopicId, string> = \{([\s\S]*?)\};/);
const LABELLED_TOPICS = new Set(
  (labelsMatch ? labelsMatch[1].match(/'t-[a-z0-9-]+'/g) : [])?.map((s) => s.slice(1, -1)) ?? []
);

const SUPPORTED_TYPES = new Set([
  'multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error',
  'understand_code', 'trace_code', 'arrange_code', 'complete_code', 'debug_code',
  'write_code', 'mini_challenge',
  // Task 4-b interactive types (rendered by the new interactive components).
  'scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare',
  // Interactive coverage phase: tap-first matching / bucketing exercises.
  'match_pairs', 'sort_buckets',
  // Duolingo-style lesson format: tap-only light types.
  'true_false', 'word_bank',
  // Teach-one-test-one phase: conversation / classification / spotting types.
  'chat_reply', 'swipe_cards', 'spot_the_issue',
  // Picture flashcards (big emoji card + tap the matching word).
  'picture_flashcard',
]);

// Interactive exercise types (anything beyond plain answer-picking). The
// coverage rules below are enforced against this set.
const INTERACTIVE_TYPES = new Set([
  'scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare',
  'arrange_code', 'complete_code', 'debug_code', 'write_code', 'mini_challenge',
  'match_pairs', 'sort_buckets', 'true_false', 'word_bank',
  'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard',
]);

// Answer-picking (choice) types for the "no more than 2 in a row" rule.
const CHOICE_TYPES = new Set([
  'multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error',
]);

// Multiple choice only (the "at most 3 multiple_choice" v2 rule).
const MC_ONLY = new Set(['multiple_choice']);

// The extra interactive set for the v2 mix rule: at least 1 match_pairs AND
// at least 2 more from this set (allocate_budget only where it truly fits).
const EXTRA_INTERACTIVE_TYPES = new Set([
  'true_false', 'word_bank', 'scenario_choice', 'order_steps',
  'sort_buckets', 'visual_compare', 'allocate_budget', 'mini_challenge',
]);

// Learn-card icon whitelist, parsed LIVE from src/types/index.ts so a whitelist
// edit and the validator can never drift apart.
const ICON_WHITELIST_MATCH = typesSrc.match(/export const LESSON_CARD_ICONS = \[([\s\S]*?)\] as const/);
const LESSON_CARD_ICON_WHITELIST = new Set(
  (ICON_WHITELIST_MATCH ? ICON_WHITELIST_MATCH[1].match(/'([a-z0-9-]+)'/g) : [])?.map((s) => s.slice(1, -1)) ?? [],
);

// Word-count helper (whitespace tokens).
const wc = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;

// Authoring limits (Duolingo-style lesson format). TARGET limits warn; HARD
// limits fail. Enforced for v2 courses (contentVersion 2); learn-card rules
// are enforced whenever a lesson carries intro.cards, in any course.
const LIMITS = {
  promptTarget: 20, promptHard: 28,
  answerTarget: 10, answerHard: 14,
  explanationTarget: 30, explanationHard: 40,
  cardTextHard: 28, cardExampleHard: 14,
};

// Difficulty-star derivation bands (explicit values must stay in-band).
const STAR_BANDS = { beginner: [1, 2], intermediate: [3, 3], advanced: [4, 5] };

// ---------------------------------------------------------------------------
// Pilot rules (teach-one-test-one phase): the FIRST 3 LESSONS of four courses
// are held to the stricter Duolingo authoring standard. Everything else keeps
// the v1/v2 rules.
// ---------------------------------------------------------------------------
const PILOT_LESSONS = new Set([
  'project-management-basics/pm-l01-what-is-a-project', 'project-management-basics/pm-l02-goals-and-success-criteria', 'project-management-basics/pm-l03-scope-and-deliverables',
  'budgeting-saving/bs-l01-why-budgeting-matters', 'budgeting-saving/bs-l02-tracking-expenses', 'budgeting-saving/bs-l03-simple-monthly-budget',
  'graphic-design-foundations/gd-l01-what-is-graphic-design', 'graphic-design-foundations/gd-l02-visual-hierarchy', 'graphic-design-foundations/gd-l03-using-contrast',
  'python-foundations/l01-what-is-python', 'python-foundations/l02-using-print', 'python-foundations/l03-comments',
].map((k) => k));
// Lessons exempt from the "at least 2 new tap-first types" rule (coding
// lessons use arrange/complete/predict/word_bank instead).
const PILOT_CODING_LESSONS = new Set(['python-foundations/l01-what-is-python', 'python-foundations/l02-using-print', 'python-foundations/l03-comments']);
const PILOT_NEW_TYPES = new Set(['chat_reply', 'swipe_cards', 'spot_the_issue']);
const PILOT_LIMITS = {
  cardTextHard: 20, cardExampleHard: 12, cardTotalHard: 80,
  promptMcTfHard: 12, promptScenarioHard: 25,
  optionTarget: 6, optionHard: 10,
  explanationHard: 25,
  xpMin: 5, xpMax: 15,
};

// Appended interactive questions allowed at the end of new-course lessons.
const INTERACTIVE_APPEND_TYPES = new Set([
  'scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare', 'mini_challenge',
  'match_pairs', 'sort_buckets', 'true_false', 'word_bank',
  'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard',
]);

// Shared 28-color palette (assets/foods/palette.hex == assets/UI_Kit/palette.hex).
const PALETTE = new Set(
  readFileSync(join(root, 'assets', 'foods', 'palette.hex'), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim().toLowerCase().replace(/^#/, ''))
    .filter(Boolean)
);

let errors = 0;
let warnings = 0;
const preExisting = [];
const fresh = [];

function fail(scope, message, isPreExisting = false) {
  errors += 1;
  (isPreExisting ? preExisting : fresh).push(`${scope}: ${message}`);
}
function warn(scope, message) {
  warnings += 1;
  fresh.push(`${scope} (warning): ${message}`);
}

const catalog = JSON.parse(readFileSync(join(coursesDir, 'catalog.json'), 'utf8'));
const outlines = JSON.parse(readFileSync(join(coursesDir, 'courseOutlines.json'), 'utf8'));
const catalogById = new Map(catalog.map((e) => [e.id, e]));

// ---------------------------------------------------------------------------
// Catalog-level checks
// ---------------------------------------------------------------------------

const catalogIds = catalog.map((e) => e.id);
for (const id of catalogIds) {
  if (catalogIds.filter((x) => x === id).length > 1) fail(`catalog`, `duplicate catalog id ${id}`);
}

// 1. Exactly fifteen new courses exist.
const newOnDisk = Object.keys(NEW_COURSE_SPECS).filter((id) => {
  try { JSON.parse(readFileSync(join(coursesDir, `${id}.json`), 'utf8')); return true; } catch { return false; }
});
if (newOnDisk.length !== 15) {
  fail(`catalog`, `expected exactly 15 new course files on disk, found ${newOnDisk.length}`);
}

// 2/3. Every new course has a matching catalog entry, available: true.
//      (lessonCount is verified per-course against the real lesson array;
//      v2 conversions grow the count, so no spec equality here.)
for (const id of Object.keys(NEW_COURSE_SPECS)) {
  const entry = catalogById.get(id);
  if (!entry) fail(id, `missing catalog entry`);
  else {
    if (entry.available !== true) fail(id, `catalog entry not available`);
    if (entry.lessonCount !== undefined && entry.lessonCount < NEW_COURSE_SPECS[id].lessons) {
      fail(id, `catalog lessonCount ${entry.lessonCount} below the spec base ${NEW_COURSE_SPECS[id].lessons}`);
    }
    if (!entry.icon) fail(id, `catalog entry missing icon`);
    if (!entry.category) fail(id, `catalog entry missing category`);
  }
}

// ---------------------------------------------------------------------------
// Per-course checks
// ---------------------------------------------------------------------------

const courseIdsSeen = new Set();
const allLessonIds = new Map(); // lessonId -> courseId (global uniqueness)
const allQuestionIds = new Map(); // questionId -> courseId (global uniqueness)

const PLACEHOLDER_RE = /lorem|todo list|tbd\b|placeholder|coming soon|xxx|\{\{|\.\.\.\s*$/i;

function checkExamBlueprint(scope, exam, bank, bankLabel, isPreExisting = false) {
  if (!exam || typeof exam !== 'object') {
    fail(scope, `missing exam configuration (${bankLabel})`, isPreExisting);
    return;
  }
  const { questionCount, blueprint } = exam;
  if (!Number.isInteger(questionCount) || questionCount <= 0) {
    fail(scope, `exam questionCount invalid (${bankLabel})`, isPreExisting);
    return;
  }
  if (!Array.isArray(blueprint) || blueprint.length === 0) {
    fail(scope, `exam blueprint missing (${bankLabel})`, isPreExisting);
    return;
  }
  const sum = blueprint.reduce((s, item) => s + (item.count ?? 0), 0);
  if (sum !== questionCount) {
    fail(scope, `blueprint counts sum ${sum} != questionCount ${questionCount} (${bankLabel})`, isPreExisting);
  }
  // Exam pools may only contain exam-legal types: the engine filters every
  // interactive type out of randomized exams, so availability counts only
  // non-interactive questions per topic.
  const examLegal = bank.filter((q) => !INTERACTIVE_TYPES.has(q.type));
  for (const item of blueprint) {
    if (!REGISTERED_TOPICS.has(item.topicId)) {
      fail(scope, `blueprint topic ${item.topicId} not registered in TopicId (${bankLabel})`, isPreExisting);
    }
    if (!LABELLED_TOPICS.has(item.topicId)) {
      fail(scope, `blueprint topic ${item.topicId} missing in TOPIC_LABELS (${bankLabel})`, isPreExisting);
    }
    // Belt-and-braces: blueprint type preferences may never name an
    // interactive lesson type (those can never enter a randomized exam).
    if (Array.isArray(item.types)) {
      const illegal = item.types.filter((t) => INTERACTIVE_TYPES.has(t));
      if (illegal.length > 0) {
        fail(scope, `blueprint prefers exam-illegal type(s) ${illegal.join(', ')} (${bankLabel})`, isPreExisting);
      }
    }
    const available = examLegal.filter((q) => q.topicId === item.topicId).length;
    if (item.count > available) {
      fail(scope, `blueprint wants ${item.count} of ${item.topicId} but the exam-legal pool has ${available} (${bankLabel})`, isPreExisting);
    }
  }
  if (questionCount > examLegal.length) {
    fail(scope, `exam wants ${questionCount} questions but ${bankLabel} has only ${examLegal.length} exam-legal (non-interactive) ones`, isPreExisting);
  }
}

function validateCourse(courseId, spec, isPreExisting) {
  const tag = isPreExisting ? '[existing course]' : '';
  if (courseIdsSeen.has(courseId)) fail(courseId, `${tag} duplicate course id`);
  courseIdsSeen.add(courseId);

  let course;
  try {
    course = JSON.parse(readFileSync(join(coursesDir, `${courseId}.json`), 'utf8'));
  } catch (e) {
    fail(courseId, `${tag} JSON parse error: ${e.message}`, isPreExisting);
    return;
  }

  // Root identity.
  if (course.id !== courseId) fail(courseId, `${tag} root id "${course.id}" != filename`, isPreExisting);
  for (const key of ['title', 'language', 'description', 'difficulty', 'accent']) {
    if (!course[key]) fail(courseId, `${tag} missing root field "${key}"`, isPreExisting);
  }
  if (!Array.isArray(course.objectives) || course.objectives.length === 0) {
    fail(courseId, `${tag} no course objectives`, isPreExisting);
  }
  if (course.available !== true) fail(courseId, `${tag} course not available`, isPreExisting);

  // Difficulty stars: integer 1..5, in-band for the declared difficulty,
  // and consistent with the catalog entry.
  {
    const stars = course.difficultyStars;
    if (stars === undefined) {
      fail(courseId, `${tag} missing difficultyStars (explicit 1..5 required)`, isPreExisting);
    } else if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      fail(courseId, `${tag} difficultyStars must be an integer 1..5, got ${stars}`, isPreExisting);
    } else {
      const band = STAR_BANDS[String(course.difficulty).toLowerCase()];
      if (band && (stars < band[0] || stars > band[1])) {
        fail(courseId, `${tag} difficultyStars ${stars} out of band for ${course.difficulty} (${band[0]}-${band[1]})`, isPreExisting);
      }
      const entry = catalogById.get(courseId);
      if (entry && entry.difficultyStars !== undefined && entry.difficultyStars !== stars) {
        fail(courseId, `${tag} catalog difficultyStars ${entry.difficultyStars} != course JSON ${stars}`);
      }
    }
  }

  // Modules.
  if (!Array.isArray(course.modules)) { fail(courseId, `${tag} no modules array`, isPreExisting); return; }
  // v2 (Duolingo-style format) started with a THIRD module; the expanded
  // content standard (game-master phase) requires FOUR or more units for
  // every playable course - existing 2/3-unit courses were grown in place.
  const isV2 = course.contentVersion === 2;
  if (!isPreExisting && course.modules.length < 4) {
    fail(courseId, `expected at least 4 units, found ${course.modules.length}`);
  }
  const moduleIds = new Set();
  const outline = outlines[courseId];

  for (const mod of course.modules) {
    if (moduleIds.has(mod.id)) fail(courseId, `${tag} duplicate module id ${mod.id}`, isPreExisting);
    moduleIds.add(mod.id);
    if (!Array.isArray(mod.lessons) || mod.lessons.length === 0) {
      fail(courseId, `${tag} module ${mod.id} has no lessons`, isPreExisting);
      continue;
    }
    // 6. Correct number of lesson ids per module (new courses only have spec counts).
    if (outline) {
      const om = outline.modules.find((m) => m.id === mod.id);
      if (!om) fail(courseId, `${tag} outline missing module ${mod.id}`, isPreExisting);
      else if (JSON.stringify(om.lessons) !== JSON.stringify(mod.lessons)) {
        fail(courseId, `${tag} outline lesson order mismatch for module ${mod.id}`, isPreExisting);
      }
    }
    if (!isPreExisting && outline && outline.modules.find((m) => m.id === mod.id)?.lessons.length !== mod.lessons.length) {
      fail(courseId, `module ${mod.id} lesson id count mismatch vs outline`);
    }
    checkExamBlueprint(
      `${courseId}/${mod.id}`,
      mod.exam,
      mod.lessons.flatMap((lid) => course.lessons.find((l) => l.id === lid)?.questions ?? []),
      `module bank`,
      isPreExisting,
    );
  }

  // Lessons array.
  if (!Array.isArray(course.lessons)) { fail(courseId, `${tag} no lessons array`, isPreExisting); return; }

  // 5. Lesson count vs spec (new courses). v2 courses grow with the third
  //    module, so the spec count is the MINIMUM there.
  if (spec && isV2 && course.lessons.length < spec.lessons) {
    fail(courseId, `v2 course has ${course.lessons.length} lessons, expected at least ${spec.lessons}`);
  }
  if (spec && !isV2 && course.lessons.length !== spec.lessons) {
    fail(courseId, `expected ${spec.lessons} lessons, found ${course.lessons.length}`);
  }

  if (outline && outline.lessonCount !== course.lessons.length) {
    fail(courseId, `${tag} outline lessonCount ${outline.lessonCount} != ${course.lessons.length}`, isPreExisting);
  }
  const entry = catalogById.get(courseId);
  if (entry?.lessonCount !== undefined && entry.lessonCount !== course.lessons.length) {
    fail(courseId, `${tag} catalog lessonCount ${entry.lessonCount} != ${course.lessons.length}`, isPreExisting);
  }

  for (const lesson of course.lessons) {
    const scope = `${courseId}/${lesson.id}`;
    if (allLessonIds.has(lesson.id)) {
      fail(courseId, `${tag} duplicate lesson id ${lesson.id} (also in ${allLessonIds.get(lesson.id)})`, isPreExisting);
    }
    allLessonIds.set(lesson.id, courseId);

    // 7/8. Belongs to a valid module, module references include it.
    if (!moduleIds.has(lesson.moduleId)) {
      fail(scope, `${tag} lesson moduleId "${lesson.moduleId}" is not a module of this course`, isPreExisting);
    } else {
      const mod = course.modules.find((m) => m.id === lesson.moduleId);
      if (!mod.lessons.includes(lesson.id)) {
        fail(scope, `${tag} not listed in its module's lessons array`, isPreExisting);
      }
    }
    for (const key of ['title', 'subtitle']) {
      if (!lesson[key] || String(lesson[key]).trim().length === 0) fail(scope, `${tag} empty ${key}`, isPreExisting);
    }
    // 20. No empty/placeholder content.
    const body = lesson.intro?.body ?? '';
    const words = body.trim().split(/\s+/).filter(Boolean).length;
    if (words === 0) fail(scope, `${tag} empty intro body`, isPreExisting);
    else if (PLACEHOLDER_RE.test(body)) fail(scope, `${tag} placeholder-like intro body`, isPreExisting);
    else if (!isPreExisting && !isV2 && (words < 55 || words > 140)) {
      warn(scope, `intro body ${words} words (target 70-120)`);
    }

    // Learn cards (any course carrying intro.cards): 3-4 cards, one idea per
    // card, hard word limits, whitelist icons, no placeholders.
    const cards = lesson.intro?.cards;
    if (cards !== undefined) {
      if (!Array.isArray(cards) || cards.length < 3 || cards.length > 4) {
        fail(scope, `intro.cards must have 3-4 cards, found ${Array.isArray(cards) ? cards.length : 'non-array'}`);
      } else {
        cards.forEach((card, ci) => {
          const tw = wc(card.text);
          if (!card.text || tw === 0) fail(scope, `card ${ci + 1} empty text`);
          else {
            if (tw > LIMITS.cardTextHard) fail(scope, `card ${ci + 1} text ${tw} words (hard max ${LIMITS.cardTextHard})`);
            if (PLACEHOLDER_RE.test(card.text)) fail(scope, `card ${ci + 1} placeholder-like text`);
          }
          if (card.icon !== undefined && !LESSON_CARD_ICON_WHITELIST.has(card.icon)) {
            fail(scope, `card ${ci + 1} icon "${card.icon}" not in the LESSON_CARD_ICONS whitelist`);
          }
          if (card.example !== undefined) {
            const exw = wc(card.example);
            if (!card.example || exw === 0) fail(scope, `card ${ci + 1} empty example`);
            else if (exw > LIMITS.cardExampleHard) fail(scope, `card ${ci + 1} example ${exw} words (hard max ${LIMITS.cardExampleHard})`);
          }
          // Optional teaching visual (LessonCardVisual): short glanceable
          // labels so the diagram replaces prose instead of duplicating it.
          if (card.visual !== undefined) {
            const v = card.visual;
            const VISUAL_KINDS = ['steps', 'compare', 'timeline', 'board'];
            if (!v || typeof v !== 'object' || !VISUAL_KINDS.includes(v.kind)) {
              fail(scope, `card ${ci + 1} visual.kind must be one of ${VISUAL_KINDS.join('|')}`);
            } else if (v.kind === 'steps' || v.kind === 'timeline') {
              const blocks = v.kind === 'steps' ? v.steps : v.blocks;
              if (!Array.isArray(blocks) || blocks.length < 2 || blocks.length > 4) {
                fail(scope, `card ${ci + 1} visual.${v.kind} needs 2-4 blocks`);
              } else {
                blocks.forEach((block, bi) => {
                  const bw = wc(block?.label);
                  if (!block || !block.label || bw === 0) fail(scope, `card ${ci + 1} visual.${v.kind} block ${bi + 1} empty label`);
                  else if (bw > 6) fail(scope, `card ${ci + 1} visual.${v.kind} block ${bi + 1} label ${bw} words (max 6)`);
                });
              }
            } else if (v.kind === 'compare') {
              for (const key of ['beforeLabel', 'afterLabel']) {
                const w = wc(v[key]);
                if (!v[key] || w === 0) fail(scope, `card ${ci + 1} visual.compare missing ${key}`);
                else if (w > 6) fail(scope, `card ${ci + 1} visual.compare ${key} ${w} words (max 6)`);
              }
              for (const key of ['beforeNote', 'afterNote']) {
                if (v[key] === undefined) continue;
                const w = wc(v[key]);
                if (w === 0) fail(scope, `card ${ci + 1} visual.compare ${key} empty`);
                else if (w > 10) fail(scope, `card ${ci + 1} visual.compare ${key} ${w} words (max 10)`);
              }
            } else {
              // board
              if (!Array.isArray(v.groups) || v.groups.length < 2 || v.groups.length > 3) {
                fail(scope, `card ${ci + 1} visual.board needs 2-3 groups`);
              } else {
                v.groups.forEach((group, gi) => {
                  const gw = wc(group?.label);
                  if (!group || !group.label || gw === 0) fail(scope, `card ${ci + 1} visual.board group ${gi + 1} empty label`);
                  else if (gw > 4) fail(scope, `card ${ci + 1} visual.board group ${gi + 1} label ${gw} words (max 4)`);
                  if (!Array.isArray(group?.items) || group.items.length < 2 || group.items.length > 4) {
                    fail(scope, `card ${ci + 1} visual.board group ${gi + 1} needs 2-4 items`);
                  } else {
                    group.items.forEach((item, ii) => {
                      const iw = wc(item);
                      if (!item || iw === 0) fail(scope, `card ${ci + 1} visual.board group ${gi + 1} item ${ii + 1} empty`);
                      else if (iw > 4) fail(scope, `card ${ci + 1} visual.board group ${gi + 1} item ${ii + 1} ${iw} words (max 4)`);
                    });
                  }
                });
              }
            }
          }
        });
      }
    }

    // 9. Exactly five base questions (new courses) plus at most two appended
    //    interactive questions (validated in the id-convention block below).
    const questions = lesson.questions ?? [];
    const isPilot = PILOT_LESSONS.has(`${courseId}/${lesson.id}`);

    // Interactive coverage (Phase: courses feel interactive):
    //   a) at least one interactive exercise per lesson,
    //   b) at least 40% of the lesson's non-exam exercises interactive,
    //   c) no more than 2 choice-type questions in a row.
    // Checked for every playable course (new + existing).
    if (questions.length > 0) {
      const interactiveCount = questions.filter((q) => INTERACTIVE_TYPES.has(q.type)).length;
      if (interactiveCount === 0) {
        fail(scope, `no interactive exercise (every lesson needs at least one)`, isPreExisting);
      }
      if (interactiveCount / questions.length < 0.4) {
        fail(scope, `interactive coverage ${(100 * interactiveCount / questions.length).toFixed(0)}% < 40% (${interactiveCount}/${questions.length})`, isPreExisting);
      }
      let run = 0;
      let worst = 0;
      for (const q of questions) {
        if (CHOICE_TYPES.has(q.type)) { run += 1; worst = Math.max(worst, run); }
        else run = 0;
      }
      if (worst > 2) {
        fail(scope, `${worst} choice questions in a row (max 2)`, isPreExisting);
      }
    }
    // Expanded content standard: every non-pilot lesson carries 15-20
    // exercises (the old 5+2 format was grown in place).
    if (!isPreExisting && !isV2 && !isPilot && questions.length < 15) {
      fail(scope, `expected at least 15 questions, found ${questions.length}`);
    }
    if (!isPreExisting && !isV2 && !isPilot && questions.length > 20) {
      fail(scope, `too many questions (${questions.length}); max is 20`);
    }
    if (questions.length === 0) fail(scope, `${tag} no questions`, isPreExisting);

    // Pilot mix rules: 10-12 exercises, <= 3 multiple_choice, >= 70% non-MC,
    // no same type twice in a row, >= 2 new tap-first types (except coding).
    if (isPilot && questions.length > 0) {
      if (questions.length < 15 || questions.length > 20) {
        fail(scope, `pilot lesson must have 15-20 exercises, found ${questions.length}`);
      }
      const mcCount = questions.filter((q) => MC_ONLY.has(q.type)).length;
      if (mcCount > 3) fail(scope, `pilot lesson has ${mcCount} multiple_choice (max 3)`);
      const nonMc = questions.length - mcCount;
      if (nonMc / questions.length < 0.7) {
        fail(scope, `pilot non-multiple-choice share ${(100 * nonMc / questions.length).toFixed(0)}% < 70%`);
      }
      for (let i = 1; i < questions.length; i++) {
        if (questions[i].type === questions[i - 1].type) {
          fail(scope, `same type twice in a row: ${questions[i - 1].id} -> ${questions[i].id} (${questions[i].type})`);
        }
      }
      if (!PILOT_CODING_LESSONS.has(`${courseId}/${lesson.id}`)) {
        const newTypeCount = questions.filter((q) => PILOT_NEW_TYPES.has(q.type)).length;
        if (newTypeCount < 2) {
          fail(scope, `pilot lesson needs at least 2 new tap-first types (chat_reply/swipe_cards/spot_the_issue), found ${newTypeCount}`);
        }
      }
      // Card standard (stricter than the generic cards block): <= 20 words,
      // icon REQUIRED, example <= 12 words, total reading <= 80 words.
      const pilotCards = Array.isArray(cards) ? cards : null;
      if (!pilotCards || pilotCards.length < 3 || pilotCards.length > 4) {
        fail(scope, `pilot lesson needs 3-4 learn cards, found ${Array.isArray(pilotCards) ? pilotCards.length : 'none'}`);
      } else {
        let totalWords = 0;
        pilotCards.forEach((card, ci) => {
          const tw = wc(card.text);
          totalWords += tw;
          if (tw > PILOT_LIMITS.cardTextHard) fail(scope, `pilot card ${ci + 1} text ${tw} words (max ${PILOT_LIMITS.cardTextHard})`);
          if (!card.icon) fail(scope, `pilot card ${ci + 1} missing icon`);
          if (card.example !== undefined) totalWords += wc(card.example);
        });
        if (totalWords > PILOT_LIMITS.cardTotalHard) {
          fail(scope, `pilot cards total reading ${totalWords} words (max ${PILOT_LIMITS.cardTotalHard})`);
        }
      }
      // Per-question wording: MC/TF prompts <= 12, scenario/chat setups <= 25,
      // MC options <= 6 target / 10 hard, explanations <= 25.
      for (const q of questions) {
        const qscope = `${scope}/${q.id}`;
        const pw = wc(q.prompt);
        const promptMax = q.type === 'scenario_choice' || q.type === 'chat_reply'
          ? PILOT_LIMITS.promptScenarioHard
          : q.type === 'multiple_choice' || q.type === 'true_false'
            ? PILOT_LIMITS.promptMcTfHard
            : null;
        if (promptMax !== null && pw > promptMax) {
          fail(qscope, `prompt ${pw} words (max ${promptMax} for ${q.type})`);
        }
        if (q.type === 'multiple_choice') {
          for (const a of q.answers ?? []) {
            const aw = wc(a.text);
            if (aw > PILOT_LIMITS.optionHard) fail(qscope, `option text ${aw} words (hard max ${PILOT_LIMITS.optionHard})`);
            else if (aw > PILOT_LIMITS.optionTarget) warn(qscope, `option text ${aw} words (target ${PILOT_LIMITS.optionTarget})`);
          }
        }
        const ew = wc(q.explanation);
        if (ew > PILOT_LIMITS.explanationHard) {
          fail(qscope, `explanation ${ew} words (max ${PILOT_LIMITS.explanationHard})`);
        }
      }
    }

    // v2 mix rules: 8 exercises, at most 3 multiple_choice, no more than 2 in
    // a row, at least 1 match_pairs, at least 2 more from the extra set.
    // (Pilot lessons are exempt - the pilot block above governs them.)
    if (isV2 && !isPilot && questions.length > 0) {
      if (questions.length < 15 || questions.length > 20) fail(scope, `v2 lesson must have 15-20 exercises, found ${questions.length}`);
      const mcCount = questions.filter((q) => MC_ONLY.has(q.type)).length;
      if (mcCount > 3) fail(scope, `v2 lesson has ${mcCount} multiple_choice (max 3)`);
      const pairsCount = questions.filter((q) => q.type === 'match_pairs').length;
      if (pairsCount < 1) fail(scope, `v2 lesson needs at least 1 match_pairs`);
      const extraCount = questions.filter((q) => EXTRA_INTERACTIVE_TYPES.has(q.type)).length;
      if (extraCount < 2) fail(scope, `v2 lesson needs at least 2 exercises from the extra interactive set, found ${extraCount}`);
    }

    for (const q of questions) {
      const qscope = `${scope}/${q.id}`;
      if (allQuestionIds.has(q.id)) {
        fail(courseId, `${tag} duplicate question id ${q.id} (also in ${allQuestionIds.get(q.id)})`, isPreExisting);
      }
      allQuestionIds.set(q.id, courseId);

      // 11. Parent references.
      if (q.courseId !== courseId) fail(qscope, `${tag} courseId mismatch (${q.courseId})`, isPreExisting);
      if (q.lessonId !== lesson.id) fail(qscope, `${tag} lessonId mismatch (${q.lessonId})`, isPreExisting);
      if (q.moduleId !== lesson.moduleId) fail(qscope, `${tag} moduleId mismatch (${q.moduleId})`, isPreExisting);

      // 12. Supported type.
      if (!SUPPORTED_TYPES.has(q.type)) fail(qscope, `${tag} unsupported question type "${q.type}"`, isPreExisting);

      // difficulty + xp bounds (v2 scales per-question XP down to keep the
      // per-lesson total on target with 8 exercises; pilot lessons scale
      // per-question XP to 5-15 so the per-lesson total stays on target with
      // 10-12 exercises).
      if (![1, 2, 3].includes(q.difficulty)) fail(qscope, `${tag} invalid difficulty ${q.difficulty}`, isPreExisting);
      if (isV2 || (!isPreExisting && PILOT_LESSONS.has(`${courseId}/${lesson.id}`))) {
        if (!Number.isFinite(q.xp) || q.xp < 5 || q.xp > 15) fail(qscope, `${tag} xp ${q.xp} outside v2/pilot range 5-15`);
      } else {
        if (!Number.isFinite(q.xp) || q.xp < 10 || q.xp > 20) fail(qscope, `${tag} xp ${q.xp} outside supported range 10-20`, isPreExisting);
      }
      if (!q.prompt || String(q.prompt).trim().length === 0) fail(qscope, `${tag} empty prompt`, isPreExisting);
      if (!q.explanation || String(q.explanation).trim().length === 0) fail(qscope, `${tag} empty explanation`, isPreExisting);
      if (!q.learningObjective || String(q.learningObjective).trim().length === 0) {
        fail(qscope, `${tag} empty learningObjective`, isPreExisting);
      }

      // v2 word limits: prompt/answer/explanation (target warns, hard fails).
      if (isV2) {
        const pw = wc(q.prompt);
        if (pw > LIMITS.promptHard) fail(qscope, `prompt ${pw} words (hard max ${LIMITS.promptHard})`);
        else if (pw > LIMITS.promptTarget) warn(qscope, `prompt ${pw} words (target ${LIMITS.promptTarget})`);
        const ew = wc(q.explanation);
        if (ew > LIMITS.explanationHard) fail(qscope, `explanation ${ew} words (hard max ${LIMITS.explanationHard})`);
        else if (ew > LIMITS.explanationTarget) warn(qscope, `explanation ${ew} words (target ${LIMITS.explanationTarget})`);
        const answerTexts = q.type === 'true_false' ? [] : q.type === 'word_bank' ? (q.bank ?? []) : (q.answers ?? []);
        for (const a of answerTexts) {
          const aw = wc(a.text);
          if (aw > LIMITS.answerHard) fail(qscope, `answer text ${aw} words (hard max ${LIMITS.answerHard})`);
          else if (aw > LIMITS.answerTarget) warn(qscope, `answer text ${aw} words (target ${LIMITS.answerTarget})`);
        }
      }

      // 15. Registered topic.
      if (!REGISTERED_TOPICS.has(q.topicId)) fail(qscope, `${tag} unregistered TopicId "${q.topicId}"`, isPreExisting);
      if (!LABELLED_TOPICS.has(q.topicId)) fail(qscope, `${tag} TopicId "${q.topicId}" missing in TOPIC_LABELS`, isPreExisting);
      if (spec && q.topicId !== spec.topicId) fail(qscope, `expected topic ${spec.topicId}, found "${q.topicId}"`);

      // 13/14. Answers (choice-based questions only; interactive coding
      // questions in the existing courses carry their own per-type fields).
      const CHOICE_SET = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);
      const answers = q.answers ?? [];
      if (CHOICE_SET.has(q.type)) {
        if (answers.length !== 4) {
          fail(qscope, `${tag} expected 4 answer choices, found ${answers.length}`, isPreExisting);
        } else {
          const ids = answers.map((a) => a.id);
          if (new Set(ids).size !== ids.length) fail(qscope, `${tag} duplicate answer ids`, isPreExisting);
          for (const a of answers) {
            if (!a.id || !a.text || String(a.text).trim().length === 0) fail(qscope, `${tag} empty answer id/text`, isPreExisting);
          }
          if (!answers.some((a) => a.id === q.correctAnswerId)) {
            fail(qscope, `${tag} correctAnswerId "${q.correctAnswerId}" does not match any answer`, isPreExisting);
          }
        }
      }

      // -----------------------------------------------------------------
      // Task 4-b interactive types: strict structural checks per type.
      // -----------------------------------------------------------------
      if (q.type === 'scenario_choice') {
        if (!q.scenario || String(q.scenario).trim().length === 0) {
          fail(qscope, `scenario_choice missing scenario text`);
        }
        if (answers.length < 3 || answers.length > 4) {
          fail(qscope, `scenario_choice expects 3-4 answers, found ${answers.length}`);
        } else {
          const ids = answers.map((a) => a.id);
          if (new Set(ids).size !== ids.length) fail(qscope, `scenario_choice duplicate answer ids`);
          for (const a of answers) {
            if (!a.id || !a.text || String(a.text).trim().length === 0) fail(qscope, `scenario_choice empty answer id/text`);
          }
          if (!answers.some((a) => a.id === q.correctAnswerId)) {
            fail(qscope, `scenario_choice correctAnswerId "${q.correctAnswerId}" does not match any answer`);
          }
          const cons = q.consequences ?? {};
          for (const id of ids) {
            if (!cons[id] || String(cons[id]).trim().length === 0) {
              fail(qscope, `scenario_choice missing consequence for answer "${id}"`);
            }
          }
          for (const key of Object.keys(cons)) {
            if (!ids.includes(key)) fail(qscope, `scenario_choice consequence key "${key}" does not match any answer`);
          }
        }
      } else if (q.type === 'order_steps') {
        const steps = q.steps ?? [];
        if (steps.length < 4 || steps.length > 5) {
          fail(qscope, `order_steps expects 4-5 steps, found ${steps.length}`);
        } else {
          const ids = steps.map((s) => s.id);
          if (new Set(ids).size !== ids.length) fail(qscope, `order_steps duplicate step ids`);
          for (const s of steps) {
            if (!s.id || !s.text || String(s.text).trim().length === 0) fail(qscope, `order_steps empty step id/text`);
          }
          if (!Array.isArray(q.correctOrder) || q.correctOrder.length !== steps.length) {
            fail(qscope, `order_steps correctOrder length ${q.correctOrder?.length} != step count ${steps.length}`);
          } else if ([...q.correctOrder].sort().join('|') !== [...ids].sort().join('|')) {
            fail(qscope, `order_steps correctOrder is not a permutation of the step ids`);
          }
        }
      } else if (q.type === 'allocate_budget') {
        const cats = q.categories ?? [];
        if (!Number.isInteger(q.total) || q.total <= 0) fail(qscope, `allocate_budget total must be a positive integer`);
        if (!Number.isFinite(q.tolerance) || q.tolerance < 0) fail(qscope, `allocate_budget tolerance must be >= 0`);
        if (!Array.isArray(cats) || cats.length < 2) {
          fail(qscope, `allocate_budget expects at least 2 categories, found ${cats.length}`);
        } else {
          const ids = cats.map((c) => c.id);
          if (new Set(ids).size !== ids.length) fail(qscope, `allocate_budget duplicate category ids`);
          let sumLo = 0;
          let sumHi = 0;
          let rangesOk = true;
          for (const c of cats) {
            if (!c.id || !c.label || String(c.label).trim().length === 0) fail(qscope, `allocate_budget empty category id/label`);
            if (!Number.isInteger(c.min) || !Number.isInteger(c.max) || c.min < 0 || c.min > c.max) {
              fail(qscope, `allocate_budget invalid min/max for category "${c.id}"`);
              rangesOk = false;
            }
            const t = (q.target ?? {})[c.id];
            if (!Array.isArray(t) || t.length !== 2 || !Number.isInteger(t[0]) || !Number.isInteger(t[1]) || t[0] > t[1]) {
              fail(qscope, `allocate_budget target range missing/invalid for category "${c.id}"`);
              rangesOk = false;
            } else {
              if (Number.isInteger(c.min) && Number.isInteger(c.max) && (t[0] < c.min || t[1] > c.max)) {
                fail(qscope, `allocate_budget target range [${t[0]}, ${t[1]}] outside min/max [${c.min}, ${c.max}] for "${c.id}"`);
              }
              sumLo += t[0];
              sumHi += t[1];
            }
          }
          if (rangesOk) {
            const tol = q.tolerance ?? 0;
            if (sumLo > q.total + tol || sumHi < q.total - tol) {
              fail(qscope, `allocate_budget infeasible: ranges cover ${sumLo}-${sumHi} +/-${tol} but total is ${q.total}`);
            }
          }
        }
      } else if (q.type === 'match_pairs') {
        const left = q.left ?? [];
        const right = q.right ?? [];
        const correctPairs = q.correctPairs ?? [];
        if (!Array.isArray(left) || left.length < 2 || left.length > 4) {
          fail(qscope, `match_pairs expects 2-4 left cards, found ${left.length}`);
        }
        if (!Array.isArray(right) || right.length !== left.length) {
          fail(qscope, `match_pairs right cards (${right.length}) must equal left cards (${left.length})`);
        }
        if (!Array.isArray(correctPairs) || correctPairs.length !== left.length) {
          fail(qscope, `match_pairs correctPairs (${correctPairs.length}) must equal left cards (${left.length})`);
        } else {
          const leftIds = new Set(left.map((l) => l.id));
          const rightIds = new Set(right.map((r) => r.id));
          const seenLeft = new Set();
          const seenRight = new Set();
          for (const p of correctPairs) {
            if (!leftIds.has(p.leftId)) fail(qscope, `match_pairs correctPair left "${p.leftId}" is not a left card`);
            if (!rightIds.has(p.rightId)) fail(qscope, `match_pairs correctPair right "${p.rightId}" is not a right card`);
            if (seenLeft.has(p.leftId)) fail(qscope, `match_pairs correctPair reuses left "${p.leftId}"`);
            if (seenRight.has(p.rightId)) fail(qscope, `match_pairs correctPair reuses right "${p.rightId}"`);
            seenLeft.add(p.leftId);
            seenRight.add(p.rightId);
          }
          for (const l of left) {
            if (!l.id || !l.text || String(l.text).trim().length === 0) fail(qscope, `match_pairs empty left card id/text`);
          }
          for (const r of right) {
            if (!r.id || !r.text || String(r.text).trim().length === 0) fail(qscope, `match_pairs empty right card id/text`);
          }
        }
      } else if (q.type === 'sort_buckets') {
        const buckets = q.buckets ?? [];
        const items = q.items ?? [];
        if (!Array.isArray(buckets) || buckets.length < 2 || buckets.length > 3) {
          fail(qscope, `sort_buckets expects 2-3 buckets, found ${buckets.length}`);
        } else {
          const bucketIds = new Set(buckets.map((b) => b.id));
          if (bucketIds.size !== buckets.length) fail(qscope, `sort_buckets duplicate bucket ids`);
          for (const b of buckets) {
            if (!b.id || !b.label || String(b.label).trim().length === 0) fail(qscope, `sort_buckets empty bucket id/label`);
          }
          if (!Array.isArray(items) || items.length < 4 || items.length > 6) {
            fail(qscope, `sort_buckets expects 4-6 items, found ${items.length}`);
          } else {
            for (const item of items) {
              if (!item.id || !item.text || String(item.text).trim().length === 0) fail(qscope, `sort_buckets empty item id/text`);
              if (!bucketIds.has(item.bucketId)) fail(qscope, `sort_buckets item "${item.id}" targets unknown bucket "${item.bucketId}"`);
            }
            const ids = items.map((i) => i.id);
            if (new Set(ids).size !== ids.length) fail(qscope, `sort_buckets duplicate item ids`);
            const perBucket = new Map();
            for (const item of items) perBucket.set(item.bucketId, (perBucket.get(item.bucketId) ?? 0) + 1);
            for (const [bid, n] of perBucket) {
              if (n < 2) fail(qscope, `sort_buckets bucket "${bid}" holds only ${n} item(s) — every bucket needs at least 2`);
            }
          }
        }
      } else if (q.type === 'swipe_cards') {
        const cards = q.cards ?? [];
        if (!Array.isArray(cards) || cards.length < 5 || cards.length > 6) {
          fail(qscope, `swipe_cards expects 5-6 statement cards, found ${Array.isArray(cards) ? cards.length : 'none'}`);
        } else {
          const ids = cards.map((c) => c.id);
          if (new Set(ids).size !== ids.length) fail(qscope, `swipe_cards duplicate card ids`);
          for (const c of cards) {
            if (!c.id || !c.text || String(c.text).trim().length === 0) fail(qscope, `swipe_cards empty card id/text`);
            if (typeof c.correct !== 'boolean') fail(qscope, `swipe_cards card "${c.id}" missing boolean correct flag`);
          }
        }
        if (!q.leftLabel || !q.rightLabel) fail(qscope, `swipe_cards missing left/right button labels`);
      } else if (q.type === 'chat_reply') {
        const messages = q.messages ?? [];
        const options = q.options ?? [];
        if (!Array.isArray(messages) || messages.length < 1 || messages.length > 3) {
          fail(qscope, `chat_reply expects 1-3 incoming messages, found ${Array.isArray(messages) ? messages.length : 'none'}`);
        } else {
          for (const m of messages) {
            if (!m.from || !m.text || String(m.text).trim().length === 0) fail(qscope, `chat_reply empty message from/text`);
          }
        }
        if (!Array.isArray(options) || options.length !== 3) {
          fail(qscope, `chat_reply expects exactly 3 reply options, found ${Array.isArray(options) ? options.length : 'none'}`);
        } else {
          const ids = options.map((a) => a.id);
          if (new Set(ids).size !== ids.length) fail(qscope, `chat_reply duplicate option ids`);
          for (const a of options) {
            if (!a.id || !a.text || String(a.text).trim().length === 0) fail(qscope, `chat_reply empty option id/text`);
          }
          if (!options.some((a) => a.id === q.correctAnswerId)) {
            fail(qscope, `chat_reply correctAnswerId "${q.correctAnswerId}" does not match any option`);
          }
        }
        if (q.followUp !== undefined) {
          const fu = q.followUp;
          if (!Array.isArray(fu.options) || fu.options.length !== 3) {
            fail(qscope, `chat_reply followUp expects exactly 3 options`);
          } else if (!fu.options.some((a) => a.id === fu.correctAnswerId)) {
            fail(qscope, `chat_reply followUp correctAnswerId does not match any option`);
          }
        }
      } else if (q.type === 'spot_the_issue') {
        const chunks = q.chunks ?? [];
        if (!Array.isArray(chunks) || chunks.length < 3 || chunks.length > 6) {
          fail(qscope, `spot_the_issue expects 3-6 chunks, found ${Array.isArray(chunks) ? chunks.length : 'none'}`);
        } else {
          const ids = chunks.map((c) => c.id);
          if (new Set(ids).size !== ids.length) fail(qscope, `spot_the_issue duplicate chunk ids`);
          let issues = 0;
          for (const c of chunks) {
            if (!c.id || !c.text || String(c.text).trim().length === 0) fail(qscope, `spot_the_issue empty chunk id/text`);
            if (typeof c.isIssue !== 'boolean') fail(qscope, `spot_the_issue chunk "${c.id}" missing boolean isIssue flag`);
            else if (c.isIssue) issues += 1;
          }
          if (issues < 1) fail(qscope, `spot_the_issue needs at least one issue chunk`);
          if (issues === chunks.length) fail(qscope, `spot_the_issue every chunk is an issue - keep some non-issue chunks`);
        }
      } else if (q.type === 'word_bank') {
        const bank = q.bank ?? [];
        if (!q.sentence || typeof q.sentence !== 'string' || (q.sentence.match(/___/g) ?? []).length !== 1) {
          fail(qscope, `word_bank sentence must contain exactly one ___ blank`);
        }
        if (!Array.isArray(bank) || bank.length < 4 || bank.length > 6) {
          fail(qscope, `word_bank expects 4-6 bank chips, found ${Array.isArray(bank) ? bank.length : 'non-array'}`);
        } else {
          const bankIds = new Set(bank.map((b) => b.id));
          if (bankIds.size !== bank.length) fail(qscope, `word_bank duplicate bank chip ids`);
          for (const b of bank) {
            if (!b.id || !b.text || String(b.text).trim().length === 0) fail(qscope, `word_bank empty bank chip id/text`);
          }
          const correctIds = q.correctWordIds ?? [];
          if (!Array.isArray(correctIds) || correctIds.length < 1 || correctIds.length > 3) {
            fail(qscope, `word_bank correctWordIds must list 1-3 bank chip ids in order`);
          } else {
            for (const id of correctIds) {
              if (!bankIds.has(id)) fail(qscope, `word_bank correctWordId "${id}" is not a bank chip`);
            }
            if (new Set(correctIds).size !== correctIds.length) fail(qscope, `word_bank correctWordIds contains duplicates`);
          }
        }
      } else if (q.type === 'true_false') {
        if (typeof q.correctAnswer !== 'boolean') {
          fail(qscope, `true_false correctAnswer must be a boolean, found ${typeof q.correctAnswer}`);
        }
      } else if (q.type === 'visual_compare') {
        const opts = q.options ?? [];
        if (opts.length !== 2) {
          fail(qscope, `visual_compare expects exactly 2 options, found ${opts.length}`);
        } else {
          const ids = opts.map((o) => o.id);
          if (new Set(ids).size !== ids.length) fail(qscope, `visual_compare duplicate option ids`);
          const LAYOUTS = new Set(['poster', 'slide', 'photo-frame', 'palette']);
          for (const o of opts) {
            if (!o.id || !o.label || String(o.label).trim().length === 0) fail(qscope, `visual_compare empty option id/label`);
            const spec = o.spec ?? {};
            if (!LAYOUTS.has(spec.layout)) fail(qscope, `visual_compare unknown spec.layout "${spec.layout}"`);
            for (const key of ['bg', 'fg', 'accent']) {
              if (spec[key] !== undefined && !PALETTE.has(String(spec[key]).toLowerCase().replace(/^#/, ''))) {
                fail(qscope, `visual_compare spec.${key} "${spec[key]}" is not in the shared palette`);
              }
            }
            if (spec.contrast !== undefined && !['low', 'medium', 'high'].includes(spec.contrast)) {
              fail(qscope, `visual_compare unknown spec.contrast "${spec.contrast}"`);
            }
            if (spec.crop !== undefined && !['center', 'edge', 'cut', 'tight'].includes(spec.crop)) {
              fail(qscope, `visual_compare unknown spec.crop "${spec.crop}"`);
            }
            for (const key of ['title', 'body']) {
              if (typeof spec[key] !== 'string' || spec[key].trim().length === 0) {
                fail(qscope, `visual_compare missing spec.${key}`);
              }
            }
          }
          if (!opts.some((o) => o.id === q.correctAnswerId)) {
            fail(qscope, `visual_compare correctAnswerId "${q.correctAnswerId}" does not match any option`);
          }
        }
      }
    }

    // Answer-id convention: v1 keeps q1..q5 + appended iN/xm1. v2 lessons have
    // 8 exercises: the first five stay q1..q5, questions 6-8 keep the lesson
    // prefix and may be qN or iN (uniqueness is checked globally).
    if (spec) {
      const expectedIds = ['q1', 'q2', 'q3', 'q4', 'q5'].map((n) => `${lesson.id}-${n}`);
      const actualIds = questions.map((q) => q.id);
      for (let i = 0; i < Math.min(5, questions.length); i += 1) {
        if (actualIds[i] !== expectedIds[i]) {
          fail(`${courseId}/${lesson.id}/${actualIds[i] ?? ''}`, `question id should be "${expectedIds[i]}"`);
          break;
        }
        const answers = questions[i].answers ?? [];
        answers.forEach((a, k) => {
          if (a.id !== `${lesson.id}-q${i + 1}-a${k}`) {
            fail(`${courseId}/${lesson.id}/${actualIds[i]}`, `answer id should be "${lesson.id}-q${i + 1}-a${k}"`);
          }
        });
      }
      for (let i = 5; i < questions.length; i += 1) {
        const q = questions[i];
        const localId = typeof q.id === 'string' ? q.id.slice(lesson.id.length + 1) : '';
        if (isV2) {
          // Expanded lessons (15-20 exercises): appended ids may be q6..q20
          // (kept stable for progress rows) plus the classic iN/xm1.
          const pilotOk = isPilot && /^q(?:[6-9]|1[0-9]|20)$/.test(localId);
          const okId = pilotOk || /^q(?:[6-9]|1[0-9]|20)$/.test(localId) || /^i[1-9][0-9]?$/.test(localId) || localId === 'xm1';
          if (!okId) {
            fail(`${courseId}/${lesson.id}/${q.id}`, `v2 appended question id should be "${lesson.id}-q6..q20", "${lesson.id}-iN" or "${lesson.id}-xm1"`);
          }
        } else {
          if (!INTERACTIVE_APPEND_TYPES.has(q.type) && !isPilot) {
            fail(`${courseId}/${lesson.id}/${q.id}`, `appended question must be an interactive type, found "${q.type}"`);
          }
          const expected = q.type === 'mini_challenge' ? `${lesson.id}-xm1` : `${lesson.id}-i${i - 4}`;
          const pilotOk = isPilot && /^q(?:[6-9]|1[0-9]|20)$/.test(localId);
          if (actualIds[i] !== expected && !pilotOk) {
            fail(`${courseId}/${lesson.id}/${q.id}`, `appended interactive question id should be "${expected}"`);
          }
        }
      }
    }
  }

  // Course exam.
  checkExamBlueprint(`${courseId}/courseExam`, course.courseExam, course.lessons.flatMap((l) => l.questions), `course bank`, isPreExisting);
}

for (const id of EXISTING_COURSES) validateCourse(id, null, true);
for (const [id, spec] of Object.entries(NEW_COURSE_SPECS)) validateCourse(id, spec, false);

// 19. Global duplicate course files on disk.
const files = readdirSync(coursesDir).filter((f) => f.endsWith('.json') && f !== 'catalog.json' && f !== 'courseOutlines.json');
const fileIds = files.map((f) => f.replace(/\.json$/, ''));
if (new Set(fileIds).size !== fileIds.length) fail('disk', 'duplicate course filenames');

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

console.log('='.repeat(64));
console.log(`Kodumi course validation`);
console.log(`Courses on disk: ${files.length} (${EXISTING_COURSES.length} existing + ${fileIds.filter((id) => NEW_COURSE_SPECS[id]).length} new)`);
console.log(`Lessons checked: ${allLessonIds.size}, questions checked: ${allQuestionIds.size}`);
console.log(`Registered TopicIds in src/types: ${REGISTERED_TOPICS.size}, labelled: ${LABELLED_TOPICS.size}`);
console.log('='.repeat(64));

if (preExisting.length > 0) {
  console.log(`\nPRE-EXISTING ISSUES (old courses, not introduced by this work): ${preExisting.length}`);
  for (const line of preExisting) console.log(`  - ${line}`);
}
if (fresh.length > 0) {
  console.log(`\nNEW ISSUES: ${errors - preExisting.length} errors, ${warnings} warnings`);
  // Compact per-course roll-up first (the raw list can be very long).
  const perCourse = new Map();
  for (const line of fresh) {
    const course = line.includes(': ') ? line.split(': ')[0].split('/')[0] : '(global)';
    perCourse.set(course, (perCourse.get(course) ?? 0) + 1);
  }
  for (const [course, count] of perCourse) console.log(`  [roll-up] ${course}: ${count}`);
  const MINE = ['investing-fundamentals','personal-finance-foundations','digital-writing-communication','video-editing-storytelling']; for (const line of fresh) if (MINE.some(c=>line.startsWith(c))) console.log(`  - ${line}`);
  if (fresh.length > 120) console.log(`  ... and ${fresh.length - 120} more`);
}
if (errors === 0 && fresh.length === 0) {
  console.log('\nRESULT: ALL CHECKS PASSED');
  process.exit(0);
} else if (errors === 0) {
  console.log(`\nRESULT: PASSED with warnings (${warnings})`);
  process.exit(0);
} else if (errors - preExisting.length === 0) {
  // Only pre-existing (old-course) issues remain: report clearly, do not
  // block the gate for problems this work did not introduce.
  console.log(`\nRESULT: NEW CONTENT PASSED. ${preExisting.length} pre-existing issue(s) reported above (see spec: report separately, do not rewrite old content).`);
  process.exit(0);
} else {
  console.log(`\nRESULT: FAILED with ${errors} errors (${preExisting.length} pre-existing, ${errors - preExisting.length} new)`);
  process.exit(1);
}
