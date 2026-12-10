/**
 * ScenarioDecisionExercise renders the scenario_choice type.
 *
 * The learner is placed in a realistic situation (role chip + scenario card),
 * picks one decision and - after answering - sees what happens ("What
 * happens: ...") for the choice they made. Verdict + explanation stay owned
 * by the FeedbackFooter; this component only adds the consequence beat.
 */

import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ChoiceOption, type ChoiceStatus } from '@/components/ui/ChoiceOption';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { Answer, ScenarioChoiceQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';

export function ScenarioDecisionExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
  answerOrder,
}: ExerciseProps<ScenarioChoiceQuestion>) {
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

  // The consequence belongs to the choice the learner submitted (or is about
  // to review); missing entries degrade to no consequence card.
  const submittedId = result !== null ? (savedAnswerId ?? selectedId) : null;
  const consequence = submittedId ? question.consequences[submittedId] : undefined;

  return (
    <View style={styles.container}>
      <Text style={styles.prompt}>{question.prompt}</Text>

      {/* Scenario card: visually distinct from the choices */}
      <View style={[styles.scenarioCard, { backgroundColor: C.lavender, borderColor: C.outline }]}>
        {question.role ? (
          <View style={[styles.roleChip, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="person" size={12} color={C.primary} />
            <Text style={[styles.roleText, { color: C.navy }]} numberOfLines={1}>
              {question.role}
            </Text>
          </View>
        ) : null}
        <Text style={[styles.scenarioText, { color: C.navy }]}>{question.scenario}</Text>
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
            multiline
          />
        ))}
      </View>

      {/* Post-answer consequence: what happened because of this decision */}
      {locked && consequence ? (
        <View style={[styles.consequenceCard, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
          <View style={styles.consequenceHeader}>
            <Ionicons name="git-branch" size={14} color={C.navy} />
            <Text style={[styles.consequenceLabel, { color: C.navy }]}>What happens</Text>
          </View>
          <Text style={[styles.consequenceText, { color: C.navy }]}>{consequence}</Text>
        </View>
      ) : null}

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
    scenarioCard: {
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      padding: SPACING.lg,
      gap: SPACING.sm,
    },
    roleChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      paddingVertical: 3,
      alignSelf: 'flex-start',
    },
    roleText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
      // Long roles shrink inside the chip instead of overflowing it.
      flexShrink: 1,
    },
    scenarioText: {
      fontFamily: FONT.semibold,
      fontSize: 14.5,
      lineHeight: 21,
    },
    answers: {
      gap: SPACING.sm,
    },
    consequenceCard: {
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      padding: SPACING.lg,
      gap: SPACING.xs,
    },
    consequenceHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    consequenceLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      opacity: 0.75,
    },
    consequenceText: {
      fontFamily: FONT.regular,
      fontSize: 14,
      lineHeight: 20,
    },
  });
