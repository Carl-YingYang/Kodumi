/**
 * Care engine — PURE functions only (no React, no RN, no storage). Every
 * function takes the full state and an explicit `now` timestamp and returns
 * new state, so the whole system is deterministic and testable.
 *
 * Invariants:
 *  - Needs decay ONLY while the companion is equipped (unequipped = resting,
 *    frozen). Decay is computed from timestamps (lastTickAt -> now), never
 *    from background timers.
 *  - Clock moved back (now < lastTickAt): the tick is skipped entirely.
 *  - Day rollover uses the LOCAL date string; the routine and per-day
 *    counters reset on a new local day, and the streak resets when the day
 *    before today was not completed.
 *  - Neglect has no penalty: decay floors at ABSENCE_FLOOR; perks and growth
 *    are never reduced.
 *  - No function mutates its inputs; state updates always produce new objects
 *    so React and persistence see real changes.
 */
import {
  ABSENCE_FLOOR,
  DAILY_ACTION_CAPS,
  DECAY_PER_HOUR,
  DEFAULT_NEEDS,
  FEED_ENERGY_THRESHOLD,
  FEED_HAPPINESS_THRESHOLD,
  FEED_HUNGER_THRESHOLD,
  FOODS,
  GP_DAILY_CAP,
  GP_PLAY,
  GP_ROUTINE,
  GP_SLEEP,
  NEED_HAPPY_THRESHOLD,
  NEED_LOW_THRESHOLD,
  PET_HAPPINESS,
  PET_MAX_PER_WINDOW,
  PET_WINDOW_MS,
  PLAY_ENERGY_COST,
  PLAY_ENERGY_MIN,
  PLAY_HAPPINESS_RESTORE,
  PLAY_HAPPINESS_THRESHOLD,
  PLAY_HUNGER_COST,
  ROUTINE_REWARD,
  SLEEP_DECAY_FACTOR,
  SLEEP_ENERGY_PER_HOUR,
  SLEEP_MIN_NAP_MS,
  STAGE_ORDER,
  STAGE_THRESHOLDS,
  STREAK_MILESTONE_REWARDS,
} from './careConstants';
import type { FoodDef } from './careConstants';
import type {
  CareData,
  CareNeeds,
  ClaimResult,
  CompanionCare,
  EvolveResult,
  FeedId,
  FeedResult,
  MoodResult,
  NeedKey,
  PetResult,
  PlayResult,
  SleepResult,
} from './careTypes';

// ---------------------------------------------------------------------------
// Local date helpers (device-local timezone; the day key drives routine,
// counters, care days and streaks).
// ---------------------------------------------------------------------------

