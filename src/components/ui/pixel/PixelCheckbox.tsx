import React from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleProp, StyleSheet, ViewStyle } from 'react-native';

import { checkboxOff, checkboxOn } from './pixelAssets';
import { KIT, PixelScale, snappedDp } from './pixelKit';

/**
 * Kit pixel checkbox (10x10 art). Size maps 1 art px -> 3*scale texels so the
 * outline stays crisp; the default is a comfortable 44px touch target with
 * the art centered.
 */

export interface PixelCheckboxProps {
  checked: boolean;
  onPress?: () => void;
  scale?: PixelScale;
  /** Touch target size (art is centered inside). */
  hitSize?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function PixelCheckbox({
  checked,
  onPress,
  scale = 3,
  hitSize = 36,
  disabled = false,
  style,
  accessibilityLabel,
}: PixelCheckboxProps) {
  const dim = snappedDp(KIT.checkbox.w * 3, scale);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={accessibilityLabel}
      style={[styles.hit, { width: hitSize, height: hitSize }, style]}
    >
      <Image
        source={checked ? checkboxOn : checkboxOff}
        style={{ width: dim, height: dim }}
        contentFit="fill"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
