/**
 * Sort / Filter bottom sheet for the Companion tab (shared BottomSheet shell).
 * Replaces the old horizontally-scrolling chip row whose chips clipped at the
 * left edge on 360-390px screens. Sort: the same 6 options as before. Rarity:
 * chips that WRAP across lines (flexWrap, no horizontal scroll, edge padding
 * — nothing can clip). "Clear" resets the rarity filter; selection persists
 * per user/guest through the market store, unchanged.
 */
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { RARITY_LABELS, RARITY_ORDER } from '@/features/companions/catalog';
import type { CompanionFilter, CompanionSort } from '@/features/market/types';

export const SORT_OPTIONS: { id: CompanionSort; label: string }[] = [
  { id: 'rarity-desc', label: 'Rarity (high to low)' },
  { id: 'rarity-asc', label: 'Rarity (low to high)' },
  { id: 'name', label: 'Name (A to Z)' },
  { id: 'recent', label: 'Recently obtained' },
  { id: 'collected-first', label: 'Collected first' },
  { id: 'locked-first', label: 'Locked first' },
];

const FILTERS: { id: CompanionFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  ...RARITY_ORDER.map((rarity) => ({ id: rarity as CompanionFilter, label: RARITY_LABELS[rarity] })),
];

export function CompanionFilterSheet({
  visible,
  onClose,
  sort,
  filter,
  onChange,
}: {
  visible: boolean;
  onClose: () => void;
  sort: CompanionSort;
  filter: CompanionFilter;
  onChange: (sort: CompanionSort, filter: CompanionFilter) => void;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Sort and filter companions"
      nativeId="companion-filter-sheet"
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: C.navy }]} accessibilityRole="header">
          Sort &amp; filter
        </Text>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close sort and filter"
          hitSlop={10}
          style={({ pressed }) => [styles.close, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
        >
          <Ionicons name="close" size={18} color={C.navy} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text style={[styles.sectionLabel, { color: C.textMuted }]}>Sort by</Text>
        {SORT_OPTIONS.map((option) => {
          const selected = option.id === sort;
          return (
            <Pressable
              key={option.id}
              onPress={() => onChange(option.id, filter)}
              accessibilityRole="button"
              accessibilityLabel={`Sort: ${option.label}`}
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.sortRow,
                pressed && styles.pressed,
                selected && { backgroundColor: C.secondaryBlue },
              ]}
            >
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={16}
                color={selected ? C.primary : C.textMuted}
              />
              <Text style={[styles.sortLabel, { color: C.navy }]}>{option.label}</Text>
            </Pressable>
          );
        })}

        <Text style={[styles.sectionLabel, { color: C.textMuted, marginTop: SPACING.md }]}>Rarity</Text>
        <View style={styles.chipWrap}>
          {FILTERS.map(({ id, label }) => {
            const selected = filter === id;
            return (
              <Pressable
                key={id}
                onPress={() => onChange(sort, id)}
                accessibilityRole="button"
                accessibilityLabel={`Filter: ${label}`}
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.chip,
                  pressed && styles.pressed,
                  {
                    backgroundColor: selected ? C.primary : C.surface,
                    borderColor: C.outline,
                  },
                ]}
              >
                {selected ? <Ionicons name="checkmark" size={12} color={C.onFill} /> : null}
                <Text style={[styles.chipLabel, { color: selected ? C.onFill : C.navy }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <NeoButton
          label="Clear filters"
          icon="refresh"
          size="sm"
          variant="secondary"
          onPress={() => onChange(sort, 'all')}
        />
        <NeoButton label="Done" size="sm" variant="primary" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.sm,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
    },
    close: {
      width: 40,
      height: 40,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: 0.9,
      transform: [{ translateY: 1 }],
    },
    content: {
      paddingBottom: SPACING.lg,
      gap: 2,
    },
    sectionLabel: {
      fontFamily: FONT.bold,
      fontSize: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 6,
    },
    sortRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.md,
      paddingVertical: 12,
      minHeight: 44,
    },
    sortLabel: {
      fontFamily: FONT.bold,
      fontSize: 13.5,
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 12,
      minHeight: 40,
    },
    chipLabel: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    footer: {
      flexDirection: 'row',
      gap: SPACING.sm,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.lg,
    },
  });
