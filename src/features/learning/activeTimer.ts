/**
 * ActiveTimer: one small, pure, testable helper for "active learning time".
 *
 * It accumulates ONLY wall-clock seconds spent in the foreground while the
 * timer is explicitly RUNNING. It exists to replace the ref-based pattern
 * that produced the "29949029 min" bug (a `startedAtRef` initialised to 0
 * plus an AppState handler that added `Date.now() - 0` on the first
 * backgrounding before the session ever started).
 *
 * Contract (all times are epoch ms provided by the caller, so every rule is
 * deterministic and unit-testable without mocking timers):
 *  - `idle`   : not started. `elapsed()` is 0 forever, backgrounding does
 *               nothing. Never computes `Date.now() - 0`.
 *  - `running`: foreground counting. Backgrounding PAUSES it.
 *  - `paused` : explicitly paused (leave dialog, app backgrounded). Resuming
 *               returns to `running` WITHOUT restarting the accumulation.
 *
 * Sanity clamps (enforced in one place, unit-tested):
 *  - One foreground segment longer than MAX_SEGMENT_SEC counts as
 *    MAX_SEGMENT_SEC (idle-forever protection).
 *  - The attempt total is capped at MAX_TOTAL_SEC (2 hours).
 *  - Pauses longer than MAX_PAUSE_SEC are fine: pause time is simply never
 *    counted (no clamp needed on the pause itself).
 *
 * The screen owns the real clock: it passes `now` into every call from its
 * event handlers/effects (never from render).
 */

/** One uninterrupted foreground segment stops counting after 15 minutes. */
export const MAX_SEGMENT_SEC = 15 * 60;
/** Whole-attempt cap: a single lesson/exam attempt never counts past 2 hours. */
export const MAX_TOTAL_SEC = 2 * 60 * 60;

export type ActiveTimerState = 'idle' | 'running' | 'paused';

interface RunningSnapshot {
  /** Epoch ms of the current foreground segment's start. */
  segmentStart: number;
}

export interface ActiveTimerSnapshot {
  state: ActiveTimerState;
  /** Total active seconds accumulated so far (clamped, never absurd). */
  elapsedSec: number;
}

export class ActiveTimer {
  private state: ActiveTimerState = 'idle';
  private running: RunningSnapshot | null = null;
  private bankedSec = 0;

  /** Current state + clamped elapsed seconds. */
  snapshot(now: number): ActiveTimerSnapshot {
    return { state: this.state, elapsedSec: this.elapsedSec(now) };
  }

  /**
   * Active seconds accumulated so far. Idle -> 0 (the bug this replaces
   * computed `Date.now() - 0` here). Running -> banked + live segment
   * (clamped). Paused -> banked only.
   */
  elapsedSec(now: number): number {
    if (this.state === 'idle' || !this.running) return this.bankedSec;
    const live = liveSegmentSec(this.running.segmentStart, now);
    return clampTotal(this.bankedSec + live);
  }

  /** Start counting from `now`. No-op when already running. */
  start(now: number): void {
    if (this.state === 'running') return;
    this.state = 'running';
    this.running = { segmentStart: now };
  }

  /**
   * Pause (app backgrounded, leave dialog opened). Bank the live segment
   * with its clamp and stop counting. No-op unless running.
   */
  pause(now: number): void {
    if (this.state !== 'running' || !this.running) return;
    this.bankedSec = clampTotal(this.bankedSec + liveSegmentSec(this.running.segmentStart, now));
    this.running = null;
    this.state = 'paused';
  }

  /** Resume counting (app foregrounded, dialog closed). Only from 'paused'. */
  resume(now: number): void {
    if (this.state !== 'paused') return;
    this.state = 'running';
    this.running = { segmentStart: now };
  }

  /**
   * Restart the whole attempt (fresh session). Keeps the instance usable
   * across resumes: banked seconds reset to `bankedSec` (0 for a fresh run,
   * or the previously saved elapsed value when resuming a stored attempt),
   * state becomes running.
   */
  restart(now: number, bankedSec = 0): void {
    this.bankedSec = clampTotal(bankedSec);
    this.state = 'running';
    this.running = { segmentStart: now };
  }

  /** Reset to idle (results shown / unmount). Banks the trailing segment. */
  stop(now: number): void {
    if (this.state === 'running' && this.running) {
      this.bankedSec = clampTotal(
        this.bankedSec + liveSegmentSec(this.running.segmentStart, now),
      );
    }
    this.running = null;
    this.state = 'idle';
  }
}

/** Live segment seconds with the per-segment clamp (negative-safe). */
function liveSegmentSec(segmentStart: number, now: number): number {
  if (!(now > segmentStart)) return 0;
  return Math.min(MAX_SEGMENT_SEC, Math.floor((now - segmentStart) / 1000));
}

/** Whole-attempt cap. */
function clampTotal(sec: number): number {
  return Math.max(0, Math.min(MAX_TOTAL_SEC, sec));
}

/**
 * Display formatting rule shared by the lesson + exam results screens:
 * under a minute says "Under 1 min", otherwise "N min" (rounded, min 1).
 */
export function formatActiveDuration(sec: number): string {
  const safe = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
  if (safe < 60) return 'Under 1 min';
  return `${Math.floor(safe / 60)} min`;
}

/**
 * Read-side clamp for durations loaded from the database: rows above 24h are
 * legacy garbage from the old timer bug and are IGNORED for display/stats
 * (not truncated), so stored data never needs deleting.
 */
export const MAX_STORED_DURATION_SEC = 24 * 60 * 60;
export function clampStoredDurationSec(sec: number | null | undefined): number {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec < 0) return 0;
  if (sec > MAX_STORED_DURATION_SEC) return 0;
  return Math.round(sec);
}
