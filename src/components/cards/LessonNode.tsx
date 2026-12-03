import { useEffect } from 'react';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

import { Lesson } from '@/types';
import { COLORS, FONT, SPACING, neoShadow } from '@/constants/theme';

/**
 * Learning-path lesson states:
 * locked / available / current (up next) / in_progress (resume) / completed /
 * tested_out (Jump Ahead diagnostic passed) / mastered (perfect first attempt
 * or all mistakes corrected).
 */
export type LessonNodeStatus =
  | 'locked'
  | 'available'
  | 'current'
  | 'in_progress'
  | 'completed'
  | 'tested_out'
  | 'mastered';

const META: Record<
  LessonNodeStatus,
  { bg: string; icon: keyof typeof Ionicons.glyphMap; iconColor: string; label: string }
> = {
  locked: { bg: COLORS.lockedBg, icon: 'lock-closed', iconColor: COLORS.textFaint, label: 'Locked' },
  available: { bg: COLORS.primary, icon: 'play', iconColor: COLORS.white, label: 'Start' },
  current: { bg: COLORS.yellow, icon: 'arrow-forward', iconColor: COLORS.navy, label: 'Up next' },
  in_progress: { bg: COLORS.lavender, icon: 'hourglass', iconColor: COLORS.navy, label: 'In progress' },
  completed: { bg: COLORS.mint, icon: 'checkmark', iconColor: COLORS.success, label: 'Done' },
  tested_out: { bg: COLORS.lavender, icon: 'ribbon', iconColor: COLORS.primary, label: 'Tested out' },
  mastered: { bg: COLORS.mint, icon: 'star', iconColor: COLORS.gold, label: 'Mastered' },
};

export interface LessonNodeProps {
  lesson: Lesson;
  status: LessonNodeStatus;
  xpTotal: number;
  onPress: () => void;
  /** Alternating indent so the path zigzags instead of one straight column. */
  indent: number;
}

/** One lesson node on the vertical learning path. */
export function LessonNode({ lesson, status, xpTotal, onPress, indent }: LessonNodeProps) {
  const meta = META[status];
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (status === 'current') {
      pulse.value = withRepeat(
        withTiming(1.12, { duration: 900, easing: Easing.inOut(Easing.quad) }),
        -1,
        true
      );
    } else {
      pulse.value = withTiming(1);
    }
  }, [status, pulse]);

  const ring = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Lesson: ${lesson.title} (${meta.label})`}
      disabled={status === 'locked'}
      style={[styles.row, { marginLeft: indent }]}
    >
      <View style={styles.nodeWrap}>
        {status === 'current' ? <Animated.View style={[styles.pulseRing, ring]} /> : null}
        <View style={[styles.badge, { backgroundColor: meta.bg }, neoShadow(3, COLORS.shadow)]}>
          <Ionicons name={meta.icon} size={24} color={meta.iconColor} />
        </View>
      </View>
      <View style={[styles.info, status === 'locked' && { opacity: 0.55 }]}>
        <Text style={styles.title} numberOfLines={1}>
          {lesson.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={2}>
          {status === 'locked'
            ? 'Complete the previous lesson to unlock'
            : status === 'tested_out'
              ? 'Passed the Jump Ahead diagnostic - tap to review anytime'
              : lesson.subtitle}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons name="flash" size={12} color={COLORS.gold} />
          <Text style={styles.metaText}>{xpTotal} XP</Text>
          <Text style={styles.dot}>-</Text>
          <Text style={styles.statusText}>{meta.label}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  nodeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 2,
    borderColor: COLORS.gold,
  },
  badge: {
    width: 62,
    height: 62,
    borderRadius: 20,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
  },
  title: {
    fontFamily: FONT.extrabold,
    fontSize: 16,
    color: COLORS.navy,
  },
  subtitle: {
    fontFamily: FONT.regular,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  metaText: {
    fontFamily: FONT.bold,
    fontSize: 12,
    color: COLORS.gold,
  },
  dot: {
    fontFamily: FONT.regular,
    fontSize: 12,
    color: COLORS.textFaint,
  },
  statusText: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    color: COLORS.textMuted,
  },
});
