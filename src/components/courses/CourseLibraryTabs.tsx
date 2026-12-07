import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export type LibraryTab = 'learning' | 'explore';

export interface CourseLibraryTabsProps {
  value: LibraryTab;
  onChange: (tab: LibraryTab) => void;
  /** Real count shown on the My Learning segment (0 hides it). */
  learningCount?: number;
}

const SEGMENTS: { key: LibraryTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'learning', label: 'My Learning', icon: 'book' },
  { key: 'explore', label: 'Explore', icon: 'compass' },
];

/** Segmented control separating "already learning" from "discover more". */
export function CourseLibraryTabs({ value, onChange, learningCount }: CourseLibraryTabsProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View style={[styles.track, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
      {SEGMENTS.map((segment) => {
        const active = value === segment.key;
        return (
          <Pressable
            key={segment.key}
            onPress={() => onChange(segment.key)}
            accessibilityRole="tab"
            accessibilityLabel={segment.label}
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.segment,
              active && [
                styles.segmentActive,
                { backgroundColor: C.surface, borderColor: C.outline },
                neoShadow(2, C.shadow),
              ],
              pressed && !active && styles.segmentPressed,
            ]}
          >
            <Ionicons name={segment.icon} size={15} color={active ? C.primary : C.textMuted} />
            <Text style={[styles.label, { color: active ? C.navy : C.textMuted }]} numberOfLines={1}>
              {segment.label}
            </Text>
            {segment.key === 'learning' && typeof learningCount === 'number' && learningCount > 0 ? (
              <View style={[styles.count, { backgroundColor: active ? C.mint : C.lockedBg, borderColor: C.outline }]}>
                <Text style={styles.countText}>{learningCount}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: 4,
      gap: 4,
    },
    segment: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      paddingHorizontal: SPACING.sm,
      borderRadius: RADIUS.sm,
      minHeight: 42,
    },
    segmentActive: {
      borderWidth: 1.5,
    },
    segmentPressed: {
      opacity: 0.7,
    },
    label: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
      flexShrink: 1,
    },
    count: {
      minWidth: 20,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      alignItems: 'center',
    },
    countText: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      color: C.navy,
    },
  });
