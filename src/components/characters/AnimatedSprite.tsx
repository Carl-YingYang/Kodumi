import { useEffect } from 'react';
import {
  AppState as RNAppState,
  Image,
  Pressable,
  StyleSheet,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import {
  HERO_SPRITES,
  SPRITES,
  SPRITES_LG,
  type CompanionId,
  type SpriteState,
} from '@/assets/sprites';

const FRAME_SLOTS = 4;

type SpriteSize = 'md' | 'lg' | 'hero';

const SETS: Record<
  SpriteSize,
  { px: number; frames: Record<CompanionId, Record<SpriteState, ImageSourcePropType[]>> }
> = {
  md: { px: 96, frames: SPRITES },
  lg: { px: 128, frames: SPRITES_LG },
  hero: { px: 192, frames: HERO_SPRITES },
};

interface FrameLayerProps {
  source: ImageSourcePropType | undefined;
  idx: SharedValue<number>;
  slot: number;
  px: number;
}

/**
 * One stacked frame image whose opacity is driven on the UI thread.
 * All frames stay mounted, so there is no reload flicker and no React
 * re-render while the animation loops.
 */
function FrameLayer({ source, idx, slot, px }: FrameLayerProps) {
  const style = useAnimatedStyle(() => ({
    opacity: idx.value === slot ? 1 : 0,
  }));
  if (!source) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Image source={source} style={{ width: px, height: px }} fadeDuration={0} />
    </Animated.View>
  );
}

export interface AnimatedSpriteProps {
  companion: CompanionId;
  state?: SpriteState;
  size?: SpriteSize;
  /** Frame swaps per second. */
  fps?: number;
  /** Gentle floating loop (recommended for the idle state only). */
  float?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pixel-art sprite player. Discrete frame stepping happens through a shared
 * value updated by a tiny interval; frame opacity transitions run entirely on
 * the UI thread. Pixel edges stay crisp because images are displayed 1:1 at
 * their native resolution.
 */
export function AnimatedSprite({
  companion,
  state = 'idle',
  size = 'md',
  fps = 6,
  float = false,
  onPress,
  style,
}: AnimatedSpriteProps) {
  const { px, frames } = SETS[size];
  const frameList = frames[companion][state];
  const idx = useSharedValue(0);
  const floatY = useSharedValue(0);
  const pressScale = useSharedValue(1);

  // Frame stepper: the interval only runs while the app is in the foreground
  // (per-instance). Hidden/backgrounded sprites pause their loop entirely and
  // resume from the same frame when the app returns to 'active'. The reanimated
  // worklets stay untouched (UI thread, cheap).
  useEffect(() => {
    idx.value = 0;
    let interval: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (interval) return;
      interval = setInterval(
        () => {
          idx.value = (idx.value + 1) % frameList.length;
        },
        Math.max(90, Math.round(1000 / fps))
      );
    };
    const stop = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };
    if (RNAppState.currentState === 'active') start();
    const sub = RNAppState.addEventListener('change', (appState) => {
      if (appState === 'active') start();
      else stop();
    });
    return () => {
      sub.remove();
      stop();
    };
  }, [companion, state, fps, frameList.length, idx]);

  useEffect(() => {
    if (!float) {
      cancelAnimation(floatY);
      floatY.value = 0;
      return;
    }
    floatY.value = withRepeat(
      withTiming(-5, { duration: 1150, easing: Easing.inOut(Easing.quad) }),
      -1,
      true
    );
    return () => cancelAnimation(floatY);
  }, [float, floatY]);

  const boop = () => {
    pressScale.value = withSequence(
      withTiming(0.9, { duration: 70, easing: Easing.out(Easing.quad) }),
      withSpring(1, { damping: 4, stiffness: 240 })
    );
    onPress?.();
  };

  const motion = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }, { scale: pressScale.value }],
  }));

  return (
    <Pressable
      onPress={boop}
      accessibilityRole="imagebutton"
      accessibilityLabel={`${companion} companion`}
      style={style}
    >
      <Animated.View style={[{ width: px, height: px }, motion]}>
        {Array.from({ length: FRAME_SLOTS }).map((_, slot) => (
          <FrameLayer
            key={`${companion}-${state}-${slot}`}
            source={frameList[slot]}
            idx={idx}
            slot={slot}
            px={px}
          />
        ))}
      </Animated.View>
    </Pressable>
  );
}
