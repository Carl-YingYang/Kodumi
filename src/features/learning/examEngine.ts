import {
  BlueprintItem,
  Course,
  ExamBlueprint,
  ExamForm,
  ExamKind,
  Question,
  isInteractiveLessonType,
} from '@/types';
import { courseQuestions, getCourse, moduleQuestions } from '@/features/learning/courseRegistry';
import { buildChoiceOrderMap, createRng, newSeed, shuffleWithSeed, topicSpreadOrder } from '@/features/learning/randomization';

/**
 * Randomized assessment generation.
 *
 * Exams are assembled from a coverage blueprint: each blueprint item names a
 * topic and how many questions it contributes. Questions are drawn from the
 * matching topic pool (scoped to the module for module exams, the whole course
 * for the course exam), never duplicated within one attempt, and ordered so
 * same-topic questions are spread apart.
 *
 * If a topic pool is smaller than the blueprint asks for, the generator takes
 * the whole pool and records a coverage gap (honest fallback, documented in
 * LEARNING_AND_EXAM_SYSTEM.md).
 */

export const examIdForModule = (courseId: string, moduleId: string) => `module:${courseId}:${moduleId}`;
export const examIdForCourse = (courseId: string) => `course:${courseId}`;
export const examIdForDiagnostic = (courseId: string, moduleId: string) => `diagnostic:${courseId}:${moduleId}`;

export function parseExamId(
  examId: string
): { kind: ExamKind; courseId: string; moduleId?: string } | null {
  const parts = examId.split(':');
  if (parts.length === 3 && parts[0] === 'module') {
    return { kind: 'module', courseId: parts[1], moduleId: parts[2] };
  }
  if (parts.length === 3 && parts[0] === 'diagnostic') {
    return { kind: 'diagnostic', courseId: parts[1], moduleId: parts[2] };
  }
  if (parts.length === 2 && parts[0] === 'course') {
    return { kind: 'course', courseId: parts[1] };
  }
  return null;
}

export function getExamBlueprint(course: Course, kind: ExamKind, moduleId?: string): ExamBlueprint | null {
  if (kind === 'module') {
    const mod = course.modules.find((m) => m.id === moduleId);
    return mod?.exam ?? null;
  }
  if (kind === 'course') {
    return course.courseExam ?? null;
  }
  return null;
}

interface BlueprintDraw {
  questions: Question[];
  gaps: string[];
}

function drawFromBlueprint(
  pool: Question[],
  blueprint: BlueprintItem[],
  rng: () => number
): BlueprintDraw {
  const used = new Set<string>();
  const picked: Question[] = [];
  const gaps: string[] = [];

  for (const item of blueprint) {
    const preferredTypes = item.types;
    let eligible = pool.filter((q) => !used.has(q.id) && q.topicId === item.topicId);
    if (preferredTypes && preferredTypes.length > 0) {
      // Prefer the requested exercise types but fall back to the rest of the
      // topic pool when the preferred set is too small.
      const preferred = shuffleWithSeed(
        eligible.filter((q) => preferredTypes.includes(q.type)),
        rng
      );
      const others = shuffleWithSeed(
        eligible.filter((q) => !preferredTypes.includes(q.type)),
        rng
      );
      eligible = [...preferred, ...others];
    } else {
      eligible = shuffleWithSeed(eligible, rng);
    }
    const take = Math.min(item.count, eligible.length);
    if (take < item.count) {
      gaps.push(`topic ${item.topicId}: wanted ${item.count}, bank has ${eligible.length}`);
    }
    for (const q of eligible.slice(0, take)) {
      used.add(q.id);
      picked.push(q);
    }
  }

  return { questions: picked, gaps };
}

/**
 * Generates a randomized exam form. Each call represents one attempt;
 * retakes call this again with a fresh seed.
 *
 * `courseOverride` lets callers that already resolved a course (bundled OR
 * custom Game Master course) supply it directly - custom courses are not in
 * the bundled registry, so without the override every custom exam used to
 * throw "Unknown course".
 */
