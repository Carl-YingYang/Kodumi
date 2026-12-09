/**
 * Care persistence test suite — sanitization + account-separation invariants.
 * Needs the '@/...' alias resolution, so it runs INSIDE the app (dev only,
 * via the Care debug sheet -> careStore.runTests()), not standalone.
 */
import { canEvolve, defaultCareData, localDateKey } from './careEngine';
import { sanitizeCareData, scopeForUser, GUEST_SCOPE } from './persistence';
import { STAGE_THRESHOLDS } from './careConstants';
import type { CompanionCare } from './careTypes';

const failures: string[] = [];

function ok(condition: boolean, label: string): void {
  if (!condition) failures.push(label);
}

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) failures.push(`${label} — expected ${e}, got ${a}`);
}

export function runCarePersistenceTests(): string[] {
  failures.length = 0;

  // --- Account scoping (same keying function the market store uses) -----------
  eq(scopeForUser(null), GUEST_SCOPE, 'no user -> guest scope');
  eq(scopeForUser('u-123'), 'user:u-123', 'user id -> user scope');
  ok(scopeForUser('a') !== scopeForUser('b'), 'different users -> different scopes');

  // --- Corrupted payloads fall back to safe defaults ---------------------------
  eq(sanitizeCareData(null).companions, {}, 'null payload -> empty companions');
  eq(sanitizeCareData(undefined).companions, {}, 'undefined payload -> defaults');
  eq(sanitizeCareData('nonsense' as unknown).companions, {}, 'garbage payload -> defaults');

  const now = Date.now();
  const junk = sanitizeCareData(
    {
      companions: {
        kodumi: {
          stage: 'ultra',
          growthPoints: 'x',
          careDays: -4,
          needs: { hunger: 999, happiness: -5, energy: 'NaN' },
          today: { date: 'bad', feeds: 'x' },
        },
        'not-a-companion': { stage: 'baby' },
        moss: null,
      },
      routine: { date: 'nope', claimed: 'yes', done: 'x' },
      careStreak: { current: -3, best: 'x', lastCompletedDate: 5 },
    } as unknown,
    now,
  );
  const kodumi = junk.companions.kodumi as CompanionCare | undefined;
  ok(Boolean(kodumi), 'valid companion id survives sanitization');
  eq(kodumi?.stage, 'baby', 'invalid stage falls back to baby');
  eq(kodumi?.growthPoints, 0, 'invalid growth falls back to 0');
  eq(kodumi?.careDays, 0, 'negative care days clamp to 0');
  eq(kodumi?.needs.hunger, 100, 'needs clamped at 100');
  eq(kodumi?.needs.happiness, 0, 'needs clamped at 0');
  eq(kodumi?.needs.energy, 85, 'NaN energy falls back to the safe default');
  ok(!('not-a-companion' in junk.companions), 'unknown companion ids are dropped');
  ok(!('moss' in junk.companions), 'null companion entries are dropped');
  ok(!junk.routine.claimed, 'corrupt claimed flag -> false');
  ok(!junk.routine.done.feed, 'corrupt done flag -> false');
  eq(junk.careStreak.current, 0, 'negative streak clamps to 0');
  eq(junk.careStreak.best, 0, 'invalid best streak clamps to 0');
  eq(junk.careStreak.lastCompletedDate, null, 'invalid lastCompletedDate -> null');
  ok(/^\d{4}-\d{2}-\d{2}$/.test(junk.routine.date), 'corrupt routine date -> today');
  eq(junk.routine.date, localDateKey(now), 'recovered routine belongs to today');

  // --- Valid payloads round-trip -------------------------------------------------
  const valid = sanitizeCareData(
    {
      v: 1,
      companions: {
        kodumi: {
          stage: 'teen',
          growthPoints: 500,
          careDays: 10,
          lastCareDate: '2025-01-02',
          needs: { hunger: 42.5, happiness: 61, energy: 33 },
          lastTickAt: 1700000000000,
          sleeping: true,
          sleepStartedAt: 1700000000000,
          today: { date: '2025-01-02', feeds: 1, plays: 2, sleeps: 1, gpToday: 20 },
          petWindowStart: 1700000000000,
          petsInWindow: 3,
        },
      },
      routine: { date: '2025-01-02', done: { feed: true, play: false, sleep: true }, claimed: false },
      careStreak: { current: 5, best: 12, lastCompletedDate: '2025-01-02' },
    } as unknown,
    now,
  );
  const roundTripped = valid.companions.kodumi;
  eq(roundTripped?.stage, 'teen', 'valid stage preserved');
  eq(roundTripped?.growthPoints, 500, 'valid growth preserved');
  eq(roundTripped?.needs.hunger, 42.5, 'valid hunger preserved');
  eq(roundTripped?.today.feeds, 1, 'valid counters preserved');
  ok(roundTripped?.sleeping === true, 'sleeping flag preserved');
  eq(valid.careStreak.current, 5, 'valid streak preserved');
  eq(valid.careStreak.best, 12, 'valid best preserved');
  ok(canEvolve(roundTripped ?? defaultCareData(now).companions.kodumi) === false,
    'teen at exactly the baby threshold is not adult-ready');
  eq(roundTripped && roundTripped.growthPoints >= STAGE_THRESHOLDS.teen.gp, true, 'teen carries teen-threshold GP');

  return failures;
}
