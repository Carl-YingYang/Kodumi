import { useCallback, useEffect, useState } from 'react';
import { getSupabaseClient } from '@/service/supabaseClient';
import {
  cacheCustomCourse,
  getCachedCustomCourse,
  getCachedCustomCourseTitles,
} from '@/database/repository';
import {
  catalogEntry,
  getCourse,
  isBundledCourseId,
  loadCourse,
} from '@/features/learning/courseRegistry';
import {
  type Course,
  type CourseDifficulty,
  type CourseModule,
  type ExamBlueprint,
  type Lesson,
  type ModuleAccent,
  type Question,
  type TopicId,
} from '@/types';

/**
 * Game Master custom courses for the Player app.
 *
 * Custom course content does NOT ship with the app: it is authored on the web
 * dashboard, stored in Supabase (custom_courses, JSONB, validated server-side)
 * and read through RLS (owner or active game member). To keep the offline-first
 * promise intact, fetched content is cached in SQLite (custom_courses_cache)
 * and served from that cache whenever the network is unavailable - previously
 * synchronized custom courses keep working offline, exactly like the bundled
 * catalog.
 *
 * The stored document (schemaVersion "1.0") mirrors the bundled course model,
 * so mapping is direct: modules/lessons/questions get their parent ids stamped
 * (the mobile Question type carries courseId/moduleId/lessonId on every
 * question) and the result flows through the exact same learning engine,
 * progress tracking and sync outbox as bundled courses.
 */

const ACCENT_VALUES: ModuleAccent[] = ['blue', 'lavender', 'mint'];

interface StoredBlueprint {
  questionCount: number;
  durationMinutes: number;
  passScore: number;
  passBonusXp: number;
  blueprint: { topicId: string; count: number; types?: string[] }[];
}

interface StoredQuestion {
  id: string;
  type: string;
  topicId: string;
  difficulty: number;
  xp: number;
  learningObjective: string;
  prompt: string;
  explanation: string;
  code?: string;
  answers?: { id: string; text: string }[];
  correctAnswerId?: string;
  steps?: unknown;
  blocks?: string[];
  acceptedAnswers?: string[];
  hintBank?: string[];
  buggyLine?: number;
  fixes?: { id: string; text: string }[];
  correctFixId?: string;
  starter?: string;
  checks?: unknown[];
  sampleSolution?: string;
  [key: string]: unknown;
}

interface StoredLesson {
  id: string;
  moduleId: string;
  title: string;
  subtitle: string;
  intro: { body: string; code?: string; output?: string };
  objectives: string[];
  questions: StoredQuestion[];
}

interface StoredModule {
  id: string;
  title: string;
  description: string;
  accent: string;
  objectives: string[];
  lessons: string[];
  exam?: StoredBlueprint;
}

interface StoredDocument {
  schemaVersion: string;
  course: {
    title: string;
    description: string;
    language: string;
    difficulty: string;
    accent: string;
    objectives: string[];
  };
  modules: StoredModule[];
  lessons: StoredLesson[];
  courseExam?: StoredBlueprint;
}

function accent(value: string | undefined, fallback: ModuleAccent): ModuleAccent {
  return ACCENT_VALUES.includes(value as ModuleAccent) ? (value as ModuleAccent) : fallback;
}

function difficulty(value: string | undefined): CourseDifficulty {
  return value === 'intermediate' || value === 'advanced' ? value : 'beginner';
}

function blueprint(stored: StoredBlueprint | undefined): ExamBlueprint | undefined {
  if (!stored || !Array.isArray(stored.blueprint) || stored.blueprint.length === 0) return undefined;
  return {
    questionCount: stored.questionCount,
    durationMinutes: stored.durationMinutes,
    passScore: stored.passScore,
    passBonusXp: stored.passBonusXp,
    blueprint: stored.blueprint.map((item) => ({
      topicId: item.topicId as TopicId,
      count: item.count,
      ...(Array.isArray(item.types) && item.types.length > 0
        ? { types: item.types as ExamBlueprint['blueprint'][number]['types'] }
        : {}),
    })),
  };
}

