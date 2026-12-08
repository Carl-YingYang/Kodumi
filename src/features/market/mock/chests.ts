// PROTOTYPE DATA, replace with backend later.
//
// Chest catalog with transparent drop rates and the mock roll logic (global
// Rare-or-better pity + the Legendary Chest's hard Mythic pity). Prices and
// thresholds come from economy/constants.ts; the companion pool is the shared
// catalog (features/companions/catalog.ts).
import {
  CHEST_PRICES,
  MYTHIC_PITY_OPENS,
  MYTHIC_DROP_PERCENT,
  PITY_RATES,
  PITY_THRESHOLD,
  type ChestId,
} from '../economy/constants';
import {
  RARITY_ORDER,
  companionsOfRarity,
  getCatalogCompanion,
  type CompanionEntry,
  type Rarity,
} from '@/features/companions/catalog';

export interface ChestDef {
  id: ChestId;
  name: string;
  price: number;
  description: string;
  /** Transparent odds (sum to 100). */
  rates: { rarity: Rarity; percent: number }[];
  /** "Rare or better" pity applies (not for the Legendary Chest, which is always Epic+). */
  rarePity: boolean;
  /** The Legendary Chest carries the hard Mythic pity. */
  mythicPity: boolean;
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
    rarePity: true,
    mythicPity: false,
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
    rarePity: true,
    mythicPity: false,
  },
  {
    id: 'golden',
    name: 'Golden Chest',
    price: CHEST_PRICES.golden,
    description: 'Best regular odds for Epic and Legendary.',
    rates: [
      { rarity: 'common', percent: 10 },
      { rarity: 'uncommon', percent: 30 },
      { rarity: 'rare', percent: 35 },
      { rarity: 'epic', percent: 18 },
      { rarity: 'legendary', percent: 7 },
    ],
    rarePity: true,
    mythicPity: false,
  },
  {
    id: 'legendary',
    name: 'Legendary Chest',
    price: CHEST_PRICES.legendary,
    description: 'Guaranteed Epic or better - and the only way to meet a Mythic.',
    rates: [
      { rarity: 'epic', percent: 60 },
      { rarity: 'legendary', percent: 25 },
      { rarity: 'mythic', percent: MYTHIC_DROP_PERCENT },
    ],
    rarePity: false,
    mythicPity: true,
  },
];

export function getChest(id: ChestId): ChestDef | undefined {
  return CHESTS.find((c) => c.id === id);
}

export interface ChestRollResult {
  companion: CompanionEntry;
  /** True when this drop was forced by a pity guarantee. */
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

function pickCompanion(rarity: Rarity): CompanionEntry {
  const pool = companionsOfRarity(rarity);
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Rolls one chest.
 * - `opensSinceRarePlus` drives the global Rare-or-better pity (10 opens).
 * - `opensSinceMythic` drives the Legendary Chest's hard Mythic pity
 *   (MYTHIC_PITY_OPENS).
 * - Once the Mythic is owned it is removed from the pool and its odds are
 *   redistributed proportionally across the remaining rarities.
 */
export function rollChest(
  chest: ChestDef,
  opensSinceRarePlus: number,
  opensSinceMythic: number,
  owned: string[],
): ChestRollResult {
  const mythicOwned = owned.includes('nebulumi');

  // Legendary Chest: Mythic pity first, then the (redistributed) chest rates.
  if (chest.mythicPity) {
    const mythicDue = opensSinceMythic + 1 >= MYTHIC_PITY_OPENS && !mythicOwned;
    if (mythicDue) {
      return { companion: pickCompanion('mythic'), forcedByPity: true };
    }
    const rates = mythicOwned
      ? redistribute(chest.rates, 'mythic')
      : chest.rates;
    return { companion: pickCompanion(weightedRarity(rates) as Rarity), forcedByPity: false };
  }

  const wouldHitPity = chest.rarePity && opensSinceRarePlus + 1 >= PITY_THRESHOLD;
  const rarity = wouldHitPity
    ? weightedRarity(PITY_RATES)
    : weightedRarity(chest.rates);
  return { companion: pickCompanion(rarity), forcedByPity: wouldHitPity };
}

/** Removes `removed` from the rates and redistributes its share proportionally. */
function redistribute(rates: { rarity: Rarity; percent: number }[], removed: Rarity) {
  const rest = rates.filter((r) => r.rarity !== removed);
  const removedShare = rates.find((r) => r.rarity === removed)?.percent ?? 0;
  const restTotal = rest.reduce((sum, r) => sum + r.percent, 0);
  if (restTotal <= 0) return rest;
  return rest.map((r) => ({
    rarity: r.rarity,
    percent: Math.round((r.percent / restTotal) * (restTotal + removedShare)),
  }));
}

/** Human readable pity lines shown in the chest modal. */
export const PITY_HINT = `Rare or better guaranteed within ${PITY_THRESHOLD} opens`;
export const MYTHIC_PITY_HINT = `Mythic guaranteed within ${MYTHIC_PITY_OPENS} Legendary Chest opens`;

/** Rarities that reset/refresh the global pity counter. */
export const PITY_RESET_RARITIES: Rarity[] = RARITY_ORDER.filter(
  (r) => RARITY_ORDER.indexOf(r) >= RARITY_ORDER.indexOf('rare'),
);

/** Validates a chest id against the catalog pool (dev sanity). */
if (__DEV__) {
  for (const chest of CHESTS) {
    const total = chest.rates.reduce((sum, r) => sum + r.percent, 0);
    if (total !== 100) throw new Error(`Chest ${chest.id} rates sum to ${total}`);
    for (const rate of chest.rates) {
      if (companionsOfRarity(rate.rarity).length === 0) {
        throw new Error(`Chest ${chest.id} references empty rarity ${rate.rarity}`);
      }
    }
  }
  if (!getCatalogCompanion('nebulumi')) throw new Error('Mythic missing from catalog');
}
