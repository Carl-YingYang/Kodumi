/**
 * TrueFalseExercise: a statement card with two big True/False buttons.
 * Tap-only (no keyboard, no drag), 44dp+ targets, instant pressed state,
 * clear selected/correct/wrong feedback, no layout jumps when feedback
 * appears (both buttons keep their size; only colors change).
 *
 * Resume-safe: seeds the verdict from `savedPayload.booleanAnswer` (exam
 * resume and Previous/Next navigation). Submits `{ booleanAnswer: boolean }`.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { TrueFalseQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';

type Verdict = 'true' | 'false' | null;

export function TrueFalseExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<TrueFalseQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  const locked = mode !== 'exam' && result !== null;

  const [verdict, setVerdict] = useState<Verdict>(
    typeof savedPayload?.booleanAnswer === 'boolean'
      ? savedPayload.booleanAnswer
        ? 'true'
        : 'false'
      : null,
  );

  const savedVerdict =
    typeof savedPayload?.booleanAnswer === 'boolean'
      ? savedPayload.booleanAnswer
        ? 'true'
        : 'false'
      : null;
  const answered = savedVerdict !== null;
  const dirty = mode === 'exam' && verdict !== savedVerdict;

  const buttonState = (which: Exclude<Verdict, null>): 'idle' | 'selected' | 'correct' | 'wrong' | 'muted' => {
    if (!locked) return verdict === which ? 'selected' : 'idle';
    const truth = which === 'true';
    if (truth === question.correctAnswer) return 'correct';
    if (verdict === which) return 'wrong';
    return 'muted';
  };

  const submit = () => {
    if (locked || verdict === null) return;
    onSubmit({ booleanAnswer: verdict === 'true' });
  };

  return (
    <View style={styles.container}>
      {/* The prompt IS the statement: one big statement card, no duplicate line. */}
      <View style={[styles.statementCard, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
        <Text style={styles.statementText}>{question.prompt}</Text>
      </View>

      <View style={styles.buttonsRow}>
        {(['true', 'false'] as const).map((which) => {
          const state = buttonState(which);
          const bg =
            state === 'correct' ? C.mint
            : state === 'wrong' ? C.coral
            : state === 'selected' ? C.primary
            : state === 'muted' ? C.lockedBg
            : C.surface;
          const borderColor =
            state === 'correct' ? C.success
            : state === 'wrong' ? C.danger
            : state === 'selected' ? C.primary
            : C.outline;
          const fg = state === 'muted' ? C.textFaint : C.navy;
          return (
            <Pressable
              key={which}
              onPress={() => !locked && setVerdict(which)}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel={`Answer ${which === 'true' ? 'True' : 'False'}`}
              accessibilityState={{ disabled: locked, selected: verdict === which }}
              style={({ pressed }) => [
                styles.choiceButton,
                { backgroundColor: bg, borderColor },
                pressed && !locked && styles.pressed,
              ]}
            >
              <Ionicons
                name={which === 'true' ? 'checkmark' : 'close'}
                size={20}
                color={fg}
              />
              <Text style={[styles.choiceText, { color: fg }]}>
                {which === 'true' ? 'True' : 'False'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!locked ? (
        <NeoButton
          label={mode === 'exam' ? examCtaLabel(answered, dirty) : 'Check answer'}
          icon={mode === 'exam' ? 'save' : 'checkmark'}
          size="lg"
          fullWidth
          disabled={verdict === null}
          onPress={submit}
        />
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    statementCard: {
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
    },
    statementText: {
      fontFamily: FONT.bold,
      fontSize: 17,
      lineHeight: 25,
      color: C.navy,
    },
    buttonsRow: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    choiceButton: {
      flex: 1,
      minHeight: 56,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingHorizontal: SPACING.sm,
    },
    choiceText: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
  });
