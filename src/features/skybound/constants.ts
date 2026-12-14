import type { SkyboundMode } from './types';

/**
 * Core SKYBOUND rules. Every value is enforced by the engine - the UI never
 * invents its own limits.
 */
export const SKYBOUND_RULES = {
  /** Game name. */
  name: 'SKYBOUND',
  tagline: 'Every answer takes you higher.',
  /** Prompts per match. */
  promptsPerMatch: 7,
  /** Seconds per prompt. */
  secondsPerPrompt: 25,
  /** Maximum points per prompt. */
  maxPointsPerPrompt: 100,
  /** Maximum total score. */
  maxTotalScore: 700,
  /** Meters gained per point. */
  metersPerPoint: 10,
  /** Maximum altitude in meters. */
  maxAltitude: 7000,
  /** Points that correspond to one environmental section (10 sections). */
  pointsPerSection: 70,
} as const;

/** Timer warning bands (see the burner heat gauge). */
export const TIMER_STATES = {
  normal: { until: 16, label: 'normal' },
  warm: { until: 8, label: 'warm' },
  critical: { until: 0, label: 'critical' },
} as const;

export type TimerState = keyof typeof TIMER_STATES;

/** Returns the visual state for a remaining-seconds value (never negative). */
export function timerStateFor(remaining: number): TimerState {
  if (remaining > TIMER_STATES.normal.until) return 'normal';
  if (remaining > TIMER_STATES.warm.until) return 'warm';
  return 'critical';
}

/** Settings-table keys (existing persistence utilities, no migrations). */
export const SKYBOUND_STORAGE_KEYS = {
  daily: 'skybound_daily_v1',
  stats: 'skybound_stats_v1',
  unknown: 'skybound_unknown_v1',
} as const;

/** Default honest stats block. */
export const EMPTY_STATS = {
  gamesPlayed: 0,
  personalBestScore: 0,
  personalBestAltitude: 0,
  personalBestDate: null,
  dailyStreak: 0,
  lastDailyCompletedDate: null,
} as const;

/** Match-level mode metadata used by results screens. */
export const MODE_LABELS: Record<SkyboundMode, string> = {
  daily: 'Daily Challenge',
  practice: 'Practice',
  duel: 'Local Duel',
};
