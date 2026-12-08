/** Real, read-only progress toward a milestone companion unlock. */
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { milestoneFraction, type MilestoneProgress as Progress } from '@/features/companions/milestones';

export function MilestoneProgress({
  progress,
  claimed,
  ownerLabel,
}: {
  progress: Progress;
  /** Already claimed -> shows a friendly done-state. */
  claimed?: boolean;
  /** Human possessor of the numbers ("you have 7/10 lessons"). */
  ownerLabel?: string;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const fraction = Math.min(1, Math.max(0, milestoneFraction(progress)));
  const currentText = Number.isInteger(progress.current) ? progress.current : Math.floor(progress.current);

  return (
    <View style={[styles.box, { backgroundColor: C.surface, borderColor: C.outline }]}>
      <View style={styles.head}>
        <Ionicons name="flag" size={14} color={C.navy} />
        <Text style={[styles.label, { color: C.navy }]} numberOfLines={2}>
          {progress.label}
        </Text>
        {claimed ? (
          <View style={[styles.claimedChip, { backgroundColor: C.mint, borderColor: C.outline }]}>
            <Ionicons name="checkmark" size={10} color={C.navy} />
            <Text style={[styles.claimedText, { color: C.navy }]}>Claimed</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.track, { backgroundColor: C.lockedBg }]}>
        <View style={[styles.fillBar, { backgroundColor: C.primary, width: `${Math.round(fraction * 100)}%` }]} />
      </View>
      <Text style={[styles.count, { color: C.textMuted }]}>
        {progress.complete ? 'Requirement met' : `${currentText} / ${progress.target}`}
        {ownerLabel ? ` · ${ownerLabel}` : ''}
      </Text>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    box: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    label: {
      fontFamily: FONT.bold,
      fontSize: 13,
      flex: 1,
    },
    claimedChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    claimedText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    track: {
      height: 12,
      borderRadius: 6,
      overflow: 'hidden',
    },
    fillBar: {
      height: '100%',
      borderRadius: 6,
    },
    count: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
  });
