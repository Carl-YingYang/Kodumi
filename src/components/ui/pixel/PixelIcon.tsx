import React from 'react';
import { Image } from 'expo-image';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { PIXEL_ICONS, PixelIconName } from './pixelAssets';
import { KIT, PixelScale, snappedDp } from './pixelKit';

/**
 * Kit pixel icon (16x16 art, 3x exports). Rendered at integer texel:physical
 * multiples so the 1-px outline stays crisp.
 */

export const PIXEL_ICON_SIZES = {
  /** Compact inline (2 texels per 3x texel). */
  sm: 2,
  /** Default UI (3). */
  md: 3,
  /** Feature icons (4). */
  lg: 4,
} as const;

export type PixelIconSize = keyof typeof PIXEL_ICON_SIZES;

export interface PixelIconProps {
  name: PixelIconName;
  size?: PixelIconSize;
  style?: StyleProp<ViewStyle>;
}

export function PixelIcon({ name, size = 'md', style }: PixelIconProps) {
  const k = PIXEL_ICON_SIZES[size];
  const dim = snappedDp(KIT.icon.w * 3, k as PixelScale);
  return (
    <View style={[styles.wrap, { width: dim, height: dim }, style]}>
      <Image source={PIXEL_ICONS[name]} style={{ width: dim, height: dim }} contentFit="fill" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
