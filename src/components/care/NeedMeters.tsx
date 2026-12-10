/**
 * NeedMeters: three compact PIXEL KIT meters (hunger = kit 'health' fill,
 * happiness = kit 'health' fill — hunger and happiness are the two wellbeing
 * bars, so they share the warm health fill; energy = kit 'mana' fill, the
 * classic resource bar) built on the wooden bar frame from the Cozy UI Kit.
 *
 * Each meter shows: need icon + PixelProgressBar + numeric percentage. The
 * FILL WIDTH is subtly animated with the same reanimated withTiming pattern
 * primitives.tsx ProgressBar uses (shared value -> useAnimatedStyle width %),
 * and the animation is skipped entirely under reduced motion. The kit's
 * PixelProgressBar exposes no animated API (and lives outside this task's
 * edit scope), so the frame renders via PixelProgressBar at value 0 (frame
 * only) and the fill is a thin reanimated overlay that reuses the kit's own
 * fill tile art + geometry (KIT.barFrame insets, KIT.barFill tile size via
 * snappedDp) — pixel-aligned with the frame by construction and with NO
 * per-frame React state.
 *
 * Low state does NOT rely on color alone: when a need drops to or below the
 * shared NEED_LOW_THRESHOLD (30 — the same threshold the mood engine uses,
 * imported from careConstants), the readout pairs a kit PixelIcon
 * 'heart-empty' with a small "Low" text chip, gently pulses (disabled under
 * reduced motion), and the accessibility label gains ", low".
 *
 * Values are the REAL care-state numbers; meters re-render on every care
 * store update ("Hunger 62 percent" for screen readers). Bars stay compact
 * so the scene remains the hero.
 */
import { memo, useEffect, useMemo } from 'react';
import { Image } from 'expo-image';
import { PixelRatio, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import {
  PixelIcon,
  PixelProgressBar,
  barFillHealth,
  barFillMana,
  barGeometry,
  KIT,
  type PixelBarVariant,
} from '@/components/ui/pixel';
import { FONT, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { CareNeeds, NeedKey } from '@/features/care/careTypes';
import { NEED_LOW_THRESHOLD } from '@/features/care/careConstants';

const NEED_META: Record<NeedKey, { icon: keyof typeof Ionicons.glyphMap; label: string; variant: PixelBarVariant }> = {
  hunger: { icon: 'restaurant', label: 'Hunger', variant: 'health' },
  happiness: { icon: 'happy', label: 'Happiness', variant: 'health' },
  energy: { icon: 'moon', label: 'Energy', variant: 'mana' },
};

// --- Kit bar geometry — the SAME source as PixelProgressBar (barGeometry),
// so the frame and this fill overlay can never disagree by a pixel --------
const BAR_SCALE = 2 as const;
const BAR_WIDTH = 54;
const BAR_GEO = barGeometry(BAR_SCALE);
const BAR_INSET = BAR_GEO.inset;
const BAR_FRAME_H = BAR_GEO.frameH;
const TILE_W = BAR_GEO.tileW;
const TILE_H = BAR_GEO.tileH;
const TILES = Math.ceil(BAR_WIDTH / TILE_W) + 2;

/**
 * Low-state icon size: the kit's 16x16 icon art at ONE export texel per
 * physical pixel (the k=1 rung of the integer ladder — still a crisp integer
 * texel:pixel ratio, just compact: 16dp @3x screens, 24dp @2x).
 */
const LOW_ICON_DP = PixelRatio.roundToNearestPixel(KIT.icon.w * 3 / PixelRatio.get());

const FILL_SOURCE: Record<PixelBarVariant, number> = {
  health: barFillHealth,
  mana: barFillMana,
};

/** Theme-independent styles for the fill overlay (safe at module scope). */
const fillStyles = StyleSheet.create({
  // Pixel-aligned with the PixelProgressBar frame: the overlay is the
  // frame box inset by the kit bar-frame insets on every side.
  window: {
    paddingTop: BAR_INSET,
    paddingBottom: BAR_INSET,
    paddingLeft: BAR_INSET,
    paddingRight: BAR_INSET,
  },
  track: {
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
});

/**
 * Animated kit fill, pixel-aligned inside a PixelProgressBar frame: the
 * wooden frame (rendered by PixelProgressBar at value 0) stays fixed and the
 * tiled kit fill sweeps to the new width with withTiming — the primitives.tsx
 * ProgressBar pattern. Reduced motion skips the animation (width snaps).
 */
const MeterFill = memo(function MeterFill({ value, variant }: { value: number; variant: PixelBarVariant }) {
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
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, fillStyles.window]}>
      <Animated.View style={[fillStyles.track, fillStyle]}>
        {Array.from({ length: TILES }).map((_, i) => (
          <Image key={i} source={FILL_SOURCE[variant]} style={{ width: TILE_W, height: TILE_H }} contentFit="fill" />
        ))}
      </Animated.View>
    </View>
  );
});

