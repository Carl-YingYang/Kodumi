/**
 * Local persistence for the Market prototype. Uses its own `market_state`
 * table (migration v5) in the existing SQLite database - a separate store
 * from learning progress, keyed by account scope (signed-in user id or
 * 'guest') so accounts never read each other's market state.
 *
 * The pure data defaults + the legacy-listings migration live in
 * `marketData.ts` (kept free of database imports so it can be unit-tested
 * standalone).
 */
import { ensureDbAsync, getDb } from '@/database/database';

import {
  defaultMarketData,
  sanitizeMarketData,
} from './marketData';
import type { MarketData } from './types';

export { GUEST_SCOPE, scopeForUser } from './marketData';

export async function loadMarketData(scope: string): Promise<MarketData> {
  try {
    // Await the async open first: on web the SQLite worker may still be
    // booting when the provider mounts, and falling back to defaults here
    // would discard the player's saved wallet and collection.
    const db = await ensureDbAsync();
    const row = await db.getFirstAsync<{ state: string }>(
      'SELECT state FROM market_state WHERE scope = ?',
      [scope],
    );
    if (!row) return defaultMarketData();
    const parsed = JSON.parse(row.state) as Partial<MarketData>;
    // sanitizeMarketData performs the Companion Market removal migration:
    // stored listings silently return to owned, listing data is ignored.
    return sanitizeMarketData(parsed);
  } catch {
    // Corrupted or unreadable data falls back to defaults - never crash.
    return defaultMarketData();
  }
}

export async function saveMarketData(scope: string, data: MarketData): Promise<void> {
  try {
    const db = getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT INTO market_state (scope, state, updated_at)
         VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(scope) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
        [scope, JSON.stringify(data)],
      );
    });
  } catch {
    // Persistence failures never crash the prototype; state stays in memory.
  }
}

// ---------------------------------------------------------------------------
// Debounced writer: market commits fire on every tap (chests, equip toggles,
// sort/filter), so full JSON stringify + SQLite writes are coalesced into one
// trailing write per scope (300ms quiet window).
// ---------------------------------------------------------------------------

const MARKET_SAVE_DEBOUNCE_MS = 300;

/** Per-scope pending entry: the latest data plus its trailing timer. */
const pendingMarketSaves = new Map<
  string,
  { data: MarketData; timer: ReturnType<typeof setTimeout> }
>();

/**
 * Schedules a debounced persist for `scope`. Only the last data committed
 * within the window is written; keyed by scope so concurrent account
 * switches can never mix one scope's pending data into another's write.
 */
export function saveMarketDataDebounced(scope: string, data: MarketData): void {
  const existing = pendingMarketSaves.get(scope);
  if (existing) clearTimeout(existing.timer);
  const timer = setTimeout(() => {
    pendingMarketSaves.delete(scope);
    void saveMarketData(scope, data);
  }, MARKET_SAVE_DEBOUNCE_MS);
  pendingMarketSaves.set(scope, { data, timer });
}

/**
 * Immediately writes every pending debounced entry (all scopes). Resolves
 * when the writes land, so callers can flush before reloading a scope or
 * backgrounding/unmounting.
 */
export async function flushPendingMarketSave(): Promise<void> {
  const entries = [...pendingMarketSaves.entries()];
  pendingMarketSaves.clear();
  await Promise.all(
    entries.map(([scope, entry]) => {
      clearTimeout(entry.timer);
      return saveMarketData(scope, entry.data);
    }),
  );
}

/**
 * Drops a scope's pending debounced entry without writing it (used when the
 * stored row is being deleted/reset; a late debounce write would resurrect it).
 */
export function cancelPendingMarketSave(scope: string): void {
  const existing = pendingMarketSaves.get(scope);
  if (existing) {
    clearTimeout(existing.timer);
    pendingMarketSaves.delete(scope);
  }
}

export async function deleteMarketData(scope: string): Promise<void> {
  try {
    await getDb().runAsync('DELETE FROM market_state WHERE scope = ?', [scope]);
  } catch {
    // Ignore - reset is best effort.
  }
}
