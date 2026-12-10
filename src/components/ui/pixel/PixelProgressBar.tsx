import { Image } from 'expo-image';
import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';

import { FONT } from '@/constants/theme';

import { barFillHealth, barFillMana, barFrameWood } from './pixelAssets';
import { barGeometry, KIT, PixelScale } from './pixelKit';
import { NineSlice, NineSliceArt } from './NineSlice';

/**
 * Pixel progress bar using the kit's real bar assets: a wooden frame
 * (32x10, nine-slice 3/3/3/3, kit recommended_mode: stretch) and a tiled
 * 8x5 fill clipped inside the frame's inner box — the fill is composed of
 * whole art tiles, so no fill pixel is ever bilinear-stretched, while the
 * visible fill width still tracks the real value precisely.
 *
 * SIZING LAW (the giant-frame fix — do not regress):
 *  - The frame has a FIXED, pixel-snapped height from the kit metadata
 *    (barGeometry().frameH — the bar art height at the chosen scale). It is
 *    never content-sized and never parent-stretched (an explicit numeric
 *    height wins over Yoga's align-stretch), so no host layout can inflate
 *    it into the giant wooden boxes seen on device.
 *  - Every vertical dimension inside the bar is NUMERIC (frame height,
 *    inner track height). Percentage sizes are only used for the fill WIDTH,
 *    whose owner chain is always horizontally definite. This avoids Yoga's
 *    rule that percent heights inside auto-height parents resolve against
 *    the inherited window height.
 *  - The fill tile (5 art px) is one art px taller than the inner track
 *    (4 art px); it is vertically centered and clipped — the kit draws the
 *    fill flush under the frame's 1-px outline band, and this reproduces
 *    that proportionally at every scale.
 *
 * The numeric value stays available through accessibilityLabel; visual low
 * states must be expressed by consumers with icons/text, not color alone.
 */

const FRAME_ART: NineSliceArt = {
  source: barFrameWood,
  w1x: KIT.barFrame.w,
  h1x: KIT.barFrame.h,
  inset: { ...KIT.barFrame.inset },
};

const MAX_TILES = 64;

export type PixelBarVariant = 'health' | 'mana';

export interface PixelProgressBarProps {
  /** Progress from 0..1 (clamped). */
  value: number;
  variant?: PixelBarVariant;
  scale?: PixelScale;
  /** Fixed track width; omit for a flexible (parent-driven) track. */
  width?: number | `${number}%`;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function PixelProgressBar({
  value,
  variant = 'health',
  scale = 3,
  width,
  style,
  accessibilityLabel,
}: PixelProgressBarProps) {
  const ratio = Math.max(0, Math.min(1, value));
  const geo = barGeometry(scale);
  const source = variant === 'health' ? barFillHealth : barFillMana;
  // Render only the tiles the current fill can possibly show (the container
  // clips the rest): keeps empty/low bars cheap while full bars stay exact.
  const tiles = Math.max(1, Math.ceil(ratio * MAX_TILES));

  return (
    <NineSlice
      art={FRAME_ART}
      scale={scale}
      width={width}
      height={geo.frameH}
      maxHeight={geo.frameH}
      fallbackColor="#7a4b35"
      style={styles.frame}
      contentStyle={[styles.fillOuter, { height: geo.innerH }]}
    >
      <View
        style={[
          styles.fill,
          { height: geo.innerH, width: `${Math.round(ratio * 100)}%` },
        ]}
        accessibilityLabel={accessibilityLabel}
        accessible={true}
      >
        {Array.from({ length: tiles }).map((_, i) => (
          <Image
            key={i}
            source={source}
            style={{ width: geo.tileW, height: geo.tileH }}
            contentFit="fill"
          />
        ))}
      </View>
    </NineSlice>
  );
}

const styles = StyleSheet.create({
  frame: {
    // Defensive double guard: even a hostile host layout cannot stretch the
    // bar vertically beyond the kit art height (maxHeight is also forwarded
    // to NineSlice).
    overflow: 'hidden',
  },
  fillOuter: {
    // Centers the fixed-height fill track vertically inside the inner box.
    alignItems: 'center',
  },
  fill: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
});

/** Numeric label styled for use next to pixel bars. */
export function PixelBarLabel({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[labelStyles.label, style]}>{text}</Text>;
}

const labelStyles = StyleSheet.create({
  label: {
    fontFamily: FONT.extrabold,
    fontSize: 12,
  },
});
