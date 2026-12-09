/**
 * CareStage: the room's interactive companion stage — this REPLACES the old
 * Poke/Cheer buttons entirely:
 *  - Tap: poke (surprised once, then idle). While asleep: wakes (surprised).
 *  - Press & hold (>=350ms): pet — happy loop + heart particles; ONE effective
 *    care pet per qualifying hold (engine enforces the per-minute cap).
 *  - Drag: 8-way look-around via the static rotation frames
 *    (`directionFromTouch`), snapping back to south on release.
 *  - ~15s without input + low Energy: yawns into a sleepy pose (cosmetic —
 *    NOT the care sleep); any touch snaps it out.
 *  - Cheer (accessibility action): happy + hearts + sparkles.
 *
 * Reduced motion: no float loop, single static particles, instant reactions.
 * The stage exposes accessibilityActions (Poke / Pet / Cheer) so screen-reader
 * users keep every gesture. One animated sprite at a time via the shared
 * ticker; all timers cleared while paused (tab blurred) or on unmount.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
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
import type { CharacterAnimState, CharacterDirection } from '@/features/companions/characterManifest';

const IDLE_MS = 15_000;
const HOLD_MS = 350;
const TAP_REACT_MS = 700;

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
  /** Base state from the room's mood (idle/happy/sad/sleeping/eating). */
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
  { companionId, stage, box, baseState, sleeping, energyLow, paused, inputLocked = false, lookDirection = null, onPetEffective, onWakeRequest, onInteract, a11yLabel },
  ref,
) {
  const reducedMotion = useReducedMotion();
  const [direction, setDirection] = useState<CharacterDirection | null>(null);
  const [petting, setPetting] = useState(false);
  const [override, setOverride] = useState<CharacterAnimState | null>(null);
  const [cosmeticSleepy, setCosmeticSleepy] = useState(false);

  const particlesRef = useRef<CareParticlesHandle>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const grantLocation = useRef<{ x: number; y: number } | null>(null);
  const grantTime = useRef(0);
  const heldRef = useRef(false);
  const movedRef = useRef(false);
  const sleepingRef = useRef(sleeping);
  sleepingRef.current = sleeping;
  const lockedRef = useRef(inputLocked);
  lockedRef.current = inputLocked;

  const jump = useSharedValue(0);

  const clearTimers = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (reactTimer.current) clearTimeout(reactTimer.current);
    idleTimer.current = null;
    holdTimer.current = null;
    reactTimer.current = null;
  }, []);

  /** A timed display-state override (latest call wins — rapid taps never queue). */
  const react = useCallback((next: CharacterAnimState, ms: number) => {
    if (reactTimer.current) clearTimeout(reactTimer.current);
    setOverride(next);
    reactTimer.current = setTimeout(() => {
      reactTimer.current = null;
      setOverride(null);
    }, ms);
  }, []);

  const resetIdle = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      // Cosmetic sleepy (never the care sleep): only when energy is low.
      setCosmeticSleepy(true);
    }, IDLE_MS);
  }, []);

  useEffect(() => {
    resetIdle();
    if (paused) clearTimers();
    return () => clearTimers();
  }, [paused, resetIdle, clearTimers]);

  // Any energy change re-evaluates the sleepy pose.
  useEffect(() => {
    if (!energyLow) setCosmeticSleepy(false);
  }, [energyLow]);

  const poke = useCallback(() => {
    if (paused) return;
    onInteract?.();
    resetIdle();
    setCosmeticSleepy(false);
    if (sleepingRef.current) {
      onWakeRequest?.();
      react('surprised', TAP_REACT_MS);
      return;
    }
    if (!reducedMotion) {
      jump.value = withSequence(
        withTiming(-9, { duration: 110, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }),
        withTiming(0, { duration: 160, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.System }),
      );
    }
    react('surprised', TAP_REACT_MS);
  }, [onInteract, onWakeRequest, paused, react, reducedMotion, resetIdle, jump]);

  const cheer = useCallback(() => {
    if (paused) return;
    onInteract?.();
    resetIdle();
    setCosmeticSleepy(false);
    react('happy', 1000);
    particlesRef.current?.burst('sparkle', 6);
  }, [onInteract, paused, react, resetIdle]);

  const petPulse = useCallback(() => {
    if (paused) return;
    onInteract?.();
    resetIdle();
    react('happy', 1000);
    particlesRef.current?.burst('heart', 4);
  }, [onInteract, paused, react, resetIdle]);

  useImperativeHandle(ref, () => ({ poke, cheer, petPulse }), [poke, cheer, petPulse]);

  // --- Responder flow --------------------------------------------------------
  const beginTouch = useCallback(
    (e: GestureResponderEvent) => {
      if (paused || lockedRef.current) return;
      onInteract?.();
      clearTimers();
      grantLocation.current = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY };
      grantTime.current = Date.now();
      heldRef.current = false;
      movedRef.current = false;
      resetIdle();
      setCosmeticSleepy(false);
      if (sleepingRef.current) {
        // The first touch wakes; the room handles the care-sleep toggle.
        onWakeRequest?.();
        react('surprised', TAP_REACT_MS);
        return;
      }
      holdTimer.current = setTimeout(() => {
        heldRef.current = true;
        setPetting(true);
        setOverride('happy');
        onPetEffective?.();
      }, HOLD_MS);
    },
    [clearTimers, onInteract, onPetEffective, onWakeRequest, paused, react, resetIdle],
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
      setPetting(false);
      react('happy', 450);
    } else if (!movedRef.current && Date.now() - grantTime.current < HOLD_MS) {
      poke();
    }
    heldRef.current = false;
    movedRef.current = false;
    grantLocation.current = null;
    resetIdle();
  }, [direction, paused, petting, poke, react, resetIdle]);

  // --- Visual state resolution ----------------------------------------------
  const displayState: CharacterAnimState = override ?? (petting ? 'happy' : baseState);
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

  const floating =
    !cosmeticSleepy && !sleeping && !activeDirection && displayState === 'idle' && !reducedMotion && !paused;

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
          animate={!reducedMotion}
          paused={paused}
          floating={floating}
          state={cosmeticSleepy ? 'sleeping' : displayState}
          direction={activeDirection}
          fps={8}
        />
      </Animated.View>
      <CareParticles
        ref={particlesRef}
        loop={Boolean(petting) || (Boolean(sleeping) && !reducedMotion)}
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
