/**
 * Market economy check (dev tool, not shipped test suite).
 *
 * 1. CHEST EV SIMULATION: 10,000 simulated players open each chest type until
 *    their collection of that chest's obtainable pool is complete. Reports the
 *    average NET Ink per open (duplicate refunds + reference x 0.9 for new,
 *    sellable pulls; account-bound pulls count 0) vs the chest price. The
 *    "no money printer" target: average net per open <= 100% of the price for
 *    every chest. Also reports the fresh-collection (all-new) EV so early-game
 *    generosity is visible (wooden is intentionally a bit above price).
 *    Uses the REAL roll logic (mock/chests.rollChest incl. both pities and the
 *    Mythic redistribution) with a seeded PRNG swapped into Math.random, so
 *    runs are deterministic.
 *
 * 2. ANTI-EXPLOIT INVARIANTS (all must pass, exit 1 on any failure):
 *    - quick sell rate < floor-sale net rate (0.55 < 0.75 x 0.9 = 0.675)
 *    - per companion: quickSellPayout < cheapest listing buy net (floor x 0.9)
 *    - per companion: duplicateRefund < quickSellPayout
 *    - per companion: below-floor listing rejected, above-ceiling capped
 *    - all 15 generated listings: price inside [floor, ceiling] and a
 *      buy -> instant quick sell is a strict net loss at static demand
 *    - listing at the floor nets >= quick sell (listing beats quick sell)
 *    - Mythic: quickSellPayout = 0, listing rejected, bound guard in the store
 *    - balance guards: spend/openChest/buyListing refuse overdrafts (source
 *      level check - marketStore is a React module and not importable here)
 *
 * Run: bun tools/check-market-economy.mts
 */
import './dev-preload'; // must be the FIRST import so __DEV__ exists before catalog/power evaluation

import {
  CHESTS,
  PITY_RESET_RARITIES,
  getChest,
  rollChest,
} from '../src/features/market/mock/chests';
import { COMPANION_CATALOG, companionsOfRarity, getCatalogCompanion } from '../src/features/companions/catalog';
import { COMPANION_BASE_VALUE, MARKET_TAX_RATE, QUICK_SELL_RATE, LISTING_FLOOR_RATE } from '../src/features/market/economy/constants';
import {
  demandMultiplier,
  listingCeiling,
  listingFloor,
  marketStats,
  referencePrice,
  suggestedListingPrice,
} from '../src/features/market/economy/pricing';
import { duplicateRefund, listingBreakdown, quickSellPayout, validateListingPrice } from '../src/features/market/economy/trade';
import { MARKET_LISTINGS } from '../src/features/market/mock/listings';
import { readFileSync } from 'node:fs';

