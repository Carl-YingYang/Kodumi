import catalogData from '../../../data/courses/catalog.json';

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
 * adding a new JSON file plus one loader below. Course JSON is loaded lazily
 * on first use (the catalog stays eager - it is small), so startup only
 * parses content the learner actually opens. The loader map keeps call sites
 * synchronous: `getCourse()` returns the course immediately on first call and
 * memoizes it afterwards.
 *
 * No learning-engine logic is course-specific.
 */

export const CATALOG: CatalogEntry[] = catalogData as CatalogEntry[];

/** Lazy course loaders - JSON parse deferred until first use. */
const COURSE_LOADERS: Record<string, () => Course> = {
  'python-foundations': () =>
    require('../../../data/courses/python-foundations.json') as unknown as Course,
  'csharp-foundations': () =>
    require('../../../data/courses/csharp-foundations.json') as unknown as Course,
};

const COURSE_CACHE: Record<string, Course | null> = {};

function loadCourse(courseId: string): Course | undefined {
  if (!(courseId in COURSE_CACHE)) {
    const loader = COURSE_LOADERS[courseId];
    let loaded: Course | null = null;
    if (loader) {
      try {
        loaded = loader();
      } catch {
        loaded = null;
      }
    }
    COURSE_CACHE[courseId] = loaded;
  }
  return COURSE_CACHE[courseId] ?? undefined;
}

export function getCourse(courseId?: string | null): Course | undefined {
  if (!courseId) return undefined;
  return loadCourse(courseId);
}

export function requireCourse(courseId: string): Course {
  const course = getCourse(courseId);
  if (!course) throw new Error(`Unknown course: ${courseId}`);
  return course;
}

/** Courses that can be resolved right now (catalog-available bundled ones). */
export function availableCourses(): Course[] {
  return CATALOG.filter((c) => c.available)
    .map((c) => loadCourse(c.id))
    .filter((c): c is Course => Boolean(c));
}

export function catalogEntry(courseId: string): CatalogEntry | undefined {
  return CATALOG.find((c) => c.id === courseId);
}

// ---------------------------------------------------------------------------
// Per-course lookup helpers (all course-scoped, memoized per course id)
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

const courseOrderCache = new Map<string, Lesson[]>();

/** Every lesson of the course in canonical completion order (unit by unit). */
export function courseOrder(course: Course): Lesson[] {
  let order = courseOrderCache.get(course.id);
  if (!order) {
    const byId = lessonsById(course);
    order = course.modules
      .flatMap((m) => m.lessons)
      .map((id) => byId.get(id))
      .filter((l): l is Lesson => Boolean(l));
    courseOrderCache.set(course.id, order);
  }
  return order;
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

/** Questions of a whole unit, in lesson order. */
export function moduleQuestions(course: Course, moduleId: string): Question[] {
  return getModuleLessons(course, moduleId).flatMap((l) => l.questions);
}

/** All questions of the course (final test bank). */
export function courseQuestions(course: Course): Question[] {
  return course.lessons.flatMap((l) => l.questions);
}

export function questionById(course: Course, questionId: string): Question | undefined {
  return courseQuestions(course).find((q) => q.id === questionId);
}

// ---------------------------------------------------------------------------
// Progress-derived predicates (pure functions of the course progress state,
// memoized per course+progress pair where callers loop repeatedly)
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

/** A lesson is unlocked when it is first, its predecessor is done, or its unit was tested out. */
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
 * A unit's test unlocks when every lesson is completed or tested out.
 */
export function isModuleExamUnlocked(course: Course, moduleId: string, progress: CourseProgressLike): boolean {
  return isModuleCompleted(course, moduleId, progress);
}

/** The final test unlocks when every unit is completed or tested out. */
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
 * True when the learner has actually done something in a course: completed
 * content, an attempt, XP, tracked time or recorded activity. The permanent
 * seed row (fresh install) is NOT started - Home must offer "Choose your
 * first course" instead of silently pointing at a default course.
 */
export function isCourseStarted(progress: {
  completedLessonIds: string[];
  testedOut: { scopeType: 'lesson' | 'module'; scopeId: string }[];
  completedQuestionIds?: string[];
  exams?: Record<string, unknown>;
  xp?: number;
  timeSpentSec?: number;
  lastActivityAt?: string | null;
}): boolean {
  return (
    progress.completedLessonIds.length > 0 ||
    progress.testedOut.length > 0 ||
    (progress.completedQuestionIds?.length ?? 0) > 0 ||
    Object.keys(progress.exams ?? {}).length > 0 ||
    (progress.xp ?? 0) > 0 ||
    (progress.timeSpentSec ?? 0) > 0 ||
    progress.lastActivityAt != null
  );
}

/**
 * Resolves the continue-first target for the Home screen: the most recently
 * active course, then its next incomplete lesson. Only started or joined
 * courses are considered. Returns undefined when the learner has not started
 * anything yet - Home then offers "Choose your first course" instead of
 * assuming a default course.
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
  // Most recently active courses first, then anything else the learner has
  // started. Never a default catalog course.
  push(lastCourseId);
  for (const courseId of Object.keys(courses)) push(courseId);

  for (const course of ordered) {
    const progress = courses[course.id];
    if (!progress || !isCourseStarted(progress)) continue;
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
  return undefined;
}

export interface CourseProgressStateLike extends CourseProgressLike {
  courseId: string;
}
