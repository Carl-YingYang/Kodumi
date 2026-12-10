import React from 'react';
import { Pressable, StyleProp, StyleSheet, ViewStyle } from 'react-native';

import { KIT, PixelScale } from './pixelKit';
import { slotNormal, slotSelected } from './pixelAssets';
import { NineSlice, NineSliceArt } from './NineSlice';

/**
 * Inventory-style pixel slot (kit 18x18, nine-slice 4/4/4/4). Rendered via
 * nine-slice so it can host content larger than its natural size; selected
 * state swaps in the kit's highlight frame.
 */

const SLOT_NORMAL: NineSliceArt = {
  source: slotNormal,
  w1x: KIT.slot.w,
  h1x: KIT.slot.h,
  inset: { ...KIT.slot.inset },
};
const SLOT_SELECTED: NineSliceArt = { ...SLOT_NORMAL, source: slotSelected };

export interface PixelSlotProps {
  selected?: boolean;
  onPress?: () => void;
  size?: number;
  scale?: PixelScale;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  accessibilityLabel?: string;
}

export function PixelSlot({
  selected = false,
  onPress,
  size = 56,
  scale = 3,
  disabled = false,
  style,
  children,
  accessibilityLabel,
}: PixelSlotProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected }}
      style={[styles.wrap, { width: size, height: size }, style]}
    >
      <NineSlice
        art={selected ? SLOT_SELECTED : SLOT_NORMAL}
        scale={scale}
        width={size}
        height={size}
        padding={6}
        fallbackColor="#4a2f2a"
        contentStyle={styles.content}
      >
        {children}
      </NineSlice>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {},
  content: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
