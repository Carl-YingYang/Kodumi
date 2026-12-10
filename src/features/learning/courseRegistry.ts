import catalogData from '../../../data/courses/catalog.json';
import outlineData from '../../../data/courses/courseOutlines.json';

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
 * Bundled JSON remains the single source of truth: adding a course means
 * adding a JSON file under `data/courses/`, one entry in the loader map
 * below and one entry in `courseOutlines.json`.
 *
 * Performance model (lazy course content):
 * - Startup only imports the lightweight catalog metadata and per-course
 *   outlines; NO full course JSON is parsed while the app boots.
 * - Full course content is loaded on demand through `loadCourse()` using an
 *   explicit loader map with static literal import paths (Metro-safe: paths
 *   are statically analyzable, never built from arbitrary id strings).
 * - In-flight loads are deduplicated so repeated requests for the same
 *   course share one promise, and loaded courses live in a small LRU cache
 *   (screens keep their own references, so eviction never invalidates
 *   actively rendered data).
 * - Note on native builds: Metro does not split the JS bundle per dynamic
 *   import, so APK size is unchanged - the win is deferred evaluation
 *   (parsing/object creation happens only when a course is actually opened),
 *   which keeps startup light and memory bounded.
 */

export const CATALOG: CatalogEntry[] = catalogData as CatalogEntry[];

/** Lightweight per-course outline (metadata-only mirror of the bundled JSON). */
export interface CourseOutline {
  /** Total lesson count (matches course.lessons.length). */
  lessonCount: number;
  /** Modules in order with their ordered lesson ids. */
  modules: { id: string; lessons: string[] }[];
}

export const COURSE_OUTLINES: Record<string, CourseOutline> =
  outlineData as Record<string, CourseOutline>;

/** True when the id belongs to a bundled course (metadata only, no loading). */
export function isBundledCourseId(courseId?: string | null): boolean {
  if (!courseId) return false;
  return Object.prototype.hasOwnProperty.call(COURSE_OUTLINES, courseId);
}

/** The outline for a bundled course id (undefined otherwise). */
export function outlineFor(courseId: string | null | undefined): CourseOutline | undefined {
  if (!courseId) return undefined;
  return COURSE_OUTLINES[courseId];
}

/** First available bundled catalog course id (metadata-only default course). */
export function defaultCatalogCourseId(): string | null {
  const first = CATALOG.find((e) => e.available && isBundledCourseId(e.id));
  return first ? first.id : null;
}

// ---------------------------------------------------------------------------
// Lazy course loading (explicit loader map, dedupe, small LRU cache)
// ---------------------------------------------------------------------------

/**
 * Static literal import paths - required by Metro's static analyzer. Never
 * construct these paths dynamically from course ids.
 */
const COURSE_LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  'python-foundations': () => import('../../../data/courses/python-foundations.json'),
  'csharp-foundations': () => import('../../../data/courses/csharp-foundations.json'),
  'ai-foundations': () => import('../../../data/courses/ai-foundations.json'),
  'prompt-engineering': () => import('../../../data/courses/prompt-engineering.json'),
  'entrepreneurship-fundamentals': () =>
    import('../../../data/courses/entrepreneurship-fundamentals.json'),
  'marketing-fundamentals': () => import('../../../data/courses/marketing-fundamentals.json'),
  'project-management-basics': () => import('../../../data/courses/project-management-basics.json'),
  'customer-service-sales': () => import('../../../data/courses/customer-service-sales.json'),
  'freelancing-client-management': () =>
    import('../../../data/courses/freelancing-client-management.json'),
  'personal-finance-foundations': () =>
    import('../../../data/courses/personal-finance-foundations.json'),
  'budgeting-saving': () => import('../../../data/courses/budgeting-saving.json'),
  'banking-digital-payments': () => import('../../../data/courses/banking-digital-payments.json'),
  'credit-debt-loans': () => import('../../../data/courses/credit-debt-loans.json'),
  'investing-fundamentals': () => import('../../../data/courses/investing-fundamentals.json'),
  'graphic-design-foundations': () =>
    import('../../../data/courses/graphic-design-foundations.json'),
  'photography-fundamentals': () => import('../../../data/courses/photography-fundamentals.json'),
  'video-editing-storytelling': () =>
    import('../../../data/courses/video-editing-storytelling.json'),
  'digital-writing-communication': () =>
    import('../../../data/courses/digital-writing-communication.json'),
  'public-speaking-presentations': () =>
    import('../../../data/courses/public-speaking-presentations.json'),
};

