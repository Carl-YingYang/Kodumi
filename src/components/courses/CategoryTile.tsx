import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface CategoryTileProps {
  /** Category display name, e.g. "Programming Languages". */
  label: string;
  /** "3 courses" (already pluralized by the caller). */
  countLabel: string;
  /** Ionicons name for the category. */
  icon: string;
  /** Pastel tint behind the category icon tile (resolved via accentBg). */
  tint: string;
  /** Up to 4 mini course icons from this category. */
  miniIcons: string[];
  /** "Current: Python" pill text; null hides it. */
  currentLabel?: string | null;
  /** "2 in progress" pill text; null hides it. */
  inProgressLabel?: string | null;
  onPress?: PressableProps['onPress'];
}

/**
 * Large tappable category tile on the Courses tab: icon, name, course count,
 * mini course icons and a chevron. The only way into the category modal.
 */
export const CategoryTile = forwardRef<React.ElementRef<typeof Pressable>, CategoryTileProps>(
  function CategoryTile(
    { label, countLabel, icon, tint, miniIcons, currentLabel, inProgressLabel, onPress },
    ref,
  ) {
    const C = useThemeColors();
    const styles = useMemo(() => makeStyles(C), [C]);

    const pillCount = [currentLabel, inProgressLabel].filter(Boolean).length;
    const accessibilityLabel = `${label}, ${countLabel}${
      currentLabel ? `, ${currentLabel}` : ''
    }`;

    return (
      <Pressable
        ref={ref}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint="Opens this category's courses"
        style={({ pressed }) => [
          styles.tile,
          { backgroundColor: C.surface, borderColor: C.outline },
          neoShadow(3, C.shadow),
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.iconTile, { backgroundColor: tint, borderColor: C.outline }]}>
          <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={26} color={C.navy} />
        </View>

        <View style={styles.body}>
          <Text style={[styles.label, { color: C.navy }]} numberOfLines={1}>
            {label}
          </Text>
          <Text style={[styles.count, { color: C.textMuted }]}>{countLabel}</Text>
          {pillCount > 0 ? (
            <View style={styles.pillRow}>
              {currentLabel ? (
                <View style={[styles.pill, { backgroundColor: C.yellow, borderColor: C.outline }]}>
                  <Ionicons name="star" size={10} color={C.gold} />
                  <Text style={[styles.pillText, { color: C.navy }]} numberOfLines={1}>
                    {currentLabel}
                  </Text>
                </View>
              ) : null}
              {inProgressLabel ? (
                <View style={[styles.pill, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
                  <Ionicons name="play" size={10} color={C.primary} />
                  <Text style={[styles.pillText, { color: C.navy }]} numberOfLines={1}>
                    {inProgressLabel}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.miniRow}>
              {miniIcons.map((mini, index) => (
                <View
                  key={`${mini}-${index}`}
                  style={[styles.miniTile, { backgroundColor: tint, borderColor: C.outline }]}
                >
                  <Ionicons
                    name={mini as keyof typeof Ionicons.glyphMap}
                    size={14}
                    color={C.navy}
                  />
                </View>
              ))}
            </View>
          )}
        </View>

        <Ionicons name="chevron-forward" size={20} color={C.textMuted} />
      </Pressable>
    );
  },
);

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    tile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      padding: SPACING.md,
      minHeight: 96,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    iconTile: {
      width: 56,
      height: 56,
      borderRadius: 18,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      flex: 1,
      gap: 3,
      minWidth: 0,
    },
    label: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
      lineHeight: 20,
    },
    count: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    pillRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      marginTop: 2,
      flexWrap: 'nowrap',
      overflow: 'hidden',
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
      flexShrink: 1,
      minWidth: 0,
    },
    pillText: {
      fontFamily: FONT.bold,
      fontSize: 10,
      flexShrink: 1,
    },
    miniRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 3,
    },
    miniTile: {
      width: 26,
      height: 26,
      borderRadius: 9,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: 0.9,
    },
  });
