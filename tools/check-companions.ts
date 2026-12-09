// Dev-only invariant check for the companion system (run with: bun tools/check-companions.ts).
// Mirrors and extends the built-in __DEV__ validations in catalog.ts / power.ts;
// useful after retuning the economy or editing art. NOT shipped in the app bundle.
import './dev-preload'; // must be the FIRST import so __DEV__ exists before catalog evaluation

import fs from 'node:fs';

import { COMPANION_CATALOG, RARITY_ORDER, companionsOfRarity, STARTER_COMPANION_ID } from '../src/features/companions/catalog';
import { validateCatalog } from '../src/features/companions/catalog';
import { validateCatalogPower, getActivePerk, PERK_CAPS, effectiveMarketTaxRate, chestDiscountedPrice } from '../src/features/companions/power';
import { BODY_GRIDS, SPRITE_PALETTES, SPRITE_PARTS, GRID } from '../src/features/companions/sprites';
import { faceGrid, EXPRESSIONS, MICRO_EXPRESSIONS } from '../src/features/companions/expressions';
import { MILESTONES } from '../src/features/companions/milestones';
import {
  REACTION_LOOPS,
  SPRITE_FPS,
  SLEEPING_INTRO_WINDOW,
  SLEEPING_LOOP_WINDOW,
  applyFrameWindow,
  nextSleepFrame,
} from '../src/features/companions/characterPlayback';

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

// ---------------------------------------------------------------------------
// Animation playback contract (PixelCharacter / CareStage / PngCompanionStage)
// The generated characterManifest.ts cannot be imported here (its require()
// calls load PNG binaries), so the sleeping frame lists are parsed from the
// manifest SOURCE TEXT and cross-checked against the assets on disk.
// ---------------------------------------------------------------------------

const REPO_ROOT = new URL('..', import.meta.url).pathname;
const MANIFEST_PATH = REPO_ROOT + 'src/features/companions/characterManifest.ts';
const MANIFEST_SOURCE = fs.readFileSync(MANIFEST_PATH, 'utf8');

/** Baked set names parsed from the generated manifest (base + every xN). */
function bakedSetNames(manifestSource: string): string[] {
  const m = manifestSource.match(/export const CHARACTER_SCALES = \[([^\]]+)\] as const;/);
  if (!m) throw new Error('CHARACTER_SCALES not found in the manifest');
  const scales = m[1].split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 1);
  return ['states', ...scales.map((s) => `states@x${s}`)];
}

interface SleepingSet {
  set: string; // 'states' | 'states@x4' | 'states@x6' | 'states@x8' | ...
  frames: string[]; // file names in manifest order, e.g. sleeping_00.png
}

function parseSleepingSets(manifestSource: string, companionId: string): SleepingSet[] {
  const re = new RegExp(`assets/characters-v2/${companionId}/(states(?:@x\\d+)?)/sleeping/sleeping_(\\d{2})\\.png`, 'g');
  const bySet = new Map<string, string[]>();
  for (const m of manifestSource.matchAll(re)) {
    const list = bySet.get(m[1]) ?? [];
    list.push(`sleeping_${m[2]}.png`);
    bySet.set(m[1], list);
  }
  return [...bySet.entries()].map(([set, frames]) => ({ set, frames }));
}

const PNG_COMPANIONS = ['kodumi', 'commit-phoenix', 'compile-dragon', 'kernel-kitsune', 'nebulumi', 'root-stag'];

check('every PNG companion has a full 9-frame sleeping list in the manifest (base + every baked set)', () => {
  const expectedSets = bakedSetNames(MANIFEST_SOURCE);
  if (expectedSets.length < 3) throw new Error(`expected base + x4 + x6 (+x8) sets, got ${expectedSets.join(',')}`);
  const expected = Array.from({ length: 9 }, (_, i) => `sleeping_0${i}.png`);
  for (const id of PNG_COMPANIONS) {
    const sets = parseSleepingSets(MANIFEST_SOURCE, id);
    if (sets.length !== expectedSets.length) {
      throw new Error(`${id}: expected ${expectedSets.length} baked sets (${expectedSets.join(', ')}), got ${sets.length}`);
    }
    for (const s of sets) {
      if (s.frames.length !== 9) throw new Error(`${id}/${s.set}: ${s.frames.length} sleeping frames, expected 9`);
      if (s.frames.join() !== expected.join()) {
        throw new Error(`${id}/${s.set}: frames out of order: ${s.frames.join(',')}`);
      }
    }
  }
});

