/**
 * Care engine test suite — PURE assertions on the pure engine, no framework
 * (the repo has no test runner) and NO '@/...' imports, so this file runs
 * standalone in any JS runtime:
 *   `bun run src/features/care/careEngine.test.ts`
 * Persistence/account-separation assertions live in carePersistence.test.ts
 * (they need the alias-resolving bundler and run inside the app via the Care
 * debug sheet -> careStore.runTests()).
 */
import {
  ABSENCE_FLOOR,
  DAILY_ACTION_CAPS,
  FOODS,
  GP_DAILY_CAP,
  STAGE_THRESHOLDS,
  STREAK_MILESTONE_REWARDS,
} from './careConstants';
import {
  applyEvolve,
  applyFeed,
  applyPet,
  applyPlay,
  canEvolve,
  claimRoutine,
  computeMood,
  decayNeeds,
  defaultCareData,
  localDateKey,
  previousDateKey,
  resolveFeed,
  resolvePet,
  resolvePlay,
  rolloverDaily,
  stageProgress,
  tickCareData,
  toggleSleep,
  wakeIfRested,
} from './careEngine';
import type { CareData, CompanionCare } from './careTypes';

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

function approx(actual: number, expected: number, label: string, tolerance = 0.2): void {
  if (Math.abs(actual - expected) <= tolerance) {
    passed += 1;
  } else {
    failures.push(`${label} — expected ~${expected}, got ${actual}`);
  }
}

