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
import { hapticTap } from '@/features/feedback/haptics';

/** Sprite box is 64px; PNG canvases are 60-68px, code-drawn grids are 32px. */
const PIXEL_BASE = 64;
/** PNG companions get a slightly larger pixel-perfect box (integer scale
 *  steps are the constraint, so the box only caps the rendered size). */
const PNG_SPRITE_BOX = 76;
/** Vertical gap between the bubble and the sprite (the tail lives inside it). */
const BUBBLE_GAP = 9;
/** Bubble cap so it can never rise past the top of the reserved gutter:
 *  bottom-anchored above the sprite with this max height keeps its top edge
 *  INSIDE the dock box on every screen width. */
const BUBBLE_MAX_HEIGHT = 72;
const BUBBLE_MAX_LINES = 3;

export interface CompanionSidekickProps {
  /** Equipped catalog companion id (market store is the source of truth). */
  companion: string;
  /** Tap-to-reveal message shown in the companion's bubble (or a toast on narrow screens). */
  tip: string;
  /** Top offset inside the side gutter; aligns the sprite with the current lesson row. */
  top: number;
  /** Width of the reserved side gutter the dock lives in. */
  gutterWidth: number;
  /** Below 380px the gutter is too small for readable text: tapping the
   *  companion calls `onTipRequest` instead of opening an inline bubble. */
  narrow: boolean;
  /** True while the current lesson row is off-screen; fades the companion out. */
  hidden: boolean;
  /** Narrow screens: surface the tip in a separate non-obstructive panel (toast). */
  onTipRequest?: (tip: string) => void;
}

/**
 * The Home screen's single pixel companion.
 *
 * Layout contract (regression-proof by construction, not by offsets):
 * - The companion lives in a RESERVED right gutter column beside the lesson
 *   rows, so it has its own predictable visual space and never sits over
 *   lesson text, XP meta, progress or cards.
 * - The sprite is docked exactly at the current lesson row (in-flow inside
 *   the dock box, so its position never drifts).
 * - The speech bubble is opt-in: the learner TAPS the companion to reveal it.
 *   It is bottom-anchored just above the sprite, spans at most the gutter
 *   width and is height-capped, so its box is mathematically contained in
 *   the gutter — it can never cover a lesson title, banner or button.
 * - On narrow screens (gutter < 70) there is no inline bubble at all; the
 *   tip is surfaced through a separate non-obstructive toast instead.
 * - The idle bob comes from the sprite's float animation, which follows the
 *   system reduced-motion setting.
 */
export function CompanionSidekick({
  companion,
  tip,
  top,
  gutterWidth,
  narrow,
  hidden,
  onTipRequest,
}: CompanionSidekickProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [tipOpen, setTipOpen] = useState(false);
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

  const handleCompanionPress = () => {
    hapticTap();
    if (narrow) {
      // Reserved gutter cannot fit readable bubble text: route the tip to a
      // dedicated non-obstructive panel (toast) owned by the screen.
      onTipRequest?.(tip);
      return;
    }
    setTipOpen((open) => !open);
  };

  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'auto'}
      style={[styles.dock, { top, width: gutterWidth }, fade]}
    >
      {/* Sprite keeps its exact docked position (in flow, first box of the
          gutter). The bubble renders above it without moving it. */}
      <Pressable
        onPress={handleCompanionPress}
        accessibilityRole="button"
        accessibilityLabel={narrow ? 'Companion, show tip' : tipOpen ? 'Companion, hide message' : 'Companion, show message'}
        accessibilityState={{ expanded: tipOpen }}
        style={[styles.spriteWrap, { width: sprite, height: sprite }]}
      >
        {!narrow && !tipOpen ? (
          <View style={[styles.badge, { backgroundColor: C.yellow, borderColor: C.outline }]}>
            <Ionicons name="chatbubble-ellipses" size={11} color={C.navy} />
          </View>
        ) : null}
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
      </Pressable>

      {tipOpen && !narrow ? (
        <View
          style={[
            styles.bubble,
            { backgroundColor: C.surface, borderColor: C.outline },
          ]}
        >
          <Text
            style={[styles.bubbleText, { color: C.navy }]}
            numberOfLines={BUBBLE_MAX_LINES}
          >
            {tip}
          </Text>
          <Pressable
            onPress={() => setTipOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss companion message"
            hitSlop={8}
            style={[styles.bubbleClose, { backgroundColor: C.surface, borderColor: C.outline }]}
          >
            <Ionicons name="close" size={12} color={C.textMuted} />
          </Pressable>
          <View
            style={[
              styles.tail,
              { backgroundColor: C.surface, borderLeftColor: C.outline, borderTopColor: C.outline },
            ]}
          />
        </View>
      ) : null}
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
    badge: {
      position: 'absolute',
      top: -3,
      left: -6,
      width: 20,
      height: 20,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: Z.FLOATING + 1,
    },
    bubble: {
      // In-flow BELOW the sprite: the gutter column is reserved space, so a
      // downward bubble can never cover a lesson title, banner, button or
      // progress — unlike an upward bubble, which rises into whatever sits
      // above the docked row (unit banner, header).
      alignSelf: 'stretch',
      marginTop: BUBBLE_GAP,
      maxHeight: BUBBLE_MAX_HEIGHT,
      borderWidth: 2,
      borderRadius: 14,
      paddingHorizontal: SPACING.sm + 2,
      paddingVertical: SPACING.sm,
    },
    bubbleText: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      lineHeight: 15.5,
    },
    bubbleClose: {
      position: 'absolute',
      top: -9,
      right: -7,
      width: 22,
      height: 22,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tail: {
      position: 'absolute',
      top: -7,
      right: 20,
      width: 12,
      height: 12,
      borderLeftWidth: 2,
      borderTopWidth: 2,
      transform: [{ rotate: 45 + 'deg' }],
    },
  });
