/**
 * FeedbackFooter: the single owner of post-answer feedback.
 *
 * Rendered as a NORMAL flex child below the question ScrollView (screen root
 * = column: header, ScrollView flex:1, footer), so it never covers the
 * exercise - options, checklists and sample solutions stay fully visible.
 *
 * Contents: a status row (small companion sprite, verdict title, XP chip),
 * the FULL correct answer for wrong submissions (no truncation; the footer
 * content scrolls inside a 40%-of-window-height cap), and the explanation
 * collapsed to two lines with a "Why?" toggle that expands it inline. One
 * context-specific primary CTA closes the footer (label varies by screen).
 * The footer slides up with a spring on mount; there is no drag handle.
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
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withSequence,
    withSpring,
    withTiming,
    useReducedMotion,
} from "react-native-reanimated";

import { CompanionMascot, type MascotState } from "@/components/characters/CompanionMascot";
import { NeoButton } from "@/components/ui/NeoButton";
import { Chip } from "@/components/ui/primitives";
import { FONT, RADIUS, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";
import type { Question } from "@/types";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface FeedbackFooterProps {
  /**
   * Explicit companion id override. Omit to render the player's EQUIPPED
   * companion (the learning mascot) - the default everywhere.
   */
  companionId?: string | null;
  /** Whether the submission was correct (drives title, mascot and colors). */
  correct: boolean;
  /** Verdict title override; defaults to "Nice work!" / "Not quite!". */
  title?: string;
  /** XP chip label (e.g. "+15 XP"); omit for no chip. */
  xpLabel?: string | null;
  /**
   * Full correct answer text, shown in the "Correct answer" box on wrong
   * submissions only. Never truncated; the footer scrolls if it is tall.
   */
  correctAnswerText?: string | null;
  /**
   * Structured correct pairs for match_pairs (rendered as visual
   * "situation → response" rows instead of a numbered text dump). Wins over
   * `correctAnswerText` when present.
   */
  correctPairs?: { left: string; right: string }[] | null;
  /**
   * Structured correct buckets for sort_buckets (rendered as label + items
   * rows instead of a "bucket: a; b; c" text dump). Wins over
   * `correctAnswerText` when present.
   */
  correctBuckets?: { label: string; items: string[] }[] | null;
  /** Render the correct answer in monospace (code answers). */
  monospaceAnswer?: boolean;
  /** Explanation text, collapsed to 2 lines behind a "Why?" toggle. */
  explanation?: string | null;
  /** Label of the primary button (Continue / Finish lesson / Next mistake / ...). */
  primaryLabel: string;
  onPrimary: () => void;
  /**
   * Disables the primary CTA while its handler is in flight (double-tap
   * guard). Purely a reinforcement of the handler's own busy guard.
   */
  disabled?: boolean;
  /**
   * Celebration switch (defaults ON): when the submission was correct, the mascot
   * renders its celebrate frame + a one-shot particle burst ("fireworks")
   * instead of the plain happy frame. Visuals only - never affects rewards.
   * The burst respects reduced motion inside CompanionMascot.
   */
  celebrate?: boolean;
  /** Increment to re-fire the celebrate burst (used together with `celebrate`). */
  burstKey?: number;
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

/**
 * How long the reaction frame (happy / sad) holds before settling back to
 * idle. Reduced-motion users see the same swap (it is a state change, not an
 * animation) - the mascot never loops in the footer.
 */
const REACTION_HOLD_MS = 1400;

