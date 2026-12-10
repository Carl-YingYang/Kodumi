import { useCallback, useEffect, useRef, useState } from 'react';

import {
  addEnrolledCourse,
  loadActiveCourseId,
  loadEnrolledCourseIds,
  saveActiveCourseId,
  scopeForUser,
} from '@/features/learning/activeCourse';
import { isCustomCourseId } from '@/features/learning/customCourses';
import {
  defaultCatalogCourseId,
  isBundledCourseId,
} from '@/features/learning/courseRegistry';
import { useAppState } from '@/state/AppStateProvider';
import { useAuth } from '@/state/AuthProvider';

// ---------------------------------------------------------------------------
// Cross-screen coordination (in-memory only, keyed by account scope).
//
// Every tab mounts its own instance of this hook, and tab screens stay
// mounted after their first visit - so when the Courses tab enrolls and
// activates a course, the already-mounted Home tab must see the change
// immediately. The shared maps below mirror the persisted values for the
// current scope and notify subscribed instances; the persistence format and
// storage keys are unchanged.
// ---------------------------------------------------------------------------

const sharedActive = new Map<string, string | null>();
const sharedEnrolled = new Map<string, string[]>();
const listeners = new Set<(scope: string) => void>();

function publishShared(scope: string): void {
  for (const listener of listeners) listener(scope);
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Owns the Home tab's active course for the signed-in account (or guest).
 *
 * Resolution order (first match wins):
 *   1. the account's persisted choice (`settings` KV, scoped by user id),
 *   2. the device-wide "last active" pointer from the existing profile row,
 *   3. the most recently started course in local progress,
 *   4. the first bundled catalog course.
 * Corrupt or unknown persisted ids are ignored, never crash, and the resolved
 * default is written back so the choice sticks for next launch.
 */
export function useActiveCourse() {
  const { state } = useAppState();
  const { user } = useAuth();
  const scope = scopeForUser(user?.id);

  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [resolving, setResolving] = useState(true);
  const [enrolledIds, setEnrolledIds] = useState<string[]>([]);
  const resolvedScopeRef = useRef<string | null>(null);

  /** Derives a sensible default course from existing progress (pure). */
  const deriveDefault = useCallback((): string | null => {
    if (!state) return null;
    // Metadata-only checks: no course content loading during resolution.
    if (state.lastCourseId && (isBundledCourseId(state.lastCourseId) || isCustomCourseId(state.lastCourseId))) {
      return state.lastCourseId;
    }
    const started = Object.values(state.courses)
      .slice()
      .sort((a, b) => (b.lastActivityAt ?? '').localeCompare(a.lastActivityAt ?? ''));
    for (const progress of started) {
      if (isBundledCourseId(progress.courseId) || isCustomCourseId(progress.courseId)) return progress.courseId;
    }
    return defaultCatalogCourseId();
  }, [state]);

  // Resolve (or re-resolve on account switch) the active course.
  useEffect(() => {
    if (!state) return;
    if (resolvedScopeRef.current === scope) return;
    resolvedScopeRef.current = scope;
    let alive = true;
    setResolving(true);
    (async () => {
      let next: string | null = null;
      try {
        next = await loadActiveCourseId(scope);
      } catch {
        next = null;
      }
      if (!next) next = deriveDefault();
      let enrolled: string[] = [];
      try {
        enrolled = await loadEnrolledCourseIds(scope);
      } catch {
        enrolled = [];
      }
      if (!alive) return;
      // Seed the shared coordination maps so other tab instances (and this
      // one) agree on the current values without touching storage again.
      sharedActive.set(scope, next);
      sharedEnrolled.set(scope, enrolled);
      setEnrolledIds(enrolled);
      setActiveCourseId(next);
      setResolving(false);
      if (next) {
        // Stick the resolved default so the choice survives a restart.
        saveActiveCourseId(scope, next).catch(() => {
          /* persistence is best-effort */
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [scope, state, deriveDefault]);

  // Subscribe: an enrollment/activation on another tab updates this instance.
  useEffect(() => {
    const listener = (changedScope: string) => {
      if (changedScope !== scope) return;
      const sharedCourse = sharedActive.get(scope) ?? null;
      const sharedEnrolledList = sharedEnrolled.get(scope) ?? [];
      setActiveCourseId((current) => (current === sharedCourse ? current : sharedCourse));
      setEnrolledIds((current) => (arraysEqual(current, sharedEnrolledList) ? current : sharedEnrolledList));
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [scope]);

  /** Switches the active course and persists immediately (no reload). */
  const switchCourse = useCallback(
    (courseId: string) => {
      if (!courseId) return;
      sharedActive.set(scope, courseId);
      setActiveCourseId(courseId);
      publishShared(scope);
      saveActiveCourseId(scope, courseId).catch(() => {
        /* in-memory switch still applies */
      });
    },
    [scope],
  );

  /** Enrolls (or confirms) a course and makes it active in one step. */
  const enrollCourse = useCallback(
    (courseId: string) => {
      if (!courseId) return;
      const current = sharedEnrolled.get(scope) ?? [];
      const next = current.includes(courseId) ? current : [...current, courseId];
      sharedEnrolled.set(scope, next);
      setEnrolledIds(next);
      publishShared(scope);
      addEnrolledCourse(scope, courseId).catch(() => {
        /* best-effort persistence */
      });
      switchCourse(courseId);
    },
    [scope, switchCourse],
  );

  return { activeCourseId, resolving, enrolledIds, switchCourse, enrollCourse, scope };
}
