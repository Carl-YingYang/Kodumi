import courseData from '../../../data/python-lessons.json';

import { Course, CourseModule, Lesson } from '@/types';

/**
 * Central course registry. Content lives in a bundled JSON file so lessons are
 * never hardcoded inside UI components. Adding a future course (for example C#)
 * only requires a new JSON file plus a small loader switch here.
 */
export const course = courseData as unknown as Course;

const lessonsById = new Map<string, Lesson>(course.lessons.map((l) => [l.id, l]));
const modulesById = new Map<string, CourseModule>(course.modules.map((m) => [m.id, m]));

/** Every lesson in canonical completion order (module by module). */
export const courseOrder: Lesson[] = course.modules
  .flatMap((m) => m.lessons)
  .map((id) => lessonsById.get(id))
  .filter((l): l is Lesson => Boolean(l));

export const totalLessonCount = courseOrder.length;

export function getLesson(id?: string): Lesson | undefined {
  if (!id) return undefined;
  return lessonsById.get(id);
}

export function getModule(id: string): CourseModule | undefined {
  return modulesById.get(id);
}

export function getModuleLessons(moduleId: string): Lesson[] {
  const mod = getModule(moduleId);
  if (!mod) return [];
  return mod.lessons
    .map((id) => lessonsById.get(id))
    .filter((l): l is Lesson => Boolean(l));
}

export function getModuleOfLesson(lesson: Lesson): CourseModule | undefined {
  return getModule(lesson.moduleId);
}

/** Index of a lesson in the canonical course order. */
export function lessonIndex(id: string): number {
  return courseOrder.findIndex((l) => l.id === id);
}

/** The first lesson that is not completed yet, in course order. */
export function getNextLesson(completedIds: string[]): Lesson | undefined {
  const done = new Set(completedIds);
  return courseOrder.find((l) => !done.has(l.id));
}

/** True when every lesson of the course is completed. */
export function isCourseCompleted(completedIds: string[]): boolean {
  return completedIds.length >= totalLessonCount;
}

/** True when every lesson of the given module is completed. */
export function isModuleCompleted(moduleId: string, completedIds: string[]): boolean {
  const mod = getModule(moduleId);
  if (!mod || mod.lessons.length === 0) return false;
  const done = new Set(completedIds);
  return mod.lessons.every((id) => done.has(id));
}

/** A lesson is unlocked when it is the first one or its predecessor is done. */
export function isLessonUnlocked(lessonId: string, completedIds: string[]): boolean {
  const idx = lessonIndex(lessonId);
  if (idx <= 0) return true;
  const prev = courseOrder[idx - 1];
  return completedIds.includes(prev.id);
}
