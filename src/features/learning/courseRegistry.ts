import catalogData from '../../../data/courses/catalog.json';
import pythonCourse from '../../../data/courses/python-foundations.json';
import csharpCourse from '../../../data/courses/csharp-foundations.json';
import aiFoundations from '../../../data/courses/ai-foundations.json';
import promptEngineering from '../../../data/courses/prompt-engineering.json';

import {
  CatalogEntry,
  Course,
  CourseModule,
  Lesson,
  Question,
} from '@/types';

/**
 * Central course registry for the multi-course architecture.
 *
 * Bundled JSON is the single source of truth: adding a future course means
 * adding a new JSON file plus one entry in the AVAILABLE_COURSES map below.
 * No learning-engine logic is course-specific.
 */

export const CATALOG: CatalogEntry[] = catalogData as CatalogEntry[];

const AVAILABLE_COURSES: Record<string, Course> = {
  'python-foundations': pythonCourse as unknown as Course,
  'csharp-foundations': csharpCourse as unknown as Course,
  'ai-foundations': aiFoundations as unknown as Course,
  'prompt-engineering': promptEngineering as unknown as Course,
};

export function getCourse(courseId?: string | null): Course | undefined {
  if (!courseId) return undefined;
  return AVAILABLE_COURSES[courseId];
}

export function requireCourse(courseId: string): Course {
  const course = getCourse(courseId);
  if (!course) throw new Error(`Unknown course: ${courseId}`);
  return course;
}

export function availableCourses(): Course[] {
  return Object.values(AVAILABLE_COURSES);
}

export function catalogEntry(courseId: string): CatalogEntry | undefined {
  return CATALOG.find((c) => c.id === courseId);
}

// ---------------------------------------------------------------------------
// Per-course lookup helpers (all course-scoped, no global state)
// ---------------------------------------------------------------------------

const lessonsByIdCache = new Map<string, Map<string, Lesson>>();

function lessonsById(course: Course): Map<string, Lesson> {
  let cache = lessonsByIdCache.get(course.id);
  if (!cache) {
    cache = new Map(course.lessons.map((l) => [l.id, l]));
    lessonsByIdCache.set(course.id, cache);
  }
  return cache;
}

const modulesByIdCache = new Map<string, Map<string, CourseModule>>();

function modulesById(course: Course): Map<string, CourseModule> {
  let cache = modulesByIdCache.get(course.id);
  if (!cache) {
    cache = new Map(course.modules.map((m) => [m.id, m]));
    modulesByIdCache.set(course.id, cache);
  }
  return cache;
}

/** Every lesson of the course in canonical completion order (module by module). */
export function courseOrder(course: Course): Lesson[] {
  const byId = lessonsById(course);
  return course.modules
    .flatMap((m) => m.lessons)
    .map((id) => byId.get(id))
    .filter((l): l is Lesson => Boolean(l));
}

export function getLesson(course: Course, lessonId?: string | null): Lesson | undefined {
  if (!lessonId) return undefined;
  return lessonsById(course).get(lessonId);
}

export function getModule(course: Course, moduleId: string): CourseModule | undefined {
  return modulesById(course).get(moduleId);
}

export function getModuleLessons(course: Course, moduleId: string): Lesson[] {
  const mod = getModule(course, moduleId);
  if (!mod) return [];
  return mod.lessons
    .map((id) => lessonsById(course).get(id))
    .filter((l): l is Lesson => Boolean(l));
}

export function lessonIndex(course: Course, lessonId: string): number {
  return courseOrder(course).findIndex((l) => l.id === lessonId);
}

/** Questions of a whole module, in lesson order. */
export function moduleQuestions(course: Course, moduleId: string): Question[] {
  return getModuleLessons(course, moduleId).flatMap((l) => l.questions);
}

/** All questions of the course (course exam bank). */
export function courseQuestions(course: Course): Question[] {
  return course.lessons.flatMap((l) => l.questions);
}

export function questionById(course: Course, questionId: string): Question | undefined {
  return courseQuestions(course).find((q) => q.id === questionId);
}

// ---------------------------------------------------------------------------
// Progress-derived predicates (pure functions of the course progress state)
// ---------------------------------------------------------------------------

export interface CourseProgressLike {
  completedLessonIds: string[];
  testedOut: { scopeType: 'lesson' | 'module'; scopeId: string }[];
}

export function isLessonCompleted(course: Course, lessonId: string, progress: CourseProgressLike): boolean {
  return progress.completedLessonIds.includes(lessonId);
}

