/** Shared market prototype types. */
import type { Rarity } from './mock/companions';

export interface MarketListingEntry {
  id: string;
  companionId: string;
  price: number;
  status: 'active';
  listedAt: string;
}

export interface MarketData {
  v: 1;
  /** Inkbits balance. Never negative. */
  balance: number;
  /** Owned mock companion ids. */
  owned: string[];
  /** Equipped MARKET companion (perk display; separate from the lesson companion). */
  equipped: string | null;
  /** The user's own listings (prototype: no buyers, stays active). */
  listings: MarketListingEntry[];
  /** Mock listing ids already bought so they disappear from the Buy tab. */
  purchasedListingIds: string[];
  /** Course ids unlocked with Inkbits (local only, prototype). */
  unlockedCourses: string[];
  /** Chest opens since the last Rare-or-better drop (pity counter). */
  pity: number;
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
