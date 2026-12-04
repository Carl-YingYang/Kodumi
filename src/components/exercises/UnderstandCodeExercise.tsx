/**
 * UnderstandCodeExercise: guided code exploration (understand_code).
 *
 * The learner taps annotated tokens in the code to read short explanations;
 * every tapped token is marked as explored. Once all tokens have been
 * inspected the learner confirms with "I understand" (practice) or saves the
 * answer (exam). No verdict is shown here - the FeedbackFooter owns feedback.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CodeBlock } from '@/components/ui/CodeBlock';
import { NeoButton } from '@/components/ui/NeoButton';
import { Chip, NeoCard } from '@/components/ui/primitives';
import { COLORS, FONT, RADIUS, SPACING } from '@/constants/theme';
import type { UnderstandCodeQuestion } from '@/types';

import { examCtaLabel, exerciseStyles, type ExerciseProps } from './shared';

export function UnderstandCodeExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<UnderstandCodeQuestion>) {
  // An answered attempt is restored as fully explored (the payload only
  // carries the confirmation marker, not per-token detail).
  const [explored, setExplored] = useState<number[]>(() =>
    savedPayload?.typed === '__understood__' ? question.tokens.map((_, index) => index) : []
  );
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const locked = mode !== 'exam' && result !== null;

  const total = question.tokens.length;
  const exploredCount = explored.length;
  const allExplored = exploredCount >= total;
  const answered = savedPayload?.typed === '__understood__';
  const activeToken = activeIndex !== null ? question.tokens[activeIndex] : null;

  const tapToken = (index: number) => {
    if (locked) return;
    setActiveIndex(index);
    setExplored((prev) => (prev.includes(index) ? prev : [...prev, index]));
  };

  return (
    <View style={exerciseStyles.container}>
      <Text style={exerciseStyles.prompt}>{question.prompt}</Text>

      <CodeBlock code={question.code} lineNumbers style={exerciseStyles.codeSpacing} />

      <Text style={exerciseStyles.sectionLabel}>Tap a part of the code to inspect it</Text>
      <View style={exerciseStyles.chipRow}>
        {question.tokens.map((token, index) => {
          const isExplored = explored.includes(index) || locked;
          return (
            <Pressable
              key={`token-${index}-${token.text}`}
              onPress={() => tapToken(index)}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel={`Inspect ${token.text}`}
              accessibilityState={{ disabled: locked, selected: explored.includes(index) }}
              style={({ pressed }) => [
                styles.token,
                { backgroundColor: isExplored ? COLORS.mint : COLORS.secondaryBlue },
                pressed && !locked ? styles.tokenPressed : null,
              ]}
            >
              {({ pressed }) => (
                <Text style={[styles.tokenText, pressed && !locked ? styles.tokenTextPressed : null]}>
                  {token.text}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <Text style={exerciseStyles.caption}>
        Explored {exploredCount} of {total} parts
      </Text>

      {activeToken ? (
        <NeoCard bg={COLORS.lavender} style={exerciseStyles.noteCard}>
          <View style={styles.noteHeader}>
            <Text style={styles.noteToken}>{activeToken.text}</Text>
            <Chip label={activeToken.kind} bg={COLORS.surface} />
          </View>
          <Text style={exerciseStyles.noteText}>{activeToken.note}</Text>
        </NeoCard>
      ) : null}

      {!locked ? (
        <NeoButton
          label={mode === 'exam' ? examCtaLabel(answered, false) : 'I understand'}
          icon={mode === 'exam' ? 'save' : 'school'}
          size="lg"
          fullWidth
          disabled={!allExplored}
          onPress={() => onSubmit({ typed: '__understood__' })}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  token: {
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: COLORS.secondaryBlue,
  },
  tokenPressed: {
    backgroundColor: COLORS.primary,
  },
  tokenText: {
    fontFamily: FONT.mono,
    fontSize: 13,
    color: COLORS.navy,
  },
  tokenTextPressed: {
    color: COLORS.white,
  },
  noteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  noteToken: {
    fontFamily: FONT.monoBold,
    fontSize: 14,
    color: COLORS.navy,
    flexShrink: 1,
  },
});
