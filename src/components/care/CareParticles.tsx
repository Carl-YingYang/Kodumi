/**
 * CareParticles: lightweight pooled floaters for the care room (hearts while
 * petting, crumbs while eating, Zzz while sleeping, sparkles for celebrate).
 * Each particle is one short-lived Animated.View (auto-unmounts after ~1.1s);
 * the pool is capped at MAX_PARTICLES and reduced motion collapses every
 * burst to a single static particle. Loop emission (petting / sleeping Zzz)
 * is one shared interval, stopped by the parent.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { FONT } from '@/constants/theme';
import { Z } from '@/constants/z';
import { useThemeColors } from '@/state/ThemeProvider';

export type ParticleKind = 'heart' | 'crumb' | 'zzz' | 'sparkle';

interface ParticleSeed {
  id: number;
  kind: ParticleKind;
  /** Horizontal offset from the stage center (px). */
  dx: number;
}

const MAX_PARTICLES = 6;
const PARTICLE_LIFE_MS = 1150;

const KIND_ICON: Partial<Record<ParticleKind, keyof typeof Ionicons.glyphMap>> = {
  heart: 'heart',
  sparkle: 'sparkles',
};

function Particle({ seed, accentColor, mutedColor }: { seed: ParticleSeed; accentColor: string; mutedColor: string }) {
  const y = useSharedValue(0);
  const opacity = useSharedValue(1);

  useEffect(() => {
    y.value = withTiming(-52, { duration: 950, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System });
    opacity.value = withDelay(220, withTiming(0, { duration: 850, reduceMotion: ReduceMotion.System }));
  }, [opacity, y]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: seed.dx }, { translateY: y.value }],
  }));

  const color = seed.kind === 'heart' || seed.kind === 'sparkle' ? accentColor : mutedColor;
  return (
    <Animated.View pointerEvents="none" style={[styles.particle, style]}>
      {KIND_ICON[seed.kind] ? (
        <Ionicons name={KIND_ICON[seed.kind]!} size={seed.kind === 'heart' ? 15 : 13} color={color} />
      ) : seed.kind === 'zzz' ? (
        <Text style={[styles.zzz, { color: mutedColor }]}>Z</Text>
      ) : (
        <View style={[styles.crumb, { backgroundColor: mutedColor }]} />
      )}
    </Animated.View>
  );
}

export interface CareParticlesHandle {
  /** Fire a one-shot burst (crumbs, hearts, sparkles). */
  burst(kind: ParticleKind, count?: number): void;
}

export const CareParticles = forwardRef<CareParticlesHandle, {
  /** Continuous emission (petting hearts / sleeping Zzz). */
  loop?: boolean;
  loopKind?: ParticleKind;
  loopIntervalMs?: number;
  reducedMotion?: boolean;
}>(function CareParticles({ loop, loopKind = 'heart', loopIntervalMs = 340, reducedMotion = false }, ref) {
  const C = useThemeColors();
  const [particles, setParticles] = useState<ParticleSeed[]>([]);
  const nextId = useRef(1);
  const reducedRef = useRef(reducedMotion);
  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const spawn = useCallback((kind: ParticleKind, count: number) => {
    const capped = reducedRef.current ? Math.min(count, 1) : count;
    const batch: ParticleSeed[] = [];
    for (let i = 0; i < capped; i += 1) {
      batch.push({ id: nextId.current, kind, dx: -16 + ((nextId.current * 13) % 36) });
      nextId.current += 1;
    }
    if (batch.length === 0) return;
    setParticles((prev) => [...prev, ...batch].slice(-MAX_PARTICLES));
    const ids = new Set(batch.map((b) => b.id));
    setTimeout(() => {
      setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
    }, PARTICLE_LIFE_MS);
  }, []);

  useImperativeHandle(ref, () => ({ burst: (kind, count = 5) => spawn(kind, count) }), [spawn]);

  // Loop emission at full motion; a slower single-particle drip otherwise.
  useEffect(() => {
    if (!loop) return undefined;
    if (reducedMotion) {
      const slow = setInterval(() => spawn(loopKind, 1), 1200);
      return () => clearInterval(slow);
    }
    const timer = setInterval(() => spawn(loopKind, 1), loopIntervalMs);
    return () => clearInterval(timer);
  }, [loop, loopKind, loopIntervalMs, reducedMotion, spawn]);

  return (
    <View pointerEvents="none" style={styles.wrap}>
      {particles.map((p) => (
        <Particle key={p.id} seed={p} accentColor={C.danger} mutedColor={C.gold} />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: '50%',
    top: 4,
    width: 1,
    alignItems: 'center',
    zIndex: Z.FLOATING,
  },
  particle: {
    position: 'absolute',
    top: 0,
  },
  zzz: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
  },
  crumb: {
    width: 6,
    height: 6,
    borderRadius: 2,
    marginTop: 6,
  },
});
