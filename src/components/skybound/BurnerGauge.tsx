import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { timerStateFor } from '@/features/skybound/constants';

/**
 * Burner heat gauge = the remaining answer time. The flame bar empties as
 * time runs out; colors shift normal (mint) -> warm (yellow) -> critical
 * (coral) with the numeric seconds always readable.
 */

export interface BurnerGaugeProps {
  remaining: number;
  total: number;
}

const HEAT_COLORS = {
  normal: 'mint',
  warm: 'yellow',
  critical: 'coral',
} as const;

export function BurnerGauge({ remaining, total }: BurnerGaugeProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const state = timerStateFor(remaining);
  const heatColor = C[HEAT_COLORS[state]];
  const fraction = Math.max(0, Math.min(1, remaining / Math.max(1, total)));

  return (
    <View
      style={styles.wrap}
      accessibilityRole="progressbar"
      accessibilityLabel={`Burner heat: ${remaining} seconds remaining`}
    >
      <View style={styles.labelRow}>
        <Text style={styles.label}>BURNER</Text>
        <Text style={[styles.seconds, state === 'critical' && styles.criticalText]}>
          {remaining}s
        </Text>
      </View>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {
              width: `${Math.round(fraction * 100)}%`,
              backgroundColor: heatColor,
            },
          ]}
        />
        {/* Flame tip at the fill edge */}
        {fraction > 0.02 ? (
          <View style={[styles.flameTip, { left: `${Math.round(fraction * 100)}%`, backgroundColor: heatColor }]} />
        ) : null}
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      gap: 4,
    },
    labelRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    label: {
      fontFamily: FONT.bold,
      fontSize: 10,
      letterSpacing: 1,
      color: C.textMuted,
    },
    seconds: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      color: C.navy,
    },
    criticalText: {
      color: C.danger,
    },
    track: {
      height: 12,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.pill,
      backgroundColor: C.lockedBg,
      overflow: 'visible',
    },
    fill: {
      height: '100%',
      borderRadius: RADIUS.pill,
    },
    flameTip: {
      position: 'absolute',
      top: 1,
      width: 8,
      height: 8,
      borderRadius: 4,
      marginLeft: -4,
    },
  });