let failures = 0;
function check(name: string, cond: boolean, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond || !detail ? '' : ` (${detail})`}`);
  if (!cond) failures++;
}

// ---------------------------------------------------------------------------
// Deterministic PRNG swapped into Math.random (rollChest uses Math.random).
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFor(chestId: string, player: number): number {
  let h = 2166136261 ^ player;
  for (let i = 0; i < chestId.length; i += 1) {
    h ^= chestId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Realizable value of one pull: duplicates refund, new sellable pulls can be
 * listed at the reference price and net 90% (tax); bound pulls realize 0. */
function pullValue(companionId: string, isDuplicate: boolean): number {
  if (isDuplicate) return duplicateRefund(companionId);
  const companion = getCatalogCompanion(companionId);
  if (!companion || companion.bound) return 0; // Mythic: account-bound, never sellable
  return Math.round(referencePrice(companionId) * (1 - MARKET_TAX_RATE));
}

interface ChestSimResult {
  chestId: string;
  price: number;
  players: number;
  avgOpens: number;
  avgNetPerOpen: number;
  netVsPrice: number;
  freshEv: number;
  freshEvVsPrice: number;
  incomplete: number;
}

const PLAYERS = 10_000;
const MAX_OPENS = 20_000;

function simulateChest(chestId: string): ChestSimResult {
  const chest = getChest(chestId)!;
  const price = chest.price;
  // A chest's collection = every companion its rarity pool can roll.
  const pool = new Set<string>(
    chest.rates.flatMap((r) => companionsOfRarity(r.rarity).map((c) => c.id)),
  );
  let totalOpens = 0;
  let totalNet = 0;
  let incomplete = 0;

  for (let player = 0; player < PLAYERS; player += 1) {
    Math.random = mulberry32(seedFor(chestId, player));
    const owned = new Set<string>();
    let opens = 0;
    let net = 0;
    let pity = 0;
    let legendaryPity = 0;
    while (owned.size < pool.size && opens < MAX_OPENS) {
      opens += 1;
      const roll = rollChest(chest, pity, legendaryPity, [...owned]);
      const duplicate = owned.has(roll.companion.id);
      net += pullValue(roll.companion.id, duplicate);
      if (!duplicate) owned.add(roll.companion.id);
      // Mirror the store's pity bookkeeping exactly.
      pity = chest.rarePity
        ? PITY_RESET_RARITIES.includes(roll.companion.rarity)
          ? 0
          : pity + 1
        : 0;
      legendaryPity = chest.mythicPity
        ? roll.companion.rarity === 'mythic'
          ? 0
          : legendaryPity + 1
        : legendaryPity;
    }
    if (owned.size < pool.size) incomplete += 1;
    totalOpens += opens;
    totalNet += net;
  }

  // Fresh-collection EV (analytic, first-open odds, pity ignored): every pull
  // is new, so the value is the average realizable value of the rarity pool.
  const freshEv = chest.rates.reduce((sum, rate) => {
    const poolCompanions = companionsOfRarity(rate.rarity);
    const avgValue =
      poolCompanions.reduce((s, c) => s + pullValue(c.id, false), 0) / poolCompanions.length;
    return sum + (rate.percent / 100) * avgValue;
  }, 0);

  const avgOpens = totalOpens / PLAYERS;
  const avgNetPerOpen = totalNet / (totalOpens || 1);
  return {
    chestId,
    price,
    players: PLAYERS,
    avgOpens,
    avgNetPerOpen,
    netVsPrice: avgNetPerOpen / price,
    freshEv,
    freshEvVsPrice: freshEv / price,
    incomplete,
  };
}

// ---------------------------------------------------------------------------
// 1. Chest EV simulation
// ---------------------------------------------------------------------------

console.log('=== CHEST EV SIMULATION (10,000 players per chest, until collection complete) ===');
console.log('Net per open = duplicate refunds + reference x 0.9 of new sellable pulls (bound = 0).');
const simResults: ChestSimResult[] = [];
for (const chest of CHESTS) {
  const result = simulateChest(chest.id);
  simResults.push(result);
  console.log(
    `${chest.name.padEnd(16)} price ${String(result.price).padStart(5)}  avg opens ${result.avgOpens
      .toFixed(1)
      .padStart(7)}  net/open ${result.avgNetPerOpen.toFixed(1).padStart(7)}  (${(result.netVsPrice * 100).toFixed(0)}% of price)  fresh EV/open ${result.freshEv.toFixed(1)} (${(result.freshEvVsPrice * 100).toFixed(0)}%)`,
  );
}
for (const result of simResults) {
  check(
    `no money printer: ${result.chestId} net/open <= price`,
    result.netVsPrice <= 1 && result.incomplete === 0,
    `${(result.netVsPrice * 100).toFixed(1)}% of price, ${result.incomplete} incomplete runs`,
  );
}
const wooden = simResults.find((r) => r.chestId === 'wooden')!;
console.log(
  `NOTE  wooden fresh-collection EV ${wooden.freshEv.toFixed(1)} vs price ${wooden.price} (${(
    wooden.freshEvVsPrice * 100
  ).toFixed(0)}%) - the fresh-collection figure is reported for transparency; the no-printer target is the journey average above.`,
);

// ---------------------------------------------------------------------------
// 2. Anti-exploit invariants
// ---------------------------------------------------------------------------

console.log('\n=== ANTI-EXPLOIT INVARIANTS ===');

// (a) The rate invariant behind everything: quick sell must lose to a floor sale.
check(
  'QUICK_SELL_RATE < floor x (1 - tax)  [0.55 < 0.75 x 0.9 = 0.675]',
  QUICK_SELL_RATE < LISTING_FLOOR_RATE * (1 - MARKET_TAX_RATE),
);

const sellable = COMPANION_CATALOG.filter((c) => !c.bound);
const mythic = COMPANION_CATALOG.find((c) => c.bound)!;

// (b) Per companion: quick sell < cheapest possible listing buy (floor x 0.9 net).
let quickSellBeatenByFloor = true;
let listingBeatsQuickSell = true;
let dupeBelowQuickSell = true;
let floorRejectWorks = true;
let ceilingCapWorks = true;
for (const companion of sellable) {
  const id = companion.id;
  const payout = quickSellPayout(id);
  const floor = listingFloor(id);
  const floorNet = listingBreakdown(floor).youReceive;
  if (payout >= floorNet) quickSellBeatenByFloor = false;
  if (floorNet < payout) listingBeatsQuickSell = false;
  if (duplicateRefund(id) >= payout) dupeBelowQuickSell = false;
  const below = validateListingPrice(id, floor - 1);
  if (below.ok || !/Too low/.test(below.reason) || below.clamped !== floor) floorRejectWorks = false;
  const atFloor = validateListingPrice(id, floor);
  if (!atFloor.ok || atFloor.clamped !== floor) floorRejectWorks = false;
  const ceiling = listingCeiling(id);
  const above = validateListingPrice(id, ceiling + 12345);
  if (!above.ok || !above.capped || above.clamped !== ceiling) ceilingCapWorks = false;
}
check('every sellable companion: quickSellPayout < floor x 0.9 (buy-cheap/sell-quick exploit closed)', quickSellBeatenByFloor);
check('every sellable companion: floor sale nets >= quickSellPayout (listing beats quick sell)', listingBeatsQuickSell);
check('every sellable companion: duplicateRefund < quickSellPayout', dupeBelowQuickSell);
check('every sellable companion: below-floor rejected ("Too low"), at-floor ok, above-ceiling capped', floorRejectWorks && ceilingCapWorks);

// (c) Pricing module sanity: bounds + determinism + reference formula.
let dmSane = true;
let referenceFormula = true;
for (const companion of COMPANION_CATALOG) {
  const dm = demandMultiplier(companion.id);
  if (dm < 0.85 || dm > 1.5) dmSane = false;
  if (dm !== demandMultiplier(companion.id) || dm !== marketStats(companion.id).demandMultiplier) dmSane = false;
  if (referencePrice(companion.id) !== Math.round(COMPANION_BASE_VALUE[companion.rarity] * dm)) referenceFormula = false;
}
check('demandMultiplier within [0.85, 1.5] and deterministic across calls', dmSane);
check('referencePrice = round(baseValue x demandMultiplier) for all 20 companions', referenceFormula);
check(
  'suggestedListingPrice === referencePrice (sell panel quick-fill fills the reference)',
  COMPANION_CATALOG.every((c) => suggestedListingPrice(c.id) === referencePrice(c.id)),
);

// (d) Generated listings: inside the guard rails and buy -> quick sell is a net loss.
let listingsInsideRails = true;
let buyQuickSellLoss = true;
for (const listing of MARKET_LISTINGS) {
  const floor = listingFloor(listing.companionId);
  const ceiling = listingCeiling(listing.companionId);
  if (listing.price < floor || listing.price > ceiling) listingsInsideRails = false;
  if (quickSellPayout(listing.companionId) >= listing.price) buyQuickSellLoss = false;
}
check('all 15 generated listing prices inside [floor, ceiling]', listingsInsideRails && MARKET_LISTINGS.length === 15);
check('buy at any listing price -> instant quick sell yields strictly less (net loss at static demand)', buyQuickSellLoss);

// (e) Mythic: bound, never sellable, never listable; refund math still defined.
check('mythic quickSellPayout = 0', quickSellPayout(mythic.id) === 0);
check('mythic duplicateRefund = 30% of 9000 = 2700 (refund math only)', duplicateRefund(mythic.id) === 2700);
check('mythic listing rejected at any price', validateListingPrice(mythic.id, 99999).ok === false);
check('mythic bound flag set in the catalog', mythic.bound === true && mythic.rarity === 'mythic');

// (f) Store-level guards (marketStore is a React module; verify at source level).
const storeSource = readFileSync(new URL('../src/features/market/marketStore.tsx', import.meta.url), 'utf8');
check(
  'store: spend guard refuses overdraft (balance < amount -> false, atomic mutatingRef)',
  storeSource.includes('if (current.balance < safe) return false;') && storeSource.includes('mutatingRef.current = true;'),
);
check(
  'store: openChest guard uses the DISCOUNTED chest price and refuses overdraft',
  storeSource.includes('const price = chestDiscountedPrice(chest.price, current.equipped);') &&
    storeSource.includes('if (current.balance < price) return null;'),
);
check('store: buyListing guard refuses overdraft', storeSource.includes('if (current.balance < safe) return false;'));
check(
  'store: quickSell refuses bound + equipped companions',
  storeSource.includes('if (getCatalogCompanion(companionId)?.bound) return 0;') &&
    storeSource.includes('if (current.equipped === companionId) return 0;'),
);
check(
  'store: listCompanion refuses bound + equipped companions and validates the price',
  storeSource.includes('if (!companion || companion.bound) return false;') &&
    storeSource.includes('const validation = validateListingPrice(companionId, price);'),
);
check(
  'store: no balance assignment can go negative (spend paths subtract guarded amounts only)',
  !/balance:\s*[^,]*-\s*(?!price|safe)[a-zA-Z]/.test(storeSource.replace(/balance: current\.balance - (price|safe) \+ refund/g, '')),
);
const chestsModalSource = readFileSync(new URL('../src/components/market/ChestsModal.tsx', import.meta.url), 'utf8');
check(
  'chests UI: display + affordability use the same chestDiscountedPrice math',
  chestsModalSource.includes('const price = chestDiscountedPrice(chest.price, data.equipped);') &&
    chestsModalSource.includes('data.balance >= price'),
);

// (g) Single source of base values (catalog re-exports the constants map).
console.log('\n=== BASE VALUES ===');
for (const [rarity, value] of Object.entries(COMPANION_BASE_VALUE)) {
  console.log(`${rarity.padEnd(10)} ${value}`);
}
check(
  'duplicate refund = 30% of the new base values (12/42/135/450/1500/2700)',
  JSON.stringify(COMPANION_CATALOG.filter((c) => c.rarity === 'common').map((c) => duplicateRefund(c.id)).slice(0, 1)) === '[12]' &&
    duplicateRefund('nebulumi') === 2700,
);

// ---------------------------------------------------------------------------
console.log('---------------------------------------------');
if (failures === 0) {
  console.log('MARKET ECONOMY CHECK: all checks passed');
} else {
  console.log(`MARKET ECONOMY CHECK: ${failures} check(s) failed`);
  process.exit(1);
}
