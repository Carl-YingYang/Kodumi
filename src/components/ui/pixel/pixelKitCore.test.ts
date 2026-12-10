/**
 * Pixel-kit geometry test suite — PURE assertions, no framework (the repo has
 * no test runner) and NO react-native imports, so this file runs standalone
 * in any JS runtime:
 *   `bun run src/components/ui/pixel/pixelKitCore.test.ts`
 * Mirrors the style of careEngine.test.ts / sleepEstimate.test.ts: tiny ok/eq
 * harness, PASS/FAIL logs, non-zero exit on failure.
 *
 * These tests pin the BAR SIZING LAW introduced with the giant-frame fix:
 * the frame height comes from the kit metadata at every scale/density, every
 * vertical dimension stays on the integer-texel physical-pixel grid, and the
 * fill overlay geometry can never disagree with the frame geometry.
 */
import {
  barGeometryForDpr,
  cornerDpForDpr,
  DEFAULT_PIXEL_SCALE,
  KIT,
  roundToPixelDp,
  snappedDpForDpr,
  tileCount,
} from './pixelKitCore';

// ---------------------------------------------------------------------------
// Tiny assertion harness
// ---------------------------------------------------------------------------

const failures: string[] = [];
let passed = 0;

function ok(condition: boolean, label: string): void {
  if (condition) {
    passed++;
  } else {
    failures.push(label);
    console.error(`FAIL: ${label}`);
  }
}

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = typeof actual === 'number' ? Math.round(actual * 1e6) / 1e6 : actual;
  const e = typeof expected === 'number' ? Math.round(expected * 1e6) / 1e6 : expected;
  ok(a === e, `${label} (expected ${String(e)}, got ${String(a)})`);
}

// ---------------------------------------------------------------------------
// snappedDpForDpr — integer texel ladder
// ---------------------------------------------------------------------------

// Reference device (dpr 3): 1 art px = 9 physical px = 3dp at k=3.
eq(snappedDpForDpr(30, 3, 3), 30, 'bar frame 32x10 at k=3,dpr=3 is 30dp tall');
eq(snappedDpForDpr(15, 3, 3), 15, 'bar fill tile is 15dp tall at k=3,dpr=3');
eq(snappedDpForDpr(9, 3, 3), 9, 'bar inset 3px is 9dp at k=3,dpr=3');
eq(snappedDpForDpr(30, 2, 3), 20, 'bar frame at k=2,dpr=3 is 20dp (compact care meters)');
eq(snappedDpForDpr(30, 4, 3), 40, 'bar frame at k=4,dpr=3 is 40dp (hero)');
eq(cornerDpForDpr(3, 3, 3), 9, 'cornerDp(3, k=3) is 9dp');

// dpr 2 (common iPhone / some Androids).
eq(snappedDpForDpr(30, 3, 2), 45, 'bar frame at k=3,dpr=2 is 45dp');
eq(snappedDpForDpr(15, 2, 2), 15, 'fill tile at k=2,dpr=2 is 15dp');

// Odd Android densities keep integer physical pixels.
eq(snappedDpForDpr(30, 3, 2.75), Math.round(90) / 2.75, 'k=3 texels at dpr 2.75 map to an exact 90-physical-pixel box');
eq(snappedDpForDpr(24, 2, 2.55), Math.round(48) / 2.55, 'k=2 texels at dpr 2.55 stay exact');

// Zero/garbage dpr never divides by zero.
ok(Number.isFinite(snappedDpForDpr(30, 3, 0)), 'dpr=0 falls back safely');
ok(Number.isFinite(snappedDpForDpr(30, 3, -1)), 'negative dpr falls back safely');

// The integer ladder invariant across every rung/density/art size the kit uses.
const DPRS = [1, 1.5, 2, 2.55, 2.75, 3, 3.5];
const TEXELS = [5, 8, 9, 10, 15, 16, 24, 30, 48, 72, 96];
let allExact = true;
for (const k of [2, 3, 4] as const) {
  for (const dpr of DPRS) {
    for (const t of TEXELS) {
      const dp = snappedDpForDpr(t, k, dpr);
      const physical = dp * dpr;
      if (Math.abs(physical - Math.round(physical)) > 1e-6) allExact = false;
    }
  }
}
ok(allExact, 'every snappedDp lands on an integer number of physical pixels');

