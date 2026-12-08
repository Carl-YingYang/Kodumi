import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { CatalogStatusFilter } from '@/features/learning/coursesCatalog';

const OPTIONS: { value: CatalogStatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'in-progress', label: 'In Progress' },
  { value: 'not-started', label: 'Not Started' },
  { value: 'completed', label: 'Completed' },
];

export interface CourseFilterChipsProps {
  value: CatalogStatusFilter;
  onChange: (next: CatalogStatusFilter) => void;
}

/** Single-select status filter chips; the row scrolls horizontally if needed. */
export function CourseFilterChips({ value, onChange }: CourseFilterChipsProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      keyboardShouldPersistTaps="handled"
    >
      {OPTIONS.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityLabel={`Filter courses: ${option.label}`}
            accessibilityState={{ selected }}
            style={({ pressed }) => [
              styles.chip,
              selected
                ? { backgroundColor: C.primary, borderColor: C.primary }
                : { backgroundColor: C.surface, borderColor: C.outline },
              pressed && styles.chipPressed,
            ]}
          >
            <Text style={[styles.chipText, { color: selected ? C.onFill : C.navy }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    row: {
      alignItems: 'center',
      gap: SPACING.sm,
      paddingRight: SPACING.sm,
    },
    chip: {
      minHeight: 44,
      justifyContent: 'center',
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      paddingHorizontal: SPACING.md + 2,
    },
    chipPressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.9,
    },
    chipText: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
  });
