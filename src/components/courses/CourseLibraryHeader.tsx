import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/core';
import { SPACING, makeText, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface CourseLibraryHeaderProps {
  /** Real stat: number of catalog courses the Player has progress in. */
  activeCourses: number;
  /** Real stat: total XP across the whole app (0 for fresh installs). */
  totalXp: number;
  /** Real stat: current day streak (0 for fresh installs). */
  streak: number;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return 'Late night learning';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Compact library header: greeting, one-line subtitle and a single row of
 * REAL progress chips (no fabricated XP, hearts or streaks).
 */
export function CourseLibraryHeader({ activeCourses, totalXp, streak }: CourseLibraryHeaderProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const text = useMemo(() => makeText(C), [C]);

  const showStats = totalXp > 0 || streak > 0 || activeCourses > 0;

  return (
    <View style={styles.block}>
      <Text style={[text.title, styles.title]}>{greeting()}</Text>
      <Text style={[text.caption, styles.subtitle]}>
        Your course library - everything you can learn lives here.
      </Text>
      {showStats ? (
        <View style={styles.statRow}>
          {totalXp > 0 ? <Badge label={`${totalXp} XP`} icon="flash" tone="warning" /> : null}
          {streak > 0 ? (
            <Badge label={`${streak} day${streak === 1 ? '' : 's'} streak`} icon="flame" tone="danger" />
          ) : null}
          {activeCourses > 0 ? (
            <Badge
              label={`${activeCourses} active course${activeCourses === 1 ? '' : 's'}`}
              icon="albums"
              tone="success"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    block: {
      gap: SPACING.xs,
    },
    title: {
      fontSize: 24,
      lineHeight: 30,
    },
    subtitle: {
      marginTop: 2,
    },
    statRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: SPACING.sm,
      marginTop: SPACING.sm,
    },
  });