// roundToPixelDp mirrors PixelRatio.roundToNearestPixel semantics.
eq(roundToPixelDp(10, 3), 10, 'whole dp stays whole');
eq(roundToPixelDp(10.2, 3), Math.round(10.2 * 3) / 3, 'fractional dp snaps to the nearest physical pixel');

// ---------------------------------------------------------------------------
// barGeometryForDpr — the bar sizing law
// ---------------------------------------------------------------------------

const geo = barGeometryForDpr(3, 3);
eq(geo.frameH, 30, 'bar geometry frame height at k=3,dpr=3');
eq(geo.inset, 9, 'bar geometry inset at k=3,dpr=3');
eq(geo.tileW, 24, 'bar geometry tile width at k=3,dpr=3');
eq(geo.tileH, 15, 'bar geometry tile height at k=3,dpr=3');
eq(geo.innerH, 12, 'bar geometry inner track height at k=3,dpr=3');

// Invariants that must hold at EVERY scale and density (these are what keep
// the on-device frame compact and the fill overlay aligned):
let geoInvariant = true;
let frameCompact = true;
for (const k of [2, 3, 4] as const) {
  for (const dpr of DPRS) {
    const g = barGeometryForDpr(k, dpr);
    // frame = exactly the art height at this rung
    if (g.frameH !== snappedDpForDpr(KIT.barFrame.h * 3, k, dpr)) geoInvariant = false;
    // inner track = frame minus both corner bands, never negative
    if (Math.abs(g.innerH - (g.frameH - g.inset * 2)) > 1e-6) geoInvariant = false;
    if (g.innerH < 0) geoInvariant = false;
    // fill tile is at most one art px taller than the track (tuck, never a gap)
    if (g.tileH - g.innerH > Math.ceil(3 * k / dpr) + 1e-6) geoInvariant = false;
    if (g.tileH <= 0 || g.tileW <= 0) geoInvariant = false;
    // COMPACT GUARD: at real phone densities (dpr >= 2) even the hero rung
    // stays under a sane bar height. (dpr 1/1.5 are web/legacy rungs where
    // the integer ladder intentionally renders large.)
    if (dpr >= 2 && g.frameH > 60) frameCompact = false;
  }
}
ok(geoInvariant, 'bar geometry invariants hold at every scale/density');
ok(frameCompact, 'bar frame height stays compact (<= 60dp) at every rung');

// Care-room meter geometry (k=2, dpr=3) — pins the numbers NeedMeters overlays.
const meterGeo = barGeometryForDpr(2, 3);
eq(meterGeo.frameH, 20, 'care meter frame height (k=2,dpr=3) is 20dp');
eq(meterGeo.inset, 6, 'care meter inset is 6dp');
eq(meterGeo.tileH, 10, 'care meter fill tile is 10dp');
eq(meterGeo.innerH, 8, 'care meter inner track is 8dp');
ok(meterGeo.tileH > meterGeo.innerH, 'care meter fill tucks under the outline band (tile taller than track)');

// Default rung wiring.
eq(barGeometryForDpr(DEFAULT_PIXEL_SCALE, 3).frameH, 30, 'default rung is k=3');

// ---------------------------------------------------------------------------
// tileCount
// ---------------------------------------------------------------------------

eq(tileCount(0, 8), 1, 'zero edge still renders one tile');
eq(tileCount(33, 8), 5, '33dp edge of 8dp tiles needs 5 tiles');
eq(tileCount(32, 8), 4, 'exact fit needs no extra tile');
eq(tileCount(10, 0), 1, 'degenerate tile width falls back to 1');

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

console.log(`\npixelKitCore: ${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
  process.exit(1);
}
