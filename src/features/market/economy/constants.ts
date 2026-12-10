/**
 * Inkbits economy constants. Every rate, band and price used by the market
 * prototype lives here so the whole economy can be tuned in one place.
 * Companion power budgets/caps live in features/companions/power.ts.
 * See economy/README.md for the full spec and the break-even math.
 */
import type { Rarity } from '@/features/companions/catalog';

/**
 * Chest prices (Inkbits). Tuned by the tools/check-market-economy.mts
 * simulation (10k players per chest until collection complete):
 * - Legendary 1,100 -> 1,600: farming its 5-companion pool netted 133% of the
 *   price (fresh legendary pulls alone are worth more than the chest).
 * - Wooden 75 -> 95: the pity system injects new Epic pulls into the ~56-open
 *   wooden journey, netting 119% of the old price. 95 puts the journey at
 *   ~94% while the fresh-collection EV stays close to the price.
 */
export const CHEST_PRICES = {
  wooden: 95,
  silver: 300,
  golden: 900,
  legendary: 1600,
} as const;

export type ChestId = keyof typeof CHEST_PRICES;

/**
 * Base value per rarity (Inkbits) - the SINGLE SOURCE for companion value in
 * the economy (duplicate refunds, power budgets). features/companions/
 * catalog.ts re-exports this as COMPANION_BASE_VALUE_BY_RARITY.
 *
 * The Mythic value exists ONLY for duplicate-refund math: the Mythic is
 * account-bound (it can never be sold - the Companion Market itself was
 * removed, and chests never refund it as a duplicate since duplicates are
 * impossible while it is owned).
 */
export const COMPANION_BASE_VALUE: Record<Rarity, number> = {
  common: 40,
  uncommon: 140,
  rare: 450,
  epic: 1500,
  legendary: 5000,
  mythic: 9000,
};

// --- Chest economics ---------------------------------------------------------

/** A duplicate companion pulled from a chest refunds this share of its base value. */
export const DUPLICATE_REFUND_RATE = 0.3;

// --- Earning rules (wired at lesson completion; see economy/README.md) -----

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
export const LESSON_BASE_REWARD = 12;
/** Base reward floor ("1 Ink per ~8 XP, min 6"). */
export const LESSON_BASE_MIN = 6;
/** XP -> Inkbits conversion used for the scaled base reward. */
export const XP_PER_INKBIT = 8;

// --- Chest pity ------------------------------------------------------------

/** A "Rare or better" drop is guaranteed after this many opens without one. */
export const PITY_THRESHOLD = 10;

/**
 * Odds used when the pity guarantee kicks in (always Rare or better).
 * SIMULATION FINDING (tools/check-market-economy.mts): the previous rates
 * (Rare 60 / Epic 30 / Legendary 10) made every cheap chest a slow money
 * printer - a wooden chest (75 Ink) hit pity every ~10 opens and the 10%
 * Legendary branch alone injected ~30 Ink/open of new legendary value.
 * The guarantee only promises "Rare or better", so the Legendary branch was
 * removed and its share merged into Rare (Rare 70 / Epic 30) - the minimal
 * root-cause fix; Legendary/Mythic stay exclusive to the Golden/Legendary
 * chests' own rates.
 */
export const PITY_RATES: { rarity: Rarity; percent: number }[] = [
  { rarity: 'rare', percent: 70 },
  { rarity: 'epic', percent: 30 },
];

// --- Mythic (Legendary Chest only) ------------------------------------------

/** Mythic chance in the Legendary Chest (%). */
export const MYTHIC_DROP_PERCENT = 15;
/** Hard pity: a Mythic is guaranteed after this many Legendary Chest opens without one. */
export const MYTHIC_PITY_OPENS = 8;

/** Starting demo balance so every market feature can be tried immediately. */
export const DEMO_STARTING_BALANCE = 1250;
