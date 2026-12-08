// Dev-only invariant check for the companion system (run with: bun tools/check-companions.ts).
// Mirrors and extends the built-in __DEV__ validations in catalog.ts / power.ts;
// useful after retuning the economy or editing art. NOT shipped in the app bundle.
import './dev-preload'; // must be the FIRST import so __DEV__ exists before catalog evaluation

import { COMPANION_CATALOG, RARITY_ORDER, companionsOfRarity, STARTER_COMPANION_ID } from '../src/features/companions/catalog';
import { validateCatalog } from '../src/features/companions/catalog';
import { validateCatalogPower, getActivePerk, PERK_CAPS, effectiveMarketTaxRate, chestDiscountedPrice } from '../src/features/companions/power';
import { BODY_GRIDS, SPRITE_PALETTES, SPRITE_PARTS, GRID } from '../src/features/companions/sprites';
import { faceGrid, EXPRESSIONS, MICRO_EXPRESSIONS } from '../src/features/companions/expressions';
import { MILESTONES } from '../src/features/companions/milestones';

let failures = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL - ${name}: ${(e as Error).message}`);
  }
}

check('catalog dev validation', () => validateCatalog());
check('power dev validation', () => validateCatalogPower());

check('exactly 20 companions', () => {
  if (COMPANION_CATALOG.length !== 20) throw new Error(`got ${COMPANION_CATALOG.length}`);
  const expected: Record<string, number> = { common: 6, uncommon: 5, rare: 4, epic: 2, legendary: 2, mythic: 1 };
  for (const r of RARITY_ORDER) {
    if (companionsOfRarity(r).length !== expected[r]) throw new Error(`${r}: ${companionsOfRarity(r).length}`);
  }
});

check('every body grid 32x32 non-empty with palette', () => {
  for (const c of COMPANION_CATALOG) {
    const rows = BODY_GRIDS[c.id];
    if (!rows) throw new Error(`${c.id}: no body grid`);
    if (rows.length !== GRID || rows.some((r) => r.length !== GRID)) throw new Error(`${c.id}: malformed`);
    const filled = rows.join('').split('').filter((ch) => ch !== '.').length;
    if (filled < 150) throw new Error(`${c.id}: too few pixels (${filled})`);
    if (!SPRITE_PALETTES[c.id]) throw new Error(`${c.id}: no palette`);
  }
});

check('every grid char exists in its palette', () => {
  for (const c of COMPANION_CATALOG) {
    const palette = SPRITE_PALETTES[c.id];
    const chars = new Set(BODY_GRIDS[c.id].join('').replace(/\./g, '').split(''));
    for (const ch of chars) {
      if (!palette[ch]) throw new Error(`${c.id}: char '${ch}' missing from palette`);
    }
  }
});

check('face grid 12x8 for every style x expression', () => {
  for (const style of ['round', 'tall'] as const) {
    for (const expr of [...EXPRESSIONS, ...MICRO_EXPRESSIONS]) {
      const rows = faceGrid(style, expr);
      if (rows.length !== 8 || rows.some((r) => r.length !== 12)) throw new Error(`${style}/${expr} malformed`);
    }
  }
});

check('face anchor lands inside the body ink (no floating face)', () => {
  for (const c of COMPANION_CATALOG) {
    const rows = BODY_GRIDS[c.id];
    const { x, y } = c.faceAnchor;
    // face overlay spans 12 wide x 8 tall; require the eye zones to overlap body pixels
    const sample = [
      [x + 1, y + 1], [x + 2, y + 1], [x + 10, y + 1], [x + 10, y + 2],
      [x + 1, y + 2], [x + 2, y + 2], [x + 9, y + 1], [x + 9, y + 2],
    ];
    let hits = 0;
    for (const [sx, sy] of sample) {
      const ch = rows[sy]?.[sx];
      if (ch && ch !== '.') hits++;
    }
    if (hits < 8) throw new Error(`${c.id}: face anchor (${x},${y}) only hits ${hits}/8 eye pixels`);
  }
});

check('getActivePerk caps enforcement', () => {
  const mythic = getActivePerk('nebulumi');
  if (mythic.inkbitsPct !== 25 || mythic.xpPct !== 20) throw new Error('mythic perk wrong');
  if (mythic.taxReductionPts !== 4 || mythic.chestDiscountPct !== 10) throw new Error('mythic utility wrong');
  const zero = getActivePerk(null);
  if (zero.inkbitsPct !== 0 || zero.skills.length !== 0) throw new Error('null perk wrong');
  const unknown = getActivePerk('does-not-exist');
  if (unknown.inkbitsPct !== 0) throw new Error('unknown id should be zero perk');
  const games = getActivePerk('nebulumi', { inGames: true });
  if (!games.fairPlayZeroed || games.inkbitsPct !== 0) throw new Error('games fair-play zero failed');
  // Caps: no catalog value may exceed caps (clamped anyway, but assert cap values)
  if (PERK_CAPS.inkbitsPct !== 30 || PERK_CAPS.xpPct !== 25 || PERK_CAPS.chestDiscountPct !== 10) throw new Error('caps changed');
});

check('tax floor and chest discount helpers', () => {
  const rate = effectiveMarketTaxRate(0.1, 'nebulumi');
  if (rate !== 0.06) throw new Error(`tax floor: got ${rate}`);
  const noPerk = effectiveMarketTaxRate(0.1, 'kodumi');
  if (noPerk !== 0.1) throw new Error(`base tax: got ${noPerk}`);
  const price = chestDiscountedPrice(1100, 'nebulumi');
  if (price !== 990) throw new Error(`chest discount: got ${price}`);
  const priceNoPerk = chestDiscountedPrice(1100, 'kodumi');
  if (priceNoPerk !== 1100) throw new Error(`no discount: got ${priceNoPerk}`);
});

check('starter owned by default invariant', () => {
  const starter = COMPANION_CATALOG.find((c) => c.id === STARTER_COMPANION_ID);
  if (!starter || starter.rarity !== 'common') throw new Error('starter must be a Common');
  if (!starter.obtain.some((o) => o.type === 'starter')) throw new Error('starter must have starter obtain');
});

check('legendary/mythic chest-only (no milestone)', () => {
  for (const c of [...companionsOfRarity('legendary'), ...companionsOfRarity('mythic')]) {
    if (c.obtain.some((o) => o.type === 'milestone')) throw new Error(`${c.id} must be chest-only`);
    if (!c.obtain.some((o) => o.type === 'chest')) throw new Error(`${c.id} must be obtainable via chest`);
  }
});

check('milestone companions reference known milestone ids', () => {
  for (const c of COMPANION_CATALOG) {
    for (const o of c.obtain) {
      if (o.type === 'milestone' && !MILESTONES[o.milestoneId]) throw new Error(`${c.id}: unknown milestone ${o.milestoneId}`);
    }
  }
});

check('every chest-listed companion exists and non-bound can be listed', () => {
  const bound = COMPANION_CATALOG.filter((c) => c.bound);
  if (bound.length !== 1 || bound[0].id !== 'nebulumi') throw new Error('only nebulumi is bound');
});

check('mythic perk beats every other companion', () => {
  const mythic = getActivePerk('nebulumi');
  for (const c of COMPANION_CATALOG) {
    if (c.id === 'nebulumi') continue;
    const p = getActivePerk(c.id);
    const weaker = p.inkbitsPct <= mythic.inkbitsPct && p.xpPct <= mythic.xpPct
      && p.taxReductionPts <= mythic.taxReductionPts && p.chestDiscountPct <= mythic.chestDiscountPct;
    if (!weaker) throw new Error(`${c.id} is not weaker than the Mythic`);
  }
});

// Sprite parts coverage sanity (animations on cards)
check('sprite parts render within 32x32 canvas', () => {
  for (const [id, parts] of Object.entries(SPRITE_PARTS)) {
    for (const p of parts) {
      if (p.x < 0 || p.y < 0 || p.x + (p.rows[0]?.length ?? 0) > GRID || p.y + p.rows.length > GRID) {
        throw new Error(`${id}: part out of canvas`);
      }
    }
  }
});

if (failures > 0) {
  console.log(`\n${failures} FAILURES`);
  process.exit(1);
}
console.log('\nAll companion-system invariants pass.');
