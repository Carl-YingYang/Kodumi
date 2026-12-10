import { Image } from 'expo-image';
import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';

import { FONT } from '@/constants/theme';

import { barFillHealth, barFillMana, barFrameWood } from './pixelAssets';
import { KIT, PixelScale, snappedDp } from './pixelKit';
import { NineSlice, NineSliceArt } from './NineSlice';

/**
 * Pixel progress bar using the kit's real bar assets: a wooden frame
 * (32x10, nine-slice 3/3/3/3, kit recommended_mode: stretch) and a tiled
 * 8x5 fill clipped inside the frame's inner box — the fill is composed of
 * whole art tiles, so no fill pixel is ever bilinear-stretched, while the
 * visible fill width still tracks the real value precisely.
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
  const fillTileW = snappedDp(KIT.barFill.w * 3, scale);
  const fillH = snappedDp(KIT.barFill.h * 3, scale);
  const source = variant === 'health' ? barFillHealth : barFillMana;
  // Render only the tiles the current fill can possibly show (the container
  // clips the rest): keeps empty/low bars cheap while full bars stay exact.
  const tiles = Math.max(1, Math.ceil(ratio * MAX_TILES));

  return (
    <NineSlice
      art={FRAME_ART}
      scale={scale}
      width={width}
      fallbackColor="#7a4b35"
      style={styles.frame}
      contentStyle={styles.fillOuter}
    >
      <View
        style={{ width: `${Math.round(ratio * 100)}%`, height: '100%', flexDirection: 'row', overflow: 'hidden' }}
        accessibilityLabel={accessibilityLabel}
        accessible={true}
      >
        {Array.from({ length: tiles }).map((_, i) => (
          <Image key={i} source={source} style={{ width: fillTileW, height: fillH }} contentFit="fill" />
        ))}
      </View>
    </NineSlice>
  );
}

const styles = StyleSheet.create({
  frame: {},
  fillOuter: {
    // The kit bar fill is drawn flush against the frame outline in-game;
    // tuck the tiled fill under the frame's 1-px outline band.
    justifyContent: 'center',
    alignItems: 'flex-start',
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
