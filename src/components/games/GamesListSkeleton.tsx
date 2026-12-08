import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

/**
 * Skeleton rows shown while the public-games list loads. Fixed heights match
 * PublicGameRow so nothing jumps when the real rows arrive.
 */
export function GamesListSkeleton({ rows = 3 }: { rows?: number }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View accessibilityLabel="Loading games">
      {Array.from({ length: rows }).map((_, index) => (
        <View
          key={index}
          style={[styles.row, { backgroundColor: C.surface, borderColor: C.outline }]}
        >
          <View style={[styles.icon, { backgroundColor: C.lockedBg, borderColor: C.outline }]} />
          <View style={styles.lines}>
            <View style={[styles.line, { backgroundColor: C.lockedBg }]} />
            <View style={[styles.line, { backgroundColor: C.lockedBg, width: '45%' }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 84,
      opacity: 0.7,
    },
    icon: {
      width: 46,
      height: 46,
      borderRadius: 14,
      borderWidth: 2,
    },
    lines: {
      flex: 1,
      gap: SPACING.sm,
    },
    line: {
      height: 12,
      borderRadius: 6,
      width: '72%',
    },
  });
