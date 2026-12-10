/**
 * NeedMeters: three compact NEO meters in one translucent rounded strip.
 * Restored to the app's clean Neo look (the wooden kit bars were removed):
 * each meter is need icon + small animated Neo bar (the primitives.tsx
 * ProgressBar pattern: shared value -> withTiming width %, skipped under
 * reduced motion) + numeric percentage, all theme tokens.
 *
 * The STRIP is a translucent rounded surface (an absolute-fill backdrop
 * layer with the themed surface color at low opacity; the content row stays
 * fully opaque) so the numbers stay readable over the day/night room art
 * while the strip itself never covers the companion (it sits above the
 * stage area in the room's layout, not over the sprite).
 *
 * Low state (value <= NEED_LOW_THRESHOLD — the same constant the mood engine
 * uses) never relies on color alone: the meter's icon swaps to a warning
 * icon in the danger token and the accessibility label gains ", low".
 *
 * Values are the REAL care-state numbers; meters re-render on every care
 * store update ("Hunger 62 percent" for screen readers).
 */
import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { FONT, RADIUS, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { CareNeeds, NeedKey } from '@/features/care/careTypes';
import { NEED_LOW_THRESHOLD } from '@/features/care/careConstants';

const NEED_META: Record<
  NeedKey,
  { icon: keyof typeof Ionicons.glyphMap; lowIcon: keyof typeof Ionicons.glyphMap; label: string; color: (C: Palette) => string }
> = {
  hunger: { icon: 'restaurant', lowIcon: 'alert-circle', label: 'Hunger', color: (C) => C.coral },
  happiness: { icon: 'happy', lowIcon: 'sad', label: 'Happiness', color: (C) => C.gold },
  energy: { icon: 'moon', lowIcon: 'battery-half', label: 'Energy', color: (C) => C.primary },
};

/** Animated Neo fill — the primitives.tsx ProgressBar pattern, extracted so
 *  the compact meter keeps the exact same easing/duration contract. */
const MeterBar = memo(function MeterBar({ value, color }: { value: number; color: string }) {
  const C = useThemeColors();
  const reducedMotion = useReducedMotion();
  const ratio = useSharedValue(Math.max(0, Math.min(1, value / 100)));

  useEffect(() => {
    const target = Math.max(0, Math.min(1, value / 100));
    ratio.value = reducedMotion
      ? target
      : withTiming(target, { duration: 520, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System });
  }, [value, reducedMotion, ratio]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(ratio.value * 100)}%`,
  }));

  return (
    <View
      style={[styles.barTrack, { backgroundColor: C.lockedBg }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.barFill, { backgroundColor: color }, fillStyle]} />
    </View>
  );
});

/** One meter: icon + small Neo bar + numeric readout ("62%"). */
const Meter = memo(function Meter({ needKey, value }: { needKey: NeedKey; value: number }) {
  const C = useThemeColors();
  const meta = NEED_META[needKey];
  const pct = Math.round(Math.min(100, Math.max(0, value)));
  // Low threshold: NEED_LOW_THRESHOLD (30) — the SAME constant the mood
  // engine uses, so meter, mood and thought bubbles never disagree.
  const low = value <= NEED_LOW_THRESHOLD;

  return (
    <View
      style={styles.meter}
      accessibilityLabel={`${meta.label} ${pct} percent${low ? ', low' : ''}`}
      accessibilityRole="image"
    >
      <Ionicons
        name={low ? meta.lowIcon : meta.icon}
        size={14}
        color={low ? C.danger : C.navy}
      />
      <MeterBar value={value} color={meta.color(C)} />
      <Text style={[styles.pct, { color: low ? C.danger : C.navy }]}>{pct}%</Text>
    </View>
  );
});

export function NeedMeters({ needs }: { needs: CareNeeds }) {
  const C = useThemeColors();
  return (
    // Translucent strip: the backdrop layer carries the themed surface color
    // at low opacity; the meters on top stay fully opaque and legible over
    // both the day and the night room art. The border lives on its own
    // overlay so its opacity can be softened without touching the content.
    <View style={styles.strip} accessibilityElementsHidden={false}>
      <View style={[StyleSheet.absoluteFill, styles.stripBackdrop, { backgroundColor: C.surface }]} />
      <View style={[StyleSheet.absoluteFill, styles.stripBorder, { borderColor: C.outline }]} pointerEvents="none" />
      <View style={styles.row}>
        <Meter needKey="hunger" value={needs.hunger} />
        <Meter needKey="happiness" value={needs.happiness} />
        <Meter needKey="energy" value={needs.energy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    alignSelf: 'center',
    maxWidth: 420,
    width: '92%',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  stripBackdrop: {
    opacity: 0.82,
  },
  stripBorder: {
    borderRadius: RADIUS.lg,
    borderWidth: 2,
    opacity: 0.35,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 12,
  },
  meter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 0,
  },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  pct: {
    fontFamily: FONT.extrabold,
    fontSize: 11,
    minWidth: 30,
    textAlign: 'right',
  },
});
