/**
 * Companion VISUAL state derivation — PURE functions only (no React, no RN,
 * no store). ONE source of truth for what the stage renders:
 *
 * >>> The SLEEPING frames play ONLY when `sleeping` is true, and `sleeping`
 * >>> is only ever fed from care.sleeping (the engine's persisted flag).
 *
 * Low Energy or idle time NEVER produce sleeping frames — they surface as
 * idle + the room's moon thought bubble, or as a brief one-shot yawn
 * reaction ('surprised'; never the sleeping loop). This killed the old
 * "~15s idle + low energy => cosmetic sleeping" rule that played
 * eyes-closed frames while the action bar showed Feed/Play/Sleep.
 */
import type { CharacterAnimState } from '@/features/companions/characterManifest';

/** Everything the stage needs to decide what to render. */
export interface VisualStateCare {
  /** The care engine's persisted sleep flag — THE ONLY sleeping trigger. */
  sleeping: boolean;
}

export interface VisualStateInteraction {
  /** Room eating animation (a bite is playing). */
  eating: boolean;
  /** Hold-to-pet in progress. */
  petting: boolean;
  /** Current finite one-shot reaction (poke/wake/yawn/cheer), or null. */
  reaction: CharacterAnimState | null;
}

/**
 * Priority: care sleep > eating > pet hold > finite reaction > idle.
 * Exactly one state wins; nothing here can ever emit 'sleeping' unless
 * `sleeping` (care.sleeping) is true.
 */
export function deriveVisualState(care: VisualStateCare, interaction: VisualStateInteraction): CharacterAnimState {
  if (care.sleeping) return 'sleeping';
  if (interaction.eating) return 'eating';
  if (interaction.petting) return 'happy';
  if (interaction.reaction) return interaction.reaction;
  return 'idle';
}

/**
 * Whether the SLEEPING two-phase playback may engage at all (intro 00-08 on
 * a genuine awake -> sleeping flip, then the resting 05-08 loop). Identical
 * gate to deriveVisualState's sleeping branch — one rule, one place.
 */
export function shouldPlaySleepFrames(sleeping: boolean): boolean {
  return sleeping;
}
