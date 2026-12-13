/**
 * Haptic feedback (expo-haptics) - the ONE new dependency of this task,
 * justified in the summary: RN's `Vibration` API cannot express the distinct
 * success/warning/error patterns Android users expect from a Duolingo-style
 * flow, and expo-haptics is a first-party Expo module (no native rebuild
 * outside `expo run`).
 *
 * Every call is fire-and-forget and failure-tolerant (no vibration hardware /
 * web target -> silent no-op). The global toggle mirrors the Settings
 * "Haptics" switch (default ON); the AudioProvider applies it whenever prefs
 * load or change.
 */
import * as Haptics from 'expo-haptics';

let enabled = true;

/** Mirrors the persisted haptics preference (AudioProvider owns the wiring). */
export function setHapticsEnabled(value: boolean): void {
  enabled = value;
}

async function fire(run: () => Promise<void>): Promise<void> {
  if (!enabled) return;
  try {
    await run();
  } catch {
    // Haptics are decoration; a missing engine must never break a lesson.
  }
}

/** Short success bump (correct answers, milestones). */
export function hapticSuccess(): void {
  void fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}

/** Gentle error bump (wrong answers - two soft pulses, not harsh). */
export function hapticError(): void {
  void fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
}

/** Light selection tick (taps, card navigation). */
export function hapticTap(): void {
  void fire(() => Haptics.selectionAsync());
}
