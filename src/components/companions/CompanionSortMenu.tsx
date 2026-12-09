/**
 * Companion tab controls: ONE tidy, horizontally scrollable row with the
 * sort dropdown (expands as a panel below the button) and the rarity filter
 * chips - edge padding everywhere so nothing is clipped at 390px.
 * Selection is persisted per user/guest through the market store.
 */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { Z, elevationFor } from '@/constants/z';
import { useThemeColors } from '@/state/ThemeProvider';

import {
  RARITY_LABELS,
  RARITY_ORDER,
} from '@/features/companions/catalog';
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

export function CompanionSortMenu({
  sort,
  filter,
  onChange,
}: {
  sort: CompanionSort;
  filter: CompanionFilter;
  onChange: (sort: CompanionSort, filter: CompanionFilter) => void;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [menuOpen, setMenuOpen] = useState(false);

  const activeSort = SORT_OPTIONS.find((o) => o.id === sort) ?? SORT_OPTIONS[0];

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        style={styles.scroll}
      >
        {/* Sort dropdown */}
        <Pressable
          onPress={() => setMenuOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={`Sort companions. Current: ${activeSort.label}`}
          accessibilityState={{ expanded: menuOpen }}
          style={({ pressed }) => [
            styles.sortButton,
            pressed && styles.pressed,
            { backgroundColor: C.surface, borderColor: C.outline },
          ]}
        >
          <Ionicons name="swap-vertical" size={13} color={C.navy} />
          <Text style={[styles.sortLabel, { color: C.navy }]} numberOfLines={1}>
            {activeSort.label}
          </Text>
          <Ionicons name={menuOpen ? 'chevron-up' : 'chevron-down'} size={13} color={C.textMuted} />
        </Pressable>

        {FILTERS.map(({ id, label }) => {
          const selected = filter === id;
          return (
            <Pressable
              key={id}
              onPress={() => {
                onChange(sort, id);
                setMenuOpen(false);
              }}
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
      </ScrollView>

      {menuOpen ? (
        <View style={[styles.menu, { backgroundColor: C.surface, borderColor: C.outline }]}>
          {SORT_OPTIONS.map((option) => {
            const selected = option.id === sort;
            return (
              <Pressable
                key={option.id}
                onPress={() => {
                  onChange(option.id, filter);
                  setMenuOpen(false);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Sort: ${option.label}`}
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.menuRow,
                  pressed && styles.pressed,
                  selected && { backgroundColor: C.secondaryBlue },
                ]}
              >
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={15}
                  color={selected ? C.primary : C.textMuted}
                />
                <Text style={[styles.menuLabel, { color: C.navy }]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      position: 'relative',
      // The open menu is position:absolute INSIDE this wrap. Every positioned
      // RNW view creates a z-index:0 stacking context, so the menu's own
      // Z.OVERLAY is caged here: sibling sections rendered AFTER this wrap
      // (e.g. the collection grid) would paint over the menu and swallow its
      // taps. Lifting the wrap itself above sibling sections lets the menu
      // escape (menu keeps Z.OVERLAY for its native/z-in-context order).
      zIndex: Z.OVERLAY,
    },
    scroll: {
      flexGrow: 0,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.lg, // edge padding: chips never clip
      paddingVertical: 2,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    sortButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      minHeight: 36,
    },
    sortLabel: {
      fontFamily: FONT.bold,
      fontSize: 12,
      maxWidth: 120,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      minHeight: 36,
    },
    chipLabel: {
      fontFamily: FONT.bold,
      fontSize: 12,
    },
    menu: {
      position: 'absolute',
      left: SPACING.lg,
      right: SPACING.lg,
      top: 42,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.xs,
      gap: 2,
      zIndex: Z.OVERLAY,
      elevation: elevationFor('OVERLAY'),
      shadowColor: C.shadow,
      shadowOffset: { width: 3, height: 3 },
      shadowOpacity: 1,
      shadowRadius: 0,
    },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.md,
      paddingVertical: 10,
      minHeight: 44,
    },
    menuLabel: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
  });
