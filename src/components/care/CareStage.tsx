/**
 * CareStage: the room's interactive companion stage — this REPLACES the old
 * Poke/Cheer buttons entirely:
 *  - Tap: poke (surprised for exactly TWO complete animation cycles, then
 *    idle). While asleep: wakes (surprised).
 *  - Press & hold (>=350ms): pet — happy loop + heart particles while held;
 *    on release the happy reaction plays at most two complete cycles, then
 *    idle. ONE effective care pet per qualifying hold (engine caps it).
 *  - Drag: 8-way look-around via the static rotation frames
 *    (`directionFromTouch`), snapping back to south on release.
 *  - ~15s without input + low Energy: a BRIEF YAWN (the surprised pose, two
 *    cycles) — NEVER the sleeping loop. Low energy otherwise speaks through
 *    the room's moon thought bubble; idle time can never show sleep frames
 *    (features/care/visualState.ts: sleeping ONLY from care.sleeping).
 *  - Cheer (accessibility action): happy (two cycles) + hearts + sparkles.
 *
 * ANIMATION CONTRACT (see features/companions/characterPlayback.ts):
 *  - Idle is the resting state; every temporary reaction plays exactly TWO
 *    complete cycles of its RESOLVED frame list (frame-counted by
 *    PixelCharacter, never a hardcoded timeout) and then returns to idle.
 *  - Sleep plays TWO explicit phases inside the PNG renderer (frame-counted
 *    on the shared ticker, never a timeout): a one-pass falling-asleep
 *    introduction (sleeping 00-08) on a GENUINE awake -> sleeping transition
 *    (care sleep toggled on — nothing else), then the
 *    resting 05-08 loop until wake. A mount with the companion ALREADY
 *    persisted as sleeping starts directly in the resting loop (a remount,
 *    app restart or tab refocus never replays the falling-asleep pass).
 *    Pause/resume preserves the phase and frame position; waking settles to
 *    idle from its first frame.
 *  - Display-state priority (features/care/visualState.ts): care sleep >
 *    eating > pet hold > finite reaction > idle. THE sleeping frames play
 *    ONLY when care.sleeping is true — waking (button, tap or auto-wake)
 *    immediately shows surprised then idle and the sleep playback state is
 *    torn down with the state change (PixelCharacter).
 *  - Pause/unmount cancels transient reactions (they never resume stale);
 *    persistent care states re-derive from props on resume. Latest
 *    interaction wins — a new reaction restarts from its first frame and
 *    invalidates the previous run's completion.
 *  - Code-drawn companions (no frame lists) get the same two-beat experience
 *    through the matched CODED_REACTION_MS bound, then restore their resting
 *    expression.
 *
 * Reduced motion: no float loop, single static particles, reactions are
 * static and bounded (no frame ticking — the ticker never runs).
 * The stage exposes accessibilityActions (Poke / Pet / Cheer) so screen-reader
 * users keep every gesture. One animated sprite at a time via the shared
 * ticker; all timers cleared while paused (tab blurred) or on unmount.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent, type GestureResponderEvent } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { CareParticles, type CareParticlesHandle } from './CareParticles';
import { CompanionArt } from '@/components/companions/CompanionArt';
import { directionFromTouch } from '@/components/characters/PixelCharacter';
import type { CareStage as GrowthStage } from '@/features/care/careTypes';
import { deriveVisualState } from '@/features/care/visualState';
import { CODED_REACTION_MS, SLEEPING_INTRO_WINDOW, SLEEPING_LOOP_WINDOW, type SleepPlayback } from '@/features/companions/characterPlayback';
import { hasCharacterArt } from '@/features/companions/characterManifest';
import { playCompanionVoice, playWakeBlip, startPurr, stopPurr } from '@/features/companions/sound/soundEngine';
import { resolveStageArtId } from '@/features/companions/stageArt';
import type { CharacterAnimState, CharacterDirection } from '@/features/companions/characterManifest';

const IDLE_MS = 15_000;
const HOLD_MS = 350;

export interface CareStageHandle {
  poke(): void;
  cheer(): void;
  petPulse(): void;
}

export interface CareStageProps {
  companionId: string;
  stage: GrowthStage | null;
  /** Display box in dp (the pixel-perfect helper caps the scale inside). */
  box: number;
  /** Opt-in extra pixel-perfect scale step (e.g. 8 -> the baked x8 set) so
   *  the Care Room companion renders noticeably larger, still pixel-crisp.
   *  Default: standard ladder — every other screen stays unchanged. */
  upscaleTo?: number;
  /** Persistent base state from the room: eating / sleeping / idle. */
  baseState: CharacterAnimState;
  /** Care sleep (lights off). Taps wake instead of poke. */
  sleeping: boolean;
  /** Cosmetic sleepy idle (low energy + no input for ~15s). */
  energyLow: boolean;
  /** Freeze everything (tab blurred). Animation pauses, timers clear. */
  paused: boolean;
  /** Block touch input only (eating bite) — the animation keeps running. */
  inputLocked?: boolean;
  /** 8-way look direction driven from OUTSIDE (the play toy). While set it
   *  overrides the stage's own drag look-around; null releases the pose. */
  lookDirection?: CharacterDirection | null;
  /** ONE effective care pet per qualifying hold (already capped in the engine). */
  onPetEffective?: () => void;
  /** Tap while asleep — the room performs the wake. */
  onWakeRequest?: () => void;
  /** Any user interaction (hint dismissal etc.). */
  onInteract?: () => void;
  a11yLabel: string;
}

