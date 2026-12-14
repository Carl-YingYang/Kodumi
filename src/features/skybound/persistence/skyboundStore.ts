import { getSetting, setSetting } from '@/database/repository';
import { SKYBOUND_STORAGE_KEYS, EMPTY_STATS } from '../constants';
import type { SkyboundDailyState, SkyboundStats } from '../types';

/**
 * SKYBOUND persistence on the EXISTING settings key/value table.
 * No database migrations: the game stores one JSON blob per concern.
 * Every read tolerates corrupted JSON by returning the safe default - a
 * broken save never blocks play.
 */

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

/** Loads the daily challenge state for persistence/recovery. */
export async function loadDailyState(): Promise<SkyboundDailyState | null> {
  const raw = await getSetting(SKYBOUND_STORAGE_KEYS.daily);
  return safeParse<SkyboundDailyState | null>(raw, null);
}

/** Saves the daily challenge state. */
export async function saveDailyState(state: SkyboundDailyState): Promise<void> {
  await setSetting(SKYBOUND_STORAGE_KEYS.daily, JSON.stringify(state));
}

/** Clears the daily state (used by QA resets only). */
export async function clearDailyState(): Promise<void> {
  await setSetting(SKYBOUND_STORAGE_KEYS.daily, '');
}

/** Loads honest personal stats (no fabricated ranks). */
export async function loadStats(): Promise<SkyboundStats> {
  const raw = await getSetting(SKYBOUND_STORAGE_KEYS.stats);
  const parsed = safeParse<Partial<SkyboundStats>>(raw, {});
  return {
    gamesPlayed: Number.isFinite(parsed.gamesPlayed) ? Number(parsed.gamesPlayed) : EMPTY_STATS.gamesPlayed,
    personalBestScore: Number.isFinite(parsed.personalBestScore)
      ? Number(parsed.personalBestScore)
      : EMPTY_STATS.personalBestScore,
    personalBestAltitude: Number.isFinite(parsed.personalBestAltitude)
      ? Number(parsed.personalBestAltitude)
      : EMPTY_STATS.personalBestAltitude,
    personalBestDate: parsed.personalBestDate ?? null,
    dailyStreak: Number.isFinite(parsed.dailyStreak) ? Number(parsed.dailyStreak) : EMPTY_STATS.dailyStreak,
    lastDailyCompletedDate: parsed.lastDailyCompletedDate ?? null,
  };
}

/** Saves personal stats. */
export async function saveStats(stats: SkyboundStats): Promise<void> {
  await setSetting(SKYBOUND_STORAGE_KEYS.stats, JSON.stringify(stats));
}

/** Loads unrecognized answers stored for dataset review (capped upstream). */
export async function loadUnknownAnswers(): Promise<string[]> {
  const raw = await getSetting(SKYBOUND_STORAGE_KEYS.unknown);
  const parsed = safeParse<string[]>(raw, []);
  return Array.isArray(parsed) ? parsed : [];
}

/** Saves unrecognized answers (already capped). */
export async function saveUnknownAnswers(answers: string[]): Promise<void> {
  await setSetting(SKYBOUND_STORAGE_KEYS.unknown, JSON.stringify(answers));
}
