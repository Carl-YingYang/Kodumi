/**
 * FeedbackFooter: the single owner of post-answer feedback.
 *
 * Rendered as a NORMAL flex child below the question ScrollView (screen root
 * = column: header, ScrollView flex:1, footer), so it never covers the
 * exercise - options, checklists and sample solutions stay fully visible.
 *
 * Contents: a status row (small companion sprite, verdict title, XP text),
 * the FULL correct answer for wrong submissions (no truncation; the footer
 * content scrolls inside a 40%-of-window-height cap), and the explanation
 * collapsed to two lines with a "Why?" toggle that expands it inline. One
 * context-specific primary CTA closes the footer (label varies by screen).
 */

import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AnimatedSprite } from "@/components/characters/AnimatedSprite";
import { Button } from "@/components/ui/core";
import { FONT, MOTION, RADIUS, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";
import type { CompanionId, Question, SpriteState } from "@/types";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface FeedbackFooterProps {
  /** Companion shown as a small sprite next to the verdict. */
  companion: CompanionId;
  /** Whether the submission was correct (drives title, sprite and colors). */
  correct: boolean;
  /** Verdict title override; defaults to "Nice work!" / "Not quite!". */
  title?: string;
  /** XP text (e.g. "+15 XP"); omit for none. */
  xpLabel?: string | null;
  /**
   * Full correct answer text, shown in the "Correct answer" box on wrong
   * submissions only. Never truncated; the footer scrolls if it is tall.
   */
  correctAnswerText?: string | null;
  /** Render the correct answer in monospace (code answers). */
  monospaceAnswer?: boolean;
  /** Explanation text, collapsed to 2 lines behind a "Why?" toggle. */
  explanation?: string | null;
  /** Label of the primary button (Continue / Finish lesson / Next mistake / ...). */
  primaryLabel: string;
  onPrimary: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Question types whose correct answer is code (rendered monospace). */
const MONO_ANSWER_TYPES: Question["type"][] = [
  "missing_code",
  "correct_syntax",
  "find_error",
  "debug_code",
  "complete_code",
  "arrange_code",
  "write_code",
  "mini_challenge",
];

/** True when the question's correct answer should be shown in monospace. */
export function answerIsMonospace(question: Question): boolean {
  return MONO_ANSWER_TYPES.includes(question.type);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const SPRITE_SCALE = 0.55;
const SPRITE_NEGATIVE_MARGIN = -22;

export function FeedbackFooter({
  companion,
  correct,
  title,
  xpLabel,
  correctAnswerText,
  monospaceAnswer = false,
  explanation,
  primaryLabel,
  onPrimary,
  style,
}: FeedbackFooterProps) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [expanded, setExpanded] = useState(false);

  // Slide-up on mount: the footer mounts exactly when feedback appears, and
  // the same timing serves lesson learn, lesson fix and exam fix.
  const enterY = useSharedValue(140);
  useEffect(() => {
    enterY.value = withTiming(0, {
      duration: MOTION.base,
      easing: Easing.out(Easing.quad),
    });
  }, [enterY]);

  const enterStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: enterY.value }],
  }));

  const spriteState: SpriteState = correct ? "happy" : "confused";
  const resolvedTitle = title ?? (correct ? "Nice work!" : "Not quite!");
  const showCorrectAnswer = !correct && Boolean(correctAnswerText);

  return (
    <Animated.View
      style={[
        styles.footer,
        { backgroundColor: C.surface, borderTopColor: C.border, paddingBottom: insets.bottom + SPACING.md },
        enterStyle,
        style,
      ]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.statusRow}>
        <AnimatedSprite
          companion={companion}
          state={spriteState}
          size="md"
          style={styles.sprite}
        />
        <Text
          style={[styles.title, { color: correct ? C.success : C.danger }]}
          accessibilityRole="text"
        >
          {resolvedTitle}
        </Text>
        {xpLabel ? (
          <Text style={[styles.xpLabel, { color: C.success }]}>{xpLabel}</Text>
        ) : null}
      </View>

      {showCorrectAnswer || explanation ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          bounces={false}
          showsVerticalScrollIndicator
        >
          {showCorrectAnswer ? (
            <View style={[styles.correctBox, { backgroundColor: correct ? C.successSoft : C.dangerSoft }]}>
              <Text style={[styles.correctLabel, { color: C.textMuted }]}>Correct answer</Text>
              <Text
                style={
                  monospaceAnswer
                    ? [styles.correctMono, { color: C.text }]
                    : [styles.correctText, { color: C.text }]
                }
              >
                {correctAnswerText}
              </Text>
            </View>
          ) : null}

          {explanation ? (
            <View style={styles.explanationArea}>
              <Text
                style={[styles.explanation, { color: C.textMuted }]}
                numberOfLines={expanded ? undefined : 2}
                accessibilityLabel={
                  expanded ? explanation : `Explanation hidden. ${explanation}`
                }
              >
                {explanation}
              </Text>
              <Pressable
                onPress={() => setExpanded((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel={
                  expanded ? "Hide explanation" : "Show explanation"
                }
                accessibilityState={{ expanded }}
                hitSlop={8}
                style={styles.toggle}
              >
                <Ionicons
                  name={expanded ? "chevron-up" : "help-circle"}
                  size={14}
                  color={C.primary}
                />
                <Text style={[styles.toggleText, { color: C.primary }]}>
                  {expanded ? "Hide" : "Why?"}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      ) : null}

      <Button
        label={primaryLabel}
        icon="arrow-forward"
        size="lg"
        fullWidth
        onPress={onPrimary}
      />
    </Animated.View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    footer: {
      borderTopWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      gap: SPACING.md,
      maxHeight: "40%",
    },
    statusRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
      flexShrink: 0,
    },
    sprite: {
      transform: [{ scale: SPRITE_SCALE }],
      marginHorizontal: SPRITE_NEGATIVE_MARGIN,
      marginVertical: SPRITE_NEGATIVE_MARGIN,
    },
    title: {
      flex: 1,
      fontFamily: FONT.bold,
      fontSize: 18,
      lineHeight: 24,
    },
    xpLabel: {
      fontFamily: FONT.bold,
      fontSize: 14,
    },
    scroll: {
      flexGrow: 0,
      flexShrink: 1,
    },
    scrollContent: {
      gap: SPACING.md,
      paddingBottom: SPACING.xs,
    },
    correctBox: {
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      gap: 4,
    },
    correctLabel: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      textTransform: 'uppercase',
    },
    correctText: {
      fontFamily: FONT.semibold,
      fontSize: 14,
      lineHeight: 20,
    },
    correctMono: {
      fontFamily: FONT.mono,
      fontSize: 13,
      lineHeight: 19,
    },
    explanationArea: {
      gap: 4,
    },
    explanation: {
      fontFamily: FONT.regular,
      fontSize: 14,
      lineHeight: 20,
    },
    toggle: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      alignSelf: "flex-start",
      minHeight: 32,
    },
    toggleText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
    },
  });
