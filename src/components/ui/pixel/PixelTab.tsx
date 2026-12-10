import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, ViewStyle } from 'react-native';

import { FONT } from '@/constants/theme';

import { KIT, PixelScale } from './pixelKit';
import { tabWoodActive, tabWoodInactive } from './pixelAssets';
import { NineSlice, NineSliceArt } from './NineSlice';

/**
 * Wooden pixel tab (kit 24x12, nine-slice 4/4/4/2) with active/inactive
 * frames from the kit. Comfortable touch height enforced.
 */

const TAB_ACTIVE: NineSliceArt = {
  source: tabWoodActive,
  w1x: KIT.tab.w,
  h1x: KIT.tab.h,
  inset: { ...KIT.tab.inset },
};
const TAB_INACTIVE: NineSliceArt = { ...TAB_ACTIVE, source: tabWoodInactive };

export interface PixelTabProps {
  label: string;
  active?: boolean;
  onPress?: () => void;
  scale?: PixelScale;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
}

export function PixelTab({ label, active = false, onPress, scale = 3, style, labelStyle }: PixelTabProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={style}
    >
      <NineSlice
        art={active ? TAB_ACTIVE : TAB_INACTIVE}
        scale={scale}
        fallbackColor="#7a4b35"
        style={styles.frame}
        contentStyle={styles.content}
        padding={2}
      >
        <Text style={[styles.label, !active && styles.inactive, labelStyle]} numberOfLines={1}>
          {label}
        </Text>
      </NineSlice>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    minHeight: 40,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: FONT.extrabold,
    fontSize: 13,
    color: '#fff6e6',
  },
  inactive: {
    color: '#e3b9a0',
  },
});
