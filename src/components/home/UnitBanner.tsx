import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface UnitBannerProps {
  unitNumber: number;
  title: string;
  /** Unit accent background (matches the in-trail divider). */
  accentBg: string;
  onGuidebook: () => void;
}

/**
 * Sticky banner under the stats bar: "UNIT n" kicker, the unit title in bold
 * and a guidebook button that opens the full course overview. Its accent
 * background mirrors the unit the learner is currently scrolling through.
 */
export function UnitBanner({ unitNumber, title, accentBg, onGuidebook }: UnitBannerProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View style={[styles.banner, { backgroundColor: accentBg, borderColor: C.outline }]}>
      <View style={styles.textBlock}>
        <Text style={[styles.kicker, { color: C.navy }]}>Unit {unitNumber}</Text>
        <Text style={[styles.title, { color: C.navy }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <Pressable
        onPress={onGuidebook}
        accessibilityRole="button"
        accessibilityLabel={`Open the ${title} guidebook`}
        accessibilityHint="Opens the full course overview"
        style={({ pressed }) => [styles.guideButton, { backgroundColor: C.surface, borderColor: C.outline }, pressed && { opacity: 0.8 }]}
      >
        <Ionicons name="book" size={19} color={C.navy} />
      </Pressable>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    banner: {
      minHeight: 56,
      borderWidth: 2,
      borderTopWidth: 0,
      borderBottomLeftRadius: 18,
      borderBottomRightRadius: 18,
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    textBlock: {
      flex: 1,
      minWidth: 0,
    },
    kicker: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      letterSpacing: 1,
      textTransform: 'uppercase',
      opacity: 0.75,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
      lineHeight: 20,
    },
    guideButton: {
      width: 44,
      height: 44,
      borderRadius: 13,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
