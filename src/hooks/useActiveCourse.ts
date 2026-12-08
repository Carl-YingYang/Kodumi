import { useCallback, useEffect, useRef, useState } from 'react';

import {
  addEnrolledCourse,
  loadActiveCourseId,
  loadEnrolledCourseIds,
  saveActiveCourseId,
  scopeForUser,
} from '@/features/learning/activeCourse';
import { isCustomCourseId } from '@/features/learning/customCourses';
import { availableCourses, getCourse } from '@/features/learning/courseRegistry';
import { useAppState } from '@/state/AppStateProvider';
import { useAuth } from '@/state/AuthProvider';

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
    if (state.lastCourseId && (getCourse(state.lastCourseId) || isCustomCourseId(state.lastCourseId))) {
      return state.lastCourseId;
    }
    const started = Object.values(state.courses)
      .slice()
      .sort((a, b) => (b.lastActivityAt ?? '').localeCompare(a.lastActivityAt ?? ''));
    for (const progress of started) {
      if (getCourse(progress.courseId) || isCustomCourseId(progress.courseId)) return progress.courseId;
    }
    const first = availableCourses()[0];
    return first ? first.id : null;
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

  /** Switches the active course and persists immediately (no reload). */
  const switchCourse = useCallback(
    (courseId: string) => {
      if (!courseId) return;
      setActiveCourseId(courseId);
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
      setEnrolledIds((current) => (current.includes(courseId) ? current : [...current, courseId]));
      addEnrolledCourse(scope, courseId).catch(() => {
        /* best-effort persistence */
      });
      switchCourse(courseId);
    },
    [scope, switchCourse],
  );

  return { activeCourseId, resolving, enrolledIds, switchCourse, enrollCourse, scope };
}
