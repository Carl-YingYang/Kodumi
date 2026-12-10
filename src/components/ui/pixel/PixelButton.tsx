import React, { useState } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, ViewStyle } from 'react-native';

import { FONT } from '@/constants/theme';

import { buttonWoodDisabled, buttonWoodNormal, buttonWoodPressed } from './pixelAssets';
import { KIT, PixelScale } from './pixelKit';
import { NineSlice, NineSliceArt } from './NineSlice';

/**
 * Wooden pixel button with the kit's real states (normal / pressed /
 * disabled — hover is web-only per kit metadata and unused on mobile).
 * Corners stay pixel-perfect via NineSlice; the label sits on the inner box.
 * Minimum comfortable touch target is enforced (44px).
 */

const BUTTON_ART: Record<'normal' | 'pressed' | 'disabled', NineSliceArt> = {
  normal: { source: buttonWoodNormal, w1x: KIT.button.w, h1x: KIT.button.h, inset: { ...KIT.button.inset } },
  pressed: { source: buttonWoodPressed, w1x: KIT.button.w, h1x: KIT.button.h, inset: { ...KIT.button.inset } },
  disabled: { source: buttonWoodDisabled, w1x: KIT.button.w, h1x: KIT.button.h, inset: { ...KIT.button.inset } },
};

export interface PixelButtonProps {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  scale?: PixelScale;
  /** Full-width button inside its parent. */
  block?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  /** Text color on wood; kit palette cream by default. */
  color?: string;
  children?: React.ReactNode;
}

export function PixelButton({
  label,
  onPress,
  disabled = false,
  scale = 3,
  block = false,
  style,
  labelStyle,
  color = '#fff6e6',
  children,
}: PixelButtonProps) {
  const [pressed, setPressed] = useState(false);
  const state = disabled ? 'disabled' : pressed ? 'pressed' : 'normal';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={label}
      style={[block && styles.block, style]}
    >
      <NineSlice art={BUTTON_ART[state]} scale={scale} fallbackColor="#7a4b35" style={styles.frame} contentStyle={styles.content}>
        {children}
        <Text
          numberOfLines={1}
          style={[styles.label, { color: disabled ? '#d6a26b' : color }, labelStyle]}
        >
          {label}
        </Text>
      </NineSlice>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: {
    alignSelf: 'stretch',
  },
  frame: {
    minHeight: 44,
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    letterSpacing: 0.2,
    textAlign: 'center',
    // Long labels truncate instead of pushing the button past its parent.
    flexShrink: 1,
  },
});
