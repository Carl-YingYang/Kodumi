/**
 * Local persistence for the care system. Uses its own `care_state` table
 * (migration v6) in the existing SQLite database — a separate, additive store
 * keyed by account scope (signed-in user id or 'guest'), the SAME pattern as
 * the market store: debounced trailing writes, flush before scope switches,
 * corrupted data falls back to defaults and never crashes.
 */
import { ensureDbAsync, getDb } from '@/database/database';

import { getCatalogCompanion } from '@/features/companions/catalog';
import { GUEST_SCOPE, scopeForUser } from '@/features/market/persistence';
import { STAGE_ORDER } from './careConstants';
import { defaultCareData, localDateKey } from './careEngine';
import type { CareData, CareStage, CompanionCare } from './careTypes';

export { GUEST_SCOPE, scopeForUser };

const CARE_SAVE_DEBOUNCE_MS = 300;

/** Safe default needs for a companion entry recovered from bad data. */
const FALLBACK_NEEDS = { hunger: 85, happiness: 85, energy: 85 };

export function defaultCareStateForScope(now: number = Date.now()): CareData {
  return defaultCareData(now);
}

export async function loadCareData(scope: string): Promise<CareData> {
  try {
    // Await the async open first (same reasoning as the market store: on web
    // the SQLite worker may still be booting when the provider mounts).
    const db = await ensureDbAsync();
    const row = await db.getFirstAsync<{ state: string }>(
      'SELECT state FROM care_state WHERE scope = ?',
      [scope],
    );
    if (!row) return defaultCareData();
    const parsed = JSON.parse(row.state) as unknown;
    return sanitizeCareData(parsed);
  } catch {
    // Corrupted or unreadable data falls back to defaults - never crash.
    return defaultCareData();
  }
}

export async function saveCareData(scope: string, data: CareData): Promise<void> {
  try {
    const db = getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT INTO care_state (scope, state, updated_at)
         VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(scope) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
        [scope, JSON.stringify(data)],
      );
    });
  } catch {
    // Persistence failures never crash the prototype; state stays in memory.
  }
}

/** Per-scope pending entry: the latest data plus its trailing timer. */
const pendingCareSaves = new Map<string, { data: CareData; timer: ReturnType<typeof setTimeout> }>();

/**
 * Schedules a debounced persist for `scope`. Only the last data committed
 * within the window is written; keyed by scope so concurrent account switches
 * can never mix one scope's pending data into another's write.
 */
export function saveCareDataDebounced(scope: string, data: CareData): void {
  const existing = pendingCareSaves.get(scope);
  if (existing) clearTimeout(existing.timer);
  const timer = setTimeout(() => {
    pendingCareSaves.delete(scope);
    void saveCareData(scope, data);
  }, CARE_SAVE_DEBOUNCE_MS);
  pendingCareSaves.set(scope, { data, timer });
}

/** Writes every pending debounced entry (all scopes) immediately. */
export async function flushPendingCareSave(): Promise<void> {
  const entries = [...pendingCareSaves.entries()];
  pendingCareSaves.clear();
  await Promise.all(
    entries.map(([scope, entry]) => {
      clearTimeout(entry.timer);
      return saveCareData(scope, entry.data);
    }),
  );
}

/** Drops a scope's pending debounced entry (used before a reset/delete). */
export function cancelPendingCareSave(scope: string): void {
  const existing = pendingCareSaves.get(scope);
  if (existing) {
    clearTimeout(existing.timer);
    pendingCareSaves.delete(scope);
  }
}

export async function deleteCareData(scope: string): Promise<void> {
  try {
    await getDb().runAsync('DELETE FROM care_state WHERE scope = ?', [scope]);
  } catch {
    // Ignore - reset is best effort.
  }
}

// ---------------------------------------------------------------------------
// Sanitization: every field is validated and clamped; anything missing or
// malformed falls back to safe defaults ("full-ish needs, baby stage, empty
// routine"). Unknown companion ids are dropped (catalog is the source of truth
// — the same rule the market store applies to its inventory).
// ---------------------------------------------------------------------------

