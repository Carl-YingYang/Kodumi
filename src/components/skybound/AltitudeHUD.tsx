import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

/**
 * Top HUD: round counter, total score and current altitude. Compact pills so
 * the balloon and landmarks stay the visual focus.
 */

export interface AltitudeHUDProps {
  roundNumber: number;
  totalRounds: number;
  totalScore: number;
  altitude: number;
  sectionName: string;
  /** Player name shown during local duels. */
  playerName?: string;
}

export function AltitudeHUD({
  roundNumber,
  totalRounds,
  totalScore,
  altitude,
  sectionName,
  playerName,
}: AltitudeHUDProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View style={styles.row} pointerEvents="none">
      <View style={[styles.pill, { backgroundColor: C.surface }]}>
        <Text style={styles.pillLabel}>ROUND</Text>
        <Text style={styles.pillValue}>
          {Math.min(roundNumber, totalRounds)} / {totalRounds}
        </Text>
      </View>
      <View style={[styles.pill, { backgroundColor: C.surface }]}>
        <Text style={styles.pillLabel}>SCORE</Text>
        <Text style={styles.pillValue}>{totalScore}</Text>
      </View>
      <View style={[styles.pill, { backgroundColor: C.mint }]}>
        <Text style={styles.pillLabel}>ALTITUDE</Text>
        <Text style={styles.pillValue}>{altitude.toLocaleString('en-US')} m</Text>
      </View>
      <View style={styles.column}>
        <View style={[styles.bandPill, { backgroundColor: C.lavender }]}>
          <Text style={styles.bandText} numberOfLines={1}>
            {sectionName}
          </Text>
        </View>
        {playerName ? (
          <View style={[styles.bandPill, { backgroundColor: C.secondaryBlue, marginTop: 4 }]}>
            <Text style={styles.bandText} numberOfLines={1}>
              {playerName}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.md,
    },
    pill: {
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.md,
      paddingHorizontal: 10,
      paddingVertical: 5,
      ...neoShadow(2, C.shadow),
    },
    pillLabel: {
      fontFamily: FONT.bold,
      fontSize: 8.5,
      letterSpacing: 0.8,
      color: C.textMuted,
    },
    pillValue: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      color: C.navy,
    },
    column: {
      flex: 1,
      alignItems: 'flex-end',
    },
    bandPill: {
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
      maxWidth: 160,
    },
    bandText: {
      fontFamily: FONT.bold,
      fontSize: 11,
      color: C.navy,
    },
  });
