/**
 * Sleep ETA test suite — PURE assertions, no framework (the repo has no test
 * runner) and NO '@/...' imports, so this file runs standalone in any JS
 * runtime:
 *   `bun run src/features/care/sleepEstimate.test.ts`
 * Mirrors the style of careEngine.test.ts: tiny ok/eq harness, PASS/FAIL
 * logs, non-zero exit on failure.
 */
import { SLEEP_ENERGY_PER_HOUR } from './careConstants';
import { formatSleepEta, sleepEtaFromEnergy, sleepRemainingMinutes, sleepStatusMessage } from './sleepEstimate';

// ---------------------------------------------------------------------------
// Tiny assertion harness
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

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed += 1;
  } else {
    failures.push(`${label} — expected ${e}, got ${a}`);
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

export function runSleepEstimateTests(): string[] {
  failures.length = 0;
  passed = 0;

  // --- Contract anchor: the rate comes from careConstants (never duplicated) --
  // 600/h = 10 Energy per MINUTE: 0 -> 100 in exactly 10 minutes.
  eq(SLEEP_ENERGY_PER_HOUR, 600, 'SLEEP_ENERGY_PER_HOUR stays 600 (10-min full sleep) in careConstants');

  // --- sleepRemainingMinutes ---------------------------------------------------
  // 100/600 h * 60 = 10 minutes.
  eq(sleepRemainingMinutes(0, SLEEP_ENERGY_PER_HOUR), 10, 'energy 0 -> 10 minutes (the 10-minute sleep)');
  eq(sleepRemainingMinutes(50, SLEEP_ENERGY_PER_HOUR), 5, 'energy 50 -> 5 minutes');
  eq(sleepRemainingMinutes(75, SLEEP_ENERGY_PER_HOUR), 3, 'energy 75 -> 3 minutes');
  eq(sleepRemainingMinutes(90, SLEEP_ENERGY_PER_HOUR), 1, 'energy 90 -> 1 minute');
  eq(sleepRemainingMinutes(95, SLEEP_ENERGY_PER_HOUR), 1, 'energy 95 -> ceil to 1 minute');
  eq(sleepRemainingMinutes(100, SLEEP_ENERGY_PER_HOUR), 0, 'energy 100 -> 0 minutes');
  eq(sleepRemainingMinutes(68, SLEEP_ENERGY_PER_HOUR), 4, 'energy 68 -> 4 minutes');

  // Degenerate / out-of-range inputs.
  eq(sleepRemainingMinutes(100, 0), 0, 'rate 0 -> 0 minutes');
  eq(sleepRemainingMinutes(50, -14), 0, 'negative rate -> 0 minutes');
  eq(sleepRemainingMinutes(-20, SLEEP_ENERGY_PER_HOUR), 0, 'negative energy clamps to 100 -> 0 minutes');
  eq(sleepRemainingMinutes(140, SLEEP_ENERGY_PER_HOUR), 0, 'energy above 100 clamps to 100 -> 0 minutes');
  eq(sleepRemainingMinutes(0, 14), 429, 'rate 14/h -> 429 minutes for a full bar (legacy rate math stays exact)');
  ok(sleepRemainingMinutes(10, SLEEP_ENERGY_PER_HOUR) > 0, 'estimate is strictly positive below full');

  // --- formatSleepEta ------------------------------------------------------------
  eq(formatSleepEta(0), '0m', '0 minutes formats as "0m"');
  eq(formatSleepEta(43), '43m', '43 minutes formats as "43m"');
  eq(formatSleepEta(429), '7h 9m', '429 minutes formats as "7h 9m"');
  eq(formatSleepEta(215), '3h 35m', '215 minutes formats as "3h 35m"');
  eq(formatSleepEta(108), '1h 48m', '108 minutes formats as "1h 48m"');
  eq(formatSleepEta(138), '2h 18m', '138 minutes formats as "2h 18m"');
  eq(formatSleepEta(120), '2h', 'whole hours omit the minutes ("2h")');
  eq(formatSleepEta(60), '1h', '60 minutes formats as "1h"');
  eq(formatSleepEta(-5), '0m', 'negative minutes clamp to "0m"');

  // --- sleepStatusMessage ---------------------------------------------------------
  eq(sleepStatusMessage(0), 'Fully rested! Your companion is ready to wake up.', '0 minutes -> fully rested message');
  eq(sleepStatusMessage(43), 'Zzz... Resting', '43 minutes -> resting message');
  eq(sleepStatusMessage(429), 'Zzz... Resting', '429 minutes -> resting message');

  // --- Convenience bundle (the UI's single call) -----------------------------------
  eq(sleepEtaFromEnergy(0).minutes, 10, 'sleepEtaFromEnergy(0) -> 10 minutes');
  eq(sleepEtaFromEnergy(0).label, '10m', 'sleepEtaFromEnergy(0) label');
  eq(sleepEtaFromEnergy(100).status, 'Fully rested! Your companion is ready to wake up.', 'sleepEtaFromEnergy(100) status');
  eq(sleepEtaFromEnergy(90).label, '1m', 'sleepEtaFromEnergy(90) label');
  eq(sleepEtaFromEnergy(97).label, '1m', 'sleepEtaFromEnergy(97) label ("Almost ready" band in the card)');

  return failures;
}

// Standalone runner (bun / node type stripping). In-app runs call
// runSleepEstimateTests() directly; Metro never treats this module as main.
const isDirectRun =
  typeof process !== 'undefined' &&
  typeof (import.meta as { main?: boolean }).main === 'boolean' &&
  (import.meta as { main?: boolean }).main;

if (isDirectRun) {
  const found = runSleepEstimateTests();
  if (found.length) {
    console.error(`sleep estimate tests FAILED (${found.length}/${found.length + passed}):`);
    for (const f of found) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`sleep estimate tests: all ${passed} assertions passed`);
  }
}
