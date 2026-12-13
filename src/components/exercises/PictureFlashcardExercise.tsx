/**
 * PictureFlashcardExercise: the Duolingo-style picture flashcard.
 *
 * A big emoji "cartoon" card leads the screen; the learner taps the word or
 * phrase that matches the picture, then checks. Grading and shuffling are
 * identical to multiple_choice (stable answer ids), so the shared session
 * machinery works unchanged. Tap-only, keyboard-free, exam pools never
 * contain it (INTERACTIVE_LESSON_TYPES).
 */

import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ChoiceOption, type ChoiceStatus } from '@/components/ui/ChoiceOption';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { Answer, PictureFlashcardQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';

/** Scene tint keys -> palette tokens (kept soft so the emoji stays readable). */
function sceneColor(scene: PictureFlashcardQuestion['scene'], C: Palette): string {
  switch (scene) {
    case 'mint':
      return C.mint;
    case 'lavender':
      return C.lavender;
    case 'yellow':
      return C.yellow;
    case 'coral':
      return C.coral;
    case 'sky':
    default:
      return C.secondaryBlue;
  }
}

export function PictureFlashcardExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
  answerOrder,
}: ExerciseProps<PictureFlashcardQuestion>) {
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
      <View style={styles.promptBlock}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        {!locked ? (
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {selectedId !== null
              ? 'Answer selected — check it when you are ready.'
              : 'Look at the picture, then tap the matching answer.'}
          </Text>
        ) : null}
      </View>

      {/* The flashcard picture: one big soft-tinted card with the emoji art */}
      <View
        style={[styles.pictureCard, { backgroundColor: sceneColor(question.scene, C), borderColor: C.outline }]}
        accessibilityRole="image"
        accessibilityLabel={`Picture: ${question.caption ?? question.emoji}`}
      >
        <Text style={styles.pictureEmoji} aria-hidden>
          {question.emoji}
        </Text>
        {question.caption ? (
          <Text style={[styles.pictureCaption, { color: C.navy }]}>{question.caption}</Text>
        ) : null}
      </View>

      <View style={styles.answers}>
        {orderedAnswers.map((answer, index) => (
          <ChoiceOption
            key={answer.id}
            label={answer.text}
            index={index}
            status={statusFor(answer.id)}
            onPress={() => setSelectedId(answer.id)}
            disabled={locked}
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
    pictureCard: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: SPACING.lg,
      gap: SPACING.xs,
      minHeight: 170,
    },
    pictureEmoji: {
      fontSize: 72,
      lineHeight: 84,
      textAlign: 'center',
    },
    pictureCaption: {
      fontFamily: FONT.bold,
      fontSize: 13,
      opacity: 0.75,
      textAlign: 'center',
    },
    answers: {
      gap: SPACING.sm,
    },
  });
