/**
 * Earning side of the Inkbits economy, implemented as pure functions.
 * Wired at lesson completion: the lesson screen calls this after a FIRST
 * completion and credits the breakdown total via the market store's earn()
 * (see economy/README.md for the spec and the replay rule).
 */
import {
  COURSE_COMPLETED_BONUS,
  LESSON_BASE_MIN,
  LESSON_BASE_REWARD,
  LESSON_PERFECT_BONUS,
  STREAK_BONUS_CAP,
  STREAK_BONUS_PER_DAY,
  UNIT_COMPLETED_BONUS,
  XP_PER_INKBIT,
} from './constants';
import { PERK_CAPS, getActivePerk } from '@/features/companions/power';

export type BonusChest = 'wooden' | 'silver';

export interface LessonRewardInput {
  /** XP awarded inside the completed lesson (0 = no XP data available). */
  lessonXp: number;
  /** Current daily streak in days. */
  streakDays: number;
  /** True when every question was answered correctly on the first try. */
  firstTryPerfect: boolean;
  /** The equipped companion's id (null = none). Only ONE perk applies. */
  equippedCompanionId: string | null;
  /** True when this completion finished a whole unit/module. */
  unitJustCompleted?: boolean;
  /** True when this completion finished the whole course. */
  courseJustCompleted?: boolean;
}

export interface LessonRewardBreakdown {
  /** Scaled base reward (1 Ink per ~8 XP, min 6; flat 12 without XP data). */
  base: number;
  perfectBonus: number;
  streakBonus: number;
  unitBonus: number;
  courseBonus: number;
  /** Perk bonus (equipped companion, capped) applied to the base reward. */
  perkBonus: number;
  /** The perk percent actually applied (after caps). */
  perkPercent: number;
  /** Chest granted alongside unit/course completion bonuses. */
  chest: BonusChest | null;
  total: number;
}

/**
 * Pure earning calculation for one completed lesson. Never mutates anything;
 * the caller decides what to do with the breakdown.
 */
export function calculateLessonReward(input: LessonRewardInput): LessonRewardBreakdown {
  const scaled = Math.round(input.lessonXp / XP_PER_INKBIT);
  const base = input.lessonXp > 0
    ? Math.max(LESSON_BASE_MIN, scaled)
    : LESSON_BASE_REWARD;

  const perfectBonus = input.firstTryPerfect ? LESSON_PERFECT_BONUS : 0;
  const streakBonus = Math.min(input.streakDays, STREAK_BONUS_CAP) * STREAK_BONUS_PER_DAY;
  const unitBonus = input.unitJustCompleted ? UNIT_COMPLETED_BONUS : 0;
  const courseBonus = input.courseJustCompleted ? COURSE_COMPLETED_BONUS : 0;

  const perk = getActivePerk(input.equippedCompanionId);
  const perkPercent = Math.min(perk.inkbitsPct, PERK_CAPS.inkbitsPct);
  const perkBonus = Math.round((base * perkPercent) / 100);

  const chest: BonusChest | null = input.courseJustCompleted
    ? 'silver'
    : input.unitJustCompleted
      ? 'wooden'
      : null;

  return {
    base,
    perfectBonus,
    streakBonus,
    unitBonus,
    courseBonus,
    perkBonus,
    perkPercent,
    chest,
    total: base + perfectBonus + streakBonus + unitBonus + courseBonus + perkBonus,
  };
}
