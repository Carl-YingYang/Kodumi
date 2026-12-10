/**
 * MarketData migration test suite — PURE assertions, no framework, no app or
 * native imports (the sanitize logic lives in the pure marketData.ts module
 * precisely so this file runs standalone):
 *   `bun run src/features/market/marketData.test.ts`
 * Covers the Companion Market removal migration: stored listings return to
 * owned, listing data is ignored, nothing is lost, nothing crashes.
 * Exits non-zero on any failure.
 */
import './__devShim';
import { STARTER_COMPANION_ID } from '@/features/companions/catalog';
import { defaultMarketData, sanitizeMarketData } from './marketData';
import type { MarketData } from './types';

let passed = 0;
let failed = 0;

function ok(condition: boolean, label: string): void {
  if (condition) {
    passed += 1;
  } else {
    failed += 1;
    console.error(`  FAIL: ${label}`);
  }
}

function eq(actual: unknown, expected: unknown, label: string): void {
  if (actual === expected) {
    passed += 1;
  } else {
    failed += 1;
    console.error(`  FAIL: ${label} — expected ${String(expected)}, got ${String(actual)}`);
  }
}

// ---------------------------------------------------------------------------
// 1. A stored payload WITH active listings: every listed companion comes home.
// ---------------------------------------------------------------------------
{
  const label = 'listing migration';
  const old = {
    v: 2,
    balance: 500,
    owned: ['kodumi', 'bytecat'],
    equipped: 'bytecat',
    // The old format: a listed companion is NOT in owned (it was removed
    // from the inventory when listed).
    listings: [
      { id: 'own-loopy-1700000000000', companionId: 'loopy', price: 150, status: 'active', listedAt: '2023-11-14T00:00:00.000Z' },
      { id: 'own-nibble-1700000001000', companionId: 'nibble', price: 40, status: 'active', listedAt: '2023-11-14T00:01:00.000Z' },
    ],
    purchasedListingIds: ['seed-pip-1', 'seed-pip-2'],
    unlockedCourses: ['python-foundations'],
    pity: 3,
    legendaryPity: 1,
    claimed: [],
    collectedAt: { kodumi: '2023-01-01T00:00:00.000Z', bytecat: '2023-02-01T00:00:00.000Z' },
    companionSort: 'name',
    companionFilter: 'all',
  } as unknown as Partial<MarketData>;

  const data = sanitizeMarketData(old);
  ok(data.owned.includes('loopy'), `${label}: listed loopy returned to owned`);
  ok(data.owned.includes('nibble'), `${label}: listed nibble returned to owned`);
  ok(data.owned.includes('bytecat'), `${label}: pre-existing owned kept`);
  eq(data.owned.length, 4, `${label}: no duplicates, exact roster size`);
  eq(data.listings, undefined, `${label}: listing data dropped`);
  eq(data.purchasedListingIds, undefined, `${label}: purchased listing ids dropped`);
  eq(data.balance, 500, `${label}: balance untouched`);
  eq(data.equipped, 'bytecat', `${label}: equipped preserved`);
  eq(data.pity, 3, `${label}: pity preserved`);
  eq(data.legendaryPity, 1, `${label}: legendary pity preserved`);
  ok(data.unlockedCourses.includes('python-foundations'), `${label}: unlocks preserved`);
  eq(data.companionSort, 'name', `${label}: sort pref preserved`);
  // collectedAt gains an entry for returning companions (they are owned again).
  ok(Boolean(data.collectedAt.loopy), `${label}: returning companion has a collectedAt entry`);
}

// ---------------------------------------------------------------------------
// 2. Equipped companion was listed before the update -> it comes home AND
//    stays equipped (it is owned again after the migration).
// ---------------------------------------------------------------------------
{
  const label = 'equipped-was-listed';
  const old = {
    v: 2,
    balance: 100,
    owned: ['kodumi'],
    equipped: 'loopy', // stored equipped, but loopy was actually listed
    listings: [{ id: 'own-loopy-1', companionId: 'loopy', price: 150, status: 'active', listedAt: '2023-11-14T00:00:00.000Z' }],
  } as unknown as Partial<MarketData>;
  const data = sanitizeMarketData(old);
  ok(data.owned.includes('loopy'), `${label}: listed equipped companion returned`);
  eq(data.equipped, 'loopy', `${label}: equip restored (owned again)`);
}

// ---------------------------------------------------------------------------
// 3. Garbage listing entries never crash and never leak unknown companions.
// ---------------------------------------------------------------------------
{
  const label = 'garbage listings';
  const old = {
    v: 2,
    listings: [
      null,
      undefined,
      { companionId: 'not-a-real-companion', price: 10, status: 'active' },
      { companionId: 42 },
      'a string',
      { companionId: 'pip', price: Number.NaN, status: 'suspicious' },
    ],
  } as unknown as Partial<MarketData>;
  const data = sanitizeMarketData(old);
  ok(data.owned.includes('pip'), `${label}: known companion from a malformed listing still returns`);
  eq(data.owned.includes('not-a-real-companion'), false, `${label}: unknown ids never join owned`);
  eq(data.listings, undefined, `${label}: malformed listing data dropped`);
}

// ---------------------------------------------------------------------------
// 4. Fresh/legacy payload WITHOUT listings: unchanged behavior.
// ---------------------------------------------------------------------------
{
  const label = 'no listings';
  const data = sanitizeMarketData({ v: 2, balance: 42, owned: ['kodumi'] });
  eq(data.balance, 42, `${label}: balance kept`);
  eq(data.listings, undefined, `${label}: no phantom listings field`);
  ok(data.owned.includes(STARTER_COMPANION_ID), `${label}: starter always owned`);
}

// ---------------------------------------------------------------------------
// 5. Defaults: no listings field anywhere in the new shape.
// ---------------------------------------------------------------------------
{
  const label = 'defaults';
  const data = defaultMarketData();
  eq(data.listings, undefined, `${label}: defaults carry no listings`);
  eq(data.purchasedListingIds, undefined, `${label}: defaults carry no purchased ids`);
  ok('listings' in data === false, `${label}: listings key absent from the written shape`);
}

// ---------------------------------------------------------------------------
console.log(`marketData migration tests: ${passed} assertions passed, ${failed} failed`);
if (failed > 0) process.exit(1);
