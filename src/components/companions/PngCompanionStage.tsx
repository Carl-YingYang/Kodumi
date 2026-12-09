/**
 * PngCompanionStage: the interactive stage for companions with PNG art
 * (kodumi, commit-phoenix, compile-dragon, kernel-kitsune, nebulumi,
 * root-stag). Mirrors the CompanionStage interaction model, simplified for
 * the 6 animation states the PNG pipeline provides:
 * - Tap: wake + `surprised` for exactly TWO complete cycles (manifest
 *   fallback for missing states, e.g. Kodumi), then back to idle.
 * - Press & hold (>=350ms): `happy` loop while held; on release the happy
 *   reaction plays at most two complete cycles, then idle.
 * - Drag/touch move: 8-direction look-around via the static rotation frames,
 *   snaps back to south after release.
 * - After ~15s without input: `sleeping` (cosmetic auto-sleep) — the same
 *   TWO-PHASE sleeping playback as the Care Room: the genuine idle-timer
 *   awake -> sleeping transition plays the one-pass falling-asleep intro
 *   (00-08), then the settled frames 05-08 repeat until wake; any touch
 *   wakes with `surprised`. The manual state-picker preview intentionally
 *   shows the full frame list (art preview, not the sleep state).
 * - Poke/Cheer exposed through the same imperative handle as CompanionStage
 *   so the detail modal buttons keep working.
 *
 * Reactions are frame-counted by PixelCharacter (finite playback, exactly
 * REACTION_LOOPS = 2 complete cycles of the RESOLVED frame list) — there are
 * no reaction timeouts left, so a cleared timer can never strand a reaction.
 * While paused (sheet closed / blurred) the stage resets to idle: reactions,
 * holds and the cosmetic auto-sleep are cancelled, never resumed stale.
 * Rapid taps never queue: every new reaction bumps the playback generation,
 * which restarts from frame 0 and invalidates the previous run.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { PixelCharacter, directionFromTouch } from '@/components/characters/PixelCharacter';
import { hasCharacterArt, resolveCharacterState, type CharacterAnimState, type CharacterDirection } from '@/features/companions/characterManifest';
import { SLEEPING_INTRO_WINDOW, SLEEPING_LOOP_WINDOW, type SleepPlayback } from '@/features/companions/characterPlayback';

const IDLE_MS = 15000;
const HOLD_MS = 350;

/**
 * The cosmetic auto-sleep plays the full TWO-PHASE sleep experience: the
 * idle-timer fire IS the genuine awake -> sleeping transition, so the one-
 * pass falling-asleep intro (00-08) plays before the resting 05-08 loop.
 * Module-level constant: a stable identity so the sprite's playback
 * effects never churn. The manual state-picker preview never receives this
 * control and keeps looping the full nine-frame art list.
 */
const COSMETIC_SLEEP_PLAYBACK: SleepPlayback = {
  intro: SLEEPING_INTRO_WINDOW,
  loop: SLEEPING_LOOP_WINDOW,
  playIntro: true,
};

export interface PngCompanionStageHandle {
  poke(): void;
  cheer(): void;
  /** Happy loop while held ("Pet (hold)" button), mirroring CompanionStage. */
  petStart(): void;
  petEnd(): void;
  /** Drive the animation directly (state picker row); falls back per manifest. */
  setAnimatedState(state: CharacterAnimState): void;
}

export interface PngCompanionStageProps {
  companionId: string;
  size?: number;
  /** Locked companions render the static silhouette (no timers at all). */
  silhouette?: boolean;
  /** Freeze everything (screen blurred / sheet closed). */
  paused?: boolean;
  /** Starting state. */
  state?: CharacterAnimState;
  onInteract?: () => void;
  /** When present the stage itself becomes an accessible "Play with <name>"
   *  button exposing Poke/Cheer as accessibility actions (hero, no buttons). */
  a11y?: { label: string; onPoke?: () => void; onCheer?: () => void } | null;
  style?: StyleProp<ViewStyle>;
}