/** One meter: icon + kit pixel bar + numeric readout ("62%" / Low chip). */
const Meter = memo(function Meter({ needKey, value }: { needKey: NeedKey; value: number }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const meta = NEED_META[needKey];
  const pct = Math.round(Math.min(100, Math.max(0, value)));
  // D3 low threshold: NEED_LOW_THRESHOLD (30) — the SAME constant the mood
  // engine uses, so meter, mood and thought bubbles never disagree.
  const low = value <= NEED_LOW_THRESHOLD;
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    // Reduced motion: the low state stays fully static (icon + chip + text
    // still carry it — never color alone).
    if (low && !reducedMotion) {
      pulse.value = withRepeat(withTiming(0.55, { duration: 700, reduceMotion: ReduceMotion.System }), -1, true);
      return () => {
        pulse.value = 1;
      };
    }
    pulse.value = withTiming(1, { duration: 120, reduceMotion: ReduceMotion.System });
    return undefined;
  }, [low, reducedMotion, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <View
      style={styles.meter}
      accessibilityLabel={`${meta.label} ${pct} percent${low ? ', low' : ''}`}
      accessibilityRole="image"
    >
      <View style={styles.barRow}>
        <Ionicons name={meta.icon} size={15} color={C.navy} />
        {/* The kit frame + animated kit fill. The bar subtree is hidden from
            accessibility — the meter container already reads the full label. */}
        <View
          style={styles.barBox}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <PixelProgressBar value={0} variant={meta.variant} scale={BAR_SCALE} width={BAR_WIDTH} />
          <MeterFill value={value} variant={meta.variant} />
        </View>
      </View>
      <Animated.View style={[styles.readout, pulseStyle]}>
        {low ? <PixelIcon name="heart-empty" size="sm" style={styles.lowIcon} /> : null}
        <Text style={[styles.pct, { color: low ? C.danger : C.navy }]}>{pct}%</Text>
        {low ? (
          <View style={[styles.lowChip, { backgroundColor: C.coral, borderColor: C.outline }]}>
            <Text style={[styles.lowText, { color: C.danger }]}>Low</Text>
          </View>
        ) : null}
      </Animated.View>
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
      alignItems: 'flex-start',
      justifyContent: 'center',
      gap: 10,
    },
    meter: {
      alignItems: 'center',
      gap: 3,
    },
    barRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    // Fixed height from the shared kit geometry: the box that hosts the
    // PixelProgressBar frame + the MeterFill overlay can never drift.
    barBox: {
      height: BAR_FRAME_H,
    },
    readout: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 14,
    },
    lowIcon: {
      width: LOW_ICON_DP,
      height: LOW_ICON_DP,
    },
    pct: {
      fontFamily: FONT.extrabold,
      fontSize: 10.5,
    },
    lowChip: {
      borderWidth: 1.5,
      borderRadius: 999,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    lowText: {
      fontFamily: FONT.extrabold,
      fontSize: 8.5,
    },
  });
