/**
 * PngCompanionStage: the interactive stage for companions with PNG art
 * (kodumi, commit-phoenix, compile-dragon, kernel-kitsune, nebulumi,
 * root-stag). Mirrors the CompanionStage interaction model, simplified for
 * the 6 animation states the PNG pipeline provides:
 * - Tap: wake + `surprised` once (manifest fallback for missing states,
 *   e.g. Kodumi), then back to idle.
 * - Press & hold (>=350ms): `happy` loop while held, back to idle on release.
 * - Drag/touch move: 8-direction look-around via the static rotation frames,
 *   snaps back to south after release.
 * - After ~15s without input: `sleeping`; any touch wakes with `surprised`.
 * - Poke/Cheer exposed through the same imperative handle as CompanionStage
 *   so the hero card buttons keep working.
 *
 * All timers are cleared on unmount and while paused (screen blurred); rapid
 * taps never queue animations (single react-timer, latest wins).
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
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

const IDLE_MS = 15000;
const HOLD_MS = 350;
const TAP_REACT_MS = 900;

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
  const [direction, setDirection] = useState<CharacterDirection | null>(null);
  const [sleeping, setSleeping] = useState(false);

  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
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
    if (reactTimer.current) clearTimeout(reactTimer.current);
    idleTimer.current = null;
    holdTimer.current = null;
    reactTimer.current = null;
  }

  function resetIdle() {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (silhouette) return;
    idleTimer.current = setTimeout(() => {
      setSleeping(true);
      setState('sleeping');
    }, IDLE_MS);
  }

  /** A timed state that returns to idle afterwards (latest call wins — rapid
   *  taps never stack queued reactions). */
  function react(next: CharacterAnimState, ms: number) {
    if (reactTimer.current) clearTimeout(reactTimer.current);
    setState(next);
    reactTimer.current = setTimeout(() => {
      reactTimer.current = null;
      setState('idle');
    }, ms);
  }

  /** Wakes from sleep with a surprised reaction. Returns true if it woke. */
  function wake(): boolean {
    if (!sleepingRef.current) return false;
    setSleeping(false);
    sleepingRef.current = false;
    react('surprised', TAP_REACT_MS);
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
      setState('happy'); // happy loop while held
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
      // Short clean press = tap: surprised once, then idle.
      react('surprised', TAP_REACT_MS);
    } else if (heldRef.current) {
      react('happy', 450);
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
    if (!woke) react('surprised', TAP_REACT_MS);
    resetIdle();
  }

  function cheerNow() {
    if (silhouette || paused) return;
    onInteract?.();
    clearTimers();
    setSleeping(false);
    sleepingRef.current = false;
    react('happy', TAP_REACT_MS);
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
      setState('happy'); // happy loop while held
      resetIdle();
    },
    petEnd: () => {
      if (silhouette || paused) return;
      if (heldRef.current) {
        heldRef.current = false;
        react('happy', 450);
      }
      resetIdle();
    },
    setAnimatedState: (next: CharacterAnimState) => {
      if (silhouette || paused) return;
      onInteract?.();
      clearTimers();
      setSleeping(false);
      sleepingRef.current = false;
      const resolved = resolveCharacterState(companionId, next);
      setState(resolved ? resolved.state : 'idle');
      resetIdle();
    },
  }));

  useEffect(() => {
    resetIdle();
    if (paused) clearTimers();
    return () => clearTimers();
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
