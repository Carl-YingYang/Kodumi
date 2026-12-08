/**
 * Trading helpers for the Inkbits economy: quick sell, market listings with
 * the 10% tax, price band validation and duplicate-chest refunds. All pure
 * functions over economy/constants.ts.
 */
import {
  COMPANION_BASE_VALUE,
  DUPLICATE_REFUND_RATE,
  MARKET_TAX_RATE,
  PRICE_BANDS,
  QUICK_SELL_RATE,
} from './constants';
import { getMarketCompanion } from '../mock/companions';
import type { Rarity } from '../mock/companions';

/** Instant, no-tax payout for selling a companion to the shop (40% of base). */
export function quickSellPayout(companionId: string): number {
  const companion = getMarketCompanion(companionId);
  if (!companion) return 0;
  return Math.round(COMPANION_BASE_VALUE[companion.rarity] * QUICK_SELL_RATE);
}

/** Inkbits refunded when a chest rolls a companion that is already owned. */
export function duplicateRefund(companionId: string): number {
  const companion = getMarketCompanion(companionId);
  if (!companion) return 0;
  return Math.round(COMPANION_BASE_VALUE[companion.rarity] * DUPLICATE_REFUND_RATE);
}

export interface ListingBreakdown {
  price: number;
  /** 10% market tax (destroyed, a sink). */
  tax: number;
  /** What the seller actually receives (90%). */
  youReceive: number;
}

/**
 * Buyer pays the listed price; the 10% tax is deducted from the sale and
 * destroyed. Show this breakdown before confirming a listing.
 */
export function listingBreakdown(price: number): ListingBreakdown {
  const safePrice = Math.max(0, Math.round(price));
  const tax = Math.round(safePrice * MARKET_TAX_RATE);
  return { price: safePrice, tax, youReceive: safePrice - tax };
}

export interface PriceValidation {
  ok: boolean;
  /** Price clamped into the rarity's band (use for steppers). */
  clamped: number;
  /** Human-readable reason when invalid (empty when ok). */
  reason: string;
}

/** Validates a listing price against the rarity's allowed band. */
export function validateListingPrice(rarity: Rarity, price: number): PriceValidation {
  const band = PRICE_BANDS[rarity];
  const value = Math.round(Number.isFinite(price) ? price : 0);
  const clamped = Math.min(band.max, Math.max(band.min, value));
  if (value < band.min) {
    return { ok: false, clamped, reason: `Minimum price for ${rarityLabel(rarity)} is ${band.min}` };
  }
  if (value > band.max) {
    return { ok: false, clamped, reason: `Maximum price for ${rarityLabel(rarity)} is ${band.max}` };
  }
  return { ok: true, clamped, reason: '' };
}

function rarityLabel(rarity: Rarity): string {
  return rarity.charAt(0).toUpperCase() + rarity.slice(1);
}
