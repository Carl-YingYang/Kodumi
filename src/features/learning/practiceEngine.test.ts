/**
 * Practice engine tests - PURE assertions, no framework, no app/UI imports.
 * Run standalone:
 *   `bun run src/features/learning/practiceEngine.test.ts`
 * Exits non-zero on any failure.
 */
import {
  LEITNER_BOXES,
  LEITNER_INTERVAL_DAYS,
  PRACTICE_SESSION_LIMIT,
  buildPracticeQueue,
  clampBox,
  dueAtFor,
  hitUpdates,
  isDue,
  nextBox,
} from './practiceEngine';

let passed = 0;
let failed = 0;

function ok(name: string, condition: boolean, detail?: unknown) {
  if (condition) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${name}`, detail ?? '');
  }
}

function eq(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${name}\n  actual:   ${a}\n  expected: ${e}`);
  }
}

// --- box math ---------------------------------------------------------------
eq('clampBox: 0 -> 1', clampBox(0), 1);
eq('clampBox: -3 -> 1', clampBox(-3), 1);
eq('clampBox: 3 -> 3', clampBox(3), 3);
eq('clampBox: 99 -> 5', clampBox(99), LEITNER_BOXES);
eq('clampBox: NaN -> 1', clampBox(Number.NaN), 1);
eq('nextBox: wrong always resets to 1', nextBox(4, false), 1);
eq('nextBox: correct climbs', nextBox(1, true), 2);
eq('nextBox: correct caps at 5', nextBox(5, true), 5);
eq('nextBox: correct clamps corrupt input', nextBox(0, true), 2);

// --- due dates --------------------------------------------------------------
const t0 = new Date('2026-01-10T09:00:00.000Z');
eq('dueAtFor: box 1 is due now', dueAtFor(1, t0), t0.toISOString());
eq('dueAtFor: box 2 -> +1 day', dueAtFor(2, t0), new Date(t0.getTime() + 86_400_000).toISOString());
eq('dueAtFor: box 3 -> +2 days', dueAtFor(3, t0), new Date(t0.getTime() + 2 * 86_400_000).toISOString());
eq('dueAtFor: box 4 -> +4 days', dueAtFor(4, t0), new Date(t0.getTime() + 4 * 86_400_000).toISOString());
eq('dueAtFor: box 5 -> +8 days', dueAtFor(5, t0), new Date(t0.getTime() + 8 * 86_400_000).toISOString());
eq('interval table shape', LEITNER_INTERVAL_DAYS.length, LEITNER_BOXES);
ok('box 1 interval is 0 (same-day practice)', LEITNER_INTERVAL_DAYS[0] === 0);
ok('intervals strictly increase', LEITNER_INTERVAL_DAYS.every((d, i) => i === 0 || d > LEITNER_INTERVAL_DAYS[i - 1]));

const before = new Date(t0.getTime() - 1000);
const after = new Date(t0.getTime() + 1000);
ok('isDue: past timestamp is due', isDue({ dueAt: before.toISOString() }, t0));
ok('isDue: future timestamp is not', !isDue({ dueAt: after.toISOString() }, t0));
ok('isDue: exact timestamp is due', isDue({ dueAt: t0.toISOString() }, t0));
ok('isDue: corrupt timestamp treated as due', isDue({ dueAt: 'not-a-date' }, t0));

// --- queue build ------------------------------------------------------------
const items = [
  { exerciseId: 'a', box: 5, dueAt: new Date(t0.getTime() + 86_400_000).toISOString(), misses: 1 }, // tomorrow
  { exerciseId: 'b', box: 1, dueAt: new Date(t0.getTime() - 1000).toISOString(), misses: 3 }, // just overdue
  { exerciseId: 'c', box: 2, dueAt: new Date(t0.getTime() - 86_400_000).toISOString(), misses: 2 }, // most overdue
  { exerciseId: 'd', box: 3, dueAt: new Date(t0.getTime() - 60_000).toISOString(), misses: 1 }, // slightly overdue
  { exerciseId: 'e', box: 9, dueAt: new Date(t0.getTime() - 500).toISOString(), misses: 1 }, // corrupt box, due
  { exerciseId: 'f', box: 1, dueAt: new Date(t0.getTime() - 1000).toISOString(), misses: 1 }, // tie with b on due
];

const queue = buildPracticeQueue(items, t0);
// Most overdue first: c (-1d), d (-1min), then b/f (-1s, tie -> box 1 first,
// stable order), then e (-0.5s). Corrupt box clamps to 1 but does not reorder.
eq('queue: only due items', queue.map((i) => i.exerciseId), ['c', 'd', 'b', 'f', 'e']);
ok('queue: weakest box first on ties (b before f)', queue.findIndex((i) => i.exerciseId === 'b') < queue.findIndex((i) => i.exerciseId === 'f'));

const limited = buildPracticeQueue(items, t0, 2);
eq('queue: respects the session cap', limited.map((i) => i.exerciseId), ['c', 'd']);

const futureOnly = buildPracticeQueue([items[0]], t0);
eq('queue: nothing due -> empty', futureOnly, []);

// --- hit promotions ---------------------------------------------------------
const updates = hitUpdates(
  [
    { exerciseId: 'b', box: 1 },
    { exerciseId: 'd', box: 4 },
  ],
  t0,
);
eq('hits: box 1 -> 2 due tomorrow', updates[0], {
  exerciseId: 'b',
  box: 2,
  dueAt: new Date(t0.getTime() + 86_400_000).toISOString(),
});
eq('hits: box 4 -> 5 due in 8 days', updates[1], {
  exerciseId: 'd',
  box: 5,
  dueAt: new Date(t0.getTime() + 8 * 86_400_000).toISOString(),
});

// --- session cap constant ---------------------------------------------------
ok('default session stays short', PRACTICE_SESSION_LIMIT >= 6 && PRACTICE_SESSION_LIMIT <= 12);

console.log(`practiceEngine tests: ${passed} assertions passed, ${failed} failed`);
if (failed > 0) process.exit(1);
