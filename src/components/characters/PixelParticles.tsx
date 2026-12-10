import { useEffect, useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

// Raw asset kept in assets/icons (never deleted); the module that used to
// re-export it (src/assets/sprites.ts) is gone with the legacy sprite code.
const STAR_SPARKLE = require('../../../assets/icons/star_sparkle.png');

interface ParticleSeed {
  angle: number;
  dist: number;
  rot: number;
  delay: number;
}

interface ParticleProps {
  seed: ParticleSeed;
  progress: SharedValue<number>;
  size: number;
  burst: number;
}

function Particle({ seed, progress, size, burst }: ParticleProps) {
  const style = useAnimatedStyle(() => {
    const t = progress.value;
    if (t <= 0) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }] };
    const dx = Math.cos(seed.angle) * seed.dist * t;
    const dy = Math.sin(seed.angle) * seed.dist * t - 14 * t;
    return {
      opacity: Math.max(0, 1.1 - t),
      transform: [
        { translateX: dx },
        { translateY: dy },
        { rotate: `${seed.rot * t}deg` },
        { scale: 0.55 + 0.75 * t },
      ],
    };
  });
  return (
    <Animated.Image
      key={`${burst}`}
      source={STAR_SPARKLE}
      fadeDuration={0}
      style={[
        styles.particle,
        { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 },
        style,
      ]}
    />
  );
}

export interface PixelParticlesProps {
  /** Increment to fire a new burst. */
  burst: number;
  count?: number;
  spread?: number;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Lightweight pixel sparkle burst. A single shared clock drives every
 * particle, so a burst costs one shared-value update and a handful of
 * UI-thread style calculations - no React re-renders during the animation.
 */
export function PixelParticles({ burst, count = 10, spread = 80, size = 20, style }: PixelParticlesProps) {
  const progress = useSharedValue(0);

  const seeds = useMemo<ParticleSeed[]>(() => {
    return Array.from({ length: count }).map((_, i) => ({
      angle: (Math.PI * 2 * i) / count + ((i * 7) % 5) * 0.22,
      dist: spread * (0.55 + ((i * 37) % 45) / 100),
      rot: (i % 2 === 0 ? 1 : -1) * (130 + ((i * 13) % 6) * 25),
      delay: (i % 4) * 35,
    }));
  }, [count, spread]);

  useEffect(() => {
    if (burst === 0) return;
    progress.value = 0;
    progress.value = withDelay(40, withTiming(1, { duration: 680, easing: Easing.out(Easing.quad) }));
  }, [burst, progress]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      {seeds.map((seed, i) => (
        <Particle key={`${burst}-${i}`} seed={seed} progress={progress} size={size} burst={burst} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  particle: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    opacity: 0,
  },
});