/** Tap-to-inspect token shapes understood by the Player renderer. */
const TOKEN_KINDS = ['variable', 'value', 'operator', 'function', 'keyword', 'syntax'] as const;

interface RawToken {
  text?: unknown;
  note?: unknown;
  kind?: unknown;
}

function isUsableToken(token: unknown): token is { text: string; note: string; kind: string } {
  const t = token as RawToken | null;
  return (
    !!t &&
    typeof t.text === 'string' && t.text.trim().length > 0 &&
    typeof t.note === 'string' && t.note.trim().length > 0 &&
    (TOKEN_KINDS as readonly string[]).includes(typeof t.kind === 'string' ? t.kind : '')
  );
}

/**
 * understand_code renders tap-to-inspect tokens. Documents saved before the
 * validators enforced tokens (or fetched from an older deployment) would
 * crash the app when the renderer read `question.tokens` unguarded - so the
 * mapping layer guarantees a usable token list, deriving one from the code
 * as a safe last resort.
 */
function safeUnderstandTokens(
  raw: StoredQuestion,
): { text: string; note: string; kind: string }[] {
  if (Array.isArray(raw.tokens)) {
    const usable = raw.tokens.filter(isUsableToken);
    if (usable.length > 0) return usable;
  }
  // Emergency fallback: derive chips from the code so the walkthrough stays
  // usable (with generic notes) instead of crashing the whole lesson.
  const code = typeof raw.code === 'string' ? raw.code : '';
  const words = [...new Set(code.split(/[^A-Za-z0-9_]+/).filter((w) => w.length > 0))].slice(0, 8);
  if (words.length === 0) {
    return [{ text: 'code', note: 'Inspect the code shown above.', kind: 'syntax' }];
  }
  return words.map((word) => ({
    text: word,
    note: 'Part of the code. This walkthrough has no per-part notes yet.',
    kind: /^\d+$/.test(word) ? 'value' : 'variable',
  }));
}

function storedQuestion(
  question: StoredQuestion,
  courseId: string,
  moduleId: string,
  lessonId: string,
): Question {
  // The stored document already carries the same per-type fields the bundled
  // courses use (answers/correctAnswerId, blocks, acceptedAnswers, checks, ...);
  // stamp the parent ids and pass everything else through untouched.
  const extras: Record<string, unknown> = { ...question };
  delete extras.id;
  delete extras.type;
  delete extras.topicId;
  delete extras.difficulty;
  delete extras.xp;
  delete extras.learningObjective;
  if (extras.code === undefined || extras.code === '') delete extras.code;
  if (question.type === 'understand_code') {
    extras.tokens = safeUnderstandTokens(question);
  }
  return {
    id: question.id,
    courseId,
    moduleId,
    lessonId,
    topicId: question.topicId as TopicId,
    learningObjective: question.learningObjective ?? question.prompt,
    type: question.type as Question['type'],
    difficulty: (question.difficulty === 3 || question.difficulty === 2 ? question.difficulty : 1) as 1 | 2 | 3,
    prompt: question.prompt,
    explanation: question.explanation ?? '',
    xp: question.xp ?? 10,
    ...extras,
  } as Question;
}

function storedLesson(lesson: StoredLesson, courseId: string): Lesson {
  return {
    id: lesson.id,
    moduleId: lesson.moduleId,
    title: lesson.title,
    subtitle: lesson.subtitle,
    intro: {
      body: lesson.intro?.body ?? '',
      ...(lesson.intro?.code ? { code: lesson.intro.code } : {}),
      ...(lesson.intro?.output ? { output: lesson.intro.output } : {}),
    },
    ...(lesson.objectives?.length ? { objectives: lesson.objectives } : {}),
    questions: (lesson.questions ?? []).map((question) =>
      storedQuestion(question, courseId, lesson.moduleId, lesson.id),
    ),
  };
}

function storedModule(mod: StoredModule, courseAccent: ModuleAccent): CourseModule {
  return {
    id: mod.id,
    title: mod.title,
    description: mod.description,
    accent: accent(mod.accent, courseAccent),
    lessons: mod.lessons,
    ...(mod.objectives?.length ? { objectives: mod.objectives } : {}),
    ...(mod.exam ? { exam: blueprint(mod.exam) } : {}),
  };
}

