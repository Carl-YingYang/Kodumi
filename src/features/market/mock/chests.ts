// PROTOTYPE DATA, replace with backend later.
//
// Chest catalog with transparent drop rates and the mock roll logic (including
// the pity guarantee). Prices and thresholds come from economy/constants.ts.
import {
  CHEST_PRICES,
  PITY_RATES,
  PITY_THRESHOLD,
  type ChestId,
} from '../economy/constants';
import {
  RARITY_ORDER,
  companionsOfRarity,
  type MarketCompanion,
  type Rarity,
} from './companions';

export interface ChestDef {
  id: ChestId;
  name: string;
  price: number;
  description: string;
  /** Transparent odds (sum to 100). */
  rates: { rarity: Rarity; percent: number }[];
}

export const CHESTS: ChestDef[] = [
  {
    id: 'wooden',
    name: 'Wooden Chest',
    price: CHEST_PRICES.wooden,
    description: 'Mostly Common and Uncommon friends.',
    rates: [
      { rarity: 'common', percent: 70 },
      { rarity: 'uncommon', percent: 25 },
      { rarity: 'rare', percent: 5 },
    ],
  },
  {
    id: 'silver',
    name: 'Silver Chest',
    price: CHEST_PRICES.silver,
    description: 'A solid chance of Rare friends.',
    rates: [
      { rarity: 'common', percent: 35 },
      { rarity: 'uncommon', percent: 40 },
      { rarity: 'rare', percent: 20 },
      { rarity: 'epic', percent: 5 },
    ],
  },
  {
    id: 'golden',
    name: 'Golden Chest',
    price: CHEST_PRICES.golden,
    description: 'Best odds for Epic and Legendary.',
    rates: [
      { rarity: 'common', percent: 10 },
      { rarity: 'uncommon', percent: 30 },
      { rarity: 'rare', percent: 35 },
      { rarity: 'epic', percent: 18 },
      { rarity: 'legendary', percent: 7 },
    ],
  },
];

export function getChest(id: ChestId): ChestDef | undefined {
  return CHESTS.find((c) => c.id === id);
}

export interface ChestRollResult {
  companion: MarketCompanion;
  /** True when this drop was forced by the pity guarantee. */
  forcedByPity: boolean;
}

function weightedRarity(rates: { rarity: Rarity; percent: number }[]): Rarity {
  const total = rates.reduce((sum, r) => sum + r.percent, 0);
  let roll = Math.random() * total;
  for (const rate of rates) {
    roll -= rate.percent;
    if (roll < 0) return rate.rarity;
  }
  return rates[rates.length - 1].rarity;
}

function pickCompanion(rarity: Rarity): MarketCompanion {
  const pool = companionsOfRarity(rarity);
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Rolls one chest. `opensSinceRarePlus` is the current pity counter; when the
 * next open would hit the pity threshold, a Rare-or-better drop is guaranteed
 * using PITY_RATES.
 */
export function rollChest(chest: ChestDef, opensSinceRarePlus: number): ChestRollResult {
  const wouldHitPity = opensSinceRarePlus + 1 >= PITY_THRESHOLD;
  const rarity = wouldHitPity
    ? weightedRarity(PITY_RATES)
    : weightedRarity(chest.rates);
  return { companion: pickCompanion(rarity), forcedByPity: wouldHitPity };
}

/** Human readable pity line shown in the chest modal. */
export const PITY_HINT = `Rare or better guaranteed within ${PITY_THRESHOLD} opens`;

/** Rarities that reset/refresh the pity counter. */
export const PITY_RESET_RARITIES: Rarity[] = RARITY_ORDER.filter(
  (r) => RARITY_ORDER.indexOf(r) >= RARITY_ORDER.indexOf('rare'),
);