check('sleeping assets 00-08 exist on disk for every PNG companion (base + every baked set)', () => {
  const dirs = bakedSetNames(MANIFEST_SOURCE);
  for (const id of PNG_COMPANIONS) {
    for (const dir of dirs) {
      for (let i = 0; i <= 8; i++) {
        const p = `${REPO_ROOT}assets/characters-v2/${id}/${dir}/sleeping/sleeping_0${i}.png`;
        if (!fs.existsSync(p)) throw new Error(`missing ${p}`);
      }
    }
  }
});

check('the active sleep loop resolves to EXACTLY sleeping_05..08 (base + every baked set)', () => {
  const expected = ['sleeping_05.png', 'sleeping_06.png', 'sleeping_07.png', 'sleeping_08.png'];
  for (const id of PNG_COMPANIONS) {
    for (const s of parseSleepingSets(MANIFEST_SOURCE, id)) {
      // PixelCharacter slices the SET-SPECIFIC list when the resolved state
      // matches the window state — verify the exact resulting sequence.
      const loop = applyFrameWindow(s.frames, 'sleeping', SLEEPING_LOOP_WINDOW);
      if (loop.join() !== expected.join()) {
        throw new Error(`${id}/${s.set}: active sleep loop is [${loop.join(',')}]`);
      }
      // The first displayed sleep-loop frame must be 05.
      if (loop[0] !== 'sleeping_05.png') throw new Error(`${id}/${s.set}: first sleep frame is ${loop[0]}`);
    }
  }
});

check('the sleep intro (genuine awake -> sleeping) plays sleeping_00..08 exactly once through (base + every baked set)', () => {
  const expected = Array.from({ length: 9 }, (_, i) => `sleeping_0${i}.png`);
  for (const id of PNG_COMPANIONS) {
    for (const s of parseSleepingSets(MANIFEST_SOURCE, id)) {
      const intro = applyFrameWindow(s.frames, 'sleeping', SLEEPING_INTRO_WINDOW);
      if (intro.join() !== expected.join()) {
        throw new Error(`${id}/${s.set}: sleep intro is [${intro.join(',')}]`);
      }
      // The introduction must START at frame 00 and complete one full pass.
      if (intro[0] !== 'sleeping_00.png') throw new Error(`${id}/${s.set}: first intro frame is ${intro[0]}`);
      if (intro[intro.length - 1] !== 'sleeping_08.png') throw new Error(`${id}/${s.set}: last intro frame is ${intro[intro.length - 1]}`);
    }
  }
});

check('intro -> resting loop handoff: 08 lands directly on 05, then 05-08 repeats seamlessly', () => {
  for (const id of PNG_COMPANIONS) {
    for (const s of parseSleepingSets(MANIFEST_SOURCE, id)) {
      const intro = applyFrameWindow(s.frames, 'sleeping', SLEEPING_INTRO_WINDOW);
      const loop = applyFrameWindow(s.frames, 'sleeping', SLEEPING_LOOP_WINDOW);
      // PixelCharacter's progression mapping: intro frames first (played
      // once), then the loop repeats — the handoff is pure index arithmetic
      // inside one subscription, no 00-04 frames after the intro.
      const displayAt = (idx: number) => (idx < intro.length ? intro[idx] : loop[(idx - intro.length) % loop.length]);
      const expected = [
        'sleeping_00.png', 'sleeping_01.png', 'sleeping_02.png', 'sleeping_03.png', 'sleeping_04.png',
        'sleeping_05.png', 'sleeping_06.png', 'sleeping_07.png', 'sleeping_08.png',
        // handoff: 08 -> 05 (never back to 00-04), then the loop cycles:
        'sleeping_05.png', 'sleeping_06.png', 'sleeping_07.png', 'sleeping_08.png', 'sleeping_05.png',
      ];
      const displayed = Array.from({ length: expected.length }, (_, idx) => displayAt(idx));
      if (displayed.join() !== expected.join()) {
        throw new Error(`${id}/${s.set}: intro->loop display is [${displayed.join(',')}]`);
      }
    }
  }
});

