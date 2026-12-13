/**
 * Shared contract and building blocks for the Kodumi exercise components.
 *
 * Every exercise receives the same props (ExerciseProps): the narrowed
 * question, a single-shot onSubmit callback the parent evaluates, and the
 * evaluation result that locks the interaction in practice mode. Common
 * styles and small helpers live here so all exercises stay visually and
 * behaviourally consistent. Verdict feedback (title, correct answer,
 * explanation) is owned by the FeedbackFooter, not by the exercises.
 */

import { useMemo } from "react";

import { StyleSheet } from "react-native";

import { FONT, SPACING, makeText, type Palette } from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";
import type { AnswerCheckResult, Question, SubmissionPayload } from "@/types";

// ---------------------------------------------------------------------------
// Shared props contract
// ---------------------------------------------------------------------------

/** Interaction mode of an exercise. */
export type ExerciseMode = "practice" | "exam";

export interface ExerciseProps<Q extends Question = Question> {
  question: Q;
  /** Called ONCE when the learner submits. Parent evaluates + records. */
  onSubmit: (payload: SubmissionPayload) => void;
  /** null while unanswered; set after evaluation (locks the exercise in practice mode). */
  result: AnswerCheckResult | null;
  /** 'practice' (default) shows in-place feedback; 'exam' hides every verdict. */
  mode?: ExerciseMode;
  /**
   * Previously saved submission for this question (exam resume and
   * Previous/Next navigation). Exercises seed their internal state from it.
   */
  savedPayload?: SubmissionPayload;
  /** Answer-id display order for choice questions (session shuffle). */
  answerOrder?: string[];
  /** Display order of block indices for arrange questions (session shuffle). */
  arrangeOrder?: number[];
}

// ---------------------------------------------------------------------------
// Shared styles (components may extend with their own StyleSheet)
// ---------------------------------------------------------------------------

export const makeExerciseStyles = (C: Palette) =>
  StyleSheet.create({
    /** Root vertical layout shared by every exercise. */
    container: {
      gap: SPACING.lg,
    },
    /** Question prompt text (exercises own the prompt; screens never repeat it).
     *  18px keeps the one-idea-per-screen question readable at a glance. */
    prompt: {
      ...makeText(C).body,
      fontFamily: FONT.bold,
      fontSize: 18,
      lineHeight: 26,
    },
    /** Bold label above a labelled section. */
    sectionLabel: {
      ...makeText(C).subheading,
    },
    /** Muted helper caption (progress lines, empty states). */
    caption: {
      ...makeText(C).caption,
    },
    /** Wrapper giving code areas a touch of extra breathing room. */
    codeSpacing: {
      marginTop: SPACING.xs,
    },
    /** Wrapper spacing for note / explanation cards. */
    noteCard: {
      gap: SPACING.xs,
    },
    /** Body text inside note panels. */
    noteText: {
      fontFamily: FONT.regular,
      fontSize: 14,
      lineHeight: 21,
      color: C.navy,
    },
    /** Inline monospace text (values, code fragments). */
    mono: {
      fontFamily: FONT.mono,
      fontSize: 13.5,
      lineHeight: 20,
      color: C.navy,
    },
    /** Bold monospace text (variable names, code fragments in emphasis). */
    monoBold: {
      fontFamily: FONT.monoBold,
      fontSize: 13.5,
      lineHeight: 20,
      color: C.navy,
    },
    /** Wrapping row of tappable chips (tokens, hints). */
    chipRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: SPACING.sm,
    },
    /** Horizontal row of action buttons. */
    controlsRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: SPACING.md,
    },
    /** Flexible button inside a controlsRow. */
    controlButton: {
      flex: 1,
      minWidth: 110,
    },
  });

/** Palette-aware hook for the shared exercise styles. */
export function useExerciseStyles() {
  const C = useThemeColors();
  return useMemo(() => makeExerciseStyles(C), [C]);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Submit CTA label in exam mode: the button reads "Answered" while the saved
 * submission matches what the learner currently has on screen, and switches
 * back to "Save answer" as soon as anything is changed.
 */
export function examCtaLabel(answered: boolean, dirty: boolean): string {
  return answered && !dirty ? "Answered" : "Save answer";
}

/** Formats the step indicator for step-based UIs (trace walkthroughs). */
export const STEP_LABEL = (step: number, total: number): string =>
  `Step ${step} of ${total}`;
