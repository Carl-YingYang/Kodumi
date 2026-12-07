import {
  courseOrder,
  getCourse,
  resolveContinueTarget,
  type CourseProgressStateLike,
} from '@/features/learning/courseRegistry';
import { isCustomCourseId, resolveCourse } from '@/features/learning/customCourses';
import type { Course, Lesson } from '@/types';

/**
 * Shared continue-first resolution used by the Home screen and the Course
 * Library "Continue learning" card.
 *
 *  - Bundled courses behave exactly like resolveContinueTarget.
 *  - When the last active course is a Game Master custom course (uuid id, not
 *    in the bundled registry), it is resolved through the custom-course loader
 *    (SQLite cache first, Supabase refresh when online) and the continue card
 *    points at its first incomplete lesson.
 *  - Unresolvable ids fall back to the plain bundled logic.
 */

export interface ContinueTarget {
  course: Course;
  lesson: Lesson;
}

export async function resolveContinueTargetAsync(
  courses: Record<string, CourseProgressStateLike>,
  lastCourseId: string | null,
  lastLessonId: string | null,
): Promise<ContinueTarget | undefined> {
  if (lastCourseId && !getCourse(lastCourseId) && isCustomCourseId(lastCourseId)) {
    const custom = await resolveCourse(lastCourseId);
    if (custom && custom.lessons.length > 0) {
      const progress = courses[lastCourseId];
      const completed = new Set(progress?.completedLessonIds ?? []);
      const tested = new Set(
        (progress?.testedOut ?? [])
          .filter((scope) => scope.scopeType === 'lesson')
          .map((scope) => scope.scopeId),
      );
      // Prefer the stored last lesson when it is still incomplete.
      const stored = lastLessonId
        ? custom.lessons.find((lesson) => lesson.id === lastLessonId)
        : undefined;
      if (stored && !completed.has(stored.id) && !tested.has(stored.id)) {
        return { course: custom, lesson: stored };
      }
      const next = courseOrder(custom).find(
        (lesson) => !completed.has(lesson.id) && !tested.has(lesson.id),
      );
      if (next) return { course: custom, lesson: next };
      // Custom course fully completed: fall through to bundled behavior.
    }
  }
  return resolveContinueTarget(courses, lastCourseId, lastLessonId);
}
