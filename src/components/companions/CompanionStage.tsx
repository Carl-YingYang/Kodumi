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
 * - Phase 6b: every interaction also has a synthesized SOUND counterpart
 *   through the companion voice engine (poke voice with capped pitch rise on
 *   rapid taps, purr while petting, yawn, wake blip, equip jingle on cheer).
 *   Sounds are gated by the companion-voice toggle + master mute inside the
 *   engine and always mirror a visual that exists independently.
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
import { CODED_REACTION_BEAT_MS, CODED_REACTION_MS } from '@/features/companions/characterPlayback';
import {
  playCompanionVoice,
  playEquipJingle,
  playVoiceMotif,
  playWakeBlip,
  startPurr,
  stopPurr,
} from '@/features/companions/sound/soundEngine';
import { YAWN_VOICE_DEF } from '@/features/companions/sound/voices';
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
  /** Freeze everything (screen blurred / sheet closed): all timers clear,
   *  transient expressions cancel and the resting expression is restored. */
  paused?: boolean;
  /** Called on the first interaction (tap/pet/cheer) - for hint dismissal. */
  onInteract?: () => void;
  /** When present the stage itself becomes an accessible "Play with <name>"
   *  button exposing Poke/Cheer as accessibility actions (hero, no buttons). */
  a11y?: { label: string; onPoke?: () => void; onCheer?: () => void } | null;
  style?: StyleProp<ViewStyle>;
}

interface FloaterSeed {
  id: number;
  kind: 'heart' | 'zzz';
}