export function generateExamForm(examId: string, seed?: number, courseOverride?: Course): ExamForm {
  const parsed = parseExamId(examId);
  if (!parsed) throw new Error(`Invalid exam id: ${examId}`);
  const course =
    courseOverride && courseOverride.id === parsed.courseId
      ? courseOverride
      : getCourse(parsed.courseId);
  if (!course) throw new Error(`Unknown course: ${parsed.courseId}`);

  const blueprint =
    getExamBlueprint(course, parsed.kind, parsed.moduleId) ??
    (parsed.kind === 'diagnostic'
      ? { questionCount: 8, durationMinutes: 0, passScore: 80, blueprint: diagnosticBlueprintFor(course, parsed.moduleId ?? '') }
      : null);
  if (!blueprint) throw new Error(`No exam configuration for ${examId}`);

  const usedSeed = seed ?? newSeed();
  const rng = createRng(usedSeed);

  // Exams stay MCQ/code: the interactive life-skills types (scenario_choice,
  // order_steps, allocate_budget, visual_compare) never enter a randomized
  // exam form. Coverage gaps only report topics the blueprint asked for.
  const fullPool =
    parsed.kind === 'module'
      ? moduleQuestions(course, parsed.moduleId ?? '')
      : courseQuestions(course);
  const pool = fullPool.filter((q) => !isInteractiveLessonType(q.type));

  const { questions, gaps } = drawFromBlueprint(pool, blueprint.blueprint, rng);
  const ordered = topicSpreadOrder(questions, rng);
  const choiceOrder = buildChoiceOrderMap(ordered, rng);

  return {
    seed: usedSeed,
    examId,
    kind: parsed.kind,
    courseId: course.id,
    moduleId: parsed.moduleId,
    questionIds: ordered.map((q) => q.id),
    choiceOrder,
    coverageGaps: gaps,
  };
}

/**
 * Blueprint for a Jump Ahead diagnostic: sample evenly from every topic that
 * has questions inside the target module, up to DIAGNOSTIC_QUESTION_COUNT.
 */
export const DIAGNOSTIC_QUESTION_COUNT = 8;
export const DIAGNOSTIC_PASS_SCORE = 80;

function diagnosticBlueprintFor(course: Course, moduleId: string): BlueprintItem[] {
  // Same eligibility rule as the draw pool: interactive lesson types never
  // appear in assessments, so topics holding only those are not sampled.
  const pool = moduleQuestions(course, moduleId).filter((q) => !isInteractiveLessonType(q.type));
  const byTopic = new Map<string, number>();
  for (const q of pool) {
    byTopic.set(q.topicId, (byTopic.get(q.topicId) ?? 0) + 1);
  }
  // Even slice: round-robin one question per topic until the target count.
  const items: BlueprintItem[] = [];
  const topics = [...byTopic.keys()];
  let remaining = Math.min(DIAGNOSTIC_QUESTION_COUNT, pool.length);
  let round = 0;
  while (remaining > 0) {
    let progressed = false;
    for (const topic of topics) {
      if (remaining <= 0) break;
      const available = byTopic.get(topic) ?? 0;
      if (available > round) {
        const existing = items.find((i) => i.topicId === topic);
        if (existing) existing.count += 1;
        else items.push({ topicId: topic as BlueprintItem['topicId'], count: 1 });
        remaining -= 1;
        progressed = true;
      }
    }
    if (!progressed) break;
    round += 1;
  }
  return items;
}

/** Exam duration in seconds (0 = untimed). */
export function examDurationSec(course: Course, kind: ExamKind, moduleId?: string): number {
  const blueprint = getExamBlueprint(course, kind, moduleId);
  if (!blueprint || blueprint.durationMinutes <= 0) return 0;
  return blueprint.durationMinutes * 60;
}

/** Score percentage from per-question correctness records. */
export function examScoreFromAnswers(
  answers: Record<string, { correct: boolean }>,
  total: number
): { score: number; correctCount: number } {
  const correctCount = Object.values(answers).filter((a) => a.correct).length;
  const score = total === 0 ? 0 : Math.round((correctCount / total) * 100);
  return { score, correctCount };
}
