import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/ui/primitives';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { NO_LIFT, RARITY_TIERS } from '@/features/skybound/data/rarityTiers';
import { highestLandmarkForScore, getEnvironmentForScore } from '@/features/skybound/data/environments';
import { MODE_LABELS } from '@/features/skybound/constants';
import type { SkyboundPlayerResult } from '@/features/skybound/types';

/**
 * Round-by-round breakdown for one player: tier badge, points and the graded
 * answer per round, plus the honest totals block.
 */

export interface SkyboundResultsProps {
  result: SkyboundPlayerResult;
  mode: 'daily' | 'practice' | 'duel';
}

export function SkyboundResults({ result, mode }: SkyboundResultsProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const landmark = highestLandmarkForScore(result.totalScore);
  const section = getEnvironmentForScore(result.totalScore);

  return (
    <View style={styles.wrap}>
      <View style={[styles.heroCard, { backgroundColor: C.surface }]}>
        <Text style={styles.heroLabel}>{MODE_LABELS[mode].toUpperCase()} RESULTS</Text>
        <Text style={styles.heroScore}>{result.totalScore} / 700</Text>
        <Text style={styles.heroAltitude}>
          {result.altitude.toLocaleString('en-US')} meters of 7,000 m
        </Text>
        <View style={styles.heroMeta}>
          <Chip label={section.name} bg={C.lavender} />
          <Chip label={landmark?.title ?? 'Ground Explorer'} bg={C.mint} icon="ribbon" />
        </View>
      </View>

      <View style={[styles.breakdownCard, { backgroundColor: C.surface }]}>
        <Text style={styles.breakdownTitle}>Seven rounds</Text>
        {result.rounds.map((round) => {
          const tier = round.tier ? RARITY_TIERS[round.tier] : NO_LIFT;
          const label =
            round.tier === null
              ? round.noLiftReason === 'timeout'
                ? 'No Lift (time)'
                : round.noLiftReason === 'empty'
                  ? 'No Lift (empty)'
                  : 'No Lift'
              : tier.label;
          return (
            <View key={`${round.round}-${round.questionId}`} style={styles.roundRow}>
              <View style={styles.roundIndex}>
                <Text style={styles.roundIndexText}>{round.round}</Text>
              </View>
              <View style={[styles.tierBadge, { backgroundColor: tier.softColor }]}>
                <Text style={[styles.tierText, { color: C.navy }]} numberOfLines={1}>
                  {label}
                </Text>
              </View>
              <View style={styles.roundBody}>
                <Text style={styles.roundAnswer} numberOfLines={1}>
                  {round.rawAnswer.trim() || (round.source === 'timeout' ? 'No answer in time' : 'Left empty')}
                </Text>
                {round.matchedCanonical ? (
                  <Text style={styles.roundCanonical} numberOfLines={1}>
                    logged as {round.matchedCanonical}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.roundPoints}>+{round.points}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      gap: SPACING.lg,
    },
    heroCard: {
      borderWidth: 2.5,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      alignItems: 'center',
      ...neoShadow(5, C.shadow),
    },
    heroLabel: {
      fontFamily: FONT.bold,
      fontSize: 11,
      letterSpacing: 1.5,
      color: C.textMuted,
    },
    heroScore: {
      fontFamily: FONT.extrabold,
      fontSize: 40,
      color: C.navy,
      marginTop: 4,
    },
    heroAltitude: {
      fontFamily: FONT.bold,
      fontSize: 14,
      color: C.success,
      marginTop: 2,
    },
    heroMeta: {
      flexDirection: 'row',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      justifyContent: 'center',
      marginTop: SPACING.md,
    },
    breakdownCard: {
      borderWidth: 2.5,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      gap: SPACING.sm,
      ...neoShadow(4, C.shadow),
    },
    breakdownTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      color: C.navy,
      marginBottom: SPACING.xs,
    },
    roundRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    roundIndex: {
      width: 24,
      height: 24,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      borderColor: C.outline,
      backgroundColor: C.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    roundIndexText: {
      fontFamily: FONT.extrabold,
      fontSize: 11,
      color: C.navy,
    },
    tierBadge: {
      borderWidth: 1.5,
      borderColor: C.outline,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 3,
      minWidth: 74,
      alignItems: 'center',
    },
    tierText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    roundBody: {
      flex: 1,
      minWidth: 0,
    },
    roundAnswer: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      color: C.navy,
    },
    roundCanonical: {
      fontFamily: FONT.regular,
      fontSize: 10.5,
      color: C.textMuted,
      marginTop: 1,
    },
    roundPoints: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      color: C.success,
      minWidth: 34,
      textAlign: 'right',
    },
  });