function knownCompanionId(id: unknown): id is string {
  return typeof id === 'string' && Boolean(getCatalogCompanion(id));
}

function sanitizeNeed(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, Math.round(n * 10) / 10));
}

function sanitizeInt(value: unknown, fallback: number, min = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.round(n));
}

function sanitizeStage(value: unknown): CareStage {
  return STAGE_ORDER.includes(value as CareStage) ? (value as CareStage) : 'baby';
}

function sanitizeDateKey(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function sanitizeCompanionCare(id: string, value: unknown, now: number): CompanionCare | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<CompanionCare>;
  const needsRaw = (raw.needs ?? {}) as Partial<CompanionCare['needs']>;
  const todayRaw = (raw.today ?? {}) as Partial<CompanionCare['today']>;
  const todayDate = sanitizeDateKey(todayRaw.date) ?? localDateKey(now);
  return {
    stage: sanitizeStage(raw.stage),
    growthPoints: sanitizeInt(raw.growthPoints, 0),
    careDays: sanitizeInt(raw.careDays, 0),
    lastCareDate: sanitizeDateKey(raw.lastCareDate),
    needs: {
      hunger: sanitizeNeed(needsRaw.hunger, FALLBACK_NEEDS.hunger),
      happiness: sanitizeNeed(needsRaw.happiness, FALLBACK_NEEDS.happiness),
      energy: sanitizeNeed(needsRaw.energy, FALLBACK_NEEDS.energy),
    },
    lastTickAt: typeof raw.lastTickAt === 'number' && Number.isFinite(raw.lastTickAt) ? raw.lastTickAt : null,
    sleeping: raw.sleeping === true,
    sleepStartedAt: typeof raw.sleepStartedAt === 'number' && Number.isFinite(raw.sleepStartedAt) ? raw.sleepStartedAt : null,
    today: {
      date: todayDate,
      feeds: sanitizeInt(todayRaw.feeds, 0),
      plays: sanitizeInt(todayRaw.plays, 0),
      sleeps: sanitizeInt(todayRaw.sleeps, 0),
      gpToday: sanitizeInt(todayRaw.gpToday, 0),
    },
    petWindowStart:
      typeof raw.petWindowStart === 'number' && Number.isFinite(raw.petWindowStart) ? raw.petWindowStart : null,
    petsInWindow: sanitizeInt(raw.petsInWindow, 0),
  };
}

/**
 * Repairs an arbitrary parsed payload (deliberately typed `unknown`: a
 * sanitizer must be able to ingest anything) into a valid CareData. Account
 * separation rides on the scope-keyed table (one row per scope, the same
 * proven pattern as the market store) — this function guarantees that even a
 * hand-corrupted row for one scope can never produce data that leaks into or
 * crashes another scope.
 */
export function sanitizeCareData(parsed: unknown, now: number = Date.now()): CareData {
  const base = defaultCareData(now);
  if (!parsed || typeof parsed !== 'object') return base;
  const source = parsed as Partial<CareData>;

  const companions: Record<string, CompanionCare> = {};
  if (source.companions && typeof source.companions === "object") {
    for (const [id, value] of Object.entries(source.companions)) {
      if (!knownCompanionId(id)) continue;
      const care = sanitizeCompanionCare(id, value, now);
      if (care) companions[id] = care;
    }
  }

  const routineRaw = (source.routine ?? {}) as Partial<CareData['routine']>;
  const doneRaw = (routineRaw.done ?? {}) as Partial<CareData['routine']['done']>;
  const routine = {
    date: sanitizeDateKey(routineRaw.date) ?? localDateKey(now),
    done: {
      feed: doneRaw.feed === true,
      play: doneRaw.play === true,
      sleep: doneRaw.sleep === true,
    },
    claimed: routineRaw.claimed === true,
  };

  const streakRaw = (source.careStreak ?? {}) as Partial<CareData['careStreak']>;
  const careStreak = {
    current: sanitizeInt(streakRaw.current, 0),
    best: sanitizeInt(streakRaw.best, 0),
    lastCompletedDate: sanitizeDateKey(streakRaw.lastCompletedDate),
  };

  return { v: 1, companions, routine, careStreak };
}