/** Bounded number of fully-loaded courses kept referenced by the registry. */
const COURSE_CACHE_LIMIT = 8;

/** courseId -> loaded course (insertion-ordered; touched entries move to end). */
const loadedCourses = new Map<string, Course>();
/** Most-recently-used order (least recent first). */
const lruOrder: string[] = [];
/** Deduplicated in-flight loads (never hold stale promises). */
const inFlightLoads = new Map<string, Promise<Course>>();

function touch(courseId: string): void {
  const index = lruOrder.indexOf(courseId);
  if (index >= 0) lruOrder.splice(index, 1);
  lruOrder.push(courseId);
}

/** Drops the least-recently-used cached courses beyond the limit. */
function evictBeyondLimit(): void {
  while (lruOrder.length > COURSE_CACHE_LIMIT) {
    const oldest = lruOrder.shift();
    if (!oldest) break;
    loadedCourses.delete(oldest);
  }
}

/**
 * Loads a bundled course on demand. Cached and deduplicated: repeated calls
 * share the same promise, and loaded data stays in the small LRU cache.
 * Unknown ids resolve to undefined (custom Game Master courses are handled
 * by `customCourses.ts`).
 */
export async function loadCourse(courseId?: string | null): Promise<Course | undefined> {
  if (!courseId) return undefined;
  const cached = loadedCourses.get(courseId);
  if (cached) {
    touch(courseId);
    return cached;
  }
  const loader = COURSE_LOADERS[courseId];
  if (!loader) return undefined;

  const inFlight = inFlightLoads.get(courseId);
  if (inFlight) return inFlight;

  const pending = loader()
    .then((mod) => {
      const course = ((mod as { default: unknown }).default ?? mod) as Course;
      inFlightLoads.delete(courseId);
      loadedCourses.set(courseId, course);
      touch(courseId);
      evictBeyondLimit();
      return course;
    })
    .catch((error) => {
      inFlightLoads.delete(courseId);
      throw error;
    });
  inFlightLoads.set(courseId, pending);
  return pending;
}

/**
 * Synchronous access to ALREADY-LOADED bundled course content. Returns
 * undefined for courses that have not been loaded yet - use `isBundledCourseId`
 * for existence checks and `loadCourse` for actual content access.
 */
export function getCourse(courseId?: string | null): Course | undefined {
  if (!courseId) return undefined;
  const cached = loadedCourses.get(courseId);
  if (cached) touch(courseId);
  return cached;
}

export function requireCourse(courseId: string): Course {
  const course = getCourse(courseId);
  if (!course) throw new Error(`Course not loaded (call loadCourse first): ${courseId}`);
  return course;
}

/**
 * Bundled courses that are currently loaded. Catalog browsing must NOT use
 * this (metadata lives in CATALOG); it remains for callers that already
 * loaded content and need to enumerate it.
 */
export function availableCourses(): Course[] {
  return Array.from(lruOrder)
    .reverse()
    .map((id) => loadedCourses.get(id))
    .filter((c): c is Course => Boolean(c));
}

/** Available catalog entries (metadata only - no course content needed). */
export function availableCatalogEntries(): CatalogEntry[] {
  return CATALOG.filter((entry) => entry.available && isBundledCourseId(entry.id));
}

export function catalogEntry(courseId: string): CatalogEntry | undefined {
  return CATALOG.find((c) => c.id === courseId);
}

// ---------------------------------------------------------------------------
// Metadata-only progress helpers (work without loading any course content)
// ---------------------------------------------------------------------------

