/**
 * CompanionStage: the small interactive stage used by the hero card and the
 * detail view. Handles the whole interaction model:
 * - Tap: poke reaction (surprised, then happy/jiggle). 5+ rapid taps: dizzy
 *   spin, then a laugh.
 * - Press & hold (>=350ms): pet mode - love expression + floating hearts
 *   while held; releases back to happy.
 * - Eyes subtly follow the pointer/touch point (skipped for reduced motion).
 * - ~15s idle: yawn, then sleepy with Zzz; touching wakes it up.
 * - Optional light haptic via navigator.vibrate (web only, where supported).
 * - No sound, no fake stats.
 *
 * The stage itself is decorative (aria-hidden), with Poke / Pet / Cheer
 * exposed as real buttons through the imperative ref; the detail view renders
 * those plus expression preview buttons.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { PixelParticles } from '@/components/characters/PixelParticles';
import { PixelCompanion } from './PixelCompanion';
import { FONT } from '@/constants/theme';
import { Z } from '@/constants/z';
import { useThemeColors } from '@/state/ThemeProvider';
import { getCatalogCompanion } from '@/features/companions/catalog';
import type { Expression } from '@/features/companions/expressions';

const IDLE_MS = 15000;
const PET_DELAY_MS = 350;
const RAPID_WINDOW_MS = 1600;
const RAPID_TAPS = 5;

export interface CompanionStageHandle {
  poke(): void;
  petStart(): void;
  petEnd(): void;
  cheer(): void;
  setExpression(expression: Expression): void;
}

export interface CompanionStageProps {
  companionId: string;
  /** Sprite display size in px (multiple of 32 recommended). */
  size?: number;
  /** Starting expression (default neutral). */
  expression?: Expression;
  /** Locked companions render the silhouette stage (static, tiny wobble). */
  silhouette?: boolean;
  /** Called on the first interaction (tap/pet/cheer) - for hint dismissal. */
  onInteract?: () => void;
  style?: StyleProp<ViewStyle>;
}

interface FloaterSeed {
  id: number;
  kind: 'heart' | 'zzz';
}

