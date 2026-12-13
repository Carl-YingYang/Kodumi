/**
 * MultipleChoiceExercise renders the five legacy choice-based question types
 * (multiple_choice, predict_output, missing_code, correct_syntax, find_error).
 *
 * The learner picks one option and submits. Options render through the shared
 * ChoiceOption row (A/B/C/D badge + selected/correct/wrong/muted states). In
 * practice mode the options are colour-coded after evaluation and lock; in
 * exam mode only a neutral selected state is shown and the answer stays
 * editable until the exam is submitted.
 */

import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CodeBlock } from '@/components/ui/CodeBlock';
import { ChoiceOption, type ChoiceStatus } from '@/components/ui/ChoiceOption';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import type { Answer, ChoiceQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';

/** Choice types whose answers can run long (code snippets render mono via
 *  ChoiceOption's mono flag; narrative options need the multiline cap lift). */
const MULTILINE_TYPES: ChoiceQuestion['type'][] = [
  'missing_code',
  'correct_syntax',
  'find_error',
  'multiple_choice',
  'predict_output',
];

export function MultipleChoiceExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
  answerOrder,
}: ExerciseProps<ChoiceQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  // Seeded from the saved submission so Previous/Next navigation restores it.
  const [selectedId, setSelectedId] = useState<string | null>(savedPayload?.answerId ?? null);
  const locked = mode !== 'exam' && result !== null;

  const savedAnswerId = savedPayload?.answerId ?? null;
  const answered = savedAnswerId !== null;
  const dirty = mode === 'exam' && selectedId !== savedAnswerId;

  // Map the session answer-id order to answer objects; fall back to the
  // authored order when no shuffle order was provided.
  const orderedAnswers: Answer[] = answerOrder
    ? answerOrder
        .map((id) => question.answers.find((answer) => answer.id === id))
        .filter((answer): answer is Answer => Boolean(answer))
    : question.answers;

  const statusFor = (answerId: string): ChoiceStatus => {
    if (!locked) return answerId === selectedId ? 'selected' : 'idle';
    if (answerId === question.correctAnswerId) return 'correct';
    if (answerId === selectedId) return 'wrong';
    return 'muted';
  };

  return (
    <View style={styles.container}>
      {/* Prompt + live hint travel together (one gap, no negative margins) */}
      <View style={styles.promptBlock}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        {!locked ? (
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {selectedId !== null
              ? 'Answer selected — check it when you are ready.'
              : 'Read the question, then tap the one best answer.'}
          </Text>
        ) : null}
      </View>
      {question.code ? (
        <CodeBlock
          code={question.code}
          tag={question.type === 'find_error' ? 'buggy code' : 'code'}
          style={styles.codeSpacing}
        />
      ) : null}

      <View style={styles.answers}>
        {orderedAnswers.map((answer, index) => (
          <ChoiceOption
            key={answer.id}
            label={answer.text}
            index={index}
            status={statusFor(answer.id)}
            onPress={() => setSelectedId(answer.id)}
            disabled={locked}
            multiline={MULTILINE_TYPES.includes(question.type)}
          />
        ))}
      </View>

      {!locked ? (
        <NeoButton
          label={mode === 'exam' ? examCtaLabel(answered, dirty) : 'Check answer'}
          icon={mode === 'exam' ? 'save' : 'checkmark'}
          size="lg"
          fullWidth
          disabled={selectedId === null}
          onPress={() => {
            if (selectedId !== null) {
              onSubmit({ answerId: selectedId });
            }
          }}
        />
      ) : null}
    </View>
  );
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
    answers: {
      gap: SPACING.sm,
    },
  });
