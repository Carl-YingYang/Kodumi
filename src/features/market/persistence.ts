/**
 * Local persistence for the Market prototype. Uses its own `market_state`
 * table (migration v5) in the existing SQLite database - a separate store
 * from learning progress, keyed by account scope (signed-in user id or
 * 'guest') so accounts never read each other's market state.
 */
import { ensureDbAsync, getDb } from '@/database/database';

import { DEMO_STARTING_BALANCE } from './economy/constants';
import { STARTER_COMPANION_ID, getCatalogCompanion } from '@/features/companions/catalog';
import type { CompanionFilter, CompanionSort, MarketData } from './types';

export const GUEST_SCOPE = 'guest';

export function scopeForUser(userId: string | null | undefined): string {
  return userId ? `user:${userId}` : GUEST_SCOPE;
}

const SORTS: CompanionSort[] = [
  'rarity-desc',
  'rarity-asc',
  'name',
  'recent',
  'collected-first',
  'locked-first',
];

/** Default demo state: fixed starting balance + Kodumi owned and equipped. */
export function defaultMarketData(): MarketData {
  return {
    v: 2,
    balance: DEMO_STARTING_BALANCE,
    owned: [STARTER_COMPANION_ID],
    equipped: STARTER_COMPANION_ID,
    listings: [],
    purchasedListingIds: [],
    unlockedCourses: [],
    pity: 0,
    legendaryPity: 0,
    claimed: [],
    collectedAt: { [STARTER_COMPANION_ID]: new Date().toISOString() },
    companionSort: 'rarity-desc',
    companionFilter: 'all',
  };
}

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

// ---------------------------------------------------------------------------
// Debounced writer: market commits fire on every tap (chests, quick sells,
// equip toggles, sort/filter), so full JSON stringify + SQLite writes are
// coalesced into one trailing write per scope (300ms quiet window).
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

/** Only companions that exist in the current catalog are kept. */
function knownId(id: unknown): id is string {
  return typeof id === 'string' && Boolean(getCatalogCompanion(id));
}

/** Fills in missing/invalid fields from a parsed payload with safe defaults. */
function sanitize(parsed: Partial<MarketData>): MarketData {
  const base = defaultMarketData();
  const balance = Number.isFinite(parsed.balance) ? Math.max(0, Math.round(parsed.balance as number)) : base.balance;
  const rawOwned = Array.isArray(parsed.owned)
    ? [...new Set(parsed.owned.filter(knownId))]
    : base.owned;
  // Migration/corruption guard: the starter companion is always owned.
  const owned = rawOwned.includes(STARTER_COMPANION_ID)
    ? rawOwned
    : [STARTER_COMPANION_ID, ...rawOwned];
  // Equip invariant: exactly ONE companion is equipped at all times and the
  // slot is never empty. An equipped id that is not owned (or no longer in
  // the catalog) resolves to the starter companion.
  const equipped =
    typeof parsed.equipped === 'string' &&
    owned.includes(parsed.equipped) &&
    Boolean(getCatalogCompanion(parsed.equipped))
      ? parsed.equipped
      : STARTER_COMPANION_ID;
  const listings = Array.isArray(parsed.listings)
    ? parsed.listings.filter(
        (l) =>
          l &&
          knownId(l.companionId) &&
          typeof l.id === 'string' &&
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
  const legendaryPity = Number.isFinite(parsed.legendaryPity)
    ? Math.max(0, Math.round(parsed.legendaryPity as number))
    : 0;
  const claimed = Array.isArray(parsed.claimed) ? [...new Set(parsed.claimed.filter(knownId))] : [];
  const collectedAt =
    parsed.collectedAt && typeof parsed.collectedAt === 'object'
      ? Object.fromEntries(Object.entries(parsed.collectedAt).filter(([id, at]) => knownId(id) && typeof at === 'string'))
      : base.collectedAt;
  const companionSort = SORTS.includes(parsed.companionSort as CompanionSort)
    ? (parsed.companionSort as CompanionSort)
    : base.companionSort;
  const companionFilter = (typeof parsed.companionFilter === 'string' ? parsed.companionFilter : 'all') as CompanionFilter;
  return {
    v: 2,
    balance,
    owned,
    equipped,
    listings: listings as MarketData['listings'],
    purchasedListingIds,
    unlockedCourses,
    pity,
    legendaryPity,
    claimed,
    collectedAt,
    companionSort,
    companionFilter,
  };
}
