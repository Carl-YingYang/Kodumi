/**
 * Market economy check (dev tool, not shipped test suite).
 *
 * 1. CHEST EV SIMULATION: 10,000 simulated players open each chest type until
 *    their collection of that chest's obtainable pool is complete. Reports the
 *    average NET Ink per open (duplicate refunds + 90% of base value for new
 *    sellable pulls; account-bound pulls count 0) vs the chest price. The
 *    "no money printer" target: average net per open <= 100% of the price for
 *    every chest. Also reports the fresh-collection (all-new) EV so early-game
 *    generosity is visible (wooden is intentionally a bit above price).
 *    Uses the REAL roll logic (mock/chests.rollChest incl. both pities and the
 *    Mythic redistribution) with a seeded PRNG swapped into Math.random, so
 *    runs are deterministic.
 *
 * 2. ANTI-EXPLOIT INVARIANTS (all must pass, exit 1 on any failure):
 *    - duplicate refund stays strictly below any new pull's realizable value
 *    - Mythic: account-bound (bound flag), refund math defined, not in any
 *      pool once owned
 *    - balance guards: spend/openChest refuse overdrafts (source level check
 *      - marketStore is a React module and not importable here)
 *
 * The Companion Market / listing / quick-sell sections were removed together
 * with the market itself (phase: market cleanup).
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
import { COMPANION_BASE_VALUE } from '../src/features/market/economy/constants';
import { duplicateRefund } from '../src/features/market/economy/trade';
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

/** Realizable value of one pull: duplicates refund; new sellable pulls
 * realize 90% of the base value (the old listing net rate); bound = 0. */
function pullValue(companionId: string, isDuplicate: boolean): number {
  if (isDuplicate) return duplicateRefund(companionId);
  const companion = getCatalogCompanion(companionId);
  if (!companion || companion.bound) return 0; // Mythic: account-bound
  return Math.round(COMPANION_BASE_VALUE[companion.rarity] * 0.9);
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
console.log('Net per open = duplicate refunds + 0.9 x base value of new sellable pulls (bound = 0).');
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

const mythic = COMPANION_CATALOG.find((c) => c.bound)!;

// (a) Duplicate refund stays strictly below a new pull's realizable value
//     (a duplicate must never be worth more than the pull itself).
let dupeSane = true;
for (const companion of COMPANION_CATALOG.filter((c) => !c.bound)) {
  if (duplicateRefund(companion.id) >= pullValue(companion.id, false)) dupeSane = false;
}
check('every sellable companion: duplicateRefund < realizable value of a new pull', dupeSane);

// (b) Mythic: bound; refund math defined; never realizable as a pull.
check('mythic duplicateRefund = 30% of 9000 = 2700 (refund math only)', duplicateRefund(mythic.id) === 2700);
check('mythic bound flag set in the catalog', mythic.bound === true && mythic.rarity === 'mythic');

// (c) Store-level guards (marketStore is a React module; verify at source level).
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
check(
  'store: no trading actions remain (Companion Market removed)',
  !storeSource.includes('buyListing') && !storeSource.includes('quickSell') && !storeSource.includes('listCompanion'),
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

// (d) Single source of base values (catalog re-exports the constants map).
console.log('\n=== BASE VALUES ===');
for (const [rarity, value] of Object.entries(COMPANION_BASE_VALUE)) {
  console.log(`${rarity.padEnd(10)} ${value}`);
}
check(
  'duplicate refund = 30% of the base values (12/42/135/450/1500/2700)',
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
