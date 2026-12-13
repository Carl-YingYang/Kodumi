import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { Z } from '@/constants/z';
import { useThemeColors } from '@/state/ThemeProvider';
import { Lesson } from '@/types';

/**
 * Learning-path lesson states (unchanged semantics from the lesson engine):
 * locked / available / current (up next) / in_progress / completed /
 * tested_out (Jump Ahead diagnostic passed) / mastered.
 */
export type LearningPathNodeStatus =
  | 'locked'
  | 'available'
  | 'current'
  | 'in_progress'
  | 'completed'
  | 'tested_out'
  | 'mastered';

interface NodeMeta {
  bg: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  label: string;
  subtitleOverride?: string;
}

function metaFor(C: Palette, status: LearningPathNodeStatus): NodeMeta {
  switch (status) {
    case 'locked':
      return {
        bg: C.lockedBg,
        icon: 'lock-closed',
        iconColor: C.textFaint,
        label: 'Locked',
        subtitleOverride: 'Complete the previous lesson to unlock',
      };
    case 'available':
      return { bg: C.primary, icon: 'play', iconColor: C.onFill, label: 'Start' };
    case 'current':
      return { bg: C.yellow, icon: 'arrow-forward', iconColor: C.navy, label: 'Up next' };
    case 'in_progress':
      return { bg: C.lavender, icon: 'hourglass', iconColor: C.navy, label: 'In progress' };
    case 'completed':
      return { bg: C.mint, icon: 'checkmark', iconColor: C.success, label: 'Completed' };
    case 'tested_out':
      return {
        bg: C.lavender,
        icon: 'ribbon',
        iconColor: C.primary,
        label: 'Tested out',
        subtitleOverride: 'Passed the Jump Ahead diagnostic - tap to review anytime',
      };
    case 'mastered':
      return { bg: C.mint, icon: 'star', iconColor: C.gold, label: 'Mastered' };
  }
}

export interface LearningPathNodeProps {
  lesson: Lesson;
  status: LearningPathNodeStatus;
  xpTotal: number;
  onPress: (lessonId: string, status: LearningPathNodeStatus) => void;
  /** True for the final node of a module (no connector below). */
  isLast?: boolean;
  /** Fires this row's y inside the path column (used to dock the companion). */
  onRowLayout?: (event: LayoutChangeEvent) => void;
}

export const PATH_NODE_SIZE = 46;

/** One rounded-square waypoint on the vertical progression rail. */
export function LearningPathNode({ lesson, status, xpTotal, onPress, isLast, onRowLayout }: LearningPathNodeProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const meta = metaFor(C, status);
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (status === 'current') {
      pulse.value = withRepeat(
        withTiming(1.1, { duration: 900, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      );
    } else {
      pulse.value = withTiming(1);
    }
  }, [status, pulse]);

  const ring = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  return (
    <Pressable
      onPress={() => onPress(lesson.id, status)}
      onLayout={onRowLayout}
      accessibilityRole="button"
      accessibilityLabel={`Lesson: ${lesson.title} (${meta.label})`}
      disabled={status === 'locked'}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.railCell}>
        {status === 'current' ? <Animated.View style={[styles.pulseRing, ring]} /> : null}
        <View style={[styles.node, { backgroundColor: meta.bg, borderColor: C.outline }]}>
          <Ionicons name={meta.icon} size={20} color={meta.iconColor} />
        </View>
        {!isLast ? <View style={[styles.connector, { borderColor: C.outline }]} /> : null}
      </View>
      <View style={[styles.info, status === 'locked' && styles.infoLocked]}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>
            {lesson.title}
          </Text>
          {status === 'current' ? (
            <View style={[styles.upNextPill, { backgroundColor: C.yellow, borderColor: C.outline }]}>
              <Ionicons name="arrow-forward" size={10} color={C.navy} />
              <Text style={[styles.upNextText, { color: C.navy }]}>UP NEXT</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.subtitle} numberOfLines={2}>
          {meta.subtitleOverride ?? lesson.subtitle}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons name="flash" size={11} color={C.gold} />
          <Text style={[styles.metaText, { color: C.gold }]}>{xpTotal} XP</Text>
          <Text style={styles.metaDot}>·</Text>
          <Text style={styles.statusText}>{meta.label}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      minHeight: 64,
    },
    rowPressed: {
      opacity: 0.85,
    },
    railCell: {
      width: PATH_NODE_SIZE,
      alignItems: 'center',
    },
    node: {
      width: PATH_NODE_SIZE,
      height: PATH_NODE_SIZE,
      borderRadius: RADIUS.md,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: Z.NAV,
    },
    pulseRing: {
      position: 'absolute',
      top: (PATH_NODE_SIZE - 58) / 2,
      left: (PATH_NODE_SIZE - 58) / 2,
      width: 58,
      height: 58,
      borderRadius: 19,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: C.gold,
      zIndex: Z.BASE,
    },
    connector: {
      position: 'absolute',
      top: PATH_NODE_SIZE - 4,
      bottom: -14,
      width: 0,
      borderLeftWidth: 2.5,
      borderStyle: 'dashed',
      opacity: 0.45,
      zIndex: Z.BASE,
    },
    info: {
      flex: 1,
      paddingLeft: SPACING.md,
      paddingTop: 4,
      paddingBottom: SPACING.lg,
      minWidth: 0,
    },
    infoLocked: {
      opacity: 0.55,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
      lineHeight: 20,
      color: C.navy,
      flexShrink: 1,
      minWidth: 0,
    },
    upNextPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 2,
      borderRadius: 999,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    upNextText: {
      fontFamily: FONT.extrabold,
      fontSize: 9.5,
      letterSpacing: 0.5,
    },
    subtitle: {
      fontFamily: FONT.regular,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.textMuted,
      marginTop: 2,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 5,
    },
    metaText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
    metaDot: {
      fontFamily: FONT.regular,
      fontSize: 11,
      color: C.textFaint,
    },
    statusText: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      color: C.textMuted,
    },
  });
