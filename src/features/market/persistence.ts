/**
 * Local persistence for the Market prototype. Uses its own `market_state`
 * table (migration v5) in the existing SQLite database - a separate store
 * from learning progress, keyed by account scope (signed-in user id or
 * 'guest') so accounts never read each other's market state.
 */
import { getDb } from '@/database/database';

import { DEMO_STARTING_BALANCE } from './economy/constants';
import type { MarketData } from './types';

export const GUEST_SCOPE = 'guest';

export function scopeForUser(userId: string | null | undefined): string {
  return userId ? `user:${userId}` : GUEST_SCOPE;
}

/** Default demo state: fixed starting balance + one starter companion so
 *  Quick Sell / Collection are immediately try-able. */
export function defaultMarketData(): MarketData {
  return {
    v: 1,
    balance: DEMO_STARTING_BALANCE,
    owned: ['speck'],
    equipped: null,
    listings: [],
    purchasedListingIds: [],
    unlockedCourses: [],
    pity: 0,
  };
}

export async function loadMarketData(scope: string): Promise<MarketData> {
  try {
    const db = getDb();
    const row = await db.getFirstAsync<{ state: string }>(
      'SELECT state FROM market_state WHERE scope = ?',
      [scope],
    );
    if (!row) return defaultMarketData();
    const parsed = JSON.parse(row.state) as Partial<MarketData>;
    return sanitize(parsed);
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

export async function deleteMarketData(scope: string): Promise<void> {
  try {
    const db = getDb();
    await db.runAsync('DELETE FROM market_state WHERE scope = ?', [scope]);
  } catch {
    // Ignore - reset is best effort.
  }
}

/** Fills in missing/invalid fields from a parsed payload with safe defaults. */
function sanitize(parsed: Partial<MarketData>): MarketData {
  const base = defaultMarketData();
  const balance = Number.isFinite(parsed.balance) ? Math.max(0, Math.round(parsed.balance as number)) : base.balance;
  const owned = Array.isArray(parsed.owned)
    ? [...new Set(parsed.owned.filter((id): id is string => typeof id === 'string'))]
    : base.owned;
  const equipped = typeof parsed.equipped === 'string' ? parsed.equipped : null;
  const listings = Array.isArray(parsed.listings)
    ? parsed.listings.filter(
        (l) =>
          l &&
          typeof l.id === 'string' &&
          typeof l.companionId === 'string' &&
          Number.isFinite(l.price) &&
          (l as MarketData['listings'][number]).status === 'active',
      )
    : [];
  const purchasedListingIds = Array.isArray(parsed.purchasedListingIds)
    ? parsed.purchasedListingIds.filter((id): id is string => typeof id === 'string')
    : [];
  const unlockedCourses = Array.isArray(parsed.unlockedCourses)
    ? parsed.unlockedCourses.filter((id): id is string => typeof id === 'string')
    : [];
  const pity = Number.isFinite(parsed.pity) ? Math.max(0, Math.round(parsed.pity as number)) : 0;
  return {
    v: 1,
    balance,
    owned,
    equipped: equipped && owned.includes(equipped) ? equipped : null,
    listings: listings as MarketData['listings'],
    purchasedListingIds,
    unlockedCourses,
    pity,
  };
}
