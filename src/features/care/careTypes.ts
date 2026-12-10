/**
 * Care system data shapes (Phase 1). The care store is SEPARATE from and
 * additive to the market store: it never changes catalog data, perks, power
 * math or lesson logic. State is keyed per account scope exactly like the
 * market store (signed-in user id or 'guest') so accounts never leak.
 */

/** Growth stages. Only 'baby' has PNG art today; the renderer falls back. */
export type CareStage = 'baby' | 'teen' | 'adult' | 'max';

export type NeedKey = 'hunger' | 'happiness' | 'energy';

/** The three needs, 0..100. */
export interface CareNeeds {
  hunger: number;
  happiness: number;
  energy: number;
}

/** Per-day action counters, reset by the local-day rollover. */
export interface CareTodayCounters {
  /** Local date key ("YYYY-MM-DD") these counters belong to. */
  date: string;
  feeds: number;
  plays: number;
  sleeps: number;
  /** Growth Points granted today (actions + routine, clamped by the cap). */
  gpToday: number;
}

/** Live care state for ONE companion. Unequipped companions keep this data
 *  frozen: the tick never decays needs or evolves a resting companion. */
export interface CompanionCare {
  stage: CareStage;
  /** Lifetime growth points toward the next stage threshold (absolute). */
  growthPoints: number;
  /** Distinct local days with at least one effective care action. */
  careDays: number;
  /** Local date key of the last care day (drives careDays increments). */
  lastCareDate: string | null;
  needs: CareNeeds;
  /** Timestamp of the last needs tick (decay anchor; clock-safety checked). */
  lastTickAt: number | null;
  sleeping: boolean;
  /** When the current sleep started (nap duration check on wake). */
  sleepStartedAt: number | null;
  today: CareTodayCounters;
  /** Pet rate limiting: rolling 60s window. */
  petWindowStart: number | null;
  petsInWindow: number;
}

/** Daily Care Routine state for the CURRENT local day. */
export interface CareRoutine {
  /** Local date key this routine belongs to (reset on rollover). */
  date: string;
  done: { feed: boolean; play: boolean; sleep: boolean };
  /** Idempotent claim guard: once true, the day can never pay out again. */
  claimed: boolean;
}

export interface CareStreak {
  current: number;
  best: number;
  /** Local date key of the last completed (claimed) routine day. */
  lastCompletedDate: string | null;
}

/** Whole persisted care state for one account scope. */
export interface CareData {
  v: 1;
  /** companionId -> care state. Entries are created lazily (first touch). */
  companions: Record<string, CompanionCare>;
  routine: CareRoutine;
  careStreak: CareStreak;
}

// ---------------------------------------------------------------------------
// Action results (pure engine outcomes, consumed by the store and the UI)
// ---------------------------------------------------------------------------

/**
 * Feedable foods. Every food costs Inkbits (no free food); the ids map 1:1
 * to the art files in assets/foods (see FoodTray's FOOD_SPRITE manifest).
 * Extending this union requires art + a FOODS entry + a sprite mapping.
 */
export type FeedId =
  | 'rice-ball'
  | 'dumpling'
  | 'curry-rice'
  | 'pizza-party'
  | 'macarons'
  | 'waffle'
  | 'cinnamon-roll'
  | 'hot-cocoa'
  | 'lemonade'
  | 'spirit-fruit';

export interface FeedResult {
  effective: boolean;
  reason?: 'not_needed' | 'sleeping' | 'no_equipped' | 'insufficient_inkbits';
  /** Inkbits this feed costs (every food costs something; never negative). */
  cost: number;
  /** Needs the food targets (informational for the tray + feedback). */
  effects: { hunger?: number; happiness?: number; energy?: number };
  /** Growth Points actually granted (after daily caps). */
  gpGranted: number;
}

export interface PlayResult {
  effective: boolean;
  reason?: 'too_tired' | 'too_happy' | 'sleeping' | 'no_equipped';
  gpGranted: number;
}

export interface SleepResult {
  /** True after the toggle if the companion is now asleep. */
  sleeping: boolean;
  /** True when the nap that just ended was long enough to count (routine+GP). */
  napCounted: boolean;
  /** Nap length in ms when waking (0 when falling asleep). */
  napMs: number;
  gpGranted: number;
  reason?: 'no_equipped';
}

export interface PetResult {
  effective: boolean;
  reason?: 'sleeping' | 'pet_limit' | 'no_equipped';
}

export interface ClaimResult {
  effective: boolean;
  reason?: 'already_claimed' | 'incomplete' | 'no_equipped';
  /** Inkbits paid out (base reward + streak milestone bonus). */
  reward: number;
  streakMilestoneBonus: number;
  /** Streak AFTER this claim (informational). */
  streak: number;
  gpGranted: number;
}

export interface EvolveResult {
  effective: boolean;
  reason?: 'not_ready' | 'max_stage' | 'no_equipped';
  stage: CareStage;
}

export type CareMood = 'sleeping' | 'sad' | 'happy' | 'idle';

export interface MoodResult {
  mood: CareMood;
  /** When sad: the lowest need (drives the thought-bubble icon). */
  lowest?: NeedKey;
}
