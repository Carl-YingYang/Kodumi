import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { CatalogSortMode } from '@/features/learning/coursesCatalog';

const OPTIONS: { value: CatalogSortMode; label: string; shortLabel: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'recent', label: 'Recent', shortLabel: 'Recent', icon: 'time-outline' },
  { value: 'az', label: 'A-Z', shortLabel: 'A-Z', icon: 'text-outline' },
  { value: 'progress', label: 'Progress', shortLabel: 'Top', icon: 'trending-up-outline' },
];

export interface CourseSortMenuProps {
  value: CatalogSortMode;
  onChange: (next: CatalogSortMode) => void;
}

/** Compact sort dropdown pinned to the right of the filter chips row. */
export function CourseSortMenu({ value, onChange }: CourseSortMenuProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [open, setOpen] = useState(false);
  const current = OPTIONS.find((option) => option.value === value) ?? OPTIONS[0];

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setOpen((previous) => !previous)}
        accessibilityRole="button"
        accessibilityLabel={`Sort courses. Current sort: ${current.label}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: C.surface, borderColor: C.outline },
          pressed && styles.pressed,
        ]}
      >
        <Ionicons name="swap-vertical" size={15} color={C.navy} />
        <Text style={[styles.buttonText, { color: C.navy }]}>{current.shortLabel}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={13} color={C.textMuted} />
      </Pressable>

      {open ? (
        <View
          style={[
            styles.menu,
            { backgroundColor: C.surface, borderColor: C.outline },
          ]}
        >
          {OPTIONS.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                accessibilityRole="menuitem"
                accessibilityLabel={`Sort by ${option.label}`}
                accessibilityState={{ selected }}
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
              >
                <Ionicons
                  name={option.icon}
                  size={15}
                  color={selected ? C.primary : C.textMuted}
                />
                <Text style={[styles.itemText, { color: C.navy }]}>{option.label}</Text>
                {selected ? <Ionicons name="checkmark" size={15} color={C.primary} /> : null}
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
    },
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      minHeight: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      paddingHorizontal: SPACING.md,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.9,
    },
    buttonText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    menu: {
      position: 'absolute',
      top: 48,
      right: 0,
      width: 172,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: 4,
      zIndex: 10,
      elevation: 10,
      ...neoShadow(3, C.shadow),
    },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      minHeight: 44,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.sm + 2,
    },
    itemPressed: {
      backgroundColor: C.lockedBg,
    },
    itemText: {
      flex: 1,
      fontFamily: FONT.bold,
      fontSize: 13,
    },
  });
