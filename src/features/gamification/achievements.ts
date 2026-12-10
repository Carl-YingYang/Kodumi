import { AchievementDef, AppState } from '@/types';
import {
  COURSE_OUTLINES,
  isCourseCompletedFromOutline,
  isModuleCompletedFromOutline,
} from '@/features/learning/courseRegistry';

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_lesson',
    title: 'First Steps',
    description: 'Complete your very first lesson in any course.',
    requirement: 'Finish 1 lesson',
    icon: 'school',
    accent: 'blue',
  },
  {
    id: 'five_lessons',
    title: 'Lesson Explorer',
    description: 'Keep going - complete five lessons across your courses.',
    requirement: 'Finish 5 lessons',
    icon: 'albums',
    accent: 'lavender',
  },
  {
    id: 'streak_3',
    title: 'Spark Keeper',
    description: 'Learn something three days in a row.',
    requirement: '3-day streak',
    icon: 'flame',
    accent: 'coral',
  },
  {
    id: 'first_module',
    title: 'Module Master',
    description: 'Finish every lesson in any module.',
    requirement: 'Complete any module',
    icon: 'ribbon',
    accent: 'yellow',
  },
  {
    id: 'python_explorer',
    title: 'Python Explorer',
    description: 'Complete every lesson of Python Foundations.',
    requirement: 'Finish all 15 lessons',
    icon: 'compass',
    accent: 'mint',
  },
  {
    id: 'first_exam',
    title: 'Exam Challenger',
    description: 'Pass your first randomized examination.',
    requirement: 'Pass any exam',
    icon: 'library',
    accent: 'blue',
  },
  {
    id: 'perfect_lesson',
    title: 'Flawless Mind',
    description: 'Finish a lesson with 100% first-attempt accuracy.',
    requirement: 'Perfect lesson',
    icon: 'sparkles',
    accent: 'yellow',
  },
  {
    id: 'course_graduate',
    title: 'Course Graduate',
    description: 'Pass the comprehensive course examination.',
    requirement: 'Pass a course exam',
    icon: 'flag',
    accent: 'mint',
  },
];

function totalCompletedLessons(state: AppState): number {
  return Object.values(state.courses).reduce((sum, c) => sum + c.completedLessonIds.length, 0);
}

function anyModuleCompleted(state: AppState): boolean {
  // Metadata-only: outlines mirror each bundled course's module structure,
  // so module completion can be verified without loading course content.
  for (const [courseId, progress] of Object.entries(state.courses)) {
    const outline = COURSE_OUTLINES[courseId];
    if (!outline) continue;
    for (const mod of outline.modules) {
      if (isModuleCompletedFromOutline(courseId, mod.id, progress)) return true;
    }
  }
  return false;
}

function anyExamPassed(state: AppState): boolean {
  return Object.values(state.courses).some((c) =>
    Object.values(c.exams).some((e) => e.passed)
  );
}

function courseExamPassed(state: AppState): boolean {
  return Object.entries(state.courses).some(([courseId, c]) => {
    const exam = c.exams[`course:${courseId}`];
    return exam ? exam.passed : false;
  });
}

function isSatisfied(def: AchievementDef, state: AppState, flags?: { perfectLesson?: boolean }): boolean {
  switch (def.id) {
    case 'first_lesson':
      return totalCompletedLessons(state) >= 1;
    case 'five_lessons':
      return totalCompletedLessons(state) >= 5;
    case 'streak_3':
      return state.streak >= 3;
    case 'first_module':
      return anyModuleCompleted(state);
    case 'python_explorer': {
      const progress = state.courses['python-foundations'];
      return Boolean(progress && isCourseCompletedFromOutline('python-foundations', progress));
    }
    case 'first_exam':
      return anyExamPassed(state);
    case 'perfect_lesson':
      return Boolean(flags?.perfectLesson);
    case 'course_graduate':
      return courseExamPassed(state);
    default:
      return false;
  }
}

/**
 * Achievement definitions that should be unlocked right now but are not yet.
 * `flags` carries event-driven conditions (e.g. a perfect lesson that just
 * happened) which cannot be derived from persisted state alone.
 */
export function checkAchievements(
  state: AppState,
  flags?: { perfectLesson?: boolean }
): AchievementDef[] {
  const unlocked = new Set(state.achievements.map((a) => a.id));
  return ACHIEVEMENTS.filter((def) => !unlocked.has(def.id) && isSatisfied(def, state, flags));
}
