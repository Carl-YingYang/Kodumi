/**
 * PURE market data shape, defaults and the legacy-listings migration.
 *
 * Split out of persistence.ts (which imports the SQLite database) so the
 * migration can be unit-tested standalone (`bun run
 * src/features/market/marketData.test.ts`) with no app or native imports.
 */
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
    unlockedCourses: [],
    pity: 0,
    legendaryPity: 0,
    claimed: [],
    collectedAt: { [STARTER_COMPANION_ID]: new Date().toISOString() },
    companionSort: 'rarity-desc',
    companionFilter: 'all',
  };
}

/** Only companions that exist in the current catalog are kept. */
function knownId(id: unknown): id is string {
  return typeof id === 'string' && Boolean(getCatalogCompanion(id));
}

/**
 * Fills in missing/invalid fields from a parsed payload with safe defaults
 * AND performs the Companion Market removal migration:
 *
 * Old stored payloads may contain `listings` (own "active" listings) and
 * `purchasedListingIds`. The Companion Market and My Collection screens no
 * longer exist, so on load:
 *  - every listed companion SILENTLY RETURNS TO OWNED (nothing is lost),
 *  - listing data and purchased-listing ids are ignored (dropped),
 *  - unknown/corrupt values never crash (typed guards everywhere).
 */
export function sanitizeMarketData(parsed: Partial<MarketData>): MarketData {
  const base = defaultMarketData();
  const balance = Number.isFinite(parsed.balance) ? Math.max(0, Math.round(parsed.balance as number)) : base.balance;
  const rawOwned = Array.isArray(parsed.owned)
    ? [...new Set(parsed.owned.filter(knownId))]
    : base.owned;
  // Migration/corruption guard: the starter companion is always owned.
  const ownedWithStarter = rawOwned.includes(STARTER_COMPANION_ID)
    ? rawOwned
    : [STARTER_COMPANION_ID, ...rawOwned];

  // LEGACY-LISTING MIGRATION: a listed companion is not owned in the old
  // data (listing it removed it from `owned`). Return every known listed
  // companion to the inventory. `status` is not trusted: any stored shape
  // with a known companionId comes home.
  const legacyListedIds: string[] = [];
  if (Array.isArray(parsed.listings)) {
    for (const listing of parsed.listings) {
      if (listing && knownId(listing.companionId)) {
        legacyListedIds.push(listing.companionId);
      }
    }
  }
  const owned = [...new Set([...ownedWithStarter, ...legacyListedIds])];

  // Returning companions keep their original collection date when one
  // exists; otherwise they get stamped now so "Recently obtained" sorting
  // treats them as re-obtained rather than burying them behind ''.
  const collectedAtListings: Record<string, string> = {};
  for (const id of legacyListedIds) {
    if (!(id in (parsed.collectedAt ?? {}))) {
      collectedAtListings[id] = new Date().toISOString();
    }
  }

  // Equip invariant: exactly ONE companion is equipped at all times and the
  // slot is never empty. An equipped id that is not owned (or no longer in
  // the catalog) resolves to the starter companion. A companion that just
  // came home from a listing CAN be the equipped one again.
  const equipped =
    typeof parsed.equipped === 'string' &&
    owned.includes(parsed.equipped) &&
    Boolean(getCatalogCompanion(parsed.equipped))
      ? parsed.equipped
      : STARTER_COMPANION_ID;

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
      ? Object.fromEntries(
          Object.entries({ ...collectedAtListings, ...parsed.collectedAt }).filter(
            ([id, at]) => knownId(id) && typeof at === 'string',
          ),
        )
      : { ...base.collectedAt, ...collectedAtListings };
  const companionSort = SORTS.includes(parsed.companionSort as CompanionSort)
    ? (parsed.companionSort as CompanionSort)
    : base.companionSort;
  const companionFilter = (typeof parsed.companionFilter === 'string' ? parsed.companionFilter : 'all') as CompanionFilter;
  // NOTE: `listings` and `purchasedListingIds` are intentionally NOT carried
  // over - the migration consumed them above; new payloads never contain them.
  return {
    v: 2,
    balance,
    owned,
    equipped,
    unlockedCourses,
    pity,
    legendaryPity,
    claimed,
    collectedAt,
    companionSort,
    companionFilter,
  };
}