export const CareStage = forwardRef<CareStageHandle, CareStageProps>(function CareStage(
  { companionId, stage, box, upscaleTo, baseState, sleeping, energyLow, paused, inputLocked = false, lookDirection = null, onPetEffective, onWakeRequest, onInteract, a11yLabel },
  ref,
) {
  const reducedMotion = useReducedMotion();
  const [direction, setDirection] = useState<CharacterDirection | null>(null);
  const [petting, setPetting] = useState(false);
  /** Current finite reaction override (null = no temporary reaction). */
  const [reaction, setReaction] = useState<CharacterAnimState | null>(null);
  /** Playback generation — bumping it restarts the reaction from frame 0 and
   *  invalidates the previous run's completion (latest interaction wins). */
  const [playbackId, setPlaybackId] = useState(0);
  // Cosmetic-sleep REMOVED: idle time / low energy must never show sleeping
  // frames. The low-energy idle beat is now a brief yawn REACTION below.

  const particlesRef = useRef<CareParticlesHandle>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactionGen = useRef(0);
  const grantLocation = useRef<{ x: number; y: number } | null>(null);
  const grantTime = useRef(0);
  const heldRef = useRef(false);
  const movedRef = useRef(false);
  const sleepingRef = useRef(sleeping);
  sleepingRef.current = sleeping;
  /** Stable access to startReaction for timer callbacks defined before it. */
  const startReactionRef = useRef<(next: CharacterAnimState) => void>(() => {});
  const lockedRef = useRef(inputLocked);
  lockedRef.current = inputLocked;

  const jump = useSharedValue(0);

  /** Whether this companion animates through the PNG pipeline (stage art
   *  included). Only the PNG path can frame-count a reaction; the code-drawn
   *  fallback uses the matched static two-beat duration instead. */
  const usesPng = useMemo(() => {
    const artId = resolveStageArtId(companionId, stage);
    return artId !== companionId || hasCharacterArt(artId);
  }, [companionId, stage]);

  const clearTimers = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (reactTimer.current) clearTimeout(reactTimer.current);
    idleTimer.current = null;
    holdTimer.current = null;
    reactTimer.current = null;
  }, []);

  /** Cancel any transient reaction (its fallback timer dies with the
   *  reaction state via the static-fallback effect's cleanup). */
  const cancelReaction = useCallback(() => {
    setReaction(null);
  }, []);

  /**
   * Start a temporary reaction (STATE ONLY — timers live in the
   * static-fallback effect below). Frame-counted two-loop playback for the
   * PNG path (completion via PixelCharacter); a bounded static two-beat
   * duration for the code-drawn path and for reduced motion. Latest call
   * wins: the new run starts from its first frame and the old run can never
   * resolve it.
   */
  const startReaction = useCallback((next: CharacterAnimState) => {
    reactionGen.current += 1;
    setReaction(next);
    setPlaybackId(reactionGen.current);
  }, []);
  startReactionRef.current = startReaction;

  /**
   * Static-fallback completion: when the run cannot be frame-counted (the
   * code-drawn path, or reduced motion where the ticker never runs), the
   * bounded CODED_REACTION_MS timer clears the reaction. Re-armed per
   * playbackId so the LATEST run always wins, and torn down automatically
   * on reaction change/unmount (no leaked timers across state changes).
   */
  useEffect(() => {
    if (!reaction || petting) return undefined;
    if (usesPng && !reducedMotion) return undefined;
    const timer = setTimeout(() => {
      reactTimer.current = null;
      setReaction(null);
    }, CODED_REACTION_MS);
    reactTimer.current = timer;
    return () => {
      clearTimeout(timer);
    };
  }, [reaction, playbackId, petting, usesPng, reducedMotion]);

  /** Finite-run completion from the PNG renderer (fires exactly once per run;
   *  a newer run has already torn this run's subscription down). */
  const onReactionComplete = useCallback(() => {
    setReaction(null);
  }, []);

  const resetIdle = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      // Low-energy idle beat: a BRIEF yawn reaction (two cycles of the
      // surprised pose). NEVER the sleeping loop — sleeping frames are
      // reserved for care.sleeping (visualState.ts). Sleeping companions
      // simply keep resting; awake low-energy ones yawn once.
      if (!sleepingRef.current) {
        startReactionRef.current('surprised');
      }
    }, IDLE_MS);
  }, []);

  // --- Lifecycle cancellations (render-phase state adjustments) -------------
  // Cancel, don't resume: transient reactions and holds die on blur, on care
  // sleep, and on energy recovery; persistent care states (sleeping / eating)
  // re-derive from props. Doing this during render (react.dev "adjusting
  // state when a prop changes") means the FIRST frame with the new reality is
  // already clean — a stale reaction can never flash, let alone get stuck.

  const [prevPaused, setPrevPaused] = useState(paused);
  if (paused !== prevPaused) {
    setPrevPaused(paused);
    setReaction(null);
    setPetting(false);
  }

  const [prevSleeping, setPrevSleeping] = useState(sleeping);
  if (sleeping !== prevSleeping) {
    setPrevSleeping(sleeping);
    if (sleeping) {
      // Entering care sleep: sleep takes display priority, so drop any
      // transient reaction or hold (it would otherwise re-surface after
      // waking). Stale overrides at wake are impossible: entry cancelled them.
      setReaction(null);
      setPetting(false);
    } else {
      // WAKING (dock button, card button, tap, or auto-wake): immediately
      // surprised-then-idle. The render-phase adjustment makes the FIRST
      // awake frame already show the wake reaction; the sprite's sleep
      // playback tears down with the sleeping prop flip (PixelCharacter),
      // so sleep frames can never linger. A tap-wake's own reaction
      // (startReaction in the touch handlers) supersedes this one —
      // latest wins — and no hold can survive the transition.
      setPetting(false);
      reactionGen.current += 1;
      setReaction('surprised');
      setPlaybackId(reactionGen.current);
    }
  }

  // --- Sleep playback mode (two-phase intro -> loop inside PixelCharacter) --
  // `sleepFromAwake` marks the CURRENT sleeping display period as having
  // begun with a GENUINE awake -> sleeping flip (care sleep toggled on, or
  // the cosmetic low-energy yawn): only then does the renderer play the
  // one-pass falling-asleep introduction (00-08) before the resting 05-08
  // loop. A mount with the companion ALREADY persisted as sleeping
  // initializes `prevSleepDisplay` to true and never flips, so
  // `sleepFromAwake` stays false and playback begins directly in the
  // resting loop — a remount or app restart never replays the introduction.
  // Entering care sleep while the cosmetic sleep is already showing is NOT
  // a new flip (the companion never visually woke), so no second intro
  // plays; waking flips it back off and the next genuine sleep re-arms it.
  // Sleep display IS the care flag (one source of truth). `sleepFromAwake`
  // marks the CURRENT sleeping period as having begun with a GENUINE
  // awake -> sleeping flip (care sleep toggled on): only then does the
  // renderer play the one-pass falling-asleep introduction (00-08) before
  // the resting 05-08 loop. A mount with the companion ALREADY persisted as
  // sleeping initializes prevSleepDisplay to true and never flips, so
  // playback begins directly in the resting loop — a remount or app
  // restart never replays the introduction. Entering care sleep always IS
  // a genuine flip; waking flips it back off and the next sleep re-arms it.
  const sleepDisplay = sleeping;
  const [prevSleepDisplay, setPrevSleepDisplay] = useState(sleepDisplay);
  const [sleepFromAwake, setSleepFromAwake] = useState(false);
  if (sleepDisplay !== prevSleepDisplay) {
    setPrevSleepDisplay(sleepDisplay);
    setSleepFromAwake(sleepDisplay);
  }
  // Memoized so the sprite's playback effects see a stable identity.
  const sleepPlayback = useMemo<SleepPlayback | null>(
    () => (sleepDisplay ? { intro: SLEEPING_INTRO_WINDOW, loop: SLEEPING_LOOP_WINDOW, playIntro: sleepFromAwake } : null),
    [sleepDisplay, sleepFromAwake],
  );

  const [prevEnergyLow, setPrevEnergyLow] = useState(energyLow);
  if (energyLow !== prevEnergyLow) {
    setPrevEnergyLow(energyLow);
    // No cosmetic state to clear any more: recovery just stops future yawns
    // (the idle timer checks the ref when it fires).
  }

  // Timers and refs are cleared in effects (never during render): a cleared
  // timeout can never leave a stuck reaction because the matching state was
  // already cleared above in the same pass.
  useEffect(() => {
    if (paused) {
      clearTimers();
      heldRef.current = false;
      return clearTimers; // unmount cleanup
    }
    resetIdle();
    return clearTimers;
  }, [paused, resetIdle, clearTimers]);

  useEffect(() => {
    if (!sleeping) return;
    if (reactTimer.current) {
      clearTimeout(reactTimer.current);
      reactTimer.current = null;
    }
    heldRef.current = false;
  }, [sleeping]);

  const poke = useCallback(() => {
    if (paused) return;
    onInteract?.();
    resetIdle();
    if (sleepingRef.current) {
      onWakeRequest?.();
      playWakeBlip(); // the waking tap gets its tiny rising blip
      startReaction('surprised');
      return;
    }
    if (!reducedMotion) {
      jump.value = withSequence(
        withTiming(-9, { duration: 110, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }),
        withTiming(0, { duration: 160, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.System }),
      );
    }
    startReaction('surprised');
    // THE voice: the companion now answers every poke with its species motif
    // (the collection stage already did this - the care room was silent).
    playCompanionVoice(companionId);
  }, [companionId, onInteract, onWakeRequest, paused, startReaction, reducedMotion, resetIdle, jump]);

  const cheer = useCallback(() => {
    if (paused) return;
    onInteract?.();
    resetIdle();
    startReaction('happy');
    particlesRef.current?.burst('sparkle', 6);
    playCompanionVoice(companionId, { expression: 'happy', rate: 1.1 });
  }, [companionId, onInteract, paused, startReaction, resetIdle]);

  const petPulse = useCallback(() => {
    if (paused) return;
    onInteract?.();
    resetIdle();
    startReaction('happy');
    particlesRef.current?.burst('heart', 4);
    playCompanionVoice(companionId, { expression: 'happy' });
  }, [companionId, onInteract, paused, startReaction, resetIdle]);

  useImperativeHandle(ref, () => ({ poke, cheer, petPulse }), [poke, cheer, petPulse]);

  // --- Responder flow --------------------------------------------------------
  const beginTouch = useCallback(
    (e: GestureResponderEvent) => {
      if (paused || lockedRef.current) return;
      onInteract?.();
      clearTimers();
      cancelReaction();
      grantLocation.current = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY };
      grantTime.current = Date.now();
      heldRef.current = false;
      movedRef.current = false;
      resetIdle();
      if (sleepingRef.current) {
        // The first touch wakes; the room handles the care-sleep toggle.
        onWakeRequest?.();
        playWakeBlip();
        startReaction('surprised');
        return;
      }
      holdTimer.current = setTimeout(() => {
        heldRef.current = true;
        setPetting(true); // happy loops while held (no finite run yet)
        startPurr(companionId); // low rumbling purr while the pet holds
        onPetEffective?.();
      }, HOLD_MS);
    },
    [companionId, cancelReaction, clearTimers, onInteract, onPetEffective, onWakeRequest, paused, startReaction, resetIdle],
  );

  const moveTouch = useCallback(
    (e: GestureResponderEvent) => {
      if (paused || lockedRef.current || !grantLocation.current) return;
      const dx = e.nativeEvent.locationX - grantLocation.current.x;
      const dy = e.nativeEvent.locationY - grantLocation.current.y;
      if (Math.hypot(dx, dy) > 12) movedRef.current = true;
      const next = directionFromTouch(dx, dy, 12);
      if (next) {
        if (holdTimer.current) {
          clearTimeout(holdTimer.current);
          holdTimer.current = null;
        }
        setPetting(false);
        setDirection((prev) => (prev === next ? prev : next));
      }
    },
    [paused],
  );

  const endTouch = useCallback(() => {
    if (paused || lockedRef.current) return;
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    if (direction) {
      setDirection(null); // snap back to south
    } else if (heldRef.current || petting) {
      // Hold ends: the happy reaction is bounded to two complete cycles.
      setPetting(false);
      stopPurr(); // purr only runs while the pet is held
      startReaction('happy');
    } else if (!movedRef.current && Date.now() - grantTime.current < HOLD_MS) {
      poke();
    }
    heldRef.current = false;
    movedRef.current = false;
    grantLocation.current = null;
    resetIdle();
  }, [direction, paused, petting, poke, startReaction, resetIdle]);

  // Safety net: the purr never outlives the stage (sleep, tab switch, unmount).
  useEffect(() => {
    if (sleeping || paused) stopPurr();
  }, [sleeping, paused]);
  useEffect(() => stopPurr, []);

  // --- Visual state resolution ----------------------------------------------
  // ONE pure source of truth (features/care/visualState.ts): the sleeping
  // frames play ONLY when care.sleeping is true; low energy / idle time
  // surface as idle + the room's moon bubble or the brief yawn reaction.
  const displayState: CharacterAnimState = deriveVisualState(
    { sleeping },
    { eating: baseState === 'eating', petting, reaction },
  );
  /** A reaction is frame-counted only on the PNG path with full motion. */
  const finite = Boolean(reaction) && !petting && !reducedMotion && usesPng;
  const activeDirection = lookDirection ?? direction;

  const jumpStyle = useAnimatedStyle(() => ({ transform: [{ translateY: jump.value }] }));

  const a11yActions: { name: string; label: string }[] = [
    { name: 'poke', label: 'Poke' },
    { name: 'pet', label: 'Pet' },
    { name: 'cheer', label: 'Cheer' },
  ];
  const onAccessibilityAction = useCallback(
    (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === 'poke') poke();
      else if (e.nativeEvent.actionName === 'pet') petPulse();
      else if (e.nativeEvent.actionName === 'cheer') cheer();
    },
    [poke, petPulse, cheer],
  );

  const floating = !sleeping && !activeDirection && displayState === 'idle' && !reducedMotion && !paused;

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityActions={a11yActions}
      onAccessibilityAction={onAccessibilityAction}
      style={[styles.stage, { width: box }]}
      onStartShouldSetResponder={() => !paused && !lockedRef.current}
      onResponderGrant={beginTouch}
      onResponderMove={moveTouch}
      onResponderRelease={endTouch}
      onResponderTerminate={endTouch}
    >
      <Animated.View style={[styles.sprite, jumpStyle]}>
        <CompanionArt
          companionId={companionId}
          stage={stage}
          size={box}
          upscaleTo={upscaleTo}
          animate={!reducedMotion}
          paused={paused}
          floating={floating}
          state={displayState}
          direction={activeDirection}
          fps={8}
          sleepPlayback={sleepPlayback}
          finite={finite}
          playbackId={playbackId}
          onPlaybackComplete={onReactionComplete}
        />
      </Animated.View>
      <CareParticles
        ref={particlesRef}
        loop={!paused && (Boolean(petting) || (Boolean(sleeping) && !reducedMotion))}
        loopKind={sleeping ? 'zzz' : 'heart'}
        reducedMotion={Boolean(reducedMotion)}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sprite: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
