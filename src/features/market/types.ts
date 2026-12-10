/** Shared market prototype types. */
import type { Rarity } from '@/features/companions/catalog';

/**
 * LEGACY shape kept ONLY so the stored-data migration can read old payloads
 * (a listed companion returns to owned on load; see marketData.ts). The app
 * never creates listings anymore - the Companion Market was removed.
 */
export interface MarketListingEntry {
  id: string;
  companionId: string;
  price: number;
  status: 'active';
  listedAt: string;
}

/** Companion tab sort options (persisted per user/guest). */
export type CompanionSort =
  | 'rarity-desc'
  | 'rarity-asc'
  | 'name'
  | 'recent'
  | 'collected-first'
  | 'locked-first';

export type CompanionFilter = Rarity | 'all';

export interface MarketData {
  v: 2;
  /** Inkbits balance. Never negative. */
  balance: number;
  /** Owned companion ids (from the shared catalog). */
  owned: string[];
  /** Equipped companion (its ONE perk applies). */
  equipped: string | null;
  /**
   * Removed with the Companion Market (phase: market cleanup). Old payloads
   * carrying this field are migrated on load (listings return to owned) and
   * new payloads never contain it.
   */
  listings?: MarketListingEntry[];
  /** Removed with the Companion Market; old values are ignored on load. */
  purchasedListingIds?: string[];
  /** Course ids unlocked with Inkbits (local only, prototype). */
  unlockedCourses: string[];
  /** Chest opens since the last Rare-or-better drop (global pity). */
  pity: number;
  /** Legendary Chest opens since the last Mythic drop (hard Mythic pity). */
  legendaryPity: number;
  /** Milestone companion ids already claimed (guards double claims). */
  claimed: string[];
  /** companionId -> ISO date of first collection ("Recently obtained"). */
  collectedAt: Record<string, string>;
  /** Companion tab view preferences. */
  companionSort: CompanionSort;
  companionFilter: CompanionFilter;
}

export interface ChestOpenResult {
  companionId: string;
  rarity: Rarity;
  /** True when the rolled companion was already owned -> converted to Inkbits. */
  duplicate: boolean;
  /** Inkbits refunded for a duplicate. */
  refund: number;
  forcedByPity: boolean;
}