export function FeedbackFooter({
  companionId,
  correct,
  title,
  xpLabel,
  correctAnswerText,
  correctPairs,
  correctBuckets,
  monospaceAnswer = false,
  explanation,
  primaryLabel,
  onPrimary,
  disabled = false,
  celebrate = true,
  burstKey = 0,
  style,
}: FeedbackFooterProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);

  // Slide-up on mount: the footer mounts exactly when feedback appears, and
  // the same spring serves lesson learn, lesson fix and exam fix.
  const enterY = useSharedValue(140);
  useEffect(() => {
    enterY.value = withSpring(0, { damping: 18, stiffness: 210 });
  }, [enterY]);

  const enterStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: enterY.value }],
  }));

  // Brief reaction (happy on correct, sad on wrong) that settles back to a
  // calm idle frame after REACTION_HOLD_MS. The reaction frame comes from the
  // `correct` initial state (the footer unmounts between verdicts, so every
  // mount starts fresh); the effect only schedules the async settle-back.
  const [mascotState, setMascotState] = useState<MascotState>(correct ? "happy" : "sad");
  useEffect(() => {
    const timer = setTimeout(() => setMascotState("idle"), REACTION_HOLD_MS);
    return () => clearTimeout(timer);
  }, [correct]);
  const resolvedTitle = title ?? (correct ? "Nice work!" : "Not quite!");
  const showCorrectAnswer =
    !correct &&
    !correctPairs &&
    !correctBuckets &&
    Boolean(correctAnswerText);
  const showPairRows = !correct && Boolean(correctPairs?.length);
  const showBucketRows = !correct && Boolean(correctBuckets?.length);

  // "XP pop": the award floats up from the primary button and fades out.
  // Static (already visible as the chip) when reduced motion applies.
  const popY = useSharedValue(0);
  const popOpacity = useSharedValue(0);
  useEffect(() => {
    if (!xpLabel || reducedMotion) return;
    popY.value = 0;
    popOpacity.value = 0;
    popOpacity.value = withSequence(
      withTiming(1, { duration: 120 }),
      withDelay(650, withTiming(0, { duration: 320 })),
    );
    popY.value = withSequence(
      withDelay(140, withTiming(-34, { duration: 700 })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [xpLabel]);
  const popStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: popY.value }],
    opacity: popOpacity.value,
  }));

  const celebrateNow = celebrate && correct;

  return (
    <Animated.View
      style={[styles.footer, enterStyle, style]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.statusRow}>
        {/* The reaction LOOPS while it holds (static frame 0 reads as
            "no reaction" - the sprite's first frame is a neutral transition),
            then settles back to a calm static idle. Correct answers always
            fire the mini fireworks burst (congrats = happy + sparkles). */}
        <CompanionMascot
          companionId={companionId}
          state={celebrateNow ? "celebrate" : mascotState}
          burstKey={celebrateNow ? (burstKey > 0 ? burstKey : 1) : 0}
          size={64}
          animate={celebrateNow || mascotState !== "idle"}
          style={styles.mascot}
        />
        <Text
          style={[styles.title, { color: correct ? C.success : C.danger }]}
          accessibilityRole="text"
        >
          {resolvedTitle}
        </Text>
        {xpLabel ? <Chip label={xpLabel} icon="flash" bg={C.yellow} /> : null}
      </View>

      {showCorrectAnswer || showPairRows || showBucketRows || explanation ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          bounces={false}
          showsVerticalScrollIndicator
        >
          {showCorrectAnswer ? (
            <View style={styles.correctBox}>
              <Text style={styles.correctLabel}>Correct answer</Text>
              <Text
                style={
                  monospaceAnswer ? styles.correctMono : styles.correctText
                }
              >
                {correctAnswerText}
              </Text>
            </View>
          ) : null}

          {showPairRows ? (
            <View style={[styles.correctBox, styles.pairsBox]}>
              <Text style={styles.correctLabel}>Correct matches</Text>
              {correctPairs!.map((pair, i) => (
                <View key={`${pair.left}-${i}`} style={styles.pairRow}>
                  <Text style={styles.pairLeft} numberOfLines={undefined}>
                    {pair.left}
                  </Text>
                  <Ionicons
                    name="arrow-forward"
                    size={13}
                    color={C.success}
                    style={styles.pairArrow}
                  />
                  <Text style={styles.pairRight} numberOfLines={undefined}>
                    {pair.right}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {showBucketRows ? (
            <View style={[styles.correctBox, styles.pairsBox]}>
              <Text style={styles.correctLabel}>Correct sorting</Text>
              {correctBuckets!.map((bucket) => (
                <View key={bucket.label} style={styles.bucketRow}>
                  <View style={styles.bucketLabelChip}>
                    <Text style={styles.bucketLabelChipText} numberOfLines={undefined}>
                      {bucket.label}
                    </Text>
                  </View>
                  <Text style={styles.bucketItems} numberOfLines={undefined}>
                    {bucket.items.join(", ")}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {explanation ? (
            <View style={styles.explanationArea}>
              <Text
                style={styles.explanation}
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
                <Text style={styles.toggleText}>
                  {expanded ? "Hide" : "Why?"}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      ) : null}

      <View style={styles.ctaWrap}>
        <NeoButton
          label={primaryLabel}
          icon="arrow-forward"
          size="lg"
          fullWidth
          disabled={disabled}
          onPress={onPrimary}
        />
        {xpLabel && !reducedMotion ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.xpPop, popStyle]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text style={[styles.xpPopText, { color: C.success }]}>{xpLabel}</Text>
          </Animated.View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    footer: {
      backgroundColor: C.surface,
      borderTopWidth: 2.5,
      borderTopColor: C.outline,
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
    ctaWrap: {
      // Anchor for the floating "XP pop" (it rises from above the button).
      position: "relative",
    },
    xpPop: {
      position: "absolute",
      top: -26,
      alignSelf: "center",
    },
    xpPopText: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
      textShadowColor: "rgba(255,255,255,0.9)",
      textShadowRadius: 6,
    },
    mascot: {
      // Nudge the small mascot into the row's optical line without layout shifts.
      transform: [{ translateX: -6 }],
    },
    title: {
      flex: 1,
      fontFamily: FONT.extrabold,
      fontSize: 20,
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
      backgroundColor: C.mint,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      gap: 4,
    },
    pairsBox: {
      gap: SPACING.xs,
    },
    pairRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 6,
      flexWrap: "wrap",
    },
    pairLeft: {
      flex: 1,
      minWidth: 90,
      fontFamily: FONT.bold,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.navy,
    },
    pairArrow: {
      marginTop: 2,
    },
    pairRight: {
      flex: 1,
      minWidth: 90,
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.navy,
    },
    bucketRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 8,
    },
    bucketLabelChip: {
      minWidth: 90,
      maxWidth: 130,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: C.outline,
      backgroundColor: C.surface,
      paddingHorizontal: 10,
      paddingVertical: 3,
      alignSelf: "flex-start",
    },
    bucketLabelChipText: {
      fontFamily: FONT.extrabold,
      fontSize: 11.5,
      color: C.navy,
    },
    bucketItems: {
      flex: 1,
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.navy,
    },
    correctLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      color: C.navy,
    },
    correctText: {
      fontFamily: FONT.semibold,
      fontSize: 14,
      lineHeight: 20,
      color: C.navy,
    },
    correctMono: {
      fontFamily: FONT.mono,
      fontSize: 13,
      lineHeight: 19,
      color: C.navy,
    },
    explanationArea: {
      gap: 4,
    },
    explanation: {
      fontFamily: FONT.regular,
      fontSize: 14.5,
      lineHeight: 21,
      color: C.navy,
      opacity: 0.85,
    },
    toggle: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      alignSelf: "flex-start",
    },
    toggleText: {
      fontFamily: FONT.bold,
      fontSize: 13,
      color: C.primary,
    },
  });
