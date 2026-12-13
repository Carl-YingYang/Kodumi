/**
 * WordBankExercise: complete a short sentence by tapping words from a bank.
 * Visual metaphor: a sentence BUILD CARD on top and a dashed WORD-BANK chip
 * tray below — chips travel from the tray into the blank. Tapping a bank chip
 * fills the next blank slot in order, tapping an answer chip returns it to
 * the bank. Tap-only (no keyboard, no drag), 44dp+ chips, chips never change
 * size between states so nothing jumps when feedback appears.
 *
 * Resume-safe: seeds the tapped sequence from `savedPayload.wordIds` (exam
 * resume and Previous/Next navigation). Submits `{ wordIds: string[] }`.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { Answer, WordBankQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';
import { PopIn, PressableScale } from './motion';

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

  const remaining = question.correctWordIds.length - picked.length;

  return (
    <View style={styles.container}>
      {/* Prompt + live hint travel together (one gap, no negative margins) */}
      <View style={styles.promptBlock}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        {!locked ? (
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {complete
              ? 'Looks complete — tap a word above to remove it, or check the answer.'
              : `Tap ${remaining} more word${remaining === 1 ? '' : 's'} from the bank below.`}
          </Text>
        ) : null}
      </View>

      {/* Sentence build card: the picked words fill the blank in order. */}
      <PopIn key={`sentence-${picked.length}`} from={0.94}>
        <View style={[styles.sentenceCard, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
          <View style={styles.sentenceHeader}>
            <Ionicons name="create" size={13} color={C.textMuted} />
            <Text style={styles.sentenceHeaderText}>BUILD THE SENTENCE</Text>
          </View>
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
      </PopIn>

      {/* Word-bank tray: dashed drop-in source; used chips dim + check. */}
      <View style={[styles.bankTray, { borderColor: C.outline, backgroundColor: C.background }]}>
        <View style={styles.bankHeader}>
          <Ionicons name="grid" size={13} color={C.textMuted} />
          <Text style={styles.bankHeaderText}>WORD BANK</Text>
        </View>
        <View style={styles.bankRow}>
          {question.bank.map((chip: Answer) => {
            const state = chipState(chip.id);
            const used = state === 'used';
            return (
              <PressableScale
                key={chip.id}
                onPress={() => tapBankChip(chip.id)}
                disabled={locked || used}
                accessibilityRole="button"
                accessibilityLabel={`Word: ${chip.text}${used ? '. Used.' : ''}`}
                accessibilityState={{ disabled: locked || used, selected: used }}
                style={[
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
                      : used ? C.gold
                      : C.outline,
                    opacity: used ? 0.75 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: state === 'wrong' || state === 'correct' ? C.navy : used ? C.textFaint : C.navy },
                  ]}
                >
                  {chip.text}
                </Text>
                {state === 'correct' ? <Ionicons name="checkmark" size={14} color={C.success} /> : null}
                {state === 'wrong' ? <Ionicons name="close" size={14} color={C.danger} /> : null}
                {used ? <Ionicons name="checkmark" size={14} color={C.gold} /> : null}
              </PressableScale>
            );
          })}
        </View>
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
    promptBlock: {
      gap: 4,
    },
    hint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 17,
      color: C.textMuted,
    },
    sentenceCard: {
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
      gap: SPACING.xs,
    },
    sentenceHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    sentenceHeaderText: {
      fontFamily: FONT.extrabold,
      fontSize: 10.5,
      letterSpacing: 1,
      color: C.textMuted,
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
    bankTray: {
      borderWidth: 2,
      borderStyle: 'dashed',
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    bankHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    bankHeaderText: {
      fontFamily: FONT.extrabold,
      fontSize: 10.5,
      letterSpacing: 1,
      color: C.textMuted,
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
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    chipText: {
      fontFamily: FONT.bold,
      fontSize: 14.5,
    },
  });