export const CompanionStage = forwardRef<CompanionStageHandle, CompanionStageProps>(function CompanionStage(
  { companionId, size = 128, expression: initial = 'neutral', silhouette = false, onInteract, style },
  ref,
) {
  const C = useThemeColors();
  const reducedMotion = useReducedMotion();
  const entry = getCatalogCompanion(companionId);

  const [expression, setExpressionState] = useState<Expression>(initial);
  const [petting, setPetting] = useState(false);
  const [sleeping, setSleeping] = useState(false);
  const [floaters, setFloaters] = useState<FloaterSeed[]>([]);
  const [burstKey, setBurstKey] = useState(0);
  const [faceOffset, setFaceOffset] = useState({ x: 0, y: 0 });

  const floatId = useRef(0);
  const grantTime = useRef(0);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zzzTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const tapTimes = useRef<number[]>([]);
  const busy = useRef(false);
  const wrapWidth = useRef(size);

  const jump = useSharedValue(0);
  const spin = useSharedValue(0);
  const wobble = useSharedValue(0);

  const rarity = entry?.rarity ?? 'common';
  const epicPlus = rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic';

  function haptic(ms = 10) {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch {
        // best-effort only
      }
    }
  }

  function clearHoldTimers() {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (heartTimer.current) clearInterval(heartTimer.current);
    if (zzzTimer.current) clearInterval(zzzTimer.current);
    holdTimer.current = null;
    heartTimer.current = null;
    zzzTimer.current = null;
  }

  function spawnFloater(kind: FloaterSeed['kind']) {
    floatId.current += 1;
    const id = floatId.current;
    setFloaters((prev) => [...prev.slice(-5), { id, kind }]);
    setTimeout(() => setFloaters((prev) => prev.filter((f) => f.id !== id)), 1100);
  }

  function resetIdle() {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (silhouette) return;
    idleTimer.current = setTimeout(() => {
      // yawn -> sleepy with Zzz
      if (!busy.current) setExpressionState('sleepy');
      zzzTimer.current = setInterval(() => spawnFloater('zzz'), 900);
    }, IDLE_MS);
  }

  /** A timed expression that returns to the resting state afterwards. */
  function react(expr: Expression, ms: number, after?: () => void) {
    busy.current = true;
    setExpressionState(expr);
    setTimeout(() => {
      busy.current = false;
      after?.();
    }, ms);
  }

  function poke() {
    haptic();
    onInteract?.();
    setSleeping(false);
    if (zzzTimer.current) clearInterval(zzzTimer.current);
    resetIdle();
    if (silhouette) {
      if (!reducedMotion) {
        wobble.value = withSequence(
          withTiming(-2, { duration: 80, reduceMotion: ReduceMotion.System }),
          withTiming(2, { duration: 80, reduceMotion: ReduceMotion.System }),
          withTiming(0, { duration: 90, reduceMotion: ReduceMotion.System }),
        );
      }
      return;
    }
    const now = Date.now();
    tapTimes.current = [...tapTimes.current.filter((t) => now - t < RAPID_WINDOW_MS), now];
    if (tapTimes.current.length >= RAPID_TAPS) {
      tapTimes.current = [];
      if (!reducedMotion) {
        spin.value = withSequence(
          withTiming(360, { duration: 450, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
          withTiming(720, { duration: 450, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
          withTiming(0, { duration: 1 }),
        );
      }
      react('dizzy', 900, () => react('excited', 800));
      if (epicPlus) setBurstKey((k) => k + 1);
      return;
    }
    if (busy.current) return;
    if (!reducedMotion) {
      jump.value = withSequence(
        withTiming(-10, { duration: 110, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }),
        withTiming(0, { duration: 160, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.System }),
      );
    }
    react('surprised', 450, () => react('happy', 700));
    if (epicPlus) setBurstKey((k) => k + 1);
  }

  function beginPet() {
    if (silhouette) return;
    grantTime.current = Date.now();
    clearHoldTimers();
    resetIdle();
    onInteract?.();
    haptic(6);
    holdTimer.current = setTimeout(() => {
      setPetting(true);
      setExpressionState('love');
      if (reducedMotion) {
        spawnFloater('heart');
      } else {
        heartTimer.current = setInterval(() => spawnFloater('heart'), 320);
      }
    }, PET_DELAY_MS);
  }

  function endPet(asTap: boolean) {
    const heldFor = Date.now() - grantTime.current;
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (heartTimer.current) clearInterval(heartTimer.current);
    holdTimer.current = null;
    heartTimer.current = null;
    if (petting) {
      setPetting(false);
      react('happy', 700);
    } else if (asTap && heldFor < PET_DELAY_MS) {
      poke();
    }
    resetIdle();
  }

  function cheer() {
    if (silhouette) return;
    haptic(12);
    setSleeping(false);
    if (zzzTimer.current) clearInterval(zzzTimer.current);
    resetIdle();
    if (!reducedMotion) {
      jump.value = withSequence(
        withTiming(-14, { duration: 130, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }),
        withTiming(0, { duration: 150, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.System }),
        withTiming(-8, { duration: 110, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }),
        withTiming(0, { duration: 140, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.System }),
      );
    }
    react('excited', 1000);
    if (epicPlus) setBurstKey((k) => k + 1);
  }

  useImperativeHandle(ref, () => ({
    poke: () => poke(),
    petStart: () => beginPet(),
    petEnd: () => endPet(false),
    cheer: () => cheer(),
    setExpression: (expr: Expression) => {
      if (silhouette) return;
      setSleeping(false);
      if (zzzTimer.current) clearInterval(zzzTimer.current);
      resetIdle();
      setExpressionState(expr);
    },
  }));

  useEffect(() => {
    resetIdle();
    return () => {
      clearHoldTimers();
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Eye follow (pointer/touch) -------------------------------------------
  function follow(locationX: number) {
    if (silhouette || reducedMotion) return;
    const dx = locationX - wrapWidth.current / 2;
    const next = Math.max(-2, Math.min(2, Math.round((dx / (wrapWidth.current / 2)) * 2)));
    setFaceOffset((prev) => (prev.x === next ? prev : { x: next, y: 0 }));
  }

  const jumpStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: jump.value }, { rotate: `${spin.value % 360}deg` }, { translateX: wobble.value }],
  }));

  return (
    <View
      style={[styles.stage, style]}
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      accessible={false}
    >
      <View
        style={styles.spriteWrap}
        onLayout={(e) => {
          wrapWidth.current = e.nativeEvent.layout.width;
        }}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          beginPet();
          follow(e.nativeEvent.locationX);
        }}
        onResponderMove={(e) => follow(e.nativeEvent.locationX)}
        onResponderRelease={() => endPet(true)}
        onResponderTerminate={() => endPet(false)}
      >
        <Animated.View style={jumpStyle}>
          <PixelCompanion
            companionId={companionId}
            size={size}
            expression={sleeping ? 'sleepy' : expression}
            silhouette={silhouette}
            animated={!silhouette && !reducedMotion}
            flair
            faceOffset={faceOffset}
          />
        </Animated.View>
        {!silhouette ? (
          <PixelParticles burst={burstKey} spread={size * 0.9} size={Math.max(16, size * 0.18)} count={rarity === 'mythic' ? 12 : 9} />
        ) : null}
        {floaters.map((f) => (
          <FloaterParticle key={f.id} kind={f.kind} x={size * (0.62 + (f.id % 3) * 0.12)} heartColor={C.danger} zzzColor={C.textMuted} />
        ))}
      </View>
    </View>
  );
});

/** Floating heart / Zzz particle. */
function FloaterParticle({ kind, x, heartColor, zzzColor }: { kind: 'heart' | 'zzz'; x: number; heartColor: string; zzzColor: string }) {
  const y = useSharedValue(0);
  const opacity = useSharedValue(1);
  useEffect(() => {
    y.value = withTiming(-46, { duration: 950, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System });
    opacity.value = withDelay(250, withTiming(0, { duration: 950, reduceMotion: ReduceMotion.System }));
  }, [opacity, y]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: x, top: 6, zIndex: Z.FLOATING }, style]}
    >
      {kind === 'heart' ? (
        <Ionicons name="heart" size={16} color={heartColor} />
      ) : (
        <Text style={[styles.zzz, { color: zzzColor }]}>Z</Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  spriteWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  zzz: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
  },
});
