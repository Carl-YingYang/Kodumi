import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from "react-native-reanimated";

import { FONT, SPACING, neoShadow, type Palette } from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";
import { Lesson } from "@/types";

/**
 * Learning-path lesson states:
 * locked / available / current (up next) / in_progress (resume) / completed /
 * tested_out (Jump Ahead diagnostic passed) / mastered (perfect first attempt
 * or all mistakes corrected).
 */
export type LessonNodeStatus =
  | "locked"
  | "available"
  | "current"
  | "in_progress"
  | "completed"
  | "tested_out"
  | "mastered";

const metaFor = (
  C: Palette,
): Record<
  LessonNodeStatus,
  {
    bg: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconColor: string;
    label: string;
  }
> => ({
  locked: {
    bg: C.lockedBg,
    icon: "lock-closed",
    iconColor: C.textFaint,
    label: "Locked",
  },
  available: {
    bg: C.primary,
    icon: "play",
    iconColor: C.onFill,
    label: "Start",
  },
  current: {
    bg: C.yellow,
    icon: "arrow-forward",
    iconColor: C.navy,
    label: "Up next",
  },
  in_progress: {
    bg: C.lavender,
    icon: "hourglass",
    iconColor: C.navy,
    label: "In progress",
  },
  completed: {
    bg: C.mint,
    icon: "checkmark",
    iconColor: C.success,
    label: "Done",
  },
  tested_out: {
    bg: C.lavender,
    icon: "ribbon",
    iconColor: C.primary,
    label: "Tested out",
  },
  mastered: { bg: C.mint, icon: "star", iconColor: C.gold, label: "Mastered" },
});

export interface LessonNodeProps {
  lesson: Lesson;
  status: LessonNodeStatus;
  xpTotal: number;
  onPress: () => void;
  /** Alternating indent so the path zigzags instead of one straight column. */
  indent: number;
}

/** One lesson node on the vertical learning path. */
export function LessonNode({
  lesson,
  status,
  xpTotal,
  onPress,
  indent,
}: LessonNodeProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const meta = metaFor(C)[status];
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (status === "current") {
      pulse.value = withRepeat(
        withTiming(1.12, { duration: 900, easing: Easing.inOut(Easing.quad) }),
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
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Lesson: ${lesson.title} (${meta.label})`}
      disabled={status === "locked"}
      style={[styles.row, { marginLeft: indent }]}
    >
      <View style={styles.nodeWrap}>
        {status === "current" ? (
          <Animated.View style={[styles.pulseRing, ring]} />
        ) : null}
        <View
          style={[
            styles.badge,
            { backgroundColor: meta.bg },
            neoShadow(3, C.shadow),
          ]}
        >
          <Ionicons name={meta.icon} size={24} color={meta.iconColor} />
        </View>
      </View>
      <View style={[styles.info, status === "locked" && { opacity: 0.55 }]}>
        <Text style={styles.title} numberOfLines={1}>
          {lesson.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={2}>
          {status === "locked"
            ? "Complete the previous lesson to unlock"
            : status === "tested_out"
              ? "Passed the Jump Ahead diagnostic - tap to review anytime"
              : lesson.subtitle}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons name="flash" size={12} color={C.gold} />
          <Text style={styles.metaText}>{xpTotal} XP</Text>
          <Text style={styles.dot}>-</Text>
          <Text style={styles.statusText}>{meta.label}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.md,
      marginBottom: SPACING.lg,
    },
    nodeWrap: {
      alignItems: "center",
      justifyContent: "center",
    },
    pulseRing: {
      position: "absolute",
      width: 74,
      height: 74,
      borderRadius: 37,
      borderWidth: 2,
      borderColor: C.gold,
    },
    badge: {
      width: 62,
      height: 62,
      borderRadius: 20,
      borderWidth: 2.5,
      borderColor: C.outline,
      alignItems: "center",
      justifyContent: "center",
    },
    info: {
      flex: 1,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
    },
    subtitle: {
      fontFamily: FONT.regular,
      fontSize: 13,
      lineHeight: 18,
      color: C.textMuted,
      marginTop: 2,
    },
    metaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      marginTop: 6,
    },
    metaText: {
      fontFamily: FONT.bold,
      fontSize: 12,
      color: C.gold,
    },
    dot: {
      fontFamily: FONT.regular,
      fontSize: 12,
      color: C.textFaint,
    },
    statusText: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
    },
  });
