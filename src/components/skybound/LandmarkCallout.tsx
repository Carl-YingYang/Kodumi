import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

/**
 * One-time landmark callout: a small chip announcing a crossed landmark.
 * Announced once per landmark per match (the hook enforces uniqueness).
 */

export interface LandmarkCalloutProps {
  message: string | null;
  onDismiss: () => void;
}

export function LandmarkCallout({ message, onDismiss }: LandmarkCalloutProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  if (!message) return null;

  return (
    <Animated.View
      entering={FadeInDown.duration(260)}
      exiting={FadeOut.duration(200)}
      style={styles.wrap}
      pointerEvents="box-none"
    >
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel={`Landmark: ${message}. Tap to dismiss.`}
        style={[styles.chip, { backgroundColor: C.surface }]}
      >
        <Ionicons name="location" size={14} color={C.navy} />
        <Text style={[styles.text, { color: C.navy }]} numberOfLines={2}>
          {message}
        </Text>
        <Ionicons name="close" size={13} color={C.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      top: 86,
      left: 0,
      right: 0,
      alignItems: 'center',
      paddingHorizontal: SPACING.lg,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 12,
      paddingVertical: 8,
      maxWidth: 340,
      ...neoShadow(3, C.shadow),
    },
    text: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      flexShrink: 1,
    },
  });