/** "YYYY-MM-DD" for a timestamp in the device's local timezone. */
export function localDateKey(ms: number): string {
  const d = new Date(ms);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/** The local date key of "yesterday" relative to `ms` (DST-safe via setDate). */
export function previousDateKey(ms: number): string {
  const d = new Date(ms);
  d.setDate(d.getDate() - 1);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

// ---------------------------------------------------------------------------
// Factories + lazy companion creation
// ---------------------------------------------------------------------------

export function defaultCareData(now: number = Date.now()): CareData {
  return {
    v: 1,
    companions: {},
    routine: { date: localDateKey(now), done: { feed: false, play: false, sleep: false }, claimed: false },
    careStreak: { current: 0, best: 0, lastCompletedDate: null },
  };
}

export function defaultCompanionCare(now: number): CompanionCare {
  return {
    stage: 'baby',
    growthPoints: 0,
    careDays: 0,
    lastCareDate: null,
    needs: { ...DEFAULT_NEEDS },
    lastTickAt: now,
    sleeping: false,
    sleepStartedAt: null,
    today: { date: localDateKey(now), feeds: 0, plays: 0, sleeps: 0, gpToday: 0 },
    petWindowStart: null,
    petsInWindow: 0,
  };
}

/**
 * Returns the entry for `companionId` and the data with that entry inserted
 * (created with safe defaults when absent). Non-mutating.
 */
export function ensureCompanionEntry(data: CareData, companionId: string, now: number): { data: CareData; care: CompanionCare } {
  const existing = data.companions[companionId];
  if (existing) return { data, care: existing };
  const fresh = defaultCompanionCare(now);
  return { data: { ...data, companions: { ...data.companions, [companionId]: fresh } }, care: fresh };
}

// ---------------------------------------------------------------------------
// Small pure helpers
// ---------------------------------------------------------------------------

function clampNeed(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/** One-decimal rounding keeps floats stable across repeated JSON round-trips. */
function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Applies a decay LOSS with the absence floor: at most (value - floor) can be
 * lost, so a long absence never drags a need below ABSENCE_FLOOR. Values that
 * are already below the floor (e.g. Energy spent by playing) stay untouched.
 */
function applyLoss(value: number, loss: number): number {
  if (loss <= 0) return value;
  const lossable = Math.max(0, value - ABSENCE_FLOOR);
  return value - Math.min(loss, lossable);
}

/**
 * Returns a CLONE of the companion entry whose per-day counters belong to
 * `today` (stale counters reset). All mutations below happen on clones.
 */
function withToday(care: CompanionCare, today: string): CompanionCare {
  if (care.today.date === today) {
    return { ...care, today: { ...care.today } };
  }
  return {
    ...care,
    today: { date: today, feeds: 0, plays: 0, sleeps: 0, gpToday: 0 },
    petWindowStart: null,
    petsInWindow: 0,
  };
}

/** Grants GP with the daily cap; returns the amount actually granted. */
function grantGp(care: CompanionCare, amount: number): number {
  const room = Math.max(0, GP_DAILY_CAP - care.today.gpToday);
  const granted = Math.min(Math.max(0, Math.round(amount)), room);
  care.today.gpToday += granted;
  care.growthPoints += granted;
  return granted;
}

/** Marks today as a care day when it is the first effective action of the day. */
function markCareDay(care: CompanionCare, today: string): void {
  if (care.lastCareDate !== today) {
    care.careDays += 1;
    care.lastCareDate = today;
  }
}

function commitCompanion(data: CareData, companionId: string, care: CompanionCare, routine?: CareData['routine']): CareData {
  return {
    ...data,
    companions: { ...data.companions, [companionId]: care },
    routine: routine ?? data.routine,
  };
}

// ---------------------------------------------------------------------------
// Decay + tick
// ---------------------------------------------------------------------------

export interface DecayOutcome {
  needs: CareNeeds;
  changed: boolean;
}

/**
 * Needs decay for one companion over `now - lastTickAt`.
 * Clock safety: `now < lastTickAt` (clock moved back) -> nothing happens.
 */
export function decayNeeds(
  needs: CareNeeds,
  lastTickAt: number | null,
  now: number,
  sleeping: boolean,
): DecayOutcome {
  if (lastTickAt === null || now <= lastTickAt) {
    return { needs, changed: false };
  }
  const hours = (now - lastTickAt) / 3_600_000;
  const factor = sleeping ? SLEEP_DECAY_FACTOR : 1;
  const hunger = applyLoss(needs.hunger, DECAY_PER_HOUR.hunger * factor * hours);
  const happiness = applyLoss(needs.happiness, DECAY_PER_HOUR.happiness * factor * hours);
  const energyRaw = sleeping
    ? needs.energy + SLEEP_ENERGY_PER_HOUR * hours
    : applyLoss(needs.energy, DECAY_PER_HOUR.energy * hours);
  const next = {
    hunger: round1(clampNeed(hunger)),
    happiness: round1(clampNeed(happiness)),
    energy: round1(clampNeed(energyRaw)),
  };
  const changed =
    next.hunger !== needs.hunger || next.happiness !== needs.happiness || next.energy !== needs.energy;
  return { needs: changed ? next : needs, changed };
}

export interface TickOutcome {
  data: CareData;
  changed: boolean;
}

/**
 * One care tick: day rollover (routine/counters/streak) + needs decay for the
 * EQUIPPED companion only + AUTO-WAKE when a sleeping companion's Energy
 * reaches 100 (timestamp-based, so sleep that completed while the app was
 * closed resolves on the next tick/foreground). Safe to call freely
 * (idempotent for the same `now`).
 */
export function tickCareData(data: CareData, equippedId: string | null, now: number): TickOutcome {
  // 1) Local-day rollover (routine reset, streak break check, counter reset).
  const rolled = rolloverDaily(data, now);
  let companions = rolled.data.companions;
  let changed = rolled.changed;

  // 2) Decay only the equipped companion; resting companions stay frozen.
  if (equippedId) {
    const entry = companions[equippedId] ?? defaultCompanionCare(now);
    const decayed = decayNeeds(entry.needs, entry.lastTickAt, now, entry.sleeping);
    const needs = decayed.changed ? decayed.needs : entry.needs;

    // 3) Auto-wake at full Energy (same pure wake path as a manual wake:
    //    nap counting, GP cap, routine task). SLEEP_ENERGY_PER_HOUR = 10
    //    Energy/min means a 0->100 sleep takes 10 minutes. Checked BEFORE
    //    the commit condition: a full bar ends the sleep even when the
    //    decay produced no numeric delta.
    if (entry.sleeping && needs.energy >= 100) {
      const wake = applyWake(rolled.data, equippedId, { ...entry, needs, lastTickAt: now }, now);
      return { data: wake.data, changed: true };
    }

    if (decayed.changed || entry.lastTickAt !== now) {
      companions = {
        ...companions,
        [equippedId]: { ...entry, needs, lastTickAt: now },
      };
      changed = true;
    }
  }

  return { data: { ...rolled.data, companions }, changed };
}

/**
 * Local-day rollover: resets the routine and per-companion counters on a new
 * local day, and breaks the streak when the day before today was NOT completed.
 * Handles multi-day gaps in one jump (closed the app for 3 days -> open today).
 */
export function rolloverDaily(data: CareData, now: number): TickOutcome {
  const today = localDateKey(now);
  const yesterday = previousDateKey(now);
  let changed = false;
  let companions = data.companions;
  let routine = data.routine;
  let careStreak = data.careStreak;

  if (routine.date !== today) {
    // Streak break: the day before today was not completed (and today is not
    // completed yet either). Best streak is kept; nothing else is lost.
    const last = careStreak.lastCompletedDate;
    if (careStreak.current !== 0 && last !== yesterday && last !== today) {
      careStreak = { ...careStreak, current: 0 };
      changed = true;
    }
    routine = { date: today, done: { feed: false, play: false, sleep: false }, claimed: false };
    changed = true;
  }

  for (const [id, care] of Object.entries(companions)) {
    if (care.today.date !== today) {
      companions = {
        ...companions,
        [id]: {
          ...care,
          today: { date: today, feeds: 0, plays: 0, sleeps: 0, gpToday: 0 },
          // A stale pet window resets with the day (it is short-lived anyway).
          petWindowStart: null,
          petsInWindow: 0,
        },
      };
      changed = true;
    }
  }

  return { data: { ...data, companions, routine, careStreak }, changed };
}

// ---------------------------------------------------------------------------
// Mood
// ---------------------------------------------------------------------------

/**
 * computeMood(needs, sleeping): drives the room's expressions and thought
 * bubbles. Sleeping wins; otherwise the LOWEST need below the low threshold
 * reads as sad; all needs above the happy threshold read as happy; idle else.
 */
export function computeMood(needs: CareNeeds, sleeping: boolean): MoodResult {
  if (sleeping) return { mood: 'sleeping' };
  const entries: [NeedKey, number][] = [
    ['hunger', needs.hunger],
    ['happiness', needs.happiness],
    ['energy', needs.energy],
  ];
  const lowest = entries.reduce((a, b) => (b[1] < a[1] ? b : a));
  if (lowest[1] <= NEED_LOW_THRESHOLD) return { mood: 'sad', lowest: lowest[0] };
  const minimum = Math.min(needs.hunger, needs.happiness, needs.energy);
  if (minimum >= NEED_HAPPY_THRESHOLD) return { mood: 'happy' };
  return { mood: 'idle' };
}

// ---------------------------------------------------------------------------
// Feed
// ---------------------------------------------------------------------------

/**
 * The need a food's CATEGORY gates on (the spec's thresholds: meals and the
 * premium food need Hunger below the threshold, snacks need Happiness below
 * theirs, drinks need Energy below theirs). Bonus effects ride along but do
 * NOT open the gate — a macaron's +5 hunger cannot make it "needed" while
 * the companion is happy.
 */
function gatingNeedOk(food: FoodDef, needs: CareNeeds): boolean {
  switch (food.category) {
    case 'snack':
      return needs.happiness < FEED_HAPPINESS_THRESHOLD;
    case 'drink':
      return needs.energy < FEED_ENERGY_THRESHOLD;
    case 'meal':
    case 'premium':
    default:
      return needs.hunger < FEED_HUNGER_THRESHOLD;
  }
}

/**
 * Resolves a feed WITHOUT mutating state: the category's gating threshold,
 * the per-day feed cap (GP eligibility is applied in applyFeed), the
 * balance check and the cost. The store spends the cost through the market
 * store's atomic spend and only then applies the feed — the balance can
 * never go negative and a "not needed" feed costs nothing.
 */
export function resolveFeed(
  data: CareData,
  equippedId: string | null,
  foodId: FeedId,
  balance: number,
): FeedResult {
  const food = FOODS[foodId];
  const base: FeedResult = { effective: false, cost: food.cost, effects: { ...food.effects }, gpGranted: 0 };
  if (!equippedId) return { ...base, reason: 'no_equipped' };
  const care = data.companions[equippedId];
  if (care && care.sleeping) return { ...base, reason: 'sleeping' };
  const needs = care ? care.needs : DEFAULT_NEEDS;
  if (!gatingNeedOk(food, needs)) return { ...base, reason: 'not_needed' };
  if (food.cost > 0 && balance < food.cost) return { ...base, reason: 'insufficient_inkbits' };
  return { ...base, effective: true };
}

/**
 * Applies an ALREADY-VALIDATED effective feed (the caller must have spent the
 * cost first). Every need the food targets rises (clamped at 100); the first
 * DAILY_ACTION_CAPS.feeds feeds of the day grant GP; the first effective feed
 * ticks the routine's Feed task.
 */
export function applyFeed(data: CareData, equippedId: string, foodId: FeedId, now: number): CareData {
  const today = localDateKey(now);
  const food = FOODS[foodId];
  const prev = data.companions[equippedId] ?? defaultCompanionCare(now);
  const care = withToday(prev, today);
  const feeds = care.today.feeds + 1;
  const eligible = feeds <= DAILY_ACTION_CAPS.feeds;
  const granted = eligible ? grantGp(care, food.gp) : 0;
  void granted;
  care.needs = {
    hunger: food.effects.hunger !== undefined ? round1(clampNeed(care.needs.hunger + food.effects.hunger)) : care.needs.hunger,
    happiness: food.effects.happiness !== undefined ? round1(clampNeed(care.needs.happiness + food.effects.happiness)) : care.needs.happiness,
    energy: food.effects.energy !== undefined ? round1(clampNeed(care.needs.energy + food.effects.energy)) : care.needs.energy,
  };
  care.today = { ...care.today, feeds };
  markCareDay(care, today);
  const routine = { ...data.routine, done: { ...data.routine.done, feed: true } };
  return commitCompanion(data, equippedId, care, routine);
}

// ---------------------------------------------------------------------------
// Play
// ---------------------------------------------------------------------------

/** Resolves a play session: Energy floor, Happiness ceiling, sleeping guard. */
export function resolvePlay(data: CareData, equippedId: string | null): PlayResult {
  if (!equippedId) return { effective: false, gpGranted: 0, reason: 'no_equipped' };
  const care = data.companions[equippedId];
  if (care && care.sleeping) return { effective: false, gpGranted: 0, reason: 'sleeping' };
  const energy = care ? care.needs.energy : DEFAULT_NEEDS.energy;
  const happiness = care ? care.needs.happiness : DEFAULT_NEEDS.happiness;
  if (energy < PLAY_ENERGY_MIN) return { effective: false, gpGranted: 0, reason: 'too_tired' };
  if (happiness >= PLAY_HAPPINESS_THRESHOLD) return { effective: false, gpGranted: 0, reason: 'too_happy' };
  return { effective: true, gpGranted: 0 };
}

/**
 * Applies an ALREADY-VALIDATED effective play: Happiness up, Energy/Hunger
 * slightly down, the first DAILY_ACTION_CAPS.plays sessions grant GP, and the
 * routine's Play task ticks.
 */
export function applyPlay(data: CareData, equippedId: string, now: number): CareData {
  const today = localDateKey(now);
  const prev = data.companions[equippedId] ?? defaultCompanionCare(now);
  const care = withToday(prev, today);
  const plays = care.today.plays + 1;
  const eligible = plays <= DAILY_ACTION_CAPS.plays;
  const granted = eligible ? grantGp(care, GP_PLAY) : 0;
  void granted;
  care.needs = {
    hunger: round1(clampNeed(care.needs.hunger - PLAY_HUNGER_COST)),
    happiness: round1(clampNeed(care.needs.happiness + PLAY_HAPPINESS_RESTORE)),
    energy: round1(clampNeed(care.needs.energy - PLAY_ENERGY_COST)),
  };
  care.today = { ...care.today, plays };
  care.sleeping = false;
  care.sleepStartedAt = null;
  markCareDay(care, today);
  const routine = { ...data.routine, done: { ...data.routine.done, play: true } };
  return commitCompanion(data, equippedId, care, routine);
}

// ---------------------------------------------------------------------------
// Sleep
// ---------------------------------------------------------------------------

/**
 * Sleep toggle. Falling asleep is always allowed (needs keep ticking with the
 * sleep modifiers). Waking counts the nap: after SLEEP_MIN_NAP_MS the nap
 * grants GP (first DAILY_ACTION_CAPS.sleeps naps/day) and ticks the routine's
 * Nap task, so it can never be spammed.
 */
export function toggleSleep(data: CareData, equippedId: string | null, now: number): { data: CareData; result: SleepResult } {
  if (!equippedId) {
    return { data, result: { sleeping: false, napCounted: false, napMs: 0, gpGranted: 0, reason: 'no_equipped' } };
  }
  const today = localDateKey(now);
  const prev = data.companions[equippedId] ?? defaultCompanionCare(now);
  const care = withToday(prev, today);

  if (!care.sleeping) {
    const next: CompanionCare = { ...care, sleeping: true, sleepStartedAt: now };
    return {
      data: commitCompanion(data, equippedId, next),
      result: { sleeping: true, napCounted: false, napMs: 0, gpGranted: 0 },
    };
  }

  const wake = applyWake(data, equippedId, care, now);
  return {
    data: wake.data,
    result: { sleeping: false, napCounted: wake.counted, napMs: wake.napMs, gpGranted: wake.gpGranted },
  };
}

/**
 * AUTO-WAKE: a sleeping companion whose Energy reached 100 wakes up on the
 * next tick/foreground through the SAME pure wake path as a manual wake
 * (nap counting after SLEEP_MIN_NAP_MS, per-day nap caps + GP, the routine's
 * Nap task). Timestamp-based via sleepStartedAt, so sleep that finished
 * while the app was closed resolves correctly. Never called for awake
 * companions; returns the input data untouched when there is nothing to do.
 */
export function wakeIfRested(data: CareData, equippedId: string | null, now: number): { data: CareData; woke: boolean; napCounted: boolean; gpGranted: number } {
  if (!equippedId) return { data, woke: false, napCounted: false, gpGranted: 0 };
  const care = data.companions[equippedId];
  if (!care || !care.sleeping) return { data, woke: false, napCounted: false, gpGranted: 0 };
  if (care.needs.energy < 100) return { data, woke: false, napCounted: false, gpGranted: 0 };
  const wake = applyWake(data, equippedId, care, now);
  return { data: wake.data, woke: true, napCounted: wake.counted, gpGranted: wake.gpGranted };
}

/**
 * Shared wake path for BOTH the manual toggle and the auto-wake: counts the
 * nap after SLEEP_MIN_NAP_MS (first DAILY_ACTION_CAPS.sleeps naps/day grant
 * GP), ticks the routine's Nap task when counted, marks the care day, and
 * clears the sleeping flags. Operates on a withToday clone; never mutates
 * the caller's entry.
 */
function applyWake(data: CareData, equippedId: string, care: CompanionCare, now: number): { data: CareData; counted: boolean; napMs: number; gpGranted: number } {
  const today = localDateKey(now);
  const withDay = withToday(care, today);
  const napMs = Math.max(0, now - (withDay.sleepStartedAt ?? now));
  const sleeps = withDay.today.sleeps + 1;
  const counted = napMs >= SLEEP_MIN_NAP_MS && sleeps <= DAILY_ACTION_CAPS.sleeps;
  const granted = counted ? grantGp(withDay, GP_SLEEP) : 0;
  withDay.sleeping = false;
  withDay.sleepStartedAt = null;
  withDay.today = { ...withDay.today, sleeps };
  if (counted) markCareDay(withDay, today);
  const routine = counted ? { ...data.routine, done: { ...data.routine.done, sleep: true } } : data.routine;
  return {
    data: commitCompanion(data, equippedId, withDay, routine),
    counted,
    napMs,
    gpGranted: granted,
  };
}

// ---------------------------------------------------------------------------
// Pet
// ---------------------------------------------------------------------------

/** Resolves a pet: disabled while sleeping, capped to PET_MAX_PER_WINDOW/min. */
export function resolvePet(data: CareData, equippedId: string | null, now: number): PetResult {
  if (!equippedId) return { effective: false, reason: 'no_equipped' };
  const care = data.companions[equippedId];
  if (care && care.sleeping) return { effective: false, reason: 'sleeping' };
  if (
    care &&
    care.petWindowStart !== null &&
    now - care.petWindowStart < PET_WINDOW_MS &&
    care.petsInWindow >= PET_MAX_PER_WINDOW
  ) {
    return { effective: false, reason: 'pet_limit' };
  }
  return { effective: true };
}

/** Applies an ALREADY-VALIDATED pet: a little Happiness, NO growth points. */
export function applyPet(data: CareData, equippedId: string, now: number): CareData {
  const prev = data.companions[equippedId] ?? defaultCompanionCare(now);
  const care: CompanionCare = { ...prev, needs: { ...prev.needs } };
  const inWindow = care.petWindowStart !== null && now - care.petWindowStart < PET_WINDOW_MS;
  care.petWindowStart = inWindow ? care.petWindowStart : now;
  care.petsInWindow = inWindow ? care.petsInWindow + 1 : 1;
  care.needs = { ...care.needs, happiness: round1(clampNeed(care.needs.happiness + PET_HAPPINESS)) };
  return commitCompanion(data, equippedId, care);
}

// ---------------------------------------------------------------------------
// Daily routine claim
// ---------------------------------------------------------------------------

/**
 * Claims the daily routine when all 3 tasks are done. IDEMPOTENT: the
 * `claimed` flag makes double taps and app restarts harmless. Streak: a claim
 * the day after the last claim extends the streak, any other gap restarts it
 * at 1 (rollover already broke it to 0). Streak milestone bonuses pay out on
 * the exact milestone day (3/7/14/30).
 */
export function claimRoutine(data: CareData, equippedId: string | null, now: number): { data: CareData; result: ClaimResult } {
  const fail = (reason: ClaimResult['reason']): { data: CareData; result: ClaimResult } => ({
    data,
    result: {
      effective: false,
      reason,
      reward: 0,
      streakMilestoneBonus: 0,
      streak: data.careStreak.current,
      gpGranted: 0,
    },
  });
  if (data.routine.claimed) return fail('already_claimed');
  const allDone = data.routine.done.feed && data.routine.done.play && data.routine.done.sleep;
  if (!allDone) return fail('incomplete');
  if (!equippedId) return fail('no_equipped');

  const today = localDateKey(now);
  const streak =
    data.careStreak.lastCompletedDate === previousDateKey(now) ? data.careStreak.current + 1 : 1;
  const best = Math.max(data.careStreak.best, streak);
  const milestoneBonus = STREAK_MILESTONE_REWARDS[streak] ?? 0;
  const reward = ROUTINE_REWARD + milestoneBonus;

  // The routine bonus also feeds growth (and counts as a care day).
  const prev = data.companions[equippedId] ?? defaultCompanionCare(now);
  const care = withToday(prev, today);
  const granted = grantGp(care, GP_ROUTINE);
  void granted;
  markCareDay(care, today);

  return {
    data: {
      ...commitCompanion(data, equippedId, care),
      routine: { ...data.routine, claimed: true },
      careStreak: { current: streak, best, lastCompletedDate: today },
    },
    result: { effective: true, reward, streakMilestoneBonus: milestoneBonus, streak, gpGranted: granted },
  };
}

// ---------------------------------------------------------------------------
// Evolution
// ---------------------------------------------------------------------------

/** Pure gate: the NEXT stage requires BOTH lifetime GP and distinct care days. */
export function canEvolve(care: CompanionCare): boolean {
  if (care.stage === 'max') return false;
  const threshold = STAGE_THRESHOLDS[care.stage];
  return care.growthPoints >= threshold.gp && care.careDays >= threshold.days;
}

/** Targets for the growth progress UI ("x/y GP", "n/m care days"). */
export function stageProgress(care: CompanionCare): { gpTarget: number; daysTarget: number; gpCurrent: number } {
  const threshold = care.stage === 'max' ? STAGE_THRESHOLDS.adult : STAGE_THRESHOLDS[care.stage];
  return { gpTarget: threshold.gp, daysTarget: threshold.days, gpCurrent: care.growthPoints };
}

/**
 * Player-triggered evolution (the "Evolve" button): stage++, points and care
 * days carry over (thresholds are absolute). Never called automatically.
 */
export function applyEvolve(data: CareData, equippedId: string | null, now: number): EvolveResult & { data: CareData } {
  if (!equippedId) {
    return { effective: false, reason: 'no_equipped', stage: 'baby', data };
  }
  const care = data.companions[equippedId] ?? defaultCompanionCare(now);
  if (care.stage === 'max') return { effective: false, reason: 'max_stage', stage: care.stage, data };
  if (!canEvolve(care)) return { effective: false, reason: 'not_ready', stage: care.stage, data };
  const stage = STAGE_ORDER[Math.min(STAGE_ORDER.length - 1, STAGE_ORDER.indexOf(care.stage) + 1)];
  return {
    effective: true,
    stage,
    data: { ...data, companions: { ...data.companions, [equippedId]: { ...care, stage } } },
  };
}
