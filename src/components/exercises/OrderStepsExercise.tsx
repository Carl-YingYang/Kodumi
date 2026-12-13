/**
 * OrderStepsExercise renders the order_steps type.
 *
 * Visual metaphor: a numbered VERTICAL RAIL with connector lines between the
 * position badges (the sequence reads top-to-bottom like a checklist rail).
 * Tap-to-reorder: tap a step to pick it up, tap another position to drop it.
 * Every row also carries explicit up/down buttons (accessible fallback for
 * users who cannot perform the two-tap gesture comfortably). Rows show their
 * current numbered position; after a wrong answer the correct position is
 * revealed on every row. The initial display order is scrambled by the
 * lesson session (arrangeOrder prop) and never equals the authored order.
 */

import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { OrderStepsQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';
import { PopIn, PressableScale } from './motion';

export function OrderStepsExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
  arrangeOrder,
}: ExerciseProps<OrderStepsQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);

  // Current order: indices into question.steps, in DISPLAY order.
  const [order, setOrder] = useState<number[]>(() => initialOrder(question, savedPayload, arrangeOrder));
  /** Index (into `order`) of the picked-up row, or null when nothing is held. */
  const [picked, setPicked] = useState<number | null>(null);
  const locked = mode !== 'exam' && result !== null;

  const savedOrderedIds = savedPayload?.orderedIds ?? null;
  const answered = savedOrderedIds !== null && savedOrderedIds.length > 0;
  const dirty =
    mode === 'exam' &&
    savedOrderedIds !== null &&
    order.length === savedOrderedIds.length &&
    order.some((stepIndex, position) => question.steps[stepIndex]?.id !== savedOrderedIds[position]);

  const submittedIds = order.map((stepIndex) => question.steps[stepIndex]?.id ?? '');

  const move = (from: number, to: number) => {
    if (locked || from === to || to < 0 || to >= order.length) return;
    setOrder((current) => {
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setPicked(null);
  };

  const tapRow = (position: number) => {
    if (locked) return;
    if (picked === null) {
      setPicked(position);
      return;
    }
    if (picked === position) {
      setPicked(null);
      return;
    }
    move(picked, position);
  };

  const correctPositionOf = (stepIndex: number): number =>
    question.correctOrder.indexOf(question.steps[stepIndex]?.id ?? '');

  const revealCorrect = locked && result !== null && !result.correct;

  return (
    <View style={styles.container}>
      {/* Prompt + live hint travel together (one gap, no negative margins) */}
      <View style={styles.promptBlock}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        {!locked ? (
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {picked !== null
              ? 'Now tap another position to drop the step.'
              : 'Tap a step to pick it up, then tap where it belongs. The arrows move steps too.'}
          </Text>
        ) : null}
      </View>

      <View style={styles.rows}>
        {order.map((stepIndex, position) => {
          const step = question.steps[stepIndex];
          if (!step) return null;
          const isPicked = picked === position;
          const isLast = position === order.length - 1;
          const correctPosition = correctPositionOf(stepIndex);
          return (
            <View key={step.id} style={styles.rowGroup}>
              {/* Numbered rail: badge + connector line to the next step */}
              <View style={styles.rail}>
                <View
                  style={[
                    styles.positionBadge,
                    { backgroundColor: isPicked ? C.primary : C.lockedBg, borderColor: C.outline },
                  ]}
                >
                  <Text style={[styles.positionText, { color: isPicked ? C.onFill : C.navy }]}>
                    {position + 1}
                  </Text>
                </View>
                {!isLast ? <View style={[styles.railLine, { backgroundColor: C.outline }]} /> : null}
              </View>

              <View style={styles.rowContent}>
                <PressableScale
                  onPress={() => tapRow(position)}
                  disabled={locked}
                  accessibilityRole="button"
                  accessibilityLabel={`Position ${position + 1}: ${step.text}. ${
                    isPicked ? 'Picked up.' : 'Tap to pick up and move.'
                  }`}
                  accessibilityState={{ disabled: locked, selected: isPicked }}
                  style={[
                    styles.row,
                    { backgroundColor: isPicked ? C.secondaryBlue : C.surface, borderColor: isPicked ? C.primary : C.outline },
                  ]}
                >
                  <Text style={[styles.stepText, { color: C.navy }]}>{step.text}</Text>
                  <Ionicons
                    name={isPicked ? 'hand-left' : 'reorder-three'}
                    size={18}
                    color={isPicked ? C.navy : C.textMuted}
                  />
                </PressableScale>
                {!locked ? (
                  <View style={styles.moveControls}>
                    <PressableScale
                      onPress={() => move(position, position - 1)}
                      disabled={position === 0}
                      accessibilityRole="button"
                      accessibilityLabel={`Move "${step.text}" up one position`}
                      hitSlop={8}
                      style={[
                        styles.moveButton,
                        { backgroundColor: C.surface, borderColor: C.outline },
                        position === 0 && styles.moveButtonDim,
                      ]}
                    >
                      <Ionicons name="arrow-up" size={15} color={position === 0 ? C.textFaint : C.navy} />
                    </PressableScale>
                    <PressableScale
                      onPress={() => move(position, position + 1)}
                      disabled={position === order.length - 1}
                      accessibilityRole="button"
                      accessibilityLabel={`Move "${step.text}" down one position`}
                      hitSlop={8}
                      style={[
                        styles.moveButton,
                        { backgroundColor: C.surface, borderColor: C.outline },
                        position === order.length - 1 && styles.moveButtonDim,
                      ]}
                    >
                      <Ionicons
                        name="arrow-down"
                        size={15}
                        color={position === order.length - 1 ? C.textFaint : C.navy}
                      />
                    </PressableScale>
                  </View>
                ) : null}
                {revealCorrect ? (
                  <PopIn style={styles.correctHintWrap}>
                    <View style={[styles.correctHint, { backgroundColor: C.mint, borderColor: C.outline }]}>
                      <Ionicons name="checkmark-circle" size={13} color={C.success} />
                      <Text style={[styles.correctHintText, { color: C.navy }]}>
                        Correct position: {correctPosition + 1}
                      </Text>
                    </View>
                  </PopIn>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      {!locked ? (
        <NeoButton
          label={mode === 'exam' ? examCtaLabel(answered, dirty) : 'Check order'}
          icon={mode === 'exam' ? 'save' : 'checkmark'}
          size="lg"
          fullWidth
          onPress={() => {
            onSubmit({ orderedIds: submittedIds });
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * Initial display order: the saved submission (exam resume), otherwise the
 * session scramble; both fall back to the authored order when unavailable.
 */
function initialOrder(
  question: OrderStepsQuestion,
  savedPayload: { orderedIds?: string[] } | undefined,
  arrangeOrder: number[] | undefined
): number[] {
  const indexOfId = new Map(question.steps.map((step, index) => [step.id, index]));
  if (savedPayload?.orderedIds && savedPayload.orderedIds.length === question.steps.length) {
    const restored = savedPayload.orderedIds
      .map((id) => indexOfId.get(id))
      .filter((value): value is number => value !== undefined);
    if (restored.length === question.steps.length) return restored;
  }
  if (arrangeOrder && arrangeOrder.length === question.steps.length) {
    return [...arrangeOrder];
  }
  return question.steps.map((_, index) => index);
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    promptBlock: {
      gap: 4,
    },
    hint: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      color: C.textMuted,
    },
    rows: {
      gap: SPACING.sm,
    },
    rowGroup: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: SPACING.sm,
    },
    rail: {
      width: 30,
      alignItems: 'center',
    },
    positionBadge: {
      width: 30,
      height: 30,
      borderRadius: 10,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    positionText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    railLine: {
      flex: 1,
      width: 2.5,
      borderRadius: 2,
      marginTop: 2,
      marginBottom: 2,
      opacity: 0.35,
    },
    rowContent: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.md,
      minHeight: 56,
    },
    stepText: {
      flex: 1,
      fontFamily: FONT.semibold,
      fontSize: 14.5,
      lineHeight: 19,
    },
    moveControls: {
      flexDirection: 'row',
      gap: SPACING.sm,
      paddingLeft: SPACING.lg,
    },
    moveButton: {
      width: 44,
      height: 44,
      borderRadius: 12,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    moveButtonDim: {
      opacity: 0.55,
    },
    correctHintWrap: {
      alignSelf: 'flex-start',
    },
    correctHint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      paddingVertical: 3,
    },
    correctHintText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
  });