/** Defensive completed-lesson count from a progress row. */
export function completedLessonCountFromProgress(
  progress?: CourseProgressLike | null
): number {
  return progress && Array.isArray(progress.completedLessonIds)
    ? progress.completedLessonIds.length
    : 0;
}

/**
 * Union-based progress summary from metadata only: a lesson counts once
 * whether it is completed or tested out (same semantics as
 * `courseCompletionPercent`, without needing the full course).
 */
export function outlineProgressSummary(
  outline: CourseOutline,
  progress?: CourseProgressLike | null
): { doneLessons: number; totalLessons: number; percent: number } {
  const totalLessons = outline.lessonCount;
  if (!progress || totalLessons === 0) {
    return { doneLessons: 0, totalLessons, percent: 0 };
  }
  const done = new Set<string>();
  if (Array.isArray(progress.completedLessonIds)) {
    for (const id of progress.completedLessonIds) done.add(id);
  }
  if (Array.isArray(progress.testedOut)) {
    for (const t of progress.testedOut) {
      if (t && t.scopeType === 'lesson') done.add(t.scopeId);
    }
  }
  const capped = Math.min(done.size, totalLessons);
  return {
    doneLessons: capped,
    totalLessons,
    percent: Math.round((capped / totalLessons) * 100),
  };
}

/** Module completion from outline + progress (no course content needed). */
export function isModuleCompletedFromOutline(
  courseId: string,
  moduleId: string,
  progress?: CourseProgressLike | null
): boolean {
  const outline = outlineFor(courseId);
  if (!outline || !progress) return false;
  const mod = outline.modules.find((m) => m.id === moduleId);
  if (!mod || mod.lessons.length === 0) return false;
  return mod.lessons.every(
    (id) =>
      (Array.isArray(progress.completedLessonIds) &&
        progress.completedLessonIds.includes(id)) ||
      isScopeTestedOut(progress, 'lesson', id)
  );
}

/** Course completion from outline + progress (no course content needed). */
export function isCourseCompletedFromOutline(
  courseId: string,
  progress?: CourseProgressLike | null
): boolean {
  const outline = outlineFor(courseId);
  if (!outline || !progress || outline.lessonCount === 0) return false;
  return outline.modules.every((mod) =>
    mod.lessons.every(
      (id) =>
        (Array.isArray(progress.completedLessonIds) &&
          progress.completedLessonIds.includes(id)) ||
        isScopeTestedOut(progress, 'lesson', id)
    )
  );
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
 *
 * Async + metadata-aware: candidate courses are compared through their
 * outlines (no full content needed) and only the chosen course is loaded.
 */
export async function resolveContinueTarget(
  courses: Record<string, CourseProgressStateLike>,
  lastCourseId: string | null,
  lastLessonId: string | null
): Promise<{ course: Course; lesson: Lesson } | undefined> {
  const candidateIds: string[] = [];
  const push = (id?: string | null) => {
    if (id && isBundledCourseId(id) && !candidateIds.includes(id)) candidateIds.push(id);
  };
  push(lastCourseId);
  for (const entry of CATALOG) {
    if (entry.available) push(entry.id);
  }

  // First candidate with real, incomplete progress wins (metadata check).
  let targetId: string | null = null;
  for (const id of candidateIds) {
    const progress = courses[id];
    if (!progress) continue;
    const outline = outlineFor(id);
    if (!outline) continue;
    if (outlineProgressSummary(outline, progress).percent >= 100) continue;
    targetId = id;
    break;
  }
  // Nothing started anywhere: default to the first available catalog course.
  if (!targetId) targetId = defaultCatalogCourseId();

  const course = await loadCourse(targetId);
  if (!course) return undefined;

  const progress = courses[course.id];
  if (progress) {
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
  const first = courseOrder(course)[0];
  return first ? { course, lesson: first } : undefined;
}

export interface CourseProgressStateLike extends CourseProgressLike {
  courseId: string;
}
