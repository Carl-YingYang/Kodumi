import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { CompanionArt } from '@/components/companions/CompanionArt';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { Z } from '@/constants/z';
import { hasCharacterArt } from '@/features/companions/characterManifest';
import { useThemeColors } from '@/state/ThemeProvider';

/** Sprite box is 64px; PNG canvases are 60-68px, code-drawn grids are 32px. */
const PIXEL_BASE = 64;
/** PNG companions get a slightly larger pixel-perfect box (integer scale
 *  steps are the constraint, so the box only caps the rendered size). */
const PNG_SPRITE_BOX = 76;

export interface CompanionSidekickProps {
  /** Equipped catalog companion id (market store is the source of truth). */
  companion: string;
  /** Dismissible speech-bubble quote shown next to (or above) the sprite. */
  tip: string;
  /** Top offset inside the side gutter; aligns the sprite with the current lesson row. */
  top: number;
  /** Width of the reserved side gutter the dock lives in. */
  gutterWidth: number;
  /** Below 380px: shrink the sprite and float the tip above it instead of beside. */
  narrow: boolean;
  /** True while the current lesson row is off-screen; fades the dock out. */
  hidden: boolean;
}

/**
 * The Home screen's single pixel companion. Lives in a reserved right gutter
 * beside the current lesson row (never over lesson text, the XP meta or the
 * UP NEXT pill). On narrow screens the sprite shrinks and the tip bubble
 * floats above it. The idle bob comes from the sprite's float animation,
 * which follows the system reduced-motion setting.
 */
export function CompanionSidekick({
  companion,
  tip,
  top,
  gutterWidth,
  narrow,
  hidden,
}: CompanionSidekickProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [tipVisible, setTipVisible] = useState(true);
  // Pause while Home is not the focused tab (no off-screen timers).
  const isFocused = useIsFocused();

  const usesPng = hasCharacterArt(companion);
  // PNG path: PixelCharacter sizes itself to an exact integer multiple of the
  // sprite grid (no fractional transform), so the wrap just caps the box.
  // Code-drawn path: unchanged 64px grid + fractional scale as before.
  const sprite = usesPng ? (narrow ? 56 : PNG_SPRITE_BOX) : narrow ? 56 : PIXEL_BASE;
  const scale = sprite / PIXEL_BASE;

  const opacity = useSharedValue(hidden ? 0 : 1);
  useEffect(() => {
    opacity.value = withTiming(hidden ? 0 : 1, { duration: 160 });
  }, [hidden, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'auto'}
      style={[styles.dock, { top, width: gutterWidth }, fade]}
    >
      {tipVisible ? (
        narrow ? (
          <View
            style={[
              styles.bubbleAbove,
              { backgroundColor: C.surface, borderColor: C.outline, bottom: sprite + 8 },
            ]}
          >
            <Text style={[styles.bubbleText, { color: C.navy, fontSize: 11, lineHeight: 14.5 }]}>
              {tip}
            </Text>
            <Pressable
              onPress={() => setTipVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Dismiss companion tip"
              hitSlop={10}
              style={styles.bubbleClose}
            >
              <Ionicons name="close" size={14} color={C.textMuted} />
            </Pressable>
            <View
              style={[
                styles.tailDown,
                { backgroundColor: C.surface, borderRightColor: C.outline, borderBottomColor: C.outline },
              ]}
            />
          </View>
        ) : (
          <Pressable
            onPress={() => setTipVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss companion tip"
            style={[
              styles.bubbleBeside,
              {
                backgroundColor: C.surface,
                borderColor: C.outline,
                width: Math.max(64, gutterWidth - sprite - 8),
                right: sprite + 6,
              },
            ]}
          >
            <Text style={[styles.bubbleText, { color: C.navy, fontSize: 10.5, lineHeight: 13.5 }]}>
              {tip}
            </Text>
            <View
              style={[
                styles.tailRight,
                { backgroundColor: C.surface, borderRightColor: C.outline, borderBottomColor: C.outline },
              ]}
            />
          </Pressable>
        )
      ) : null}
      <View style={[styles.spriteWrap, { width: sprite, height: sprite }]}>
        {/* PNG-art companions render through the efficient PixelCharacter path
            (one image, shared ticker, pixel-perfect size — NO fractional
            scale transform); the other companions keep PixelCompanion via
            the CompanionArt adapter with the previous scale behavior. */}
        <CompanionArt
          companionId={companion}
          size={sprite}
          animate
          floating
          paused={!isFocused}
          style={usesPng ? undefined : { transform: [{ scale }] }}
        />
      </View>
    </Animated.View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    dock: {
      position: 'absolute',
      right: 0,
      alignItems: 'flex-end',
      zIndex: Z.FLOATING,
    },
    spriteWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    bubbleAbove: {
      position: 'absolute',
      right: 0,
      maxWidth: 220,
      minWidth: 150,
      borderWidth: 2,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    bubbleBeside: {
      position: 'absolute',
      bottom: 6,
      borderWidth: 2,
      borderRadius: 12,
      paddingHorizontal: 8,
      paddingVertical: 6,
      gap: 4,
    },
    bubbleText: {
      fontFamily: FONT.semibold,
      flex: 1,
    },
    bubbleClose: {
      width: 24,
      height: 24,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: 0.7,
    },
    tailDown: {
      position: 'absolute',
      bottom: -7,
      right: 20,
      width: 12,
      height: 12,
      borderRightWidth: 2,
      borderBottomWidth: 2,
      transform: [{ rotate: 45 + 'deg' }],
    },
    tailRight: {
      position: 'absolute',
      bottom: 22,
      right: -7,
      width: 12,
      height: 12,
      borderRightWidth: 2,
      borderBottomWidth: 2,
      transform: [{ rotate: -45 + 'deg' }],
    },
  });
