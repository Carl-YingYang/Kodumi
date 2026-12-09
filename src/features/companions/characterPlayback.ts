/**
 * Animation playback contract shared by the PNG renderer (PixelCharacter),
 * the interactive stages (CareStage / PngCompanionStage / CompanionStage)
 * and the dev invariant tool (tools/check-companions.ts).
 *
 * The contract, in one line:
 *   Idle is home. Reactions are temporary (exactly two complete cycles).
 *   Sleep is a controlled looping state (frames 05-08 only).
 *   Waking returns the companion to idle.
 *
 * - Reactions are bounded by PLAYBACK COMPLETION, never by a hardcoded
 *   timeout: PixelCharacter counts displayed frames of the ACTUAL resolved
 *   frame list and fires onPlaybackComplete once after `REACTION_LOOPS`
 *   full cycles. Code-drawn companions have no per-state frame lists, so
 *   their transient expressions live for the matched static duration
 *   (CODED_REACTION_MS = two cycles of the nominal 9-frame @ 8fps reaction).
 * - The active sleep loop only uses the settled frames 05-08 of the nine
 *   sleeping frames; 00-04 (falling asleep) never appear while asleep.
 * - Everything here is backward compatible: existing PixelCharacter callers
 *   that pass none of the playback props keep looping forever, exactly as
 *   before (Home sidekick, grids, detail previews, Sprite Lab/Bench).
 */
import type { CharacterAnimState } from './characterManifest';

/** Temporary reactions play exactly TWO complete cycles, then return to idle. */
export const REACTION_LOOPS = 2;

/** Frame rate of the shared sprite loop (fps). */
export const SPRITE_FPS = 8;

/** One complete cycle of the nominal 9-frame reaction at SPRITE_FPS (1125ms). */
export const REACTION_LOOP_MS = (9 * 1000) / SPRITE_FPS;

/**
 * Bounded lifetime for code-drawn companion reactions, which have no frame
 * lists to count: two complete reaction cycles, matching the PNG two-loop
 * experience beat for beat (9 * 2 / 8 = 2.25s).
 */
export const CODED_REACTION_MS = REACTION_LOOPS * REACTION_LOOP_MS;

/** One reaction cycle — the split for two-phase code-drawn reaction chains. */
export const CODED_REACTION_BEAT_MS = REACTION_LOOP_MS;

/** Restrict playback to an inclusive sub-range of a state's frame list. */
export interface FrameWindow {
  /** The animation state the window applies to. */
  state: CharacterAnimState;
  /** Inclusive first frame index into the resolved frame list (0-based). */
  from: number;
  /** Inclusive last frame index. */
  to: number;
}

/**
 * The settled sleep loop: sleeping frames 05-08 only. Frames 00-04 are the
 * falling-asleep transition and must never appear in the repeating sleep
 * animation (care sleep or cosmetic sleepy alike).
 */
export const SLEEPING_LOOP_WINDOW: FrameWindow = { state: 'sleeping', from: 5, to: 8 };

/**
 * Slice `list` down to `window` — but ONLY when the RESOLVED state matches
 * the window's state and the list is long enough. If the manifest fell back
 * (missing art, e.g. no sleeping state -> idle), the full resolved list plays
 * so the manifest's fallback rules stay intact and no foreign frame is cut.
 */
export function applyFrameWindow<T>(
  list: readonly T[],
  resolvedState: CharacterAnimState,
  window: FrameWindow | null | undefined,
): T[] {
  if (!window || resolvedState !== window.state || list.length <= window.to) {
    return list as T[];
  }
  return list.slice(window.from, window.to + 1);
}
