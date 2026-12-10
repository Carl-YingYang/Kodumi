/**
 * Companion care constants — every rate, threshold and reward in one place.
 *
 * LOCAL PROTOTYPE NOTE: all time math uses the device clock and the device's
 * local timezone. The system can be gamed by changing the device clock (a
 * "future" tick grants decay-capped state as designed; care days and streaks
 * follow the local date string). No backend, no notifications.
 *
 * Tuning philosophy:
 *  - Neglect has NO penalty: a neglected companion just looks sad. Perks and
 *    growth are never reduced or paused by neglect; there is no death.
 *  - Decay is gentle (a full bar takes ~12h to reach ~30) and capped after a
 *    long absence, so returning is never hopeless.
 *  - Growth is tuned to take WEEKS, not minutes: daily caps + care-day gates.
 */
import type { FeedId, CareStage } from './careTypes';

// --- Needs decay ------------------------------------------------------------

/**
 * Decay per hour (points/hour of a 0..100 bar) while awake and equipped.
 * hunger: exactly "full bar -> ~30 in 12h" (70 points / 12h).
 * happiness and energy drain a little slower so Play stays useful.
 */
export const DECAY_PER_HOUR: Record<'hunger' | 'happiness' | 'energy', number> = {
  hunger: 70 / 12, // ~5.83/h
  happiness: 60 / 12, // 5/h
  energy: 50 / 12, // ~4.17/h
};

/** While asleep, hunger/happiness decay at this fraction of their awake rate. */
export const SLEEP_DECAY_FACTOR = 0.4;

/**
 * Energy restored per hour while asleep.
 * 10 Energy per MINUTE = 600 per hour, so a sleep from 0 to 100 takes
 * exactly 10 MINUTES (the tuned nap length: meaningful rest, still
 * snackable). The restore is timestamp-based (sleepStartedAt -> now), so it
 * keeps working while the app is closed; the companion auto-wakes at 100 on
 * the next tick or foreground (pure wakeIfRested in careEngine).
 */
export const SLEEP_ENERGY_PER_HOUR = 600;

/**
 * Absence cap: needs decay can never pull a value below this floor, no matter
 * how long the app was closed. Actions can still move values freely (a Play
 * session can dip Energy below the floor), so the room never feels hopeless.
 */
export const ABSENCE_FLOOR = 20;

// --- Needs thresholds ---------------------------------------------------------

/** A need at or below this reads as "low" (sad mood + thought bubble). */
export const NEED_LOW_THRESHOLD = 30;
/** All needs above this read as "happy". */
export const NEED_HAPPY_THRESHOLD = 75;

// --- Feeding ------------------------------------------------------------------

/** A hunger-restoring feed is only effective when Hunger is below this. */
export const FEED_HUNGER_THRESHOLD = 90;
/** A happiness-restoring feed is only effective when Happiness is below this. */
export const FEED_HAPPINESS_THRESHOLD = 90;
/** An energy-restoring feed is only effective when Energy is below this. */
export const FEED_ENERGY_THRESHOLD = 90;

export type FoodCategory = 'meal' | 'snack' | 'drink' | 'premium';

export interface FoodEffects {
  hunger?: number;
  happiness?: number;
  energy?: number;
}

export interface FoodDef {
  id: FeedId;
  name: string;
  category: FoodCategory;
  /** Inkbits per use. EVERY food costs Inkbits (no free food). */
  cost: number;
  /** Needs restored per effective feed (clamped at the bar tops). */
  effects: FoodEffects;
  /** Growth Points per effective feed (subject to the daily feed cap). */
  gp: number;
  /** One-line tray description. */
  blurb: string;
}

/**
 * Foods. Pay-per-use through the market store's atomic spend; no inventory.
 * Every id maps 1:1 to existing art in assets/foods (FoodTray.FOOD_SPRITE).
 * Economy anchors (see features/market/economy/README.md, "Food"):
 *  - a casual player earns ~55-70 Ink/day (a regular one ~90-100);
 *  - the cheapest food (Rice ball, 6) is always affordable after ONE lesson
 *    (~16-22 Ink) and after the daily routine reward (20);
 *  - a cheap feeding day (3 rice balls = 18) is ~26-30% of a casual day's
 *    earnings; the premium path is a deliberate splurge.
 */
