/**
 * MultipleChoiceExercise renders the five legacy choice-based question types
 * (multiple_choice, predict_output, missing_code, correct_syntax, find_error).
 *
 * The learner picks one option and submits; after evaluation the options are
 * locked and colour-coded (correct / wrong / muted). No LockedBanner here -
 * the option statuses carry the feedback.
 */

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CodeBlock } from '@/components/ui/CodeBlock';
import { ChoiceOption, type ChoiceStatus } from '@/components/ui/ChoiceOption';
import { NeoButton } from '@/components/ui/NeoButton';
import { SPACING } from '@/constants/theme';
import type { Answer, ChoiceQuestion } from '@/types';

import { exerciseStyles, type ExerciseProps } from './shared';

/** Choice types whose answers are code snippets (rendered mono + multiline). */
const MULTILINE_TYPES: ChoiceQuestion['type'][] = ['missing_code', 'correct_syntax', 'find_error'];

export function MultipleChoiceExercise({
  question,
  onSubmit,
  result,
  answerOrder,
}: ExerciseProps<ChoiceQuestion>) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const locked = result !== null;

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
    <View style={exerciseStyles.container}>
      <Text style={exerciseStyles.prompt}>{question.prompt}</Text>
      {question.code ? (
        <CodeBlock
          code={question.code}
          tag={question.type === 'find_error' ? 'buggy code' : 'code'}
          style={exerciseStyles.codeSpacing}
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
          label="Check answer"
          icon="checkmark"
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

const styles = StyleSheet.create({
  answers: {
    gap: SPACING.sm,
  },
});
