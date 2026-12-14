import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { buildLeaderboard, winnerSummary } from '@/features/skybound/duel/duelAdapter';
import { highestLandmarkForScore } from '@/features/skybound/data/environments';
import type { SkyboundPlayerResult } from '@/features/skybound/types';

/**
 * Local-duel leaderboard: sorted by total score, ties share a rank, each row
 * shows the player's highest landmark. A single participant renders no fake
 * opponents - the parent hides this component for solo matches.
 */

export interface DuelLeaderboardProps {
  players: SkyboundPlayerResult[];
}

export function DuelLeaderboard({ players }: DuelLeaderboardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const rows = useMemo(() => buildLeaderboard(players), [players]);
  if (players.length < 2) return null;

  return (
    <View style={[styles.card, { backgroundColor: C.surface }]}>
      <Text style={styles.title}>Duel standings</Text>
      <Text style={styles.winner}>{winnerSummary(rows)}</Text>
      {rows.map((row) => {
        const landmark = highestLandmarkForScore(row.totalScore);
        return (
          <View key={row.playerId} style={[styles.row, row.rank === 1 && styles.rowFirst]}>
            <Text style={styles.rank}>{row.tie ? `T-${row.rank}` : row.rank}</Text>
            <View style={styles.body}>
              <Text style={styles.name} numberOfLines={1}>
                {row.playerName}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {landmark?.title ?? 'Ground Explorer'} - {row.altitude.toLocaleString('en-US')} m
              </Text>
            </View>
            <Text style={styles.score}>{row.totalScore}</Text>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      borderWidth: 2.5,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      gap: SPACING.sm,
      ...neoShadow(4, C.shadow),
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      color: C.navy,
    },
    winner: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      color: C.success,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.lg,
      backgroundColor: C.background,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    rowFirst: {
      backgroundColor: C.yellow,
    },
    rank: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      color: C.navy,
      minWidth: 30,
    },
    body: {
      flex: 1,
      minWidth: 0,
    },
    name: {
      fontFamily: FONT.bold,
      fontSize: 13.5,
      color: C.navy,
    },
    meta: {
      fontFamily: FONT.semibold,
      fontSize: 11,
      color: C.textMuted,
      marginTop: 1,
    },
    score: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
    },
  });
