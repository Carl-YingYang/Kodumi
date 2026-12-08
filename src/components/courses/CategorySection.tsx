import { Ionicons } from '@expo/vector-icons';
import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface CategorySectionProps {
  title: string;
  /** Number of matching courses in this category (real data, never faked). */
  count: number;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** Collapsible category group: "Programming · 3" with a chevron. */
export function CategorySection({ title, count, expanded, onToggle, children }: CategorySectionProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View style={styles.section}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${count} course${count === 1 ? '' : 's'}, ${expanded ? 'expanded' : 'collapsed'}`}
        accessibilityState={{ expanded }}
        style={({ pressed }) => [styles.header, pressed && styles.headerPressed]}
      >
        <Text style={[styles.title, { color: C.navy }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.count, { color: C.textMuted }]}>· {count}</Text>
        <View style={styles.spacer} />
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={C.textMuted}
        />
      </Pressable>
      {expanded ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    section: {
      gap: SPACING.sm,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 44,
      paddingHorizontal: SPACING.xs,
    },
    headerPressed: {
      opacity: 0.75,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      flexShrink: 1,
      minWidth: 0,
    },
    count: {
      fontFamily: FONT.bold,
      fontSize: 13.5,
    },
    spacer: {
      flex: 1,
    },
    body: {
      gap: SPACING.sm,
    },
  });
