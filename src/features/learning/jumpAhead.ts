import { Course } from '@/types';
import { getCourse } from '@/features/learning/courseRegistry';
import {
  DIAGNOSTIC_PASS_SCORE,
  DIAGNOSTIC_QUESTION_COUNT,
  examIdForDiagnostic,
} from '@/features/learning/examEngine';

/**
 * Jump Ahead / Test Out rules.
 *
 * A learner who already knows a module can take a short randomized diagnostic.
 * - Questions are sampled evenly across the module's topics (up to 8).
 * - Passing marks the whole module as "tested out" (distinct from completed).
 * - Tested-out lessons keep their review access; they are never silently
 *   marked as ordinarily completed and award no lesson XP or bonuses.
 * - Failing recommends the lessons whose topics were answered wrong.
 * - Diagnostics award no XP and can be retaken with a fresh randomized form.
 */

export const JUMP_AHEAD_RULES = {
  questionCount: DIAGNOSTIC_QUESTION_COUNT,
  passScore: DIAGNOSTIC_PASS_SCORE,
} as const;

export interface DiagnosticEligibility {
  eligible: boolean;
  reason: string;
  questionCount: number;
}

/** Jump Ahead is offered once the module is completed or tested out... never for already-cleared modules. */
export function diagnosticEligibility(course: Course, moduleId: string): DiagnosticEligibility {
  const mod = course.modules.find((m) => m.id === moduleId);
  if (!mod) return { eligible: false, reason: 'Unknown module', questionCount: 0 };
  const questionPool = mod.lessons.flatMap((lessonId) => {
    const lesson = course.lessons.find((l) => l.id === lessonId);
    return lesson ? lesson.questions : [];
  });
  if (questionPool.length === 0) {
    return { eligible: false, reason: 'No questions available', questionCount: 0 };
  }
  return {
    eligible: true,
    reason: `Prove your knowledge of ${mod.title} in a short randomized assessment.`,
    questionCount: Math.min(JUMP_AHEAD_RULES.questionCount, questionPool.length),
  };
}

/**
 * After a failed diagnostic: recommend lessons, weakest topics first.
 * `courseOverride` supports custom Game Master courses (not in the bundled
 * registry); bundled courses resolve as before when it is omitted.
 */
export function recommendedLessons(
  courseId: string,
  moduleId: string,
  wrongByTopic: Record<string, number>,
  courseOverride?: Course
): { lessonId: string; title: string; topicLabel: string; misses: number }[] {
  const course = courseOverride && courseOverride.id === courseId ? courseOverride : getCourse(courseId);
  if (!course) return [];
  const mod = course.modules.find((m) => m.id === moduleId);
  if (!mod) return [];
  const lessons = mod.lessons
    .map((id) => course.lessons.find((l) => l.id === id))
    .filter((l): l is NonNullable<typeof l> => Boolean(l));
  return lessons
    .map((lesson) => {
      const topics = [...new Set(lesson.questions.map((q) => q.topicId))];
      const misses = topics.reduce((sum, t) => sum + (wrongByTopic[t] ?? 0), 0);
      const topicLabel = topics[0] ?? '';
      return { lessonId: lesson.id, title: lesson.title, topicLabel, misses };
    })
    .filter((r) => r.misses > 0)
    .sort((a, b) => b.misses - a.misses)
    .slice(0, 3);
}

export function diagnosticExamId(courseId: string, moduleId: string): string {
  return examIdForDiagnostic(courseId, moduleId);
}

/** True when the learner may still benefit from the module content. */
export function shouldOfferJumpAhead(course: Course, moduleId: string, isModuleTestedOut: boolean): boolean {
  if (isModuleTestedOut) return false;
  return diagnosticEligibility(course, moduleId).eligible;
}