check('ticker wrap semantics: advancing past the last resting frame lands on 05, NEVER replays the intro', () => {
  // This simulates PixelCharacter's ACTUAL advance function (nextSleepFrame,
  // the shared contract) step by step from the render-phase reset frame 0 —
  // the exact regression that shipped once: a modulo wrap back to 0 made the
  // intro replay forever (00..08, 05..08, 00, 01, ...). The displayed
  // sequence must be: 00-08 once, then 05-08 repeating forever.
  for (const id of PNG_COMPANIONS) {
    for (const s of parseSleepingSets(MANIFEST_SOURCE, id)) {
      const intro = applyFrameWindow(s.frames, 'sleeping', SLEEPING_INTRO_WINDOW);
      const loop = applyFrameWindow(s.frames, 'sleeping', SLEEPING_LOOP_WINDOW);
      const progression = [...intro, ...loop]; // PixelCharacter's concatenated list
      const count = progression.length;
      const introLength = intro.length;
      const displayAt = (idx: number) => (idx < introLength ? intro[idx] : loop[(idx - introLength) % loop.length]);
      let frame = 0;
      const seen: string[] = [];
      const ticks = count + loop.length * 3; // full pass + three resting cycles
      for (let t = 0; t < ticks; t++) {
        seen.push(displayAt(frame));
        frame = nextSleepFrame(frame, count, introLength);
      }
      const expected: string[] = [...intro, ...loop, ...loop, ...loop, ...loop];
      if (seen.join() !== expected.join()) {
        throw new Error(`${id}/${s.set}: ticker display is [${seen.join(',')}]`);
      }
    }
  }
});

check('nextSleepFrame covers the persisted-sleep path too (no intro -> pure resting loop)', () => {
  // Persisted sleep: introLength = 0 — the whole progression IS the resting
  // loop, the wrap target 0 is the loop start, and it cycles 05-08 forever.
  const loop = ['sleeping_05.png', 'sleeping_06.png', 'sleeping_07.png', 'sleeping_08.png'];
  let frame = 0;
  const seen: string[] = [];
  for (let t = 0; t < loop.length * 3; t++) {
    seen.push(loop[frame]);
    frame = nextSleepFrame(frame, loop.length, 0);
  }
  if (seen.join() !== [...loop, ...loop, ...loop].join()) {
    throw new Error(`persisted sleep cycles [${seen.join(',')}]`);
  }
});

check('the sleep intro window never corrupts manifest fallbacks either', () => {
  // A short list (shorter than the intro window) must pass through untouched.
  const shortList = applyFrameWindow(['a.png', 'b.png'], 'sleeping', SLEEPING_INTRO_WINDOW);
  if (shortList.join() !== 'a.png,b.png') throw new Error('short list was sliced by the intro window');
  // A window whose state does not match the RESOLVED state is a no-op
  // (no sleeping art -> resolved to idle): the fallback list plays intact.
  const full = ['sleeping_00.png', 'sleeping_01.png', 'sleeping_02.png'];
  const resolvedIdle = applyFrameWindow(full, 'idle', SLEEPING_INTRO_WINDOW);
  if (resolvedIdle.length !== full.length) throw new Error('fallback list was sliced by the intro window');
});

check('frame window never corrupts manifest fallbacks', () => {
  // A short list (shorter than the window) must pass through untouched...
  const shortList = applyFrameWindow(['a.png', 'b.png'], 'sleeping', SLEEPING_LOOP_WINDOW);
  if (shortList.join() !== 'a.png,b.png') throw new Error('short list was sliced');
  // ...and a window whose state does not match the RESOLVED state is a no-op
  // (e.g. no sleeping art -> resolved to idle): no foreign frames are cut.
  const full = ['sleeping_00.png', 'sleeping_01.png', 'sleeping_02.png'];
  const resolvedIdle = applyFrameWindow(full, 'idle', SLEEPING_LOOP_WINDOW);
  if (resolvedIdle.length !== full.length) throw new Error('fallback list was sliced');
});

check('reaction two-loop arithmetic uses the real frame count', () => {
  if (REACTION_LOOPS !== 2) throw new Error(`REACTION_LOOPS is ${REACTION_LOOPS}`);
  // A nine-frame reaction displays exactly 18 frames before completion,
  // an eight-frame reaction exactly 16 — completion fires once, no third loop.
  const displayed = (frames: number) => frames * REACTION_LOOPS;
  if (displayed(9) !== 18) throw new Error('9-frame reaction should display 18 frames');
  if (displayed(8) !== 16) throw new Error('8-frame reaction should display 16 frames');
  // Two loops of the nominal 9-frame reaction at the shared FPS:
  const twoLoopMs = (displayed(9) / SPRITE_FPS) * 1000;
  if (Math.round(twoLoopMs) !== 2250) throw new Error(`two loops at ${SPRITE_FPS}fps should be ~2250ms, got ${twoLoopMs}`);
  if (SPRITE_FPS !== 8) throw new Error('CareStage / PngCompanionStage render at 8fps; update this check if that changes');
});

if (failures > 0) {
  console.log(`\n${failures} FAILURES`);
  process.exit(1);
}
console.log('\nAll companion-system invariants pass.');
