import { AppState, CompanionId, CompanionInfo } from '@/types';
import { getCourse, isModuleCompleted, isModuleCompletedFromOutline } from '@/features/learning/courseRegistry';

/**
 * The five original Kodumi companions. Nimbus is available from the start;
 * the rest unlock through milestones. The unlock rules are pure functions of
 * the persisted progress, so they survive restarts without extra storage.
 * Module-based rules are course-scoped (Python Foundations).
 */
export const COMPANIONS: CompanionInfo[] = [
  {
    id: 'nimbus',
    name: 'Nimbus',
    role: 'Main guide and lesson buddy',
    personality:
      'Friendly, curious and a little goofy. Nimbus floats beside you on the dashboard and joins every lesson to cheer you on.',
    unlockHint: 'Always by your side',
    accent: 'blue',
  },
  {
    id: 'mochi',
    name: 'Mochi',
    role: 'Achievements and milestones',
    personality:
      'Playful, proud and affectionate. Mochi adores shiny things and appears whenever you earn achievements and milestones.',
    unlockHint: 'Earn your first achievement',
    accent: 'yellow',
  },
  {
    id: 'moss',
    name: 'Moss',
    role: 'Progress and consistency',
    personality:
      'Calm, helpful and patient. Moss grows a little taller every day you keep your learning streak alive.',
    unlockHint: 'Reach a 3-day learning streak',
    accent: 'mint',
  },
  {
    id: 'ember',
    name: 'Ember',
    role: 'Challenges and tough lessons',
    personality:
      'Energetic, mischievous and competitive - but always on your side. Ember shows up when the challenges get tough.',
    unlockHint: 'Complete the Logic and Conditions module',
    accent: 'coral',
  },
  {
    id: 'orbit',
    name: 'Orbit',
    role: 'Special celebrations',
    personality:
      'Curious, dreamy and thrilled by every discovery. Orbit celebrates the biggest milestones in your journey.',
    unlockHint: 'Collect 500 total XP',
    accent: 'lavender',
  },
];

export const XP_TO_UNLOCK_ORBIT = 500;

/** Pure unlock rules derived from persisted progress. */
export function isCompanionUnlocked(id: CompanionId, state: AppState): boolean {
  switch (id) {
    case 'nimbus':
      return true;
    case 'mochi':
      return state.achievements.length >= 1;
    case 'moss':
      return state.streak >= 3;
    case 'ember': {
      // Metadata-only check: works before the Python course content is loaded.
      const progress = state.courses['python-foundations'];
      if (progress && isModuleCompletedFromOutline('python-foundations', 'm2', progress)) {
        return true;
      }
      const course = getCourse('python-foundations');
      return Boolean(course && progress && isModuleCompleted(course, 'm2', progress));
    }
    case 'orbit':
      return state.totalXp >= XP_TO_UNLOCK_ORBIT;
    default:
      return false;
  }
}

export function unlockedCompanionIds(state: AppState): CompanionId[] {
  return COMPANIONS.filter((c) => isCompanionUnlocked(c.id, state)).map((c) => c.id);
}
