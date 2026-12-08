/**
 * Earning side of the Inkbits economy, implemented as pure functions.
 * NOT wired into lesson completion yet - integrating with the lesson engine
 * is a documented follow-up (see economy/README.md).
 */
import {
  COURSE_COMPLETED_BONUS,
  LESSON_BASE_MIN,
  LESSON_BASE_REWARD,
  LESSON_PERFECT_BONUS,
  MAX_PERK_BONUS_PERCENT,
  PERK_INKBITS_PERCENT,
  STREAK_BONUS_CAP,
  STREAK_BONUS_PER_DAY,
  UNIT_COMPLETED_BONUS,
  XP_PER_INKBIT,
} from './constants';
import type { Rarity } from '../mock/companions';

export type BonusChest = 'wooden' | 'silver';

export interface LessonRewardInput {
  /** XP awarded inside the completed lesson (0 = no XP data available). */
  lessonXp: number;
  /** Current daily streak in days. */
  streakDays: number;
  /** True when every question was answered correctly on the first try. */
  firstTryPerfect: boolean;
  /** Rarity of the equipped (market) companion, if any. Only one applies. */
  equippedRarity: Rarity | null;
  /** True when this completion finished a whole unit/module. */
  unitJustCompleted?: boolean;
  /** True when this completion finished the whole course. */
  courseJustCompleted?: boolean;
}

export interface LessonRewardBreakdown {
  /** Scaled base reward (1 Ink per ~10 XP, min 5; flat 10 without XP data). */
  base: number;
  perfectBonus: number;
  streakBonus: number;
  unitBonus: number;
  courseBonus: number;
  /** Perk bonus (equipped companion, capped) applied to the base reward. */
  perkBonus: number;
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

  const rawPerkPercent = input.equippedRarity ? PERK_INKBITS_PERCENT[input.equippedRarity] : 0;
  const perkPercent = Math.min(rawPerkPercent, MAX_PERK_BONUS_PERCENT);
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
    chest,
    total: base + perfectBonus + streakBonus + unitBonus + courseBonus + perkBonus,
  };
}
