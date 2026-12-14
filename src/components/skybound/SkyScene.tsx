import { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  interpolateColor,
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { PixelSprite } from '@/components/companions/PixelSprite';
import { LANDMARK_SPRITES } from '@/features/skybound/data/art';
import { LANDMARKS, SKY_SECTIONS } from '@/features/skybound/data/environments';

/**
 * The SKYBOUND vertical world: a continuous sky that scrolls downward while
 * the balloon stays near screen center. Ten environmental bands span the
 * 0-7,000 m climb; landmarks live at their world altitudes; the sky color
 * interpolates smoothly between section palettes (no abrupt image swaps).
 * A distant parallax cloud layer drifts at 40% of the camera speed.
 */

/** World pixels per meter - eight screen heights for the full climb. */
const WORLD_SCREENS = 8;
/** Meters shown per world screen (7000 / WORLD_SCREENS). */
const METERS_PER_SCREEN = 7000 / WORLD_SCREENS;

export interface SkySceneProps {
  /** Animated altitude in meters (drives camera + sky color). */
  altitudeValue: SharedValue<number>;
  /** Static pass for initial render parity. */
  altitude: number;
}

const SECTION_STOPS = SKY_SECTIONS.map((s) => s.altitudeThreshold);
const TOP_COLORS = SKY_SECTIONS.map((s) => s.palette.top);
const BOTTOM_COLORS = SKY_SECTIONS.map((s) => s.palette.bottom);

export function SkyScene({ altitudeValue, altitude }: SkySceneProps) {
  const { height, width } = useWindowDimensions();
  const pxPerMeter = useMemo(() => (height * WORLD_SCREENS) / 7000, [height]);

  // Camera: balloon holds at 46% screen height; world translates down.
  const centerOffset = height * 0.46;
  const worldY = useDerivedValue(() => centerOffset - altitudeValue.value * pxPerMeter);
  const parallaxY = useDerivedValue(() => centerOffset * 0.4 - altitudeValue.value * pxPerMeter * 0.4);

  const skyStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      Math.min(altitudeValue.value, SECTION_STOPS[SECTION_STOPS.length - 1]),
      SECTION_STOPS,
      BOTTOM_COLORS,
      'RGB',
    ),
  }));

  const skyTopStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      Math.min(altitudeValue.value, SECTION_STOPS[SECTION_STOPS.length - 1]),
      SECTION_STOPS,
      TOP_COLORS,
      'RGB',
    ),
    opacity: 0.85,
  }));

  const worldStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: worldY.value }],
  }));

  const parallaxStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: parallaxY.value }],
  }));

  // Distant decorative clouds (parallax layer) at fixed altitudes.
  const parallaxClouds = useMemo(
    () =>
      [900, 1900, 2900, 3900, 4700].map((meter, index) => ({
        id: `para-${meter}`,
        meter,
        x: index % 2 === 0 ? 0.12 : 0.72,
      })),
    [],
  );

  // Landmarks visible near the current altitude (windowing keeps the node
  // count low: only landmarks within 1.6 screens render).
  const visibleLandmarks = useMemo(() => {
    const span = METERS_PER_SCREEN * 1.6;
    return Object.values(LANDMARKS).filter(
      (landmark) => Math.abs(landmark.altitude - altitude) <= span,
    );
  }, [altitude]);

  const spriteFor = (id: string) => LANDMARK_SPRITES[id] ?? null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.root]} pointerEvents="none">
      {/* Base sky */}
      <Animated.View style={[StyleSheet.absoluteFill, skyStyle]} />
      {/* Horizon glow tinted by the band's bottom color */}
      <Animated.View style={[StyleSheet.absoluteFill, skyTopStyle, styles.topGlow]} />
      {/* Distant parallax clouds */}
      <Animated.View style={[StyleSheet.absoluteFill, parallaxStyle]} opacity={0.55}>
        {parallaxClouds.map((cloud) => {
          const sprite = spriteFor('cloudsmall');
          if (!sprite) return null;
          return (
            <View
              key={cloud.id}
              style={{
                position: 'absolute',
                left: width * cloud.x,
                top: cloud.meter * pxPerMeter,
              }}
            >
              <PixelSprite rows={sprite.rows} palette={sprite.palette} size={width * 0.24} />
            </View>
          );
        })}
      </Animated.View>
      {/* Landmark world layer */}
      <Animated.View style={[StyleSheet.absoluteFill, worldStyle]}>
        {visibleLandmarks.map((landmark) => {
          const sprite = spriteFor(landmark.sprite);
          if (!sprite) return null;
          return (
            <View
              key={landmark.id}
              style={{
                position: 'absolute',
                // landmark.x is the sprite CENTER (0.5 = centered horizontally).
                left: width * landmark.x - landmark.size / 2,
                top: landmark.altitude * pxPerMeter,
              }}
            >
              <PixelSprite rows={sprite.rows} palette={sprite.palette} size={landmark.size} />
            </View>
          );
        })}
      </Animated.View>
      {/* Ground fade at the very start */}
      {altitude < 40 ? (
        <Animated.View entering={FadeIn.duration(400)} style={[StyleSheet.absoluteFill, styles.groundHaze]} />
      ) : null}
    </View>
  );
}

/** Outside utility: animates an altitude shared value to a target. */
export function animateAscent(
  value: SharedValue<number>,
  target: number,
  durationMs: number,
): void {
  value.value = withTiming(target, {
    duration: durationMs,
    easing: Easing.out(Easing.cubic),
    reduceMotion: ReduceMotion.System,
  });
}

const styles = StyleSheet.create({
  root: {
    overflow: 'hidden',
  },
  topGlow: {
    bottom: '55%',
    top: 0,
  },
  groundHaze: {
    backgroundColor: 'rgba(200, 232, 201, 0.25)',
  },
});
