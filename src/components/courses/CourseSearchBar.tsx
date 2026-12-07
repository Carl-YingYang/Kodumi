import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FONT, RADIUS, SPACING, cardShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface CourseSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  /** Number of currently active filters (badge on the filter button). */
  activeFilterCount: number;
  onOpenFilters: () => void;
}

/** Search field + compact filter action. Filters live in a bottom sheet. */
export function CourseSearchBar({ value, onChangeText, activeFilterCount, onOpenFilters }: CourseSearchBarProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View style={styles.row}>
      <View style={[styles.field, { backgroundColor: C.surface, borderColor: C.border }]}>
        <Ionicons name="search" size={17} color={C.textMuted} />
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder="Course name, language or topic"
          placeholderTextColor={C.textFaint}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel="Search courses"
        />
        {value.length > 0 ? (
          <Pressable
            onPress={() => onChangeText('')}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={10}
            style={({ pressed }) => [styles.clear, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="close-circle" size={17} color={C.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <Pressable
        onPress={onOpenFilters}
        accessibilityRole="button"
        accessibilityLabel={
          activeFilterCount > 0 ? `Open filters, ${activeFilterCount} active` : 'Open filters'
        }
        style={({ pressed }) => [
          styles.filterButton,
          { backgroundColor: activeFilterCount > 0 ? C.warningSoft : C.surface, borderColor: C.border },
          cardShadow(C),
          pressed && styles.pressed,
        ]}
      >
        <Ionicons name="options" size={19} color={C.text} />
        {activeFilterCount > 0 ? (
          <View style={[styles.badge, { backgroundColor: C.primary, borderColor: C.border }]}>
            <Text style={styles.badgeText}>{activeFilterCount}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    field: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 1,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      minHeight: 48,
    },
    input: {
      flex: 1,
      fontFamily: FONT.semibold,
      fontSize: 14.5,
      color: C.text,
      paddingVertical: 0,
      minWidth: 0,
    },
    clear: {
      width: 28,
      height: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filterButton: {
      width: 48,
      height: 48,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      transform: [{ translateY: 1 }],
    },
    badge: {
      position: 'absolute',
      top: -6,
      right: -6,
      minWidth: 18,
      height: 18,
      borderRadius: RADIUS.pill,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    badgeText: {
      fontFamily: FONT.bold,
      fontSize: 10,
      color: C.onPrimary,
      lineHeight: 12,
    },
  });
