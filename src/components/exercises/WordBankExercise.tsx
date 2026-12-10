/**
 * WordBankExercise: complete a short sentence by tapping words from a bank.
 * The sentence template contains exactly one `___` blank; tapping a bank chip
 * fills the next blank slot in order, tapping an answer chip returns it to
 * the bank. Tap-only (no keyboard, no drag), 44dp+ chips, chips never change
 * size between states so nothing jumps when feedback appears.
 *
 * Resume-safe: seeds the tapped sequence from `savedPayload.wordIds` (exam
 * resume and Previous/Next navigation). Submits `{ wordIds: string[] }`.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { Answer, WordBankQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';

/** Splits "the quick ___ fox" into [before, after] around the single blank. */
function splitSentence(sentence: string): [string, string] {
  const idx = sentence.indexOf('___');
  if (idx === -1) return [sentence, ''];
  return [sentence.slice(0, idx), sentence.slice(idx + 3)];
}

export function WordBankExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<WordBankQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  const locked = mode !== 'exam' && result !== null;

  const [picked, setPicked] = useState<string[]>(() => {
    const saved = savedPayload?.wordIds;
    return Array.isArray(saved) ? saved.filter((id) => question.bank.some((b) => b.id === id)) : [];
  });

  const savedIds = Array.isArray(savedPayload?.wordIds) ? savedPayload?.wordIds ?? [] : null;
  const answered = savedIds !== null && savedIds.length > 0;
  const dirty =
    mode === 'exam' &&
    savedIds !== null &&
    (picked.length !== savedIds.length || picked.some((id, i) => savedIds[i] !== id));

  const complete = picked.length === question.correctWordIds.length;
  const [before, after] = splitSentence(question.sentence);
  const textById = useMemo(() => new Map(question.bank.map((b) => [b.id, b.text])), [question.bank]);
  const pickedSet = new Set(picked);

  const chipState = (id: string): 'idle' | 'used' | 'correct' | 'wrong' => {
    if (locked) {
      const isCorrectChip = question.correctWordIds.includes(id);
      if (isCorrectChip) return 'correct';
      if (pickedSet.has(id)) return 'wrong';
      return 'idle';
    }
    return pickedSet.has(id) ? 'used' : 'idle';
  };

  const tapBankChip = (id: string) => {
    if (locked || pickedSet.has(id)) return;
    // Never allow more taps than the blank needs.
    if (picked.length >= question.correctWordIds.length) return;
    setPicked((prev) => [...prev, id]);
  };

  const tapAnswerChip = (position: number) => {
    if (locked) return;
    setPicked((prev) => prev.filter((_, i) => i !== position));
  };

  const submit = () => {
    if (locked || !complete) return;
    onSubmit({ wordIds: picked });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.prompt}>{question.prompt}</Text>

      {/* Sentence with the blank; the picked words fill it in order. */}
      <View style={[styles.sentenceCard, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
        <Text style={styles.sentenceText}>
          {before}
          {picked.length > 0 ? ' ' : ''}
          {picked.map((id, position) => (
            <Text
              key={`${id}-${position}`}
              onPress={() => tapAnswerChip(position)}
              style={[
                styles.answerWord,
                {
                  color: locked
                    ? question.correctWordIds[position] === id
                      ? C.success
                      : C.danger
                    : C.navy,
                },
              ]}
              accessibilityRole={locked ? undefined : 'button'}
              accessibilityLabel={
                locked ? undefined : `Remove word ${textById.get(id) ?? id}`
              }
            >
              {textById.get(id) ?? '___'}
              {position < picked.length - 1 ? ' ' : ''}
            </Text>
          ))}
          {picked.length === 0 ? (
            <Text style={[styles.blankWord, { color: C.textMuted }]}>___</Text>
          ) : null}
          {picked.length > 0 ? ' ' : ''}
          {after}
        </Text>
      </View>

      {/* Hint */}
      {!locked ? (
        <Text style={styles.hint}>
          {complete
            ? 'Looks complete - tap a word above to remove it, or check the answer.'
            : `Tap ${question.correctWordIds.length - picked.length} more word${
                question.correctWordIds.length - picked.length === 1 ? '' : 's'
              } from the bank.`}
        </Text>
      ) : null}

      {/* Bank chips */}
      <View style={styles.bankRow}>
        {question.bank.map((chip: Answer) => {
          const state = chipState(chip.id);
          const used = state === 'used';
          return (
            <Pressable
              key={chip.id}
              onPress={() => tapBankChip(chip.id)}
              disabled={locked || used}
              accessibilityRole="button"
              accessibilityLabel={`Word: ${chip.text}${used ? '. Used.' : ''}`}
              accessibilityState={{ disabled: locked || used }}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor:
                    state === 'correct' ? C.mint
                    : state === 'wrong' ? C.coral
                    : used ? C.lockedBg
                    : C.surface,
                  borderColor:
                    state === 'correct' ? C.success
                    : state === 'wrong' ? C.danger
                    : C.outline,
                },
                pressed && !locked && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: state === 'wrong' || state === 'correct' ? C.navy : used ? C.textFaint : C.navy },
                ]}
                numberOfLines={1}
              >
                {chip.text}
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
          disabled={!complete}
          onPress={submit}
        />
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    hint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 17,
      color: C.textMuted,
      marginTop: -SPACING.sm,
    },
    sentenceCard: {
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
    },
    sentenceText: {
      fontFamily: FONT.semibold,
      fontSize: 16.5,
      lineHeight: 26,
      color: C.navy,
    },
    answerWord: {
      fontFamily: FONT.extrabold,
      fontSize: 16.5,
      textDecorationLine: 'underline',
    },
    blankWord: {
      fontFamily: FONT.extrabold,
      fontSize: 16.5,
      letterSpacing: 2,
    },
    bankRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
    },
    chip: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      minHeight: 44,
      justifyContent: 'center',
    },
    chipText: {
      fontFamily: FONT.bold,
      fontSize: 14.5,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
  });