/** Local-day-safe timestamp for today at h:m (deterministic in tests). */
function at(hour: number, minute = 0, dayOffset = 0): number {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

/** A COMPLETE CompanionCare fixture (never rely on partial objects). */
function fixtureCare(now: number, patch: Partial<CompanionCare> = {}): CompanionCare {
  return {
    stage: 'baby',
    growthPoints: 0,
    careDays: 0,
    lastCareDate: null,
    needs: { hunger: 85, happiness: 85, energy: 85 },
    lastTickAt: now,
    sleeping: false,
    sleepStartedAt: null,
    today: { date: localDateKey(now), feeds: 0, plays: 0, sleeps: 0, gpToday: 0 },
    petWindowStart: null,
    petsInWindow: 0,
    ...patch,
  };
}

function careOf(data: CareData, id: string): CompanionCare {
  const care = data.companions[id];
  if (!care) throw new Error(`fixture missing companion "${id}"`);
  return care;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

export function runCareEngineTests(): string[] {
  failures.length = 0;
  passed = 0;

  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;
  const NOON = at(12);

  // --- Date helpers ---------------------------------------------------------
  ok(/^\d{4}-\d{2}-\d{2}$/.test(localDateKey(NOON)), 'localDateKey format');
  const janFirst = new Date(2024, 0, 1, 12).getTime();
  eq(previousDateKey(janFirst), '2023-12-31', 'previousDateKey crosses year');

  // --- Decay with absence cap -------------------------------------------------
  {
    const out = decayNeeds({ hunger: 100, happiness: 100, energy: 100 }, NOON - 12 * HOUR, NOON, false);
    approx(out.needs.hunger, 30, 'hunger falls to ~30 after 12h');
    approx(out.needs.happiness, 40, 'happiness falls to ~40 after 12h');
    approx(out.needs.energy, 50, 'energy falls to ~50 after 12h');
    ok(out.changed, 'decay reports changed');
  }
  {
    // A week away: nothing drops below the absence floor.
    const out = decayNeeds({ hunger: 100, happiness: 100, energy: 100 }, NOON - 7 * DAY, NOON, false);
    ok(
      out.needs.hunger >= ABSENCE_FLOOR && out.needs.happiness >= ABSENCE_FLOOR && out.needs.energy >= ABSENCE_FLOOR,
      'absence cap keeps needs >= floor',
    );
    eq(out.needs.hunger, ABSENCE_FLOOR, 'absence cap floors hunger at 20');
  }
  {
    // Values already below the floor (e.g. energy spent playing) are not raised by decay.
    const out = decayNeeds({ hunger: 50, happiness: 50, energy: 10 }, NOON - 5 * HOUR, NOON, false);
    eq(out.needs.energy, 10, 'decay never raises a below-floor value');
  }
  {
    // Sleeping: energy GROWS faster than it decays; hunger decays slower.
    const out = decayNeeds({ hunger: 100, happiness: 100, energy: 50 }, NOON - HOUR, NOON, true);
    eq(out.needs.energy, 100, 'sleeping restores energy (10/min: 50 + 60 clamps to 100)');
    approx(out.needs.hunger, 100 - (70 / 12) * 0.4, 'sleeping hunger decays at 40%');
    ok(out.needs.energy > 50, 'sleeping energy rises');
    // Rate check: 3 minutes at 10 Energy/min restores exactly 30 (40 -> 70).
    const partial = decayNeeds({ hunger: 100, happiness: 100, energy: 40 }, NOON - 3 * 60_000, NOON, true);
    approx(partial.needs.energy, 70, 'sleeping restores exactly 10 Energy per minute');
  }
  {
    // Full energy while asleep clamps at 100.
    const out = decayNeeds({ hunger: 90, happiness: 90, energy: 100 }, NOON - HOUR, NOON, true);
    eq(out.needs.energy, 100, 'sleeping energy clamps at 100');
  }

  // --- Clock moved backward ----------------------------------------------------
  {
    const data = defaultCareData(NOON);
    const before = JSON.stringify(data);
    const out = tickCareData(data, 'kodumi', NOON - HOUR); // now < lastTickAt of nothing
    eq(JSON.stringify(out.data), before, 'clock-backward tick changes nothing');
    ok(!out.changed, 'clock-backward reports no change');
  }
  {
    // A real entry whose lastTickAt is in the future (clock moved back): no
    // decay is applied; the anchor is re-set to now so the stale future value
    // does not persist forever.
    const data: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON + HOUR) },
    };
    const out = tickCareData(data, 'kodumi', NOON);
    eq(out.data.companions.kodumi.needs, { hunger: 85, happiness: 85, energy: 85 }, 'future lastTickAt: no decay applied');
    eq(out.data.companions.kodumi.lastTickAt, NOON, 'future lastTickAt re-anchored to now');
  }

  // --- Unequip freezes needs -----------------------------------------------------
  {
    const data: CareData = {
      ...defaultCareData(NOON),
      companions: {
        kodumi: fixtureCare(NOON - 3 * HOUR, { needs: { hunger: 80, happiness: 80, energy: 80 } }),
        moss: fixtureCare(NOON - 3 * HOUR, { needs: { hunger: 80, happiness: 80, energy: 80 } }),
      },
    };
    const out = tickCareData(data, 'kodumi', NOON);
    approx(careOf(out.data, 'kodumi').needs.hunger, 80 - (70 / 12) * 3, 'equipped companion decays');
    eq(careOf(out.data, 'moss').needs, { hunger: 80, happiness: 80, energy: 80 }, 'resting companion frozen');
    const none = tickCareData(data, null, NOON);
    eq(careOf(none.data, 'kodumi').needs, { hunger: 80, happiness: 80, energy: 80 }, 'no equip -> nobody decays');
  }

  // --- Feed when full / balance / no free food --------------------------------------
  {
    const data: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { needs: { hunger: 95, happiness: 85, energy: 85 } }) },
    };
    const fullResult = resolveFeed(data, 'kodumi', 'rice-ball', 500);
    ok(!fullResult.effective && fullResult.reason === 'not_needed', 'meal when full returns not_needed');
    eq(fullResult.cost, FOODS['rice-ball'].cost, 'not-needed feed reports its price but costs nothing');

    const hungry = resolveFeed(defaultCareData(NOON), 'kodumi', 'dumpling', 25);
    ok(hungry.effective && hungry.cost === 10, 'hungry feed is effective with its price');
    const broke = resolveFeed(defaultCareData(NOON), 'kodumi', 'dumpling', 9);
    ok(!broke.effective && broke.reason === 'insufficient_inkbits', 'insufficient Inkbits blocks paid food');
    // NO FREE FOOD: even the rice ball costs 6 and is blocked at 0 balance.
    const brokeCheapest = resolveFeed(defaultCareData(NOON), 'kodumi', 'rice-ball', 5);
    ok(!brokeCheapest.effective && brokeCheapest.reason === 'insufficient_inkbits', 'no free food: rice ball blocked when broke');
    const affordableCheapest = resolveFeed(defaultCareData(NOON), 'kodumi', 'rice-ball', 6);
    ok(affordableCheapest.effective, 'rice ball affordable at exactly its price');
    const asleep: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { sleeping: true }) },
    };
    ok(resolveFeed(asleep, 'kodumi', 'rice-ball', 100).reason === 'sleeping', 'feeding blocked while asleep');

    // Category thresholds: a snack is not-needed while Happiness is high,
    // effective when Happiness dips; a drink targets Energy the same way.
    const happyFull: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { needs: { hunger: 60, happiness: 95, energy: 85 } }) },
    };
    ok(resolveFeed(happyFull, 'kodumi', 'macarons', 100).reason === 'not_needed', 'snack not needed while happy');
    const meh: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { needs: { hunger: 60, happiness: 70, energy: 95 } }) },
    };
    ok(resolveFeed(meh, 'kodumi', 'macarons', 100).effective, 'snack effective when Happiness below threshold');
    const rested: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { needs: { hunger: 60, happiness: 85, energy: 95 } }) },
    };
    ok(resolveFeed(rested, 'kodumi', 'hot-cocoa', 100).reason === 'not_needed', 'drink not needed while rested');
  }
  {
    // Feed applies ALL targeted effects + GP and ticks the routine Feed task
    // (start hunger at 60 so +18 stays inside the bar).
    const data: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { needs: { hunger: 60, happiness: 85, energy: 85 } }) },
    };
    const next = applyFeed(data, 'kodumi', 'rice-ball', NOON);
    approx(careOf(next, 'kodumi').needs.hunger, 60 + (FOODS['rice-ball'].effects.hunger ?? 0), 'feed restores hunger');
    eq(careOf(next, 'kodumi').needs.happiness, 85, 'meal does not touch happiness');
    eq(careOf(next, 'kodumi').growthPoints, FOODS['rice-ball'].gp, 'feed grants GP');
    eq(careOf(next, 'kodumi').today.feeds, 1, 'feed counter incremented');
    ok(next.routine.done.feed, 'routine Feed task ticks');
    eq(careOf(next, 'kodumi').careDays, 1, 'first care action starts a care day');
    // Snack applies happiness (+ a little hunger) and drink applies energy.
    const snackData: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { needs: { hunger: 60, happiness: 60, energy: 50 } }) },
    };
    const snacked = applyFeed(snackData, 'kodumi', 'macarons', NOON + 1);
    approx(careOf(snacked, 'kodumi').needs.happiness, 60 + (FOODS['macarons'].effects.happiness ?? 0), 'snack restores happiness');
    approx(careOf(snacked, 'kodumi').needs.hunger, 60 + (FOODS['macarons'].effects.hunger ?? 0), 'snack tops a little hunger');
    const drunk = applyFeed(snackData, 'kodumi', 'lemonade', NOON + 1);
    approx(careOf(drunk, 'kodumi').needs.energy, 50 + (FOODS['lemonade'].effects.energy ?? 0), 'drink restores energy');
    // Overflow clamps at the bar top.
    const next2 = applyFeed(next, 'kodumi', 'spirit-fruit', NOON + 1);
    eq(careOf(next2, 'kodumi').needs.hunger, 100, 'hunger clamps at 100');
  }
  {
    const source = defaultCareData(NOON);
    const snapshot = JSON.stringify(source);
    applyFeed(source, 'kodumi', 'rice-ball', NOON);
    applyPlay(source, 'kodumi', NOON);
    eq(JSON.stringify(source), snapshot, 'engine functions never mutate their inputs');
  }

  // --- GP caps ------------------------------------------------------------------
  {
    let data = defaultCareData(NOON);
    // 4 feeds: first 3 grant GP, the 4th grants none (but still feeds).
    for (let i = 0; i < 4; i += 1) data = applyFeed(data, 'kodumi', 'spirit-fruit', NOON + i);
    const care = careOf(data, 'kodumi');
    eq(care.growthPoints, FOODS['spirit-fruit'].gp * DAILY_ACTION_CAPS.feeds, 'feed GP capped at 3/day');
    eq(care.today.feeds, 4, 'feeds beyond the cap still count as feeds');
    let data2 = defaultCareData(NOON);
    for (let i = 0; i < 4; i += 1) data2 = applyPlay(data2, 'kodumi', NOON + i);
    eq(careOf(data2, 'kodumi').growthPoints, 6 * DAILY_ACTION_CAPS.plays, 'play GP capped at 3/day');
    eq(careOf(data2, 'kodumi').today.plays, 4, 'plays beyond the cap still count');
    eq(GP_DAILY_CAP, 3 * 10 + 3 * 6 + 2 * 5 + 12, 'daily GP cap equals one perfect day');
  }
  {
    // Perfect day hits exactly the cap (58 action GP + 12 routine).
    let data = defaultCareData(NOON);
    for (let i = 0; i < 3; i += 1) data = applyFeed(data, 'kodumi', 'spirit-fruit', NOON + i);
    for (let i = 0; i < 3; i += 1) data = applyPlay(data, 'kodumi', NOON + 10 + i);
    data = toggleSleep(data, 'kodumi', NOON + 20).data;
    data = toggleSleep(data, 'kodumi', NOON + 50_000).data; // 30s nap #1
    data = toggleSleep(data, 'kodumi', NOON + 60_000).data;
    data = toggleSleep(data, 'kodumi', NOON + 90_000).data; // 30s nap #2
    const claimed = claimRoutine(data, 'kodumi', NOON + 100_000);
    ok(claimed.result.effective, 'full routine claims');
    eq(careOf(claimed.data, 'kodumi').growthPoints, GP_DAILY_CAP, 'perfect day lands exactly on the daily GP cap');
    eq(claimed.result.reward, 20, 'base routine reward is 20');
    eq(careOf(claimed.data, 'kodumi').careDays, 1, 'one perfect day = one care day');
  }

  // --- Play resolution ------------------------------------------------------------
  {
    const tired: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { needs: { hunger: 85, happiness: 85, energy: 5 } }) },
    };
    ok(resolvePlay(tired, 'kodumi').reason === 'too_tired', 'play blocked when too tired');
    const content: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { needs: { hunger: 85, happiness: 95, energy: 85 } }) },
    };
    ok(resolvePlay(content, 'kodumi').reason === 'too_happy', 'play blocked when already happy');
    ok(resolvePlay(defaultCareData(NOON), 'kodumi').effective, 'play effective on default needs');
    const asleep: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { sleeping: true }) },
    };
    ok(resolvePlay(asleep, 'kodumi').reason === 'sleeping', 'play blocked while asleep');
    const next = applyPlay(defaultCareData(NOON), 'kodumi', NOON);
    eq(careOf(next, 'kodumi').needs.happiness, 100, 'play restores happiness (clamped at bar top)');
    approx(careOf(next, 'kodumi').needs.energy, 85 - 10, 'play costs energy');
    ok(next.routine.done.play, 'routine Play task ticks');
    // Mid-bar happiness gains stay exact.
    const mid: CareData = {
      ...defaultCareData(NOON),
      companions: { kodumi: fixtureCare(NOON, { needs: { hunger: 85, happiness: 60, energy: 85 } }) },
    };
    approx(careOf(applyPlay(mid, 'kodumi', NOON), 'kodumi').needs.happiness, 82, 'play restores +22 happiness');
  }

  // --- Nap duration ---------------------------------------------------------------
  {
    let data = defaultCareData(NOON);
    data = toggleSleep(data, 'kodumi', NOON).data;
    ok(careOf(data, 'kodumi').sleeping, 'sleep toggle puts the companion to sleep');
    const shortWake = toggleSleep(data, 'kodumi', NOON + 5_000); // 5s nap
    ok(!shortWake.result.napCounted && shortWake.result.gpGranted === 0, 'short nap grants nothing');
    ok(!shortWake.data.routine.done.sleep, 'short nap does not tick routine');
    ok(!careOf(shortWake.data, 'kodumi').sleeping, 'short wake returns to awake');
    // Fall asleep again, then wake after 30s -> counted.
    const asleep2 = toggleSleep(shortWake.data, 'kodumi', NOON + 10_000).data;
    const long = toggleSleep(asleep2, 'kodumi', NOON + 40_000); // 30s nap
    ok(long.result.napCounted && long.result.gpGranted === 5, '30s nap counts (GP + routine)');
    ok(long.data.routine.done.sleep, 'long nap ticks the routine Nap task');
    // Third counted nap of the day grants no GP (cap 2).
    const asleep3 = toggleSleep(long.data, 'kodumi', NOON + 50_000).data;
    const third = toggleSleep(asleep3, 'kodumi', NOON + 80_000);
    ok(!third.result.napCounted, 'third nap of the day grants no GP');
    eq(careOf(third.data, 'kodumi').growthPoints, 5, 'sleep GP capped at 2/day (one counted nap so far)');
  }

  // --- Auto-wake at full Energy (10-minute sleep) ---------------------------------
  {
    // Energy 0 companion falls asleep; SLEEP_ENERGY_PER_HOUR = 60 (10/min)
    // means 0 -> 100 takes exactly 10 minutes. The tick wakes it, counts the
    // nap (>= 20s), and ticks the routine Nap task.
    const start = defaultCareData(NOON);
    const seeded: CareData = {
      ...start,
      companions: { kodumi: { ...fixtureCare(NOON), needs: { hunger: 60, happiness: 60, energy: 0 }, sleeping: true, sleepStartedAt: NOON } },
    };
    const tenMin = tickCareData(seeded, 'kodumi', NOON + 10 * 60_000);
    const woken = careOf(tenMin.data, 'kodumi');
    ok(!woken.sleeping, 'tick auto-wakes at full Energy');
    eq(woken.needs.energy, 100, 'auto-wake leaves Energy at 100');
    eq(woken.sleepStartedAt, null, 'auto-wake clears sleepStartedAt');
    ok(tenMin.data.routine.done.sleep, 'auto-wake counts the nap for the routine');
    eq(woken.growthPoints, 5, 'auto-wake grants the nap GP (>= min nap, under daily cap)');

    // Timestamp-based: sleep completed while the app was CLOSED resolves on
    // the first tick after reopening (same call, one big time jump).
    const closed = defaultCareData(NOON);
    const seededClosed: CareData = {
      ...closed,
      companions: { kodumi: { ...fixtureCare(NOON), needs: { hunger: 60, happiness: 60, energy: 5 }, sleeping: true, sleepStartedAt: NOON } },
    };
    const reopened = tickCareData(seededClosed, 'kodumi', NOON + 9.5 * 60_000);
    const r = careOf(reopened.data, 'kodumi');
    approx(r.needs.energy, 100, 'app-closed sleep restores to 100 on reopen (timestamp math)');
    ok(!r.sleeping, 'companion auto-wakes on the reopen tick');

    // Not-full Energy: stays asleep.
    const mid = tickCareData(seeded, 'kodumi', NOON + 5 * 60_000);
    ok(careOf(mid.data, 'kodumi').sleeping, 'Energy 50 after 5 min -> still sleeping');
    approx(careOf(mid.data, 'kodumi').needs.energy, 50, '5 minutes of sleep restores 50 Energy');

    // wakeIfRested direct: awake companion untouched.
    const awake = defaultCareData(NOON);
    eq(wakeIfRested(awake, 'kodumi', NOON).woke, false, 'wakeIfRested ignores awake companions');
    eq(wakeIfRested(seeded, null, NOON).woke, false, 'wakeIfRested without equipped is a no-op');
  }

  // --- Pet cap ------------------------------------------------------------------
  {
    let data = defaultCareData(NOON);
    for (let i = 0; i < 6; i += 1) data = applyPet(data, 'kodumi', NOON + i);
    ok(resolvePet(data, 'kodumi', NOON + 1_000).effective === false, '6 pets applied -> window full');
    ok(resolvePet(data, 'kodumi', NOON + 1_000).reason === 'pet_limit', '7th pet in a minute is capped');
    ok(resolvePet(data, 'kodumi', NOON + 61_000).effective, 'pet cap resets after a minute');
    // Happiness cap check: 6 pets x +2.
    approx(careOf(data, 'kodumi').needs.happiness, 85 + 6 * 2, 'pets add capped happiness');
    eq(careOf(data, 'kodumi').growthPoints, 0, 'pets never grant growth points');
  }

  // --- Mood -----------------------------------------------------------------------
  {
    eq(computeMood({ hunger: 85, happiness: 85, energy: 85 }, false).mood, 'happy', 'full needs -> happy');
    eq(computeMood({ hunger: 85, happiness: 85, energy: 85 }, true).mood, 'sleeping', 'sleeping wins');
    const sad = computeMood({ hunger: 20, happiness: 85, energy: 85 }, false);
    eq(sad.mood, 'sad', 'low need -> sad');
    eq(sad.lowest, 'hunger', 'sad reports the lowest need');
    eq(computeMood({ hunger: 50, happiness: 50, energy: 50 }, false).mood, 'idle', 'mid needs -> idle');
  }

  // --- Day rollover + streak ---------------------------------------------------------
  {
    const today = localDateKey(NOON);
    const data = defaultCareData(NOON);
    eq(data.routine.date, today, 'fresh routine belongs to today');
    const yesterday = previousDateKey(NOON);
    const stale: CareData = {
      ...data,
      routine: { date: yesterday, done: { feed: true, play: true, sleep: true }, claimed: false },
      careStreak: { current: 4, best: 9, lastCompletedDate: yesterday },
      companions: {
        kodumi: fixtureCare(NOON, {
          today: { date: yesterday, feeds: 3, plays: 3, sleeps: 2, gpToday: 70 },
        }),
      },
    };
    const rolled = rolloverDaily(stale, NOON);
    eq(rolled.data.routine.date, today, 'rollover resets the routine date');
    ok(
      !rolled.data.routine.done.feed && !rolled.data.routine.done.play && !rolled.data.routine.done.sleep,
      'rollover clears the tasks',
    );
    ok(!rolled.data.routine.claimed, 'rollover clears claimed');
    eq(rolled.data.careStreak.current, 4, 'streak survives when yesterday was completed');
    eq(rolled.data.companions.kodumi.today.feeds, 0, 'daily counters reset');
    // Yesterday NOT completed -> streak breaks.
    const missed: CareData = {
      ...stale,
      careStreak: { current: 4, best: 9, lastCompletedDate: previousDateKey(NOON - 2 * DAY) },
    };
    const rolledMissed = rolloverDaily(missed, NOON);
    eq(rolledMissed.data.careStreak.current, 0, 'missing a full day resets the streak');
    eq(rolledMissed.data.careStreak.best, 9, 'best streak is kept');
    const ticked = tickCareData(stale, 'kodumi', NOON);
    eq(ticked.data.companions.kodumi.today.gpToday, 0, 'tick resets stale gpToday');
  }

  // --- Streak claim sequence -----------------------------------------------------------
  {
    // Day 1: complete + claim -> streak 1.
    let data = defaultCareData(NOON - DAY);
    data = applyFeed(data, 'kodumi', 'rice-ball', NOON - DAY);
    data = applyPlay(data, 'kodumi', NOON - DAY + 1_000);
    data = toggleSleep(data, 'kodumi', NOON - DAY + 2_000).data;
    data = toggleSleep(data, 'kodumi', NOON - DAY + 32_000).data;
    const claim1 = claimRoutine(data, 'kodumi', NOON - DAY + 33_000);
    ok(claim1.result.effective && claim1.result.streak === 1, 'first claim starts streak at 1');
    eq(claim1.data.careStreak.lastCompletedDate, localDateKey(NOON - DAY), 'claim records the day');
    // Idempotent: claiming again the same day changes nothing.
    const claimAgain = claimRoutine(claim1.data, 'kodumi', NOON - DAY + 34_000);
    ok(!claimAgain.result.effective && claimAgain.result.reason === 'already_claimed', 'double claim rejected');
    eq(claimAgain.result.reward, 0, 'double claim pays nothing');
    // Day 2 (next local day): streak 2.
    const rolled2 = rolloverDaily(claim1.data, NOON);
    ok(!rolled2.data.routine.claimed, 'new day allows a new claim');
    let data2 = rolled2.data;
    data2 = applyFeed(data2, 'kodumi', 'rice-ball', NOON);
    data2 = applyPlay(data2, 'kodumi', NOON + 1_000);
    data2 = toggleSleep(data2, 'kodumi', NOON + 2_000).data;
    data2 = toggleSleep(data2, 'kodumi', NOON + 32_000).data;
    const claim2 = claimRoutine(data2, 'kodumi', NOON + 33_000);
    ok(claim2.result.effective && claim2.result.streak === 2, 'next-day claim extends the streak');
    // Milestone: streak 3 pays +30.
    let data3 = rolloverDaily(claim2.data, NOON + DAY).data;
    data3 = applyFeed(data3, 'kodumi', 'rice-ball', NOON + DAY);
    data3 = applyPlay(data3, 'kodumi', NOON + DAY + 1_000);
    data3 = toggleSleep(data3, 'kodumi', NOON + DAY + 2_000).data;
    data3 = toggleSleep(data3, 'kodumi', NOON + DAY + 32_000).data;
    const claim3 = claimRoutine(data3, 'kodumi', NOON + DAY + 33_000);
    ok(claim3.result.streak === 3, 'streak reaches 3');
    eq(claim3.result.streakMilestoneBonus, STREAK_MILESTONE_REWARDS[3], 'streak 3 milestone bonus');
    eq(claim3.result.reward, 20 + STREAK_MILESTONE_REWARDS[3], 'milestone claim reward total');
  }

  // --- Incomplete claim -------------------------------------------------------------
  {
    const outcome = claimRoutine(defaultCareData(NOON), 'kodumi', NOON);
    ok(!outcome.result.effective && outcome.result.reason === 'incomplete', 'incomplete routine cannot be claimed');
  }

  // --- Evolution gating -----------------------------------------------------------------
  {
    const data = defaultCareData(NOON);
    const base = fixtureCare(NOON);
    const notReady: CompanionCare = {
      ...base,
      growthPoints: STAGE_THRESHOLDS.baby.gp,
      careDays: STAGE_THRESHOLDS.baby.days - 1,
    };
    ok(!canEvolve(notReady), 'evolution gated on care days');
    const noPoints: CompanionCare = {
      ...base,
      growthPoints: STAGE_THRESHOLDS.baby.gp - 1,
      careDays: STAGE_THRESHOLDS.baby.days,
    };
    ok(!canEvolve(noPoints), 'evolution gated on growth points');
    const ready: CompanionCare = {
      ...base,
      growthPoints: STAGE_THRESHOLDS.baby.gp,
      careDays: STAGE_THRESHOLDS.baby.days,
    };
    ok(canEvolve(ready), 'both requirements met -> canEvolve');
    const evolved = applyEvolve({ ...data, companions: { kodumi: ready } }, 'kodumi', NOON);
    ok(evolved.effective && evolved.stage === 'teen', 'evolve advances baby -> teen');
    eq(careOf(evolved.data, 'kodumi').growthPoints, ready.growthPoints, 'points carry over after evolving');
    ok(!canEvolve(careOf(evolved.data, 'kodumi')), 'teen needs the next threshold');
    const maxed = applyEvolve(
      { ...data, companions: { kodumi: { ...base, stage: 'max', growthPoints: 99_999, careDays: 999 } } },
      'kodumi',
      NOON,
    );
    ok(!maxed.effective && maxed.reason === 'max_stage', 'max stage cannot evolve');
    // Fast-forward check: GP alone without care days can never jump stages.
    const cheat: CompanionCare = { ...base, growthPoints: STAGE_THRESHOLDS.adult.gp, careDays: 1 };
    ok(!canEvolve(cheat), 'one-day marathon cannot skip to adult');
    eq(stageProgress(ready).gpTarget, STAGE_THRESHOLDS.baby.gp, 'stageProgress reports the stage target');
  }

  return failures;
}

// Standalone runner (bun / node type stripping). In-app runs call
// runCareEngineTests() directly; Metro never treats this module as main.
const isDirectRun =
  typeof process !== 'undefined' &&
  typeof (import.meta as { main?: boolean }).main === 'boolean' &&
  (import.meta as { main?: boolean }).main;

if (isDirectRun) {
  const found = runCareEngineTests();
  if (found.length) {
    console.error(`care engine tests FAILED (${found.length}/${found.length + passed}):`);
    for (const f of found) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`care engine tests: all ${passed} assertions passed`);
  }
}
