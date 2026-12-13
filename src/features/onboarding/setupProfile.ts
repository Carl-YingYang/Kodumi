/**
 * Per-account storage of the 3-question first-run setup answers.
 *
 * Storage: the existing SQLite `settings` key/value table (additive keys, no
 * schema change), scoped by account exactly like the Home active-course
 * pointer - guests share the `guest` scope, signed-in accounts get their own
 * key, and accounts never leak into each other. Every read is defensive:
 * missing/corrupt values fall back to null instead of crashing the flow.
 */
import { ensureDbAsync, getDb } from '@/database/database';
import { scopeForUser } from '@/features/learning/activeCourse';
import {
  isSetupInterest,
  isSetupLevel,
  isSetupMinutes,
  type SetupInterest,
  type SetupLevel,
  type SetupMinutes,
} from './recommender';

const SETUP_KEY_PREFIX = 'onboarding_setup:';

export interface SetupAnswers {
  interest: SetupInterest;
  minutesPerDay: SetupMinutes;
  level: SetupLevel;
  /** ISO timestamp of when the setup was completed. */
  completedAt: string;
}

function setupKey(scope: string): string {
  return SETUP_KEY_PREFIX + scope;
}

async function readSetting(key: string): Promise<string | null> {
  const db = await ensureDbAsync();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    [key],
  );
  return row?.value ?? null;
}

async function writeSetting(key: string, value: string): Promise<void> {
  const db = getDb();
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
    key,
    value,
  ]);
}

/** Loads the stored setup answers for this account scope (null = none yet). */
export async function loadSetupAnswers(userId: string | null | undefined): Promise<SetupAnswers | null> {
  try {
    const raw = await readSetting(setupKey(scopeForUser(userId)));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const candidate = parsed as Record<string, unknown>;
    if (
      !isSetupInterest(candidate.interest) ||
      !isSetupMinutes(candidate.minutesPerDay) ||
      !isSetupLevel(candidate.level)
    ) {
      return null;
    }
    return {
      interest: candidate.interest,
      minutesPerDay: candidate.minutesPerDay,
      level: candidate.level,
      completedAt: typeof candidate.completedAt === 'string' ? candidate.completedAt : '',
    };
  } catch {
    return null;
  }
}

/** Persists the setup answers (called once, right after the 3 questions). */
export async function saveSetupAnswers(
  userId: string | null | undefined,
  answers: Omit<SetupAnswers, 'completedAt'>
): Promise<void> {
  const payload: SetupAnswers = { ...answers, completedAt: new Date().toISOString() };
  await writeSetting(setupKey(scopeForUser(userId)), JSON.stringify(payload));
}