export const FOODS: Record<FeedId, FoodDef> = {
  'rice-ball': {
    id: 'rice-ball',
    name: 'Rice ball',
    category: 'meal',
    cost: 6,
    effects: { hunger: 18 },
    gp: 3,
    blurb: 'A humble, honest bite',
  },
  dumpling: {
    id: 'dumpling',
    name: 'Dumpling',
    category: 'meal',
    cost: 10,
    effects: { hunger: 26 },
    gp: 4,
    blurb: 'A tasty everyday treat',
  },
  'curry-rice': {
    id: 'curry-rice',
    name: 'Curry rice',
    category: 'meal',
    cost: 18,
    effects: { hunger: 38 },
    gp: 6,
    blurb: 'A proper warm meal',
  },
  'pizza-party': {
    id: 'pizza-party',
    name: 'Pizza party',
    category: 'meal',
    cost: 30,
    effects: { hunger: 55 },
    gp: 8,
    blurb: 'The whole pie, just for them',
  },
  macarons: {
    id: 'macarons',
    name: 'Macarons',
    category: 'snack',
    cost: 8,
    effects: { happiness: 15, hunger: 5 },
    gp: 2,
    blurb: 'Sweet little pick-me-up',
  },
  waffle: {
    id: 'waffle',
    name: 'Waffle',
    category: 'snack',
    cost: 14,
    effects: { happiness: 22, hunger: 7 },
    gp: 3,
    blurb: 'Golden, crunchy comfort',
  },
  'cinnamon-roll': {
    id: 'cinnamon-roll',
    name: 'Cinnamon roll',
    category: 'snack',
    cost: 20,
    effects: { happiness: 30, hunger: 10 },
    gp: 5,
    blurb: 'Warm, sticky happiness',
  },
  'hot-cocoa': {
    id: 'hot-cocoa',
    name: 'Hot cocoa',
    category: 'drink',
    cost: 10,
    effects: { energy: 15 },
    gp: 2,
    blurb: 'A cozy warm sip',
  },
  lemonade: {
    id: 'lemonade',
    name: 'Lemonade',
    category: 'drink',
    cost: 14,
    effects: { energy: 22 },
    gp: 3,
    blurb: 'Fresh, zingy refreshment',
  },
  'spirit-fruit': {
    id: 'spirit-fruit',
    name: 'Spirit fruit',
    category: 'premium',
    cost: 45,
    effects: { hunger: 60, happiness: 15 },
    gp: 10,
    blurb: 'The finest growth food',
  },
};

/** Tray display order: meals, snacks, drinks, premium. */
export const FOOD_ORDER: FeedId[] = [
  'rice-ball',
  'dumpling',
  'curry-rice',
  'pizza-party',
  'macarons',
  'waffle',
  'cinnamon-roll',
  'hot-cocoa',
  'lemonade',
  'spirit-fruit',
];

// --- Playing / petting ---------------------------------------------------------

/** Play is only effective when Energy is above this minimum. */
export const PLAY_ENERGY_MIN = 15;
/** Play is only effective when Happiness is below this (a content friend won't grind GP). */
export const PLAY_HAPPINESS_THRESHOLD = 90;
export const PLAY_HAPPINESS_RESTORE = 22;
export const PLAY_ENERGY_COST = 10;
export const PLAY_HUNGER_COST = 8;

/** Interactions (flicks/catches) that complete one play session in the room. */
export const PLAY_SESSION_INTERACTIONS = 3;

/** Happiness per pet (+2) with a rolling per-minute cap of 6 pets (+12/min). */
export const PET_HAPPINESS = 2;
export const PET_WINDOW_MS = 60_000;
export const PET_MAX_PER_WINDOW = 6;

// --- Sleeping -------------------------------------------------------------------

/** A nap counts for the routine (and GP) only after this minimum duration. */
export const SLEEP_MIN_NAP_MS = 20_000;

// --- Growth Points ---------------------------------------------------------------

/** Effective actions per day that grant Growth Points (per-action daily caps). */
export const DAILY_ACTION_CAPS = { feeds: 3, plays: 3, sleeps: 2 } as const;

/** GP for one counted nap (after the minimum nap duration). */
export const GP_SLEEP = 5;
/** GP for one counted play session. */
export const GP_PLAY = 6;
/** GP bonus for completing the whole daily routine. */
export const GP_ROUTINE = 12;

/**
 * Daily GP cap = the theoretical maximum of one perfect day:
 * 3 feeds x 10 (spirit fruit) + 3 plays x 6 + 2 naps x 5 + routine 12 = 70.
 * The cap is a hard safety valve; per-action caps do the real tuning.
 */
export const GP_DAILY_CAP = 70;

// --- Evolution -------------------------------------------------------------------

export const STAGE_ORDER: CareStage[] = ['baby', 'teen', 'adult', 'max'];

export const STAGE_LABELS: Record<CareStage, string> = {
  baby: 'Baby',
  teen: 'Teen',
  adult: 'Adult',
  max: 'Max',
};

/**
 * Stage thresholds need BOTH lifetime Growth Points AND distinct care days,
 * so a single marathon session can never skip the weeks-long journey:
 *  baby -> teen : 120 GP over >= 3 care days  (fastest: ~3 days)
 *  teen -> adult: 500 GP over >= 10 care days (fastest: ~9 days)
 *  adult -> max : 1500 GP over >= 30 care days (day-gated: >= 30 days)
 * A perfect daily routine (70 GP/day) reaches full evolution in ~6 weeks.
 * Thresholds are ABSOLUTE lifetime points (points are never spent/reset).
 */
export const STAGE_THRESHOLDS: Record<Exclude<CareStage, 'max'>, { gp: number; days: number }> = {
  baby: { gp: 120, days: 3 },
  teen: { gp: 500, days: 10 },
  adult: { gp: 1500, days: 30 },
};

// --- Daily Care Routine + care streak ----------------------------------------------

/** Inkbits for completing all 3 routine tasks and tapping Claim. */
export const ROUTINE_REWARD = 20;

/** One-time streak bonuses paid with the claim when the streak hits these days. */
export const STREAK_MILESTONE_REWARDS: Record<number, number> = {
  3: 30,
  7: 100,
  14: 200,
  30: 500,
};

/** Default needs for a brand-new companion ("full-ish", never starts sad). */
export const DEFAULT_NEEDS = { hunger: 85, happiness: 85, energy: 85 } as const;
