/**
 * GoalBadge: the compact daily-goal pill that lives in Home's sticky header.
 * One glance answers "am I done for today?" from anywhere on the path -
 * progress while learning, a quiet celebration when the goal is reached.
 * Pure presentation: the parent owns the numbers (state.todayXp / dailyGoalXp).
 */
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface GoalBadgeProps {
  /** XP earned today. */
  todayXp: number;
  /** XP goal for today (from Settings). */
  goalXp: number;
}

export function GoalBadge({ todayXp, goalXp }: GoalBadgeProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const goal = Math.max(1, goalXp);
  const done = todayXp >= goal;
  const ratio = Math.min(1, Math.max(0, todayXp / goal));

  return (
    <View
      style={[styles.badge, { backgroundColor: done ? C.mint : C.surface, borderColor: C.outline }]}
      accessibilityRole="text"
      accessibilityLabel={
        done
          ? `Daily goal reached: ${todayXp} of ${goal} XP today`
          : `Daily goal: ${todayXp} of ${goal} XP today`
      }
    >
      <Ionicons
        name={done ? 'checkmark-circle' : 'flag'}
        size={14}
        color={done ? C.success : C.navy}
      />
      <View style={styles.track}>
        <View
          style={[styles.fill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: done ? C.success : C.primary }]}
        />
      </View>
      <Text style={[styles.count, { color: C.navy }]}>
        {done ? 'Goal!' : `${todayXp}/${goal} XP`}
      </Text>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      alignSelf: 'center',
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 4,
      marginTop: SPACING.xs,
      minHeight: 28,
    },
    track: {
      width: 76,
      height: 8,
      borderRadius: 999,
      overflow: 'hidden',
      backgroundColor: C.outline,
    },
    fill: {
      height: '100%',
      borderRadius: 999,
    },
    count: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
  });