/** Maps a stored custom course document into the app's Course model. */
export function mapCustomCourseToCourse(doc: StoredDocument, courseId: string): Course {
  const courseAccent = accent(doc.course?.accent, 'blue');
  const modules = (doc.modules ?? []).map((mod) => storedModule(mod, courseAccent));
  const lessons = (doc.lessons ?? []).map((lesson) => storedLesson(lesson, courseId));
  const storedExam = doc.courseExam;
  const courseExam =
    storedExam && Array.isArray(storedExam.blueprint) && storedExam.blueprint.length > 0
      ? {
          questionCount: storedExam.questionCount,
          durationMinutes: storedExam.durationMinutes,
          passScore: storedExam.passScore,
          passBonusXp: storedExam.passBonusXp ?? 0,
          blueprint: storedExam.blueprint.map((item) => ({
            topicId: item.topicId as TopicId,
            count: item.count,
            ...(Array.isArray(item.types) && item.types.length > 0
              ? { types: item.types as ExamBlueprint['blueprint'][number]['types'] }
              : {}),
          })),
        }
      : undefined;
  return {
    id: courseId,
    title: doc.course?.title ?? 'Custom course',
    language: doc.course?.language ?? 'en',
    description: doc.course?.description ?? '',
    difficulty: difficulty(doc.course?.difficulty),
    available: true,
    accent: courseAccent,
    objectives: doc.course?.objectives ?? [],
    modules,
    lessons,
    ...(courseExam ? { courseExam } : {}),
  };
}

/** True for course ids created on the dashboard (uuid-shaped). */
export function isCustomCourseId(courseId: string | undefined | null): boolean {
  if (!courseId) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(courseId);
}

/**
 * Resolves any course id to a Course:
 *   1. bundled catalog (loaded on demand through the lazy loader cache,
 *      always available offline),
 *   2. Supabase fetch (fresh copy, re-cached for offline use),
 *   3. SQLite cache (instant, offline-safe fallback).
 */
export async function resolveCourse(courseId: string): Promise<Course | undefined> {
  const bundled = await loadCourse(courseId);
  if (bundled) return bundled;
  if (!isCustomCourseId(courseId)) return undefined;

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('custom_courses')
      .select('id, title, content, updated_at')
      .eq('id', courseId)
      .maybeSingle();
    if (!error && data) {
      const row = data as { id: string; title: string; content: StoredDocument; updated_at: string };
      await cacheCustomCourse(row.id, row.title, row.content, row.updated_at ?? '');
      return mapCustomCourseToCourse(row.content, row.id);
    }
    // Not readable via RLS (not a member / no session) or network failure:
    // fall through to the offline cache below.
  }

  const cached = await getCachedCustomCourse(courseId);
  if (!cached) return undefined;
  return mapCustomCourseToCourse(cached.content as StoredDocument, cached.courseId);
}

// ---------------------------------------------------------------------------
// Title cache (friendly fallbacks for progress lists)
// ---------------------------------------------------------------------------

let titleCache: Map<string, string> | null = null;

function rememberTitle(courseId: string, title: string) {
  if (!titleCache) titleCache = new Map();
  titleCache.set(courseId, title);
}

/** Cached custom course titles, used when a bundled course is unknown. */
export async function customCourseTitle(courseId: string): Promise<string | undefined> {
  if (!isCustomCourseId(courseId)) return undefined;
  if (!titleCache) {
    titleCache = await getCachedCustomCourseTitles();
  }
  return titleCache.get(courseId);
}

/** Loads the SQLite title cache into memory (call before sync name lookups). */
export async function preheatCustomCourseTitles(): Promise<void> {
  if (!titleCache) {
    titleCache = await getCachedCustomCourseTitles();
  }
}

/** "Course or cached custom course" display name for any known course id. */
export function displayNameForCourse(courseId: string): string | undefined {
  return getCourse(courseId)?.title ?? catalogEntry(courseId)?.title ?? titleCache?.get(courseId);
}

