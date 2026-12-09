/**
 * NeedMeters: three compact icon meters (hunger = fork/knife, happiness =
 * smile, energy = moon). Color + icon + a numeric accessibility label carry
 * the value (never color alone). Low values pulse subtly unless the system
 * prefers reduced motion. Meters stay small — the scene is the hero.
 */
import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { CareNeeds, NeedKey } from '@/features/care/careTypes';
import { NEED_LOW_THRESHOLD } from '@/features/care/careConstants';

const NEED_META: Record<NeedKey, { icon: keyof typeof Ionicons.glyphMap; label: string }> = {
  hunger: { icon: 'restaurant', label: 'Hunger' },
  happiness: { icon: 'happy', label: 'Happiness' },
  energy: { icon: 'moon', label: 'Energy' },
};

function valueColor(value: number, C: Palette): string {
  if (value <= NEED_LOW_THRESHOLD) return C.danger;
  if (value < 60) return C.gold;
  return C.success;
}

/** One meter with a gentle pulse while its value is low. */
const Meter = memo(function Meter({ needKey, value }: { needKey: NeedKey; value: number }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const meta = NEED_META[needKey];
  const low = value <= NEED_LOW_THRESHOLD;
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (low) {
      pulse.value = withRepeat(withTiming(0.55, { duration: 700, reduceMotion: ReduceMotion.System }), -1, true);
      return () => {
        pulse.value = 1;
      };
    }
    pulse.value = withTiming(1, { duration: 120, reduceMotion: ReduceMotion.System });
    return undefined;
  }, [low, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <View
      style={styles.meter}
      accessibilityLabel={`${meta.label} ${Math.round(value)} out of 100`}
      accessibilityRole="image"
    >
      <Animated.View style={[styles.iconWrap, pulseStyle]}>
        <Ionicons name={meta.icon} size={15} color={valueColor(value, C)} />
      </Animated.View>
      <View style={[styles.track, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
        <View
          style={[
            styles.fill,
            { backgroundColor: valueColor(value, C), width: `${Math.round(Math.min(100, Math.max(4, value)))}%` },
          ]}
        />
      </View>
    </View>
  );
});

export function NeedMeters({ needs }: { needs: CareNeeds }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <View style={styles.row}>
      <Meter needKey="hunger" value={needs.hunger} />
      <Meter needKey="happiness" value={needs.happiness} />
      <Meter needKey="energy" value={needs.energy} />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    meter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      minHeight: 24,
    },
    iconWrap: {
      width: 20,
      alignItems: 'center',
    },
    track: {
      width: 52,
      height: 9,
      borderRadius: 999,
      borderWidth: 1.5,
      overflow: 'hidden',
    },
    fill: {
      height: '100%',
      borderRadius: 999,
    },
  });
