/**
 * Milestone companion unlocks. Derived READ-ONLY from the existing learning
 * progress (AppState) using what already exists: completed lessons, streak
 * days, completed units/modules and completed courses. Lesson logic is never
 * touched here. Claiming a milestone writes only to the local market store.
 */
import { AppState } from '@/types';
import {
  COURSE_OUTLINES,
  isCourseCompletedFromOutline,
  isModuleCompletedFromOutline,
  outlineFor,
} from '@/features/learning/courseRegistry';

export interface MilestoneProgress {
  /** Human requirement ("Complete 10 lessons"). */
  label: string;
  current: number;
  target: number;
  /** current >= target (claimable). */
  complete: boolean;
}

/** Total completed lessons across ALL courses (completed only, not tested out). */
export function totalLessonsCompleted(state: AppState): number {
  return Object.values(state.courses).reduce((sum, p) => sum + p.completedLessonIds.length, 0);
}

/** Number of units (modules) completed across ALL courses. */
export function totalUnitsCompleted(state: AppState): number {
  let count = 0;
  // Metadata-only: outlines mirror each bundled course's module structure.
  for (const [courseId, progress] of Object.entries(state.courses)) {
    const outline = COURSE_OUTLINES[courseId];
    if (!outline) continue;
    for (const mod of outline.modules) {
      if (isModuleCompletedFromOutline(courseId, mod.id, progress)) count += 1;
    }
  }
  return count;
}

/** Number of full courses completed. */
export function totalCoursesCompleted(state: AppState): number {
  let count = 0;
  for (const [courseId, progress] of Object.entries(state.courses)) {
    if (COURSE_OUTLINES[courseId] && isCourseCompletedFromOutline(courseId, progress)) count += 1;
  }
  return count;
}

function modulesCompletedIn(courseId: string, state: AppState): number {
  const outline = outlineFor(courseId);
  const progress = state.courses[courseId];
  if (!outline || !progress) return 0;
  return outline.modules.filter((m) => isModuleCompletedFromOutline(courseId, m.id, progress)).length;
}

function lessonsIn(courseId: string, state: AppState): number {
  return state.courses[courseId]?.completedLessonIds.length ?? 0;
}

/** Every milestone id referenced by the catalog, with its progress rule. */
export const MILESTONES: Record<string, (state: AppState) => { current: number; target: number; label: string }> = {
  'lessons-1': (s) => ({ current: totalLessonsCompleted(s), target: 1, label: 'Complete 1 lesson' }),
  'lessons-5': (s) => ({ current: totalLessonsCompleted(s), target: 5, label: 'Complete 5 lessons' }),
  'lessons-10': (s) => ({ current: totalLessonsCompleted(s), target: 10, label: 'Complete 10 lessons' }),
  'lessons-25': (s) => ({ current: totalLessonsCompleted(s), target: 25, label: 'Complete 25 lessons' }),
  'lessons-50': (s) => ({ current: totalLessonsCompleted(s), target: 50, label: 'Complete 50 lessons' }),
  'streak-3': (s) => ({ current: s.streak, target: 3, label: 'Reach a 3-day streak' }),
  'streak-7': (s) => ({ current: s.streak, target: 7, label: 'Reach a 7-day streak' }),
  'streak-14': (s) => ({ current: s.streak, target: 14, label: 'Reach a 14-day streak' }),
  'streak-30': (s) => ({ current: s.streak, target: 30, label: 'Reach a 30-day streak' }),
  'units-1': (s) => ({ current: totalUnitsCompleted(s), target: 1, label: 'Finish any first unit' }),
  'units-2': (s) => ({ current: totalUnitsCompleted(s), target: 2, label: 'Finish any 2 units' }),
  'python-m2': (s) => ({
    current: modulesCompletedIn('python-foundations', s) >= 2 ? 1 : modulesCompletedIn('python-foundations', s) === 1 ? 0.5 : 0,
    target: 1,
    label: 'Finish Python Foundations Unit 2',
  }),
  'python-course': (s) => {
    const progress = s.courses['python-foundations'];
    const outline = outlineFor('python-foundations');
    const total = outline?.lessonCount ?? 0;
    const pct =
      progress && total > 0
        ? Math.min(1, totalLessonsCompleted({ ...s, courses: { 'python-foundations': progress } }) / total)
        : 0;
    return {
      current: progress && isCourseCompletedFromOutline('python-foundations', progress) ? 1 : pct,
      target: 1,
      label: 'Finish Python Foundations',
    };
  },
  'ai-unit': (s) => ({ current: modulesCompletedIn('ai-foundations', s), target: 1, label: 'Finish an AI Foundations unit' }),
  'start-ai': (s) => ({ current: Math.min(1, lessonsIn('ai-foundations', s)), target: 1, label: 'Start an AI course' }),
  'courses-2': (s) => ({ current: totalCoursesCompleted(s), target: 2, label: 'Finish 2 full courses' }),
};

/**
 * Progress toward a milestone id. Unknown ids report 0/target 1 (never crash
 * on corrupted data).
 */
export function milestoneProgress(milestoneId: string, state: AppState): MilestoneProgress {
  const rule = MILESTONES[milestoneId];
  if (!rule) {
    return { label: 'Keep learning to unlock', current: 0, target: 1, complete: false };
  }
  const { current, target, label } = rule(state);
  const safeCurrent = Math.max(0, current);
  return {
    label,
    current: safeCurrent,
    target,
    complete: safeCurrent >= target,
  };
}

/** Fraction (0..1) for progress bars. */
export function milestoneFraction(progress: MilestoneProgress): number {
  if (progress.target <= 0) return 0;
  return Math.min(1, progress.current / progress.target);
}