// ---------------------------------------------------------------------------
// React hook for course screens
// ---------------------------------------------------------------------------

export interface ResolvedCourse {
  course: Course | undefined;
  loading: boolean;
  error: string | null;
  /** Re-runs the resolution after a failure (no-op while ready). */
  retry: () => void;
}

interface CustomCourseState {
  /** The courseId this state belongs to (guards against route changes). */
  courseId?: string;
  course?: Course;
  status: 'loading' | 'ready' | 'error';
  error?: string;
}

/**
 * Resolves a route courseId into a Course for the learning screens. Bundled
 * courses load on demand through the registry's lazy loader (cached after
 * the first open - instant on revisit); custom courses hydrate from the
 * SQLite cache first (instant, works offline) and then refresh from Supabase
 * when possible.
 */
export function useResolvedCourse(courseId?: string): ResolvedCourse {
  const [customState, setCustomState] = useState<CustomCourseState>({ status: 'loading' });
  const [retryKey, setRetryKey] = useState(0);

  const bundledCached = courseId ? getCourse(courseId) : undefined;
  const isBundled = isBundledCourseId(courseId);
  const wantsCustom = !courseId || isBundled ? false : isCustomCourseId(courseId);

  useEffect(() => {
    if (!courseId) return;
    // Bundled + already cached: nothing to fetch.
    if (isBundled && getCourse(courseId)) return;
    let cancelled = false;

    if (isBundled) {
      // Route-keyed reset to loading (same one-shot pattern as CategoryModal).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCustomState({ courseId, status: 'loading' });
      loadCourse(courseId)
        .then((course) => {
          if (cancelled) return;
          if (course) {
            setCustomState({ courseId, course, status: 'ready' });
          } else {
            setCustomState({ courseId, status: 'error', error: 'Course not found' });
          }
        })
        .catch(() => {
          if (cancelled) return;
          setCustomState({
            courseId,
            status: 'error',
            error: 'This course could not be loaded. Try again in a moment.',
          });
        });
      return () => {
        cancelled = true;
      };
    }

    if (!wantsCustom) {
      // Unknown id: deterministic error state for this route.
      setCustomState({ courseId, status: 'error', error: 'Course not found' });
      return;
    }

    (async () => {
      // Serve the cached copy immediately when present (stale-while-revalidate).
      const cached = await getCachedCustomCourse(courseId);
      if (cancelled) return;
      if (cached) {
        const mapped = mapCustomCourseToCourse(cached.content as StoredDocument, cached.courseId);
        rememberTitle(courseId, mapped.title);
        setCustomState({ courseId, course: mapped, status: 'ready' });
      } else {
        setCustomState((current) =>
          current.courseId === courseId ? { ...current, status: 'loading' } : current,
        );
      }
      // Refresh from the network (also updates the cache). Online players get
      // the newest content; offline players keep the cached copy.
      try {
        const fresh = await resolveCourse(courseId);
        if (cancelled) return;
        if (fresh) {
          rememberTitle(courseId, fresh.title);
          setCustomState({ courseId, course: fresh, status: 'ready' });
        } else if (!cached) {
          // No cached copy and nothing readable: surface a clear error.
          setCustomState({
            courseId,
            status: 'error',
            error: 'This custom course is not available right now. Connect to the internet once and try again.',
          });
        }
      } catch {
        if (cancelled) return;
        if (!cached) {
          setCustomState({
            courseId,
            status: 'error',
            error: 'This custom course is not available right now. Connect to the internet once and try again.',
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [courseId, isBundled, wantsCustom, retryKey]);

  const retry = useCallback(() => {
    setRetryKey((key) => key + 1);
  }, []);

  if (bundledCached) {
    return { course: bundledCached, loading: false, error: null, retry };
  }
  if (!courseId) {
    return { course: undefined, loading: false, error: null, retry };
  }
  // Only trust state that belongs to the current route id (stale entries
  // fall back to a clean loading state).
  const active = customState.courseId === courseId ? customState : { status: 'loading' as const };
  return {
    course: active.course,
    loading: active.status === 'loading',
    error: active.status === 'error' ? (active.error ?? 'Course not found') : null,
    retry,
  };
}