export const CompanionStage = forwardRef<CompanionStageHandle, CompanionStageProps>(function CompanionStage(
  { companionId, size = 128, expression: initial = 'neutral', silhouette = false, paused = false, onInteract, a11y = null, style },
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
  const reactTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The expression the stage settles on (initial or the last manual
   *  preview). Transient reactions always restore it when they end. State
   *  (not a ref) so the paused render can derive the settled expression. */
  const [restingExpr, setRestingExpr] = useState<Expression>(initial);
  const tapTimes = useRef<number[]>([]);
  const busy = useRef(false);
  /** True after the first real interaction - gates timer-driven sounds so
   *  nothing ever autoplays before a gesture has unlocked the audio backend. */
  const hasInteracted = useRef(false);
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

  function clearReactTimer() {
    if (reactTimer.current) clearTimeout(reactTimer.current);
    reactTimer.current = null;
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
      // yawn -> sleepy with Zzz. The yawn sound only plays once a prior user
      // gesture has unlocked the audio backend (gesture contract: a stage
      // that was never touched stays silent).
      if (!busy.current) {
        setExpressionState('sleepy');
        setSleeping(true);
        if (hasInteracted.current) playVoiceMotif(YAWN_VOICE_DEF);
      }
      zzzTimer.current = setInterval(() => spawnFloater('zzz'), 900);
    }, IDLE_MS);
  }

  /**
   * A temporary expression with a BOUNDED two-beat lifetime. The code-drawn
   * companions have no per-state frame lists to count, so the bound is the
   * matched static duration (CODED_REACTION_MS = two cycles of the nominal
   * 9-frame @ 8fps reaction). When the bound elapses the RESTING expression
   * is restored — a transient expression can never get stuck, and each new
   * react() call cancels the previous timer (latest wins, nothing queues).
   */
  function react(expr: Expression, ms: number, after?: () => void) {
    clearReactTimer();
    busy.current = true;
    setExpressionState(expr);
    reactTimer.current = setTimeout(() => {
      reactTimer.current = null;
      busy.current = false;
      if (after) {
        after();
      } else {
        setExpressionState(restingExpr);
      }
    }, ms);
  }

  function poke() {
    haptic();
    onInteract?.();
    hasInteracted.current = true;
    if (sleeping) playWakeBlip(); // wake from idle (visual: sleepy -> surprised below)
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
    const tapCount = tapTimes.current.length;
    // Rapid taps excite the voice: capped tempo + pitch rise, resetting after
    // ~1.5s of idle (RAPID_WINDOW_MS). Always paired with a visual below.
    const voiceRate = 1 + Math.min(tapCount, RAPID_TAPS) * 0.08;
    const voicePitch = Math.min(tapCount, RAPID_TAPS) * 0.5;
    if (tapCount >= RAPID_TAPS) {
      tapTimes.current = [];
      if (!reducedMotion) {
        spin.value = withSequence(
          withTiming(360, { duration: 450, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
          withTiming(720, { duration: 450, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
          withTiming(0, { duration: 1 }),
        );
      }
      // Two reaction beats: dizzy, excited, then the resting expression.
      react('dizzy', CODED_REACTION_BEAT_MS, () => react('excited', CODED_REACTION_BEAT_MS));
      playCompanionVoice(companionId, { rate: voiceRate, pitchOffsetSemitones: voicePitch });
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
    // Two reaction beats: surprised, happy, then the resting expression.
    react('surprised', CODED_REACTION_BEAT_MS, () => react('happy', CODED_REACTION_BEAT_MS));
    playCompanionVoice(companionId, { rate: voiceRate, pitchOffsetSemitones: voicePitch });
    if (epicPlus) setBurstKey((k) => k + 1);
  }

  function beginPet() {
    if (silhouette) return;
    hasInteracted.current = true;
    grantTime.current = Date.now();
    clearHoldTimers();
    resetIdle();
    onInteract?.();
    haptic(6);
    holdTimer.current = setTimeout(() => {
      // Hold registered (>=350ms): pet mode. Wake if the pet catches it
      // asleep, then start the purr loop (visual: love + floating hearts).
      if (sleeping) playWakeBlip();
      setSleeping(false);
      setPetting(true);
      setExpressionState('love');
      startPurr(companionId);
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
    // Purr stops on every release path (tap, hold end, responder terminate).
    stopPurr();
    if (petting) {
      setPetting(false);
      react('happy', CODED_REACTION_MS); // two beats, then resting
    } else if (asTap && heldFor < PET_DELAY_MS) {
      poke();
    }
    resetIdle();
  }

  function cheer() {
    if (silhouette) return;
    haptic(12);
    hasInteracted.current = true;
    if (sleeping) playWakeBlip();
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
    react('excited', CODED_REACTION_MS);
    // Celebratory jingle: the companion's own motif + its rarity flair
    // (visual: excited reaction + particle burst for epic+ rarities).
    playEquipJingle(companionId);
    if (epicPlus) setBurstKey((k) => k + 1);
  }

  useImperativeHandle(ref, () => ({
    poke: () => poke(),
    petStart: () => beginPet(),
    petEnd: () => endPet(false),
    cheer: () => cheer(),
    setExpression: (expr: Expression) => {
      if (silhouette) return;
      hasInteracted.current = true;
      if (sleeping) playWakeBlip();
      setSleeping(false);
      if (zzzTimer.current) clearInterval(zzzTimer.current);
      resetIdle();
      clearReactTimer(); // a manual preview replaces any running reaction
      busy.current = false;
      setRestingExpr(expr); // it becomes the resting expression
      setExpressionState(expr);
    },
  }));

  // Predictable reset while hidden (render-phase state adjustment, so the
  // FIRST hidden frame is already clean): timers clear in the effect below,
  // transient expressions cancel and the resting expression is restored.
  // Nothing resumes stale after the sheet reopens.
  const [prevPaused, setPrevPaused] = useState(paused);
  if (paused !== prevPaused) {
    setPrevPaused(paused);
    setPetting(false);
    setSleeping(false);
    setExpressionState(restingExpr);
  }

  // Timers and refs clear in effects (never during render).
  useEffect(() => {
    if (paused) {
      clearHoldTimers();
      clearReactTimer();
      if (idleTimer.current) clearTimeout(idleTimer.current);
      idleTimer.current = null;
      busy.current = false;
      stopPurr();
      return;
    }
    resetIdle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, silhouette]);

  useEffect(() => {
    resetIdle();
    return () => {
      clearHoldTimers();
      clearReactTimer();
      if (idleTimer.current) clearTimeout(idleTimer.current);
      stopPurr(); // unmount safety: never leave the purr loop running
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

  // With `a11y` the stage IS the accessible button (Poke/Cheer as actions);
  // without it the stage stays decorative and real buttons carry the actions.
  const a11yProps = a11y
    ? ({
        accessible: true,
        accessibilityRole: 'button' as const,
        accessibilityLabel: a11y.label,
        accessibilityActions: [
          { name: 'poke', label: 'Poke' },
          { name: 'cheer', label: 'Cheer' },
        ],
        onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) => {
          if (e.nativeEvent.actionName === 'poke') {
            a11y.onPoke?.();
            poke();
          } else if (e.nativeEvent.actionName === 'cheer') {
            a11y.onCheer?.();
            cheer();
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
