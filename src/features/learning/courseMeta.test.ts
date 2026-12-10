/**
 * Course metadata helper tests — PURE assertions, no framework, no course
 * content loading. Runs standalone:
 *   `bun run src/features/learning/courseMeta.test.ts`
 */
import { estimatedDurationLabel, estimateCourseMinutes, formatEstimatedDuration, MINUTES_PER_LESSON } from './courseMeta';

const failures: string[] = [];
let passed = 0;

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed += 1;
  } else {
    failures.push(`${label} — expected ${e}, got ${a}`);
  }
}

export function runCourseMetaTests(): string[] {
  failures.length = 0;
  passed = 0;

  eq(MINUTES_PER_LESSON, 6, 'planning constant is 6 minutes per lesson');
  eq(estimateCourseMinutes(8), 48, '8 lessons estimate to 48 minutes');
  eq(estimateCourseMinutes(0), 0, 'zero lessons estimate to zero');
  eq(estimateCourseMinutes(-3), 0, 'negative lesson counts clamp to zero');
  eq(estimateCourseMinutes(2.6), 18, 'fractional lesson counts round before estimating');

  eq(formatEstimatedDuration(0), '0 min', 'zero renders as 0 min');
  eq(formatEstimatedDuration(45), '45 min', 'minutes under an hour');
  eq(formatEstimatedDuration(60), '1 h', 'exactly one hour drops the minutes');
  eq(formatEstimatedDuration(48 * 60), '48 h', 'whole hours drop the minutes');
  eq(formatEstimatedDuration(90), '1 h 30 min', 'mixed hours + minutes');
  eq(formatEstimatedDuration(-20), '0 min', 'negative minutes clamp to zero');
  eq(formatEstimatedDuration(7.4), '7 min', 'fractional minutes round');

  eq(estimatedDurationLabel(15), '\u2248 1 h 30 min', 'course label carries the estimate mark');
  eq(estimatedDurationLabel(8), '\u2248 48 min', 'short course label');

  return failures;
}

const isDirectRun =
  typeof process !== 'undefined' &&
  typeof (import.meta as { main?: boolean }).main === 'boolean' &&
  (import.meta as { main?: boolean }).main;

if (isDirectRun) {
  const found = runCourseMetaTests();
  if (found.length) {
    console.error(`course meta tests FAILED (${found.length}/${found.length + passed}):`);
    for (const f of found) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`course meta tests: all ${passed} assertions passed`);
  }
}
