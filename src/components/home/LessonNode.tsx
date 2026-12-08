import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { FONT, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

/** Home path node states (same semantics as the course detail trail). */
export type HomeNodeStatus =
  | 'locked'
  | 'available'
  | 'current'
  | 'completed'
  | 'tested_out';

export type HomeNodeKind = 'lesson' | 'exam';

interface NodeVisual {
  bg: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  stateLabel: string;
  borderColor?: string;
}

function visualFor(
  C: Palette,
  kind: HomeNodeKind,
  status: HomeNodeStatus,
  passed?: boolean,
): NodeVisual {
  if (kind === 'exam') {
    if (status === 'completed' || passed) {
      return { bg: C.mint, icon: 'trophy', iconColor: C.success, stateLabel: 'Test passed' };
    }
    if (status === 'locked') {
      return { bg: C.lockedBg, icon: 'lock-closed', iconColor: C.textFaint, stateLabel: 'Locked test' };
    }
    return { bg: C.yellow, icon: 'trophy', iconColor: C.navy, stateLabel: 'Unit test ready' };
  }
  switch (status) {
    case 'completed':
      return { bg: C.mint, icon: 'star', iconColor: C.success, stateLabel: 'Completed' };
    case 'tested_out':
      return { bg: C.lavender, icon: 'ribbon', iconColor: C.primary, stateLabel: 'Tested out' };
    case 'current':
      return { bg: C.yellow, icon: 'play', iconColor: C.navy, stateLabel: 'Current lesson' };
    case 'available':
      return { bg: C.primary, icon: 'play', iconColor: C.onFill, stateLabel: 'Available' };
    case 'locked':
      return { bg: C.lockedBg, icon: 'lock-closed', iconColor: C.textFaint, stateLabel: 'Locked' };
  }
}

export const HOME_NODE_SIZE = 62;
export const CURRENT_NODE_SIZE = 74;

export interface LessonNodeProps {
  /** Circle fill for unlocked states (unit accent or default). */
  accentBg: string;
  status: HomeNodeStatus;
  kind?: HomeNodeKind;
  label: string;
  /** For exam nodes: whether the unit test was already passed. */
  passed?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}

/** Circular winding-path node with completed / current / locked states. */
export function LessonNode({
  accentBg,
  status,
  kind = 'lesson',
  label,
  passed,
  onPress,
  onLongPress,
}: LessonNodeProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const visual = visualFor(C, kind, status, passed);

  const isCurrent = status === 'current' && kind === 'lesson';
  const isLocked = status === 'locked';
  const size = isCurrent ? CURRENT_NODE_SIZE : HOME_NODE_SIZE;

  const pulse = useSharedValue(1);
  const shake = useSharedValue(0);

  useEffect(() => {
    if (isCurrent) {
      pulse.value = withRepeat(
        withTiming(1.12, { duration: 900, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
        -1,
        true,
      );
    } else {
      pulse.value = withTiming(1, { reduceMotion: ReduceMotion.System });
    }
  }, [isCurrent, pulse]);

  const ring = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value }],
  }));

  const handlePress = () => {
    if (isLocked) {
      // Reanimated shared values are intentionally mutable animation state
      // (the compiler lint rule cannot see that). Trigger the shake here.
      // eslint-disable-next-line react-hooks/immutability
      shake.value = withSequence(
        withTiming(-7, { duration: 55, reduceMotion: ReduceMotion.System }),
        withTiming(7, { duration: 55, reduceMotion: ReduceMotion.System }),
        withTiming(-5, { duration: 55, reduceMotion: ReduceMotion.System }),
        withTiming(5, { duration: 55, reduceMotion: ReduceMotion.System }),
        withTiming(0, { duration: 70, reduceMotion: ReduceMotion.System }),
        withDelay(0, withTiming(0, { duration: 1 })),
      );
    }
    onPress();
  };

  return (
    <Animated.View style={[styles.nodeWrap, shakeStyle]}>
      {isCurrent ? <Animated.View style={[styles.pulseRing, ring]} /> : null}
      <Pressable
        onPress={handlePress}
        onLongPress={onLongPress}
        delayLongPress={260}
        accessibilityRole="button"
        accessibilityLabel={`${label} - ${visual.stateLabel}`}
        accessibilityState={{ disabled: isLocked }}
        style={({ pressed }) => [
          styles.node,
          {
            width: size,
            height: size,
            // Unlocked lesson nodes carry the unit accent; distinctive states
            // (done / tested / locked / exams) use their semantic fills.
            backgroundColor:
              kind === 'exam' || status === 'locked' || status === 'completed' || status === 'tested_out'
                ? visual.bg
                : accentBg,
            borderColor: visual.borderColor ?? C.outline,
          },
          pressed && !isLocked && styles.nodePressed,
        ]}
      >
        <Ionicons name={visual.icon} size={isCurrent ? 30 : 26} color={visual.iconColor} />
      </Pressable>
      {isCurrent ? (
        <View style={[styles.startBubble, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.startText, { color: C.navy }]}>START</Text>
          <View style={[styles.startTail, { backgroundColor: C.surface, borderRightColor: C.outline, borderBottomColor: C.outline }]} />
        </View>
      ) : null}
    </Animated.View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    nodeWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    node: {
      borderRadius: 999,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1,
    },
    nodePressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
    pulseRing: {
      position: 'absolute',
      top: (CURRENT_NODE_SIZE - 88) / 2,
      left: (CURRENT_NODE_SIZE - 88) / 2,
      width: 88,
      height: 88,
      borderRadius: 999,
      borderWidth: 2.5,
      borderStyle: 'dashed',
      borderColor: C.gold,
      zIndex: 0,
    },
    startBubble: {
      position: 'absolute',
      bottom: CURRENT_NODE_SIZE + 10,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 12,
      borderWidth: 2,
      zIndex: 2,
    },
    startText: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
      letterSpacing: 1.2,
    },
    startTail: {
      position: 'absolute',
      bottom: -7.5,
      alignSelf: 'center',
      width: 12,
      height: 12,
      borderRightWidth: 2,
      borderBottomWidth: 2,
      transform: [{ rotate: 45 + 'deg' }],
    },
  });
