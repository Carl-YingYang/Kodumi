import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { PATH_NODE_SIZE } from '@/components/courses/LearningPathNode';

export interface LearningPathMilestoneProps {
  /** e.g. "Unit complete" or "Course examination". */
  title: string;
  /** Short real detail line (optional). */
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Show only when supported by real progress (parents decide). */
  variant?: 'complete' | 'ahead';
}

/**
 * Diamond waypoint marker on the rail - Kodumi's milestone shape. Used for
 * unit completion moments and to introduce the final examination.
 */
export function LearningPathMilestone({ title, subtitle, icon = 'ribbon', variant = 'complete' }: LearningPathMilestoneProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const bg = variant === 'complete' ? C.warningSoft : C.primarySoft;

  return (
    <View style={styles.row} accessibilityLabel={`Milestone: ${title}`}>
      <View style={styles.railCell}>
        <View style={[styles.diamond, { backgroundColor: bg, borderColor: C.border }]}>
          <View style={styles.diamondInner}>
            <Ionicons name={icon} size={15} color={C.text} />
          </View>
        </View>
      </View>
      <View style={styles.info}>
        <View style={[styles.pill, { backgroundColor: C.surface, borderColor: C.border }]}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 52,
      paddingBottom: SPACING.md,
    },
    railCell: {
      width: PATH_NODE_SIZE,
      alignItems: 'center',
    },
    diamond: {
      width: 32,
      height: 32,
      borderRadius: 9,
      borderWidth: 1,
      transform: [{ rotate: '45deg' }],
      alignItems: 'center',
      justifyContent: 'center',
    },
    diamondInner: {
      transform: [{ rotate: '-45deg' }],
    },
    info: {
      flex: 1,
      paddingLeft: SPACING.md,
      minWidth: 0,
    },
    pill: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 6,
      flexWrap: 'wrap',
    },
    title: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      color: C.text,
    },
    subtitle: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      color: C.textMuted,
    },
  });
