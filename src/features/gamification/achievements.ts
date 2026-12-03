import { AchievementDef, AppState } from '@/types';
import { isModuleCompleted, totalLessonCount } from '@/features/learning/course';

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_lesson',
    title: 'First Steps',
    description: 'Complete your very first lesson.',
    requirement: 'Finish 1 lesson',
    icon: 'school',
    accent: 'blue',
  },
  {
    id: 'five_lessons',
    title: 'Lesson Explorer',
    description: 'Keep going - complete five lessons.',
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
    description: 'Finish every lesson in the First Steps module.',
    requirement: 'Complete module 1',
    icon: 'ribbon',
    accent: 'yellow',
  },
  {
    id: 'python_explorer',
    title: 'Python Explorer',
    description: 'Complete every lesson in the Python Basics course.',
    requirement: 'Finish all 15 lessons',
    icon: 'compass',
    accent: 'mint',
  },
];

function isSatisfied(def: AchievementDef, state: AppState): boolean {
  switch (def.id) {
    case 'first_lesson':
      return state.completedLessonIds.length >= 1;
    case 'five_lessons':
      return state.completedLessonIds.length >= 5;
    case 'streak_3':
      return state.streak >= 3;
    case 'first_module':
      return isModuleCompleted('m1', state.completedLessonIds);
    case 'python_explorer':
      return state.completedLessonIds.length >= totalLessonCount;
    default:
      return false;
  }
}

/** Achievement definitions that should be unlocked right now but are not yet. */
export function checkAchievements(state: AppState): AchievementDef[] {
  const unlocked = new Set(state.achievements.map((a) => a.id));
  return ACHIEVEMENTS.filter((def) => !unlocked.has(def.id) && isSatisfied(def, state));
}
