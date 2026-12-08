import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

/**
 * Tile-shaped skeleton shown while the market store hydrates. Same footprint
 * as GamesActionTile (min height 88) so nothing jumps when tiles appear.
 */
export function SkeletonTile() {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <View
      style={[styles.tile, { backgroundColor: C.surface, borderColor: C.outline }]}
      accessibilityLabel="Loading market"
      accessibilityRole="text"
    >
      <View style={[styles.iconBox, { backgroundColor: C.lockedBg, borderColor: C.outline }]} />
      <View style={styles.body}>
        <View style={[styles.line, styles.lineTitle, { backgroundColor: C.lockedBg }]} />
        <View style={[styles.line, styles.lineSub, { backgroundColor: C.lockedBg }]} />
      </View>
      <View style={[styles.chevron, { backgroundColor: C.lockedBg }]} />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    tile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      padding: SPACING.md,
      minHeight: 88,
    },
    iconBox: {
      width: 52,
      height: 52,
      borderRadius: 16,
      borderWidth: 2,
    },
    body: {
      flex: 1,
      gap: 8,
      minWidth: 0,
    },
    line: {
      borderRadius: 6,
      height: 12,
    },
    lineTitle: {
      width: '55%',
    },
    lineSub: {
      width: '80%',
      height: 10,
    },
    chevron: {
      width: 18,
      height: 18,
      borderRadius: 6,
    },
  });
