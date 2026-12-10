/**
 * Sleep ETA estimate — PURE functions only (no React, no RN, no store).
 *
 * The estimate answers one question: "if the companion keeps sleeping, how
 * long until Energy is full?" It derives from the CURRENT care-state energy
 * and the engine's SLEEP_ENERGY_PER_HOUR rate (imported from careConstants —
 * never duplicated here). Callers recompute on every care-state change; the
 * UI never runs a local countdown timer, because the engine's restore rate
 * only applies while the app actually ticks.
 */

import { SLEEP_ENERGY_PER_HOUR } from './careConstants';

/**
 * Minutes of sleep remaining until Energy reaches 100.
 *
 *  - `currentEnergy` is clamped to the bar: values ABOVE 100 clamp to 100
 *    (0 minutes). NEGATIVE values are out-of-bar corruption and read as full
 *    (0 minutes) — a corrupt value must never produce a bogus multi-hour
 *    estimate.
 *  - `sleepEnergyPerHour <= 0` (degenerate config) estimates 0 minutes.
 *  - Result is `ceil(((100 - energy) / rate) * 60)` clamped to >= 0.
 */
export function sleepRemainingMinutes(currentEnergy: number, sleepEnergyPerHour: number): number {
  if (!Number.isFinite(currentEnergy) || !Number.isFinite(sleepEnergyPerHour) || sleepEnergyPerHour <= 0) {
    return 0;
  }
  if (currentEnergy < 0) return 0; // out-of-bar (corrupt) reads as full
  const energy = Math.min(100, currentEnergy); // above the bar clamps at 100
  return Math.max(0, Math.ceil(((100 - energy) / sleepEnergyPerHour) * 60));
}

/**
 * Compact human duration: "0m", "43m", "2h 18m". Whole hours omit the
 * minutes ("2h", never "2h 0m").
 */
export function formatSleepEta(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m === 0) return '0m';
  if (m < 60) return `${m}m`;
  const hours = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/**
 * One-line sleep status: at 100 energy (0 minutes left) the companion is
 * fully rested; otherwise it is resting.
 */
export function sleepStatusMessage(minutes: number): string {
  if (minutes === 0) return 'Fully rested! Your companion is ready to wake up.';
  return 'Zzz... Resting';
}

/**
 * Convenience: the ETA for the care store's live energy at the engine's
 * configured restore rate (keeps SLEEP_ENERGY_PER_HOUR out of UI code).
 */
export function sleepEtaFromEnergy(currentEnergy: number): { minutes: number; label: string; status: string } {
  const minutes = sleepRemainingMinutes(currentEnergy, SLEEP_ENERGY_PER_HOUR);
  return { minutes, label: formatSleepEta(minutes), status: sleepStatusMessage(minutes) };
}
