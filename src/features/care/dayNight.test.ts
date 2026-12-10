/**
 * Day/night factor test suite — PURE assertions, no framework (the repo has
 * no test runner). Runs standalone:
 *   `bun run src/features/care/dayNight.test.ts`
 * Key local times per the spec: 06:00, 07:00, 12:00, 18:00, 19:00, 23:00,
 * 03:00 — plus the wrap, the smoothstep bounds and the tint.
 */
import {
  DAY_END,
  DAY_START,
  NIGHT_END,
  NIGHT_START,
  SKY_TINT_MAX_ALPHA,
  dawnStrength,
  duskStrength,
  nightFactor,
  nightFactorFromHours,
  setDayNightOverride,
  getDayNightOverride,
  smoothstep,
  subscribeDayNightOverride,
} from './dayNight';

// ---------------------------------------------------------------------------
// Tiny assertion harness (mirrors careEngine.test.ts / sleepEstimate.test.ts)
// ---------------------------------------------------------------------------

const failures: string[] = [];
let passed = 0;

function ok(condition: boolean, label: string): void {
  if (condition) {
    passed += 1;
  } else {
    failures.push(label);
  }
}

function near(actual: number, expected: number, epsilon: number, label: string): void {
  if (Math.abs(actual - expected) <= epsilon) {
    passed += 1;
  } else {
    failures.push(`${label} — expected ~${expected} (±${epsilon}), got ${actual}`);
  }
}

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed += 1;
  } else {
    failures.push(`${label} — expected ${e}, got ${a}`);
  }
}

/** Local timestamp for today at h:m:s in the TEST machine's timezone. */
function localTime(h: number, m = 0, s = 0): number {
  const d = new Date();
  d.setHours(h, m, s, 0);
  return d.getTime();
}

// ---------------------------------------------------------------------------
// nightFactorFromHours — the key times
// ---------------------------------------------------------------------------

ok(nightFactorFromHours(7) === 0, '07:00 is full day (0)');
ok(nightFactorFromHours(12) === 0, '12:00 is full day (0)');
ok(nightFactorFromHours(17.49) === 0, '17:29 is still full day (0)');
near(nightFactorFromHours(18), smoothstep(1 / 3), 1e-9, '18:00 is mid-dusk rising');
near(nightFactorFromHours(17.5), 0, 1e-9, '17:30 dusk starts at 0');
ok(nightFactorFromHours(19) === 1, '19:00 is full night (1)');
ok(nightFactorFromHours(23) === 1, '23:00 is full night (1)');
ok(nightFactorFromHours(3) === 1, '03:00 is full night (1)');
ok(nightFactorFromHours(5.49) === 1, '05:29 is still full night (1)');
near(nightFactorFromHours(5.5), 1, 1e-9, '05:30 dawn starts at 1');
near(nightFactorFromHours(6), 1 - smoothstep(1 / 3), 1e-9, '06:00 is mid-dawn falling');
near(nightFactorFromHours(6.25), 1 - smoothstep(0.5), 1e-9, '06:30 dawn midpoint = 0.5');
ok(nightFactorFromHours(6.999) < 0.01, '06:59 nearly full day');

// Monotonic dusk: 17.5 -> 19 rises.
ok(
  nightFactorFromHours(17.5) < nightFactorFromHours(18) &&
    nightFactorFromHours(18) < nightFactorFromHours(18.5) &&
    nightFactorFromHours(18.5) < nightFactorFromHours(19),
  'dusk rises monotonically',
);
// Monotonic dawn: 5.5 -> 7 falls.
ok(
  nightFactorFromHours(5.5) > nightFactorFromHours(6) &&
    nightFactorFromHours(6) > nightFactorFromHours(6.5) &&
    nightFactorFromHours(6.5) > nightFactorFromHours(7),
  'dawn falls monotonically',
);

// Wrap + normalization.
eq(nightFactorFromHours(24 + 3), nightFactorFromHours(3), '31:00 normalizes to 03:00');
eq(nightFactorFromHours(-1), nightFactorFromHours(23), '-1:00 wraps to 23:00');
eq(nightFactorFromHours(0), nightFactorFromHours(24), 'midnight wrap endpoint');

// smoothstep bounds.
ok(smoothstep(0) === 0 && smoothstep(1) === 1, 'smoothstep endpoints');
ok(smoothstep(-5) === 0 && smoothstep(5) === 1, 'smoothstep clamps');

// ---------------------------------------------------------------------------
// nightFactor (timestamp -> local hours)
// ---------------------------------------------------------------------------

eq(nightFactor(localTime(12, 0)), 0, 'noon timestamp = full day');
eq(nightFactor(localTime(23, 0)), 1, '23:00 timestamp = full night');
near(nightFactor(localTime(18, 30)), nightFactorFromHours(18.5), 1e-9, '18:30 timestamp matches hours fn');

// DST/timezone safety: constructing via setHours keeps local semantics, so
// 12:00 local MUST be full day in ANY timezone the machine runs in.
const tzHour = new Date().getHours();
ok(
  nightFactor(localTime(tzHour, 0)) === nightFactorFromHours(tzHour),
  'timestamp factor equals the current local hour factor',
);

// ---------------------------------------------------------------------------
// Tint strengths
// ---------------------------------------------------------------------------

eq(duskStrength(12), 0, 'no warm tint at noon');
eq(duskStrength(23), 0, 'no warm tint at 23:00');
eq(dawnStrength(23), 0, 'no cool tint at 23:00');
eq(dawnStrength(3), 0, 'no cool tint at 03:00');
near(duskStrength(18.25), 1, 1e-9, 'warm tint peaks at dusk midpoint');
near(dawnStrength(6.25), 1, 1e-9, 'cool tint peaks at dawn midpoint');
ok(duskStrength(18) > 0 && duskStrength(18) < 1, '18:00 partial warm tint');
ok(dawnStrength(6) > 0 && dawnStrength(6) < 1, '06:00 partial cool tint');
ok(SKY_TINT_MAX_ALPHA === 0.12, 'tint alpha cap documented (0.12)');

// ---------------------------------------------------------------------------
// Override singleton
// ---------------------------------------------------------------------------

eq(getDayNightOverride(), null, 'override defaults to null (real time)');
const seen: (number | null)[] = [];
const unsub = subscribeDayNightOverride(() => seen.push(getDayNightOverride()));
setDayNightOverride(20.5);
setDayNightOverride(null);
unsub();
setDayNightOverride(2); // after unsub — no notification recorded
eq(seen, [20.5, null], 'listener fired per override change then unsubscribed');
eq(getDayNightOverride(), 2, 'override value persists after unsubscribe');
setDayNightOverride(null); // restore real time for any other readers
eq(getDayNightOverride(), null, 'override cleared');

// Schedule constants sanity (documented schedule).
ok(DAY_START === 7 && DAY_END === 17.5 && NIGHT_START === 19 && NIGHT_END === 5.5, 'schedule constants');

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

if (failures.length > 0) {
  console.error(`dayNight: ${failures.length} FAILED`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
} else {
  console.log(`dayNight: all ${passed} assertions passed`);
}
