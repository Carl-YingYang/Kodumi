/**
 * Shared contract and building blocks for the Kodumi exercise components.
 *
 * Every exercise receives the same props (ExerciseProps): the narrowed
 * question, a single-shot onSubmit callback the parent evaluates, and the
 * evaluation result that locks the interaction once set. Common styles, the
 * locked feedback banner and small helpers live here so all exercises stay
 * visually and behaviourally consistent.
 */

import { createElement } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { COLORS, FONT, RADIUS, SPACING, TEXT } from '@/constants/theme';
import type { AnswerCheckResult, Question, SubmissionPayload } from '@/types';

// ---------------------------------------------------------------------------
// Shared props contract
// ---------------------------------------------------------------------------

export interface ExerciseProps<Q extends Question = Question> {
  question: Q;
  /** Called ONCE when the learner submits. Parent evaluates + records. */
  onSubmit: (payload: SubmissionPayload) => void;
  /** null while unanswered; set after evaluation (locks the exercise). */
  result: AnswerCheckResult | null;
  /** Answer-id display order for choice questions (session shuffle). */
  answerOrder?: string[];
  /** Display order of block indices for arrange questions (session shuffle). */
  arrangeOrder?: number[];
}

// ---------------------------------------------------------------------------
// Shared styles (components may extend with their own StyleSheet)
// ---------------------------------------------------------------------------

export const exerciseStyles = StyleSheet.create({
  /** Root vertical layout shared by every exercise. */
  container: {
    gap: SPACING.lg,
  },
  /** Question prompt text. */
  prompt: {
    ...TEXT.body,
    fontFamily: FONT.bold,
    fontSize: 16,
    lineHeight: 23,
  },
  /** Bold label above a labelled section. */
  sectionLabel: {
    ...TEXT.subheading,
  },
  /** Muted helper caption (progress lines, empty states). */
  caption: {
    ...TEXT.caption,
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
    color: COLORS.navy,
  },
  /** Inline monospace text (values, code fragments). */
  mono: {
    fontFamily: FONT.mono,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.navy,
  },
  /** Bold monospace text (variable names, code fragments in emphasis). */
  monoBold: {
    fontFamily: FONT.monoBold,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.navy,
  },
  /** Wrapping row of tappable chips (tokens, hints). */
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  /** Horizontal row of action buttons. */
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  /** Flexible button inside a controlsRow. */
  controlButton: {
    flex: 1,
    minWidth: 110,
  },
  /** Neo-brutalist one-line feedback banner row. */
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  bannerText: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
  },
});

// ---------------------------------------------------------------------------
// Locked feedback banner
// ---------------------------------------------------------------------------

export interface LockedBannerProps {
  result: AnswerCheckResult;
  style?: StyleProp<ViewStyle>;
}

/**
 * One-line feedback banner shown once an exercise is locked: mint background
 * with "Nice work!" and a checkmark when correct, coral background with
 * "Not quite" and a close icon otherwise.
 */
export function LockedBanner({ result, style }: LockedBannerProps) {
  const correct = result.correct;
  return createElement(
    View,
    {
      style: [
        exerciseStyles.banner,
        { backgroundColor: correct ? COLORS.mint : COLORS.coral },
        style,
      ],
      accessibilityRole: 'text',
      accessibilityLabel: correct ? 'Correct. Nice work!' : 'Not quite.',
    },
    createElement(Ionicons, {
      name: correct ? 'checkmark-circle' : 'close-circle',
      size: 20,
      color: correct ? COLORS.success : COLORS.danger,
    }),
    createElement(Text, { style: exerciseStyles.bannerText }, correct ? 'Nice work!' : 'Not quite'),
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Formats the step indicator for step-based UIs (trace walkthroughs). */
export const STEP_LABEL = (step: number, total: number): string => `Step ${step} of ${total}`;