export function isScopeTestedOut(
  progress: CourseProgressLike,
  scopeType: 'lesson' | 'module',
  scopeId: string
): boolean {
  return progress.testedOut.some((t) => t.scopeType === scopeType && t.scopeId === scopeId);
}

/** A lesson is unlocked when it is first, its predecessor is done, or its module was tested out. */
export function isLessonUnlocked(course: Course, lessonId: string, progress: CourseProgressLike): boolean {
  const order = courseOrder(course);
  const idx = order.findIndex((l) => l.id === lessonId);
  if (idx <= 0) return true;
  const lesson = order[idx];
  if (lesson && isScopeTestedOut(progress, 'module', lesson.moduleId)) return true;
  const prev = order[idx - 1];
  return Boolean(prev) && isLessonCompleted(course, prev.id, progress);
}

export function isModuleCompleted(course: Course, moduleId: string, progress: CourseProgressLike): boolean {
  const mod = getModule(course, moduleId);
  if (!mod || mod.lessons.length === 0) return false;
  return mod.lessons.every(
    (id) => isLessonCompleted(course, id, progress) || isScopeTestedOut(progress, 'lesson', id)
  );
}

/**
 * A module's exam unlocks when every lesson is completed or tested out.
 */
export function isModuleExamUnlocked(course: Course, moduleId: string, progress: CourseProgressLike): boolean {
  return isModuleCompleted(course, moduleId, progress);
}

/** The course exam unlocks when every module is completed or tested out. */
export function isCourseExamUnlocked(course: Course, progress: CourseProgressLike): boolean {
  return course.modules.every((m) => isModuleCompleted(course, m.id, progress));
}

export function isCourseCompleted(course: Course, progress: CourseProgressLike): boolean {
  const order = courseOrder(course);
  return order.every(
    (l) => isLessonCompleted(course, l.id, progress) || isScopeTestedOut(progress, 'lesson', l.id)
  );
}

/** The first lesson that is neither completed nor tested out, in course order. */
export function getNextLesson(course: Course, progress: CourseProgressLike): Lesson | undefined {
  const order = courseOrder(course);
  return order.find(
    (l) => !isLessonCompleted(course, l.id, progress) && !isScopeTestedOut(progress, 'lesson', l.id)
  );
}

export function completedLessonCount(course: Course, progress: CourseProgressLike): number {
  return courseOrder(course).filter((l) => isLessonCompleted(course, l.id, progress)).length;
}

export function testedOutLessonCount(course: Course, progress: CourseProgressLike): number {
  return courseOrder(course).filter((l) => isScopeTestedOut(progress, 'lesson', l.id)).length;
}

/** Completion percentage counts completed + tested-out lessons over the total. */
export function courseCompletionPercent(course: Course, progress: CourseProgressLike): number {
  const order = courseOrder(course);
  if (order.length === 0) return 0;
  const done = order.filter(
    (l) => isLessonCompleted(course, l.id, progress) || isScopeTestedOut(progress, 'lesson', l.id)
  ).length;
  return Math.round((done / order.length) * 100);
}

/**
 * Resolves the continue-first target for the Home screen: the most recently
 * active course, then its next incomplete lesson. Falls back to the first
 * available course when nothing has been started yet.
 */
export function resolveContinueTarget(
  courses: Record<string, CourseProgressStateLike>,
  lastCourseId: string | null,
  lastLessonId: string | null
): { course: Course; lesson: Lesson } | undefined {
  const ordered: Course[] = [];
  const push = (id?: string | null) => {
    const c = getCourse(id ?? undefined);
    if (c && !ordered.includes(c)) ordered.push(c);
  };
  push(lastCourseId);
  for (const entry of availableCourses()) push(entry.id);

  for (const course of ordered) {
    const progress = courses[course.id];
    if (!progress) continue;
    if (courseCompletionPercent(course, progress) >= 100) continue;
    // Prefer the stored last lesson when it is still incomplete.
    const lastLesson = getLesson(course, lastLessonId);
    if (
      lastLesson &&
      lastLesson.moduleId &&
      getModule(course, lastLesson.moduleId) &&
      !isLessonCompleted(course, lastLesson.id, progress) &&
      !isScopeTestedOut(progress, 'lesson', lastLesson.id)
    ) {
      return { course, lesson: lastLesson };
    }
    const next = getNextLesson(course, progress);
    if (next) return { course, lesson: next };
  }
  // Nothing started anywhere: default to the first available course.
  const fallback = availableCourses()[0];
  if (fallback) {
    const first = courseOrder(fallback)[0];
    if (first) return { course: fallback, lesson: first };
  }
  return undefined;
}

export interface CourseProgressStateLike extends CourseProgressLike {
  courseId: string;
}
