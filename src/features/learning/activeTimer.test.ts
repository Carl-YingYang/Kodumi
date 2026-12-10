/**
 * ActiveTimer test suite — PURE assertions, no framework (the repo has no
 * test runner) and no app imports, so this file runs standalone:
 *   `bun run src/features/learning/activeTimer.test.ts`
 * Covers the exact regression scenarios behind the "29949029 min" bug plus
 * the documented clamp rules. Exits non-zero on any failure.
 */
import {
  ActiveTimer,
  MAX_SEGMENT_SEC,
  MAX_TOTAL_SEC,
  clampStoredDurationSec,
  formatActiveDuration,
} from './activeTimer';

// ---------------------------------------------------------------------------
// Tiny assertion harness (same style as answerValidation.test.ts)
// ---------------------------------------------------------------------------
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
  const pass = actual === expected;
  if (pass) {
    passed += 1;
  } else {
    failed += 1;
    console.error(`  FAIL: ${label} — expected ${String(expected)}, got ${String(actual)}`);
  }
}

const MIN = 60_000;

// ---------------------------------------------------------------------------
// 1. Never started + background: the exact bug shape that produced
//    "29949029 min" (Date.now() - 0 added on the first backgrounding).
// ---------------------------------------------------------------------------
{
  const label = 'idle timer';
  const t = new ActiveTimer();
  eq(t.snapshot(0).state, 'idle', `${label}: starts idle`);
  eq(t.elapsedSec(1_000_000_000_000), 0, `${label}: elapsed stays 0 at any timestamp`);
  // Backgrounding before start (the old bug's trigger) does nothing.
  t.pause(1_800_000_000_000);
  eq(t.snapshot(0).state, 'idle', `${label}: pause while idle keeps idle`);
  eq(t.elapsedSec(1_800_000_000_000), 0, `${label}: pause while idle adds nothing`);
  // Resume while idle also stays inert.
  t.resume(1_800_000_000_100);
  eq(t.snapshot(0).state, 'idle', `${label}: resume while idle keeps idle`);
  eq(t.elapsedSec(1_900_000_000_000), 0, `${label}: still 0 after inert resume`);
}

// ---------------------------------------------------------------------------
// 2. Normal run.
// ---------------------------------------------------------------------------
{
  const label = 'normal run';
  const t = new ActiveTimer();
  const t0 = 1_000_000_000_000;
  t.start(t0);
  eq(t.snapshot(0).state, 'running', `${label}: running after start`);
  eq(t.elapsedSec(t0 + 30_000), 30, `${label}: 30s after 30s`);
  eq(t.elapsedSec(t0 + 90_000), 90, `${label}: 90s after 1.5min`);
  // start() while running must not restart the segment.
  t.start(t0 + 120_000);
  eq(t.elapsedSec(t0 + 150_000), 150, `${label}: double start does not reset`);
}

// ---------------------------------------------------------------------------
// 3. Background / foreground cycles (only foreground time counts).
// ---------------------------------------------------------------------------
{
  const label = 'bg cycles';
  const t = new ActiveTimer();
  const t0 = 2_000_000_000_000;
  t.start(t0);
  eq(t.elapsedSec(t0 + 60_000), 60, `${label}: 60s active`);
  t.pause(t0 + 60_000); // background
  eq(t.snapshot(0).state, 'paused', `${label}: paused on background`);
  eq(t.elapsedSec(t0 + 9 * MIN), 60, `${label}: bg time not counted while paused`);
  t.resume(t0 + 9 * MIN); // foreground again 8 min later
  eq(t.elapsedSec(t0 + 9 * MIN + 30_000), 90, `${label}: resume banks only new segment`);
  t.pause(t0 + 10 * MIN);
  t.resume(t0 + 60 * MIN);
  eq(t.elapsedSec(t0 + 60 * MIN + 60_000), 180, `${label}: third cycle banks 60 more (120+60)`);
}

