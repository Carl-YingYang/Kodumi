/**
 * Inkbits economy constants. Every rate, band and price used by the market
 * prototype lives here so the whole economy can be tuned in one place.
 * See economy/README.md for the full spec.
 */
import type { Rarity } from '../mock/companions';

/** Chest prices (Inkbits). */
export const CHEST_PRICES = {
  wooden: 75,
  silver: 300,
  golden: 900,
} as const;

export type ChestId = keyof typeof CHEST_PRICES;

/** Base value of a companion by rarity (Inkbits). */
export const COMPANION_BASE_VALUE: Record<Rarity, number> = {
  common: 40,
  uncommon: 120,
  rare: 350,
  epic: 900,
  legendary: 3000,
};

/** Quick Sell (to the shop): instant, NO tax, % of the base value. */
export const QUICK_SELL_RATE = 0.4;

/** A duplicate companion pulled from a chest refunds this share of its base value. */
export const DUPLICATE_REFUND_RATE = 0.3;

/** Market tax on player-to-player sales: seller receives 90%, tax is destroyed. */
export const MARKET_TAX_RATE = 0.1;

/**
 * Allowed listing price band per rarity (Inkbits). Prevents price exploits;
 * sellers can only list inside the band.
 */
export const PRICE_BANDS: Record<Rarity, { min: number; max: number }> = {
  common: { min: 20, max: 80 },
  uncommon: { min: 60, max: 250 },
  rare: { min: 200, max: 800 },
  epic: { min: 600, max: 2500 },
  legendary: { min: 2000, max: 9000 },
};

// --- Earning rules (NOT wired into lessons yet; see economy/README.md) -----

/** Bonus for a first-try perfect lesson. */
export const LESSON_PERFECT_BONUS = 5;
/** Daily streak bonus per streak day, capped at STREAK_BONUS_CAP. */
export const STREAK_BONUS_PER_DAY = 1;
export const STREAK_BONUS_CAP = 10;
/** One-time bonus when a unit/module is completed (plus a Wooden Chest). */
export const UNIT_COMPLETED_BONUS = 50;
/** One-time bonus when a course is completed (plus a Silver Chest). */
export const COURSE_COMPLETED_BONUS = 200;
/** Base Inkbits for a completed lesson when no XP data is available. */
export const LESSON_BASE_REWARD = 10;
/** Base reward floor ("1 Ink per ~10 XP, min 5"). */
export const LESSON_BASE_MIN = 5;
/** XP -> Inkbits conversion used for the scaled base reward. */
export const XP_PER_INKBIT = 10;

// --- Companion perks -------------------------------------------------------
/** Perk bonus to lesson Inkbits per rarity (percent). */
export const PERK_INKBITS_PERCENT: Record<Rarity, number> = {
  common: 0,
  uncommon: 3,
  rare: 6,
  epic: 10,
  legendary: 15,
};
/** Perk bonus to XP per rarity (percent). */
export const PERK_XP_PERCENT: Record<Rarity, number> = {
  common: 0,
  uncommon: 0,
  rare: 0,
  epic: 5,
  legendary: 10,
};
/** Hard cap for any perk bonus percent (only ONE companion equips; no stacking). */
export const MAX_PERK_BONUS_PERCENT = 15;

// --- Chests ----------------------------------------------------------------

/** A "Rare or better" drop is guaranteed after this many opens without one. */
export const PITY_THRESHOLD = 10;

/** Odds used when the pity guarantee kicks in (always Rare or better). */
export const PITY_RATES: { rarity: Rarity; percent: number }[] = [
  { rarity: 'rare', percent: 60 },
  { rarity: 'epic', percent: 30 },
  { rarity: 'legendary', percent: 10 },
];

/** Starting demo balance so every market feature can be tried immediately. */
export const DEMO_STARTING_BALANCE = 1250;
