/**
 * Day/night sky factor — PURE functions only (no React, no RN, no store).
 *
 * ONE source of truth for how "night" the care room is at a given moment:
 * a continuous 0..1 factor (0 = full day art, 1 = full night art) computed
 * from the device's LOCAL time. No binary buckets. Constants live here so
 * the room, tests and the dev slider can never disagree.
 *
 * Schedule (local time):
 *  - full day   : 07:00 - 17:30   (factor 0)
 *  - dusk       : 17:30 - 19:00   (factor 0 -> 1, smoothstep)
 *  - full night : 19:00 - 05:30   (factor 1)
 *  - dawn       : 05:30 - 07:00   (factor 1 -> 0, smoothstep)
 *
 * Callers re-evaluate on mount, screen focus, AppState -> active and a slow
 * 60s interval; the ROOM animates between values (withTiming ~1.5s) — this
 * module never animates, it only reports the target.
 */

/** Fractional LOCAL hour constants (7.5 = 07:30). Hours may exceed 24 endpoints via wrap logic below. */
export const DAY_START = 7; // 07:00 — dawn ends, full day begins
export const DAY_END = 17.5; // 17:30 — full day ends, dusk begins
export const NIGHT_START = 19; // 19:00 — dusk ends, full night begins
export const NIGHT_END = 5.5; // 05:30 — full night ends, dawn begins

/** Tint overlay alpha cap at the exact middle of a transition (very low). */
export const SKY_TINT_MAX_ALPHA = 0.12;

/** Classic smoothstep on an already-clamped 0..1 input. */
export function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/**
 * Night factor for a FRACTIONAL local hour (e.g. 6.25 = 06:15).
 * 0 = full day, 1 = full night. Handles the midnight wrap.
 */
export function nightFactorFromHours(hour: number): number {
  // Normalize into [0, 24) so callers can pass any finite hour.
  let h = hour % 24;
  if (h < 0) h += 24;

  if (h >= DAY_START && h < DAY_END) return 0; // full day
  if (h >= NIGHT_START) return 1; // evening -> midnight
  if (h < NIGHT_END) return 1; // midnight -> early morning
  if (h >= DAY_END) {
    // Dusk: DAY_END -> NIGHT_START rises 0 -> 1.
    return smoothstep((h - DAY_END) / (NIGHT_START - DAY_END));
  }
  // Dawn: NIGHT_END -> DAY_START falls 1 -> 0.
  return 1 - smoothstep((h - NIGHT_END) / (DAY_START - NIGHT_END));
}

/**
 * Night factor for a timestamp, read in the DEVICE's LOCAL timezone.
 */
export function nightFactor(now: number): number {
  return nightFactorFromHours(fractionalLocalHour(now));
}

/**
 * Dawn/dusk tint strengths: a subtle WARM overlay at dusk and a COOL one at
 * dawn, each strongest at the middle of its transition window and zero
 * during full day/night. Multiply by SKY_TINT_MAX_ALPHA for the overlay
 * opacity. Two separate values (instead of one kind flag) let the room
 * render both overlays as plain animated layers — no React state needed.
 */
export function duskStrength(hour: number): number {
  let h = hour % 24;
  if (h < 0) h += 24;
  if (h < DAY_END || h >= NIGHT_START) return 0;
  const t = (h - DAY_END) / (NIGHT_START - DAY_END);
  return 4 * t * (1 - t); // parabola peaking at 1 mid-window
}

export function dawnStrength(hour: number): number {
  let h = hour % 24;
  if (h < 0) h += 24;
  if (h < NIGHT_END || h >= DAY_START) return 0;
  const t = (h - NIGHT_END) / (DAY_START - NIGHT_END);
  return 4 * t * (1 - t);
}

/** Timestamp convenience wrappers (device-local time). */
function fractionalLocalHour(now: number): number {
  const d = new Date(now);
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 + d.getMilliseconds() / 3_600_000;
}

export function duskStrengthAt(now: number): number {
  return duskStrength(fractionalLocalHour(now));
}

export function dawnStrengthAt(now: number): number {
  return dawnStrength(fractionalLocalHour(now));
}

/**
 * Dev-only override singleton for the Care debug screen's "Force time of
 * day" slider. Plain mutable value + listener set; the backdrop subscribes
 * while mounted. Harmless in production: nothing outside __DEV__ screens
 * writes to it, and `null` means "use the real clock".
 */
let overrideHour: number | null = null;
const overrideListeners = new Set<() => void>();

export function setDayNightOverride(hour: number | null): void {
  overrideHour = hour === null ? null : Math.min(24, Math.max(0, hour));
  for (const fn of overrideListeners) fn();
}

export function getDayNightOverride(): number | null {
  return overrideHour;
}

export function subscribeDayNightOverride(fn: () => void): () => void {
  overrideListeners.add(fn);
  return () => {
    overrideListeners.delete(fn);
  };
}
