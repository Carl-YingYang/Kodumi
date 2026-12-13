/**
 * SegmentedProgressBar: the Duolingo-style session progress for the lesson
 * top bar. Every learn card and every exercise is ONE segment (cards render
 * as chunkier segments so the "teach one, test one" rhythm is readable at a
 * glance). Fills left-to-right as steps complete.
 *
 * Purely presentational: reduced-motion safe (no animation, just color
 * changes), themeable, and accessible via a computed label.
 */
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { RADIUS, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface SegmentedProgressBarProps {
  /** Per-segment filled flag + card marker, in play order. */
  segments: { filled: boolean; isCard: boolean }[];
  /** Height of the exercise segments (default 10). */
  height?: number;
  /** Fill color (default theme success green). */
  color?: string;
  /** Accessible summary, e.g. "8 of 14 steps done". */
  accessibilityLabel?: string;
}

export function SegmentedProgressBar({
  segments,
  height = 10,
  color,
  accessibilityLabel,
}: SegmentedProgressBarProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C, height), [C, height]);
  const fill = color ?? C.success;
  const done = segments.filter((s) => s.filled).length;
  const label =
    accessibilityLabel ?? `${done} of ${segments.length} steps completed`;

  return (
    <View
      style={styles.row}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      {segments.map((segment, index) => (
        <View
          key={index}
          style={[
            styles.segment,
            segment.isCard && styles.cardSegment,
            {
              backgroundColor: segment.filled ? fill : C.disabledBg,
              borderColor: C.outline,
            },
          ]}
        />
      ))}
    </View>
  );
}

const makeStyles = (_C: Palette, height: number) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      flex: 1,
      minWidth: 0,
    },
    segment: {
      flex: 1,
      height,
      borderRadius: RADIUS.pill,
      borderWidth: 1,
    },
    cardSegment: {
      height: height + 4,
      borderRadius: height + 4,
      marginHorizontal: 1,
    },
  });