// ---------------------------------------------------------------------------
// 4. Segment clamp: an idle-forever foreground segment stops counting at 15 min.
// ---------------------------------------------------------------------------
{
  const label = 'segment clamp';
  const t = new ActiveTimer();
  const t0 = 3_000_000_000_000;
  t.start(t0);
  eq(t.elapsedSec(t0 + (MAX_SEGMENT_SEC + 120) * 1000), MAX_SEGMENT_SEC, `${label}: segment stops at MAX_SEGMENT_SEC`);
  t.pause(t0 + (MAX_SEGMENT_SEC + 600) * 1000);
  eq(t.snapshot(0).elapsedSec, MAX_SEGMENT_SEC, `${label}: banked segment clamped`);
}

// ---------------------------------------------------------------------------
// 5. Total cap: one attempt never counts past 2 hours.
// ---------------------------------------------------------------------------
{
  const label = 'total cap';
  const t = new ActiveTimer();
  const t0 = 4_000_000_000_000;
  t.start(t0);
  // 9 fully-clamped 15-min segments = 135 min, then one more long segment
  // pushes the total past the 120-minute cap.
  let at = t0;
  for (let i = 0; i < 9; i += 1) {
    t.pause(at + 16 * MIN);
    at += 16 * MIN;
    t.resume(at);
  }
  eq(t.elapsedSec(at + 16 * MIN), MAX_TOTAL_SEC, `${label}: total capped at MAX_TOTAL_SEC`);
}

// ---------------------------------------------------------------------------
// 6. Leave dialog + re-enter: pause on dialog, resume after cancel.
// ---------------------------------------------------------------------------
{
  const label = 'leave dialog';
  const t = new ActiveTimer();
  const t0 = 5_000_000_000_000;
  t.start(t0);
  t.pause(t0 + 45_000); // leave dialog opened
  t.resume(t0 + 3 * MIN); // learner cancelled 2 min later
  eq(t.elapsedSec(t0 + 3 * MIN + 15_000), 60, `${label}: dialog time excluded, learning resumes`);
  // Confirm leave, come back later: the screen restarts the attempt timer.
  t.restart(t0 + 10 * MIN);
  eq(t.elapsedSec(t0 + 10 * MIN + 20_000), 20, `${label}: restart resets accumulation`);
}

// ---------------------------------------------------------------------------
// 7. formatActiveDuration display rules.
// ---------------------------------------------------------------------------
{
  const label = 'format';
  eq(formatActiveDuration(0), 'Under 1 min', `${label}: 0s`);
  eq(formatActiveDuration(59), 'Under 1 min', `${label}: 59s`);
  eq(formatActiveDuration(60), '1 min', `${label}: 60s`);
  eq(formatActiveDuration(119), '1 min', `${label}: 119s floors`);
  eq(formatActiveDuration(3600), '60 min', `${label}: 1h`);
  eq(formatActiveDuration(Number.NaN), 'Under 1 min', `${label}: NaN is safe`);
  eq(formatActiveDuration(-5), 'Under 1 min', `${label}: negative is safe`);
}

// ---------------------------------------------------------------------------
// 8. Read-side clamp for stored absurd durations.
// ---------------------------------------------------------------------------
{
  const label = 'stored clamp';
  eq(clampStoredDurationSec(90), 90, `${label}: normal value kept`);
  eq(clampStoredDurationSec(0), 0, `${label}: zero kept`);
  eq(clampStoredDurationSec(24 * 60 * 60), 24 * 60 * 60, `${label}: exactly 24h kept`);
  eq(clampStoredDurationSec(24 * 60 * 60 + 1), 0, `${label}: over 24h ignored`);
  eq(clampStoredDurationSec(1.79e9), 0, `${label}: the old-bug magnitude ignored`);
  eq(clampStoredDurationSec(null), 0, `${label}: null -> 0`);
  eq(clampStoredDurationSec(undefined), 0, `${label}: undefined -> 0`);
  eq(clampStoredDurationSec(-3), 0, `${label}: negative -> 0`);
  eq(clampStoredDurationSec(Number.NaN), 0, `${label}: NaN -> 0`);
}

// ---------------------------------------------------------------------------
console.log(`activeTimer tests: ${passed} assertions passed, ${failed} failed`);
if (failed > 0) process.exit(1);
