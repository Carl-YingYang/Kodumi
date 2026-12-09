/**
 * Companion Market reference pricing (pure, framework-free).
 *
 * PRICE CHAIN (see economy/README.md):
 *   baseValue (economy constants, per rarity)
 *     x demandMultiplier   [SIMULATED: id-seeded mood + simulated interest,
 *                           modulated by simulated supply]
 *     = referencePrice     -> the suggested listing price
 *   listingFloor           = ceil(baseValue x 0.75)   -> below is rejected
 *   listingCeiling         = round(referencePrice x 2.5) -> above is capped
 *
 * ALL inputs are deterministic local data (no network, no clock):
 * - The companion id (stable across sessions) seeds every hash channel.
 * - "Supply" = the number of active mock listings of that companion
 *   (mock/listingSeeds.ts). When a real backend arrives this becomes the
 *   real active-listing count; the formula stays.
 * - "Recent interest" is a simulated score derived from the same id hash.
 *   Every UI number that comes from this module is labeled "Simulated".
 */
import { getCatalogCompanion } from '@/features/companions/catalog';
import {
  COMPANION_BASE_VALUE,
  DEMAND_MULTIPLIER_MAX,
  DEMAND_MULTIPLIER_MIN,
  LISTING_CEILING_RATE,
  LISTING_FLOOR_RATE,
  SELLER_PRICE_MAX_RATE,
  SELLER_PRICE_MIN_RATE,
} from './constants';
import { LISTING_SEEDS } from '../mock/listingSeeds';

/** FNV-1a 32-bit hash - tiny, stable across sessions and platforms. */
function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Maps a 32-bit hash to [0, 1). */
function unit(hash: number): number {
  return hash / 0x100000000;
}

/** Per-rarity base value (0 for unknown ids). */
export function baseValueOf(companionId: string): number {
  const companion = getCatalogCompanion(companionId);
  return companion ? COMPANION_BASE_VALUE[companion.rarity] : 0;
}

/** Number of ACTIVE mock listings of a companion (the simulated supply input). */
export function activeListingCount(companionId: string): number {
  return LISTING_SEEDS.filter((seed) => seed.companionId === companionId).length;
}

/**
 * SIMULATED demand multiplier for a companion, clamped to
 * [DEMAND_MULTIPLIER_MIN, DEMAND_MULTIPLIER_MAX] (0.85-1.5).
 *
 * Inputs (all deterministic, all local):
 * 1. id-seeded demand mood: FNV-1a("demand:v1:<id>") -> +/-10% around 1.
 *    Stable across sessions - the market does not reshuffle on every visit.
 * 2. simulated recent-interest score: FNV-1a("interest:v1:<id>") in [0,1)
 *    contributes up to +25% (a "buzz" term).
 * 3. simulated supply: each ACTIVE listing of the SAME companion beyond the
 *    first softens demand by -6 pts; a companion with no active listing gets
 *    a +5 pt scarcity premium.
 */
export function demandMultiplier(companionId: string): number {
  const id = companionId.trim().toLowerCase();
  const mood = unit(fnv1a(`demand:v1:${id}`));
  const interest = unit(fnv1a(`interest:v1:${id}`));
  const supply = activeListingCount(companionId);
  const supplyAdjustment = supply === 0 ? 0.05 : -0.06 * (supply - 1);
  const raw = 1 + (mood - 0.5) * 0.2 + interest * 0.25 + supplyAdjustment;
  return Math.min(DEMAND_MULTIPLIER_MAX, Math.max(DEMAND_MULTIPLIER_MIN, raw));
}

/** Reference price = round(baseValue x demandMultiplier). 0 for unknown ids. */
export function referencePrice(companionId: string): number {
  return Math.round(baseValueOf(companionId) * demandMultiplier(companionId));
}

/** Listing floor: ceil(baseValue x 0.75). Prices below this are rejected. */
export function listingFloor(companionId: string): number {
  return Math.ceil(baseValueOf(companionId) * LISTING_FLOOR_RATE);
}

/** Listing ceiling: round(referencePrice x 2.5). Higher inputs are capped here. */
export function listingCeiling(companionId: string): number {
  return Math.round(referencePrice(companionId) * LISTING_CEILING_RATE);
}

/** The price the Sell panel pre-fills: simply the reference price. */
export function suggestedListingPrice(companionId: string): number {
  return referencePrice(companionId);
}

/**
 * Deterministic per-listing seller variation: one mock listing of a companion
 * prices between SELLER_PRICE_MIN_RATE and SELLER_PRICE_MAX_RATE of the
 * reference price, seeded by the STABLE listing id (so the market looks
 * organic but never reshuffles between sessions).
 */
export function sellerListingPrice(listingId: string, companionId: string): number {
  const spread = unit(fnv1a(`seller:v1:${listingId}`));
  const variation = SELLER_PRICE_MIN_RATE + spread * (SELLER_PRICE_MAX_RATE - SELLER_PRICE_MIN_RATE);
  return Math.round(referencePrice(companionId) * variation);
}

/** Everything the market UI shows about one companion, in one call. */
export interface MarketStats {
  /** Active mock listings of this companion (simulated supply). */
  supply: number;
  /** Simulated demand multiplier (0.85-1.5). */
  demandMultiplier: number;
  /** demandMultiplier as a whole percent for display (e.g. 112). */
  demandPercent: number;
  referencePrice: number;
  floor: number;
  ceiling: number;
}

export function marketStats(companionId: string): MarketStats {
  const demand = demandMultiplier(companionId);
  const reference = Math.round(baseValueOf(companionId) * demand);
  return {
    supply: activeListingCount(companionId),
    demandMultiplier: demand,
    demandPercent: Math.round(demand * 100),
    referencePrice: reference,
    floor: Math.ceil(baseValueOf(companionId) * LISTING_FLOOR_RATE),
    ceiling: Math.round(reference * LISTING_CEILING_RATE),
  };
}