export const PngCompanionStage = forwardRef<PngCompanionStageHandle, PngCompanionStageProps>(function PngCompanionStage(
  { companionId, size = 128, silhouette = false, paused = false, state: initialState = 'idle', onInteract, a11y = null, style },
  ref,
) {
  const [state, setState] = useState<CharacterAnimState>(initialState);
  /** True while a finite reaction run is playing (exactly two cycles). */
  const [finiteRun, setFiniteRun] = useState(false);
  /** Playback generation: bumping restarts the run from frame 0 and tears
   *  down the previous subscription — latest interaction wins, never queued. */
  const [playbackId, setPlaybackId] = useState(0);
  const [direction, setDirection] = useState<CharacterDirection | null>(null);
  const [sleeping, setSleeping] = useState(false);

  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const grantLocation = useRef<{ x: number; y: number } | null>(null);
  const lastLocation = useRef<{ x: number; y: number } | null>(null);
  const grantTime = useRef(0);
  const heldRef = useRef(false);
  const sleepingRef = useRef(false);
  const wrapWidth = useRef(size);

  useEffect(() => {
    sleepingRef.current = sleeping;
  }, [sleeping]);

  function clearTimers() {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (holdTimer.current) clearTimeout(holdTimer.current);
    idleTimer.current = null;
    holdTimer.current = null;
  }

  function resetIdle() {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (silhouette) return;
    idleTimer.current = setTimeout(() => {
      setSleeping(true);
      setState('sleeping');
    }, IDLE_MS);
  }

  /** Start a finite reaction: state + generation bump; PixelCharacter counts
   *  the resolved frames and fires onReactionComplete after two full cycles.
   *  There is NO timeout — completion cannot be orphaned by a cleared timer. */
  function react(next: CharacterAnimState) {
    setState(next);
    setFiniteRun(true);
    setPlaybackId((prev) => prev + 1);
  }

  /** Exactly-once completion of the CURRENT finite run (older runs had their
   *  subscriptions torn down by effect cleanup, so they cannot fire). */
  const onReactionComplete = useCallback(() => {
    setFiniteRun(false);
    setState('idle');
  }, []);

  /** Wakes from sleep with a surprised reaction. Returns true if it woke. */
  function wake(): boolean {
    if (!sleepingRef.current) return false;
    setSleeping(false);
    sleepingRef.current = false;
    react('surprised');
    return true;
  }

  function beginTouch(e: GestureResponderEvent) {
    if (paused) return;
    onInteract?.();
    clearTimers();
    grantLocation.current = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY };
    lastLocation.current = grantLocation.current;
    grantTime.current = Date.now();
    heldRef.current = false;
    resetIdle();
    wake();
    if (silhouette) return;
    holdTimer.current = setTimeout(() => {
      heldRef.current = true;
      // The hold shows happy CONTINUOUSLY (no finite run) until release.
      setFiniteRun(false);
      setState('happy');
    }, HOLD_MS);
  }

  function moveTouch(e: GestureResponderEvent) {
    if (paused || silhouette || !grantLocation.current) return;
    const { locationX, locationY } = e.nativeEvent;
    lastLocation.current = { x: locationX, y: locationY };
    const dx = locationX - grantLocation.current.x;
    const dy = locationY - grantLocation.current.y;
    const next = directionFromTouch(dx, dy, 12);
    if (next) {
      // Look-around takes over: cancel the pending hold.
      if (holdTimer.current) {
        clearTimeout(holdTimer.current);
        holdTimer.current = null;
      }
      setDirection((prev) => (prev === next ? prev : next));
    }
  }

  function endTouch() {
    if (paused) return;
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    if (direction) {
      // Snap back to south after the look-around.
      setDirection(null);
    } else if (!heldRef.current && !sleepingRef.current) {
      // Short clean press = tap: surprised for two cycles, then idle.
      react('surprised');
    } else if (heldRef.current) {
      // Release: happy is bounded to two complete cycles, then idle.
      react('happy');
    }
    heldRef.current = false;
    grantLocation.current = null;
    resetIdle();
  }

  function pokeNow() {
    if (silhouette || paused) return;
    onInteract?.();
    clearTimers();
    const woke = wake();
    if (!woke) react('surprised');
    resetIdle();
  }

  function cheerNow() {
    if (silhouette || paused) return;
    onInteract?.();
    clearTimers();
    setSleeping(false);
    sleepingRef.current = false;
    react('happy');
    resetIdle();
  }

  useImperativeHandle(ref, () => ({
    poke: () => pokeNow(),
    cheer: () => cheerNow(),
    petStart: () => {
      if (silhouette || paused) return;
      onInteract?.();
      clearTimers();
      wake();
      setSleeping(false);
      sleepingRef.current = false;
      heldRef.current = true;
      setFiniteRun(false); // hold = continuous happy, not a finite run
      setState('happy');
      resetIdle();
    },
    petEnd: () => {
      if (silhouette || paused) return;
      if (heldRef.current) {
        heldRef.current = false;
        react('happy');
      }
      resetIdle();
    },
    setAnimatedState: (next: CharacterAnimState) => {
      if (silhouette || paused) return;
      onInteract?.();
      clearTimers();
      setSleeping(false);
      sleepingRef.current = false;
      setFiniteRun(false); // manual preview persists until another action
      const resolved = resolveCharacterState(companionId, next);
      setState(resolved ? resolved.state : 'idle');
      resetIdle();
    },
  }));

  // Predictable reset while hidden (render-phase state adjustment, so the
  // FIRST hidden frame is already clean): no reaction resumes stale, no
  // cosmetic sleep keeps looping, no preview state leaks across sheet reopen.
  const [prevPaused, setPrevPaused] = useState(paused);
  if (paused !== prevPaused) {
    setPrevPaused(paused);
    setSleeping(false);
    setFiniteRun(false);
    setState('idle');
  }

  // Timers and refs clear in effects (never during render).
  useEffect(() => {
    if (paused) {
      clearTimers();
      heldRef.current = false;
      return clearTimers; // unmount cleanup
    }
    resetIdle();
    return clearTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, silhouette]);

  // The stage carries the interaction. Without `a11y` it stays decorative
  // (Poke/Cheer live in real buttons, e.g. the detail modal); with `a11y` it
  // IS the button — screen-reader users get Poke/Cheer as custom actions.
  const a11yProps = a11y
    ? ({
        accessible: true,
        accessibilityRole: 'button' as const,
        accessibilityLabel: a11y.label,
        accessibilityActions: [
          { name: 'poke', label: 'Poke' },
          { name: 'cheer', label: 'Cheer' },
        ],
        onAccessibilityAction: (e: AccessibilityActionEvent) => {
          if (e.nativeEvent.actionName === 'poke') {
            a11y.onPoke?.();
            pokeNow();
          } else if (e.nativeEvent.actionName === 'cheer') {
            a11y.onCheer?.();
            cheerNow();
          }
        },
      } as const)
    : ({
        importantForAccessibility: 'no-hide-descendants' as const,
        'aria-hidden': true,
        accessible: false,
      } as const);

  return (
    <View
      style={[styles.stage, style]}
      {...a11yProps}
      onLayout={(e) => {
        wrapWidth.current = e.nativeEvent.layout.width;
      }}
      onStartShouldSetResponder={() => !paused}
      onResponderGrant={beginTouch}
      onResponderMove={moveTouch}
      onResponderRelease={endTouch}
      onResponderTerminate={endTouch}
    >
      <PixelCharacter
        companionId={companionId}
        state={state}
        direction={silhouette ? null : direction}
        size={size}
        fps={8}
        paused={paused}
        silhouette={silhouette}
        floating={!silhouette && state === 'idle' && !direction}
        animate={!silhouette}
        sleepPlayback={sleeping && !silhouette ? COSMETIC_SLEEP_PLAYBACK : null}
        finite={finiteRun && !silhouette}
        playbackId={playbackId}
        onPlaybackComplete={onReactionComplete}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
  },
});

/** Static helper for screens deciding between the two stage implementations. */
export function pngStageAvailable(companionId: string): boolean {
  return hasCharacterArt(companionId);
}
