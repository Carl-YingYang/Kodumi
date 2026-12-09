/**
 * Animation playback contract shared by the PNG renderer (PixelCharacter),
 * the interactive stages (CareStage / PngCompanionStage / CompanionStage)
 * and the dev invariant tool (tools/check-companions.ts).
 *
 * The contract, in one line:
 *   Idle is home. Reactions are temporary (exactly two complete cycles).
 *   Sleep has TWO explicit phases: a one-pass falling-asleep introduction
 *   (00-08) on a genuine awake -> sleeping transition, then the resting
 *   05-08 loop until wake. Persisted sleep starts in the resting loop.
 *   Waking returns the companion to idle.
 *
 * - Reactions are bounded by PLAYBACK COMPLETION, never by a hardcoded
 *   timeout: PixelCharacter counts displayed frames of the ACTUAL resolved
 *   frame list and fires onPlaybackComplete once after `REACTION_LOOPS`
 *   full cycles. Code-drawn companions have no per-state frame lists, so
 *   their transient expressions live for the matched static duration
 *   (CODED_REACTION_MS = two cycles of the nominal 9-frame @ 8fps reaction).
 * - The active sleep playback is TWO explicit phases driven by frame
 *   progression on the shared ticker (never by a timeout):
 *     `sleep-intro` — the full nine-frame list (00-08, the falling-asleep
 *       transition) played exactly ONCE per genuine awake -> sleeping
 *       transition;
 *     `sleep-loop`  — the settled frames 05-08 repeating indefinitely; the
 *       08 -> 05 seam is direct, frames 00-04 never return after the intro.
 *   Persisted sleep (room remount, app restart) and reduced motion begin in
 *   the resting loop — only a genuine awake -> sleeping transition plays the
 *   introduction.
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
 * The settled sleep loop: sleeping frames 05-08 only. Frames 00-04 belong to
 * the one-pass falling-asleep introduction below and must never reappear in
 * the repeating sleep animation (care sleep or cosmetic sleepy alike).
 */
export const SLEEPING_LOOP_WINDOW: FrameWindow = { state: 'sleeping', from: 5, to: 8 };

/**
 * The falling-asleep introduction: the full nine-frame sleeping list (00-08)
 * played exactly ONCE when the companion genuinely transitions from awake to
 * sleeping. It is a transition INTO the resting pose — after its single pass
 * the playback hands off to SLEEPING_LOOP_WINDOW (05-08) forever.
 */
export const SLEEPING_INTRO_WINDOW: FrameWindow = { state: 'sleeping', from: 0, to: 8 };

/** Explicit sleeping playback phases (never inferred from a timeout). */
export type SleepPlaybackPhase = 'sleep-intro' | 'sleep-loop';

/**
 * Optional two-phase sleeping playback control for the PNG renderer. When
 * active and the RESOLVED state is 'sleeping':
 *  - `playIntro: true`  -> phase `sleep-intro` plays the intro window's
 *    frames ONCE (frame-counted on the shared ticker), then the phase flips
 *    to `sleep-loop` and the loop window repeats until wake;
 *  - `playIntro: false` -> start directly in `sleep-loop` (persisted sleep,
 *    room remount, app restart — the falling-asleep pass is never replayed).
 * `playIntro` is true ONLY on a genuine awake -> sleeping transition. Pause/
 * resume preserves the phase and the current frame position: the intro never
 * restarts after a background, and a completed intro always resumes in the
 * resting loop. Manifest fallbacks (no sleeping art -> idle) never engage
 * this control — the resolved fallback list plays untouched.
 */
export interface SleepPlayback {
  /** The one-pass falling-asleep sequence (e.g. sleeping 00-08). */
  intro: FrameWindow;
  /** The repeating resting sequence (e.g. sleeping 05-08). */
  loop: FrameWindow;
  /** Only a genuine awake -> sleeping transition sets true. */
  playIntro: boolean;
}

/**
 * The explicit sleep phase for a progression frame index — a pure function
 * of the ACTUAL frame progression (frame-based, never a guessed duration):
 * while the index is inside the intro list the phase is `sleep-intro`; the
 * moment the intro's frame sequence has fully played, the phase is
 * `sleep-loop`.
 */
export function sleepPhaseForFrame(frameIndex: number, introLength: number): SleepPlaybackPhase {
  return frameIndex < introLength ? 'sleep-intro' : 'sleep-loop';
}

/**
 * Advance the two-phase sleep progression by ONE displayed frame. This is
 * THE seam contract of the sleeping animation, shared by PixelCharacter's
 * ticker subscription and tools/check-companions.ts so the tool verifies
 * exactly what the renderer runs:
 *
 *   intro (played once):  00 -> 01 -> ... -> 08
 *   handoff:              08 lands DIRECTLY on 05 (wrap target = introLength)
 *   resting loop:         05 -> 06 -> 07 -> 08 -> 05 -> ... (forever)
 *
 * The wrap lands on the START OF THE RESTING LOOP (index === introLength),
 * never on 0 — frames 00-04 can never reappear after the one-pass
 * introduction. With no intro (persisted sleep, introLength = 0) the whole
 * progression IS the resting loop, so the wrap target 0 is the loop start.
 */
export function nextSleepFrame(current: number, count: number, introLength: number): number {
  const next = current + 1;
  if (next < count) return next;
  return introLength % Math.max(1, count);
}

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
