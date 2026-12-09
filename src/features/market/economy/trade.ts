/**
 * Trading helpers for the Inkbits economy: quick sell, market listings with
 * the 10% tax, listing price guard rails (floor/ceiling from the pricing
 * module) and duplicate-chest refunds. All pure functions over
 * economy/constants.ts, economy/pricing.ts and the companion catalog.
 */
import {
  getCatalogCompanion,
  type Rarity,
} from '@/features/companions/catalog';
import {
  COMPANION_BASE_VALUE,
  DUPLICATE_REFUND_RATE,
  MARKET_TAX_RATE,
  QUICK_SELL_RATE,
} from './constants';
import { listingCeiling, listingFloor } from './pricing';

/** Per-rarity base value - reads the SINGLE SOURCE in economy/constants.ts. */
function baseValue(rarity: Rarity): number {
  return COMPANION_BASE_VALUE[rarity];
}

/**
 * Instant, no-tax payout for selling a companion to the shop (55% of base).
 * The account-bound Mythic can NEVER be sold: its payout is 0 (the store's
 * quickSell action refuses bound companions as well - defense in depth).
 */
export function quickSellPayout(companionId: string): number {
  const companion = getCatalogCompanion(companionId);
  if (!companion || companion.bound) return 0;
  return Math.round(baseValue(companion.rarity) * QUICK_SELL_RATE);
}

/** Inkbits refunded when a chest rolls a companion that is already owned. */
export function duplicateRefund(companionId: string): number {
  const companion = getCatalogCompanion(companionId);
  if (!companion) return 0;
  return Math.round(baseValue(companion.rarity) * DUPLICATE_REFUND_RATE);
}

export interface ListingBreakdown {
  price: number;
  /** Market tax (destroyed, a sink). */
  tax: number;
  /** What the seller actually receives. */
  youReceive: number;
}

/**
 * Buyer pays the listed price; the market tax is deducted from the sale and
 * destroyed. Show this breakdown before confirming a listing. Pass an
 * effective tax rate to reflect the equipped companion's reduction.
 */
export function listingBreakdown(price: number, taxRate: number = MARKET_TAX_RATE): ListingBreakdown {
  const safePrice = Math.max(0, Math.round(price));
  const tax = Math.round(safePrice * taxRate);
  return { price: safePrice, tax, youReceive: safePrice - tax };
}

export interface PriceValidation {
  ok: boolean;
  /** Price clamped into the companion's allowed range (use for steppers/auto-cap). */
  clamped: number;
  /** True when an above-ceiling input was capped down to the ceiling. */
  capped: boolean;
  /** Human-readable reason when invalid (empty when ok). */
  reason: string;
}

/**
 * Validates a listing price against the companion's derived guard rails:
 * floor = ceil(baseValue x 0.75), ceiling = round(referencePrice x 2.5)
 * (see economy/pricing.ts).
 * - BELOW the floor: rejected with a "Too low" message.
 * - ABOVE the ceiling: VALID, but capped - `clamped` is the ceiling and
 *   `capped` is true so the UI can auto-cap on submit.
 * - Account-bound companions (the Mythic) can never be listed: always rejected.
 */
export function validateListingPrice(companionId: string, price: number): PriceValidation {
  const companion = getCatalogCompanion(companionId);
  if (!companion) {
    return { ok: false, clamped: 0, capped: false, reason: 'Unknown companion' };
  }
  if (companion.bound) {
    return {
      ok: false,
      clamped: 0,
      capped: false,
      reason: `Account-bound: ${companion.name} can't be listed`,
    };
  }
  const floor = listingFloor(companionId);
  const ceiling = listingCeiling(companionId);
  const value = Math.round(Number.isFinite(price) ? price : 0);
  if (value < floor) {
    return { ok: false, clamped: floor, capped: false, reason: `Too low - minimum is ${floor}` };
  }
  if (value > ceiling) {
    return { ok: true, clamped: ceiling, capped: true, reason: '' };
  }
  return { ok: true, clamped: value, capped: false, reason: '' };
}
