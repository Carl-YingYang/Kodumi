import { memo, useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { PixelSprite } from '@/components/companions/PixelSprite';
import { BALLOON_ROWS, BALLOON_PALETTE, FLAME_FRAMES, FLAME_PALETTE } from '@/features/skybound/data/art';

/**
 * The SKYBOUND hero: a pixel-art hot air balloon with a 3-frame burner flame
 * (0 = idle puff, 1 = medium, 2 = burst) and a gentle idle bob. Companion
 * sprites are never reused - this is the balloon's own sprite family.
 */

const BOB_AMPLITUDE = 7;
const BOB_PERIOD_MS = 2600;

export interface BalloonSpriteProps {
  size?: number;
  /** 0..1 flame/burner intensity (timer heat or reveal tier). */
  flame?: number;
  /** Extra shake for Jetstream/Starbound bursts (0..1). */
  shake?: boolean;
}

export const BalloonSprite = memo(function BalloonSprite({
  size = 150,
  flame = 0,
  shake = false,
}: BalloonSpriteProps) {
  const bob = useSharedValue(0);
  const bobY = useSharedValue(0);
  const shakeX = useSharedValue(0);

  useEffect(() => {
    bob.value = withRepeat(
      withTiming(1, { duration: BOB_PERIOD_MS, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
      -1,
      true,
    );
    return () => {
      bob.value = 0;
    };
  }, [bob]);

  useEffect(() => {
    if (shake) {
      shakeX.value = withTiming(1, { duration: 420, reduceMotion: ReduceMotion.System });
    } else {
      shakeX.value = 0;
    }
  }, [shake, shakeX]);

  const flameIndex = flame <= 0 ? 0 : flame < 0.6 ? 1 : 2;
  const flameRows = FLAME_FRAMES[flameIndex] ?? FLAME_FRAMES[0];
  const flameSize = Math.max(16, Math.round(size * 0.22));

  const balloonStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: bob.value * BOB_AMPLITUDE },
      { translateX: shakeX.value > 0 ? Math.sin(shakeX.value * Math.PI * 8) * 3 : 0 },
    ],
  }));

  return (
    <Animated.View style={[styles.column, balloonStyle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <PixelSprite rows={BALLOON_ROWS} palette={BALLOON_PALETTE} size={size} />
      <PixelSprite rows={flameRows} palette={FLAME_PALETTE} size={flameSize} style={styles.flame} />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  column: {
    alignItems: 'center',
  },
  flame: {
    marginTop: -2,
  },
});
