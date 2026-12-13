import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { SwitcherCourseMeta } from '@/components/home/CourseSwitcher';

export interface StatsBarProps {
  /** Active course chip data (icon + short name); null when nothing is set. */
  course: SwitcherCourseMeta | null;
  totalXp: number;
  streak: number;
  onOpenSwitcher: () => void;
  onOpenSettings: () => void;
}

/**
 * Sticky top stats bar: course chip (icon + short name + caret) on the left
 * opens the course switcher; XP and streak chips plus the settings button sit
 * on the right. Fits ~390px screens without wrapping.
 */
export function StatsBar({ course, totalXp, streak, onOpenSwitcher, onOpenSettings }: StatsBarProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View style={styles.bar}>
      <Pressable
        onPress={onOpenSwitcher}
        accessibilityRole="button"
        accessibilityLabel={course ? `Active course: ${course.title}. Open course switcher` : 'Open course switcher'}
        accessibilityHint="Switch or add courses"
        style={({ pressed }) => [
          styles.courseChip,
          { backgroundColor: C.surface, borderColor: C.outline },
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.courseIcon, { backgroundColor: course?.tint ?? C.secondaryBlue, borderColor: C.outline }]}>
          <Ionicons name={course?.icon ?? 'school'} size={17} color={C.navy} />
        </View>
        <Text style={[styles.courseName, { color: C.navy }]} numberOfLines={1}>
          {course?.shortName ?? 'Courses'}
        </Text>
        <Ionicons name="caret-down" size={11} color={C.navy} />
      </Pressable>

      <View style={styles.right}>
        <View style={[styles.statChip, { backgroundColor: C.yellow, borderColor: C.outline }]}
          accessibilityLabel={`${totalXp} XP`}
          accessibilityRole="text"
        >
          <Ionicons name="flash" size={14} color={C.navy} />
          <Text style={[styles.statText, { color: C.navy }]}>{totalXp}</Text>
        </View>
        <View style={[styles.statChip, { backgroundColor: C.coral, borderColor: C.outline }]}
          accessibilityLabel={`${streak} day streak`}
          accessibilityRole="text"
        >
          <Ionicons name="flame" size={14} color={C.navy} />
          <Text style={[styles.statText, { color: C.navy }]}>{streak}</Text>
        </View>
        <Pressable
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          hitSlop={6}
          style={({ pressed }) => [styles.gear, { backgroundColor: C.surface, borderColor: C.outline }, pressed && styles.pressed]}
        >
          <Ionicons name="settings" size={20} color={C.navy} />
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.sm,
    },
    courseChip: {
      minHeight: 44,
      maxWidth: 190,
      flexShrink: 1,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingLeft: 6,
      paddingRight: 12,
      paddingVertical: 5,
    },
    courseIcon: {
      width: 32,
      height: 32,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    courseName: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
      flexShrink: 1,
      minWidth: 0,
    },
    right: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs + 2,
    },
    statChip: {
      minHeight: 36,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      paddingHorizontal: 10,
    },
    statText: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
    },
    gear: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
  });
