/**
 * CompleteCodeExercise: typed fill-in-the-blank (complete_code).
 *
 * The code is rendered with its blank replaced by an inline highlighted slot
 * that mirrors the typed text. Tappable hint chips (when provided) insert
 * keywords into the input. The correct answer is revealed by the
 * FeedbackFooter, not here; in exam mode the input stays unlocked and the
 * previous submission is restored from savedPayload.
 */

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import type { CompleteCodeQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';

/**
 * Blank marker: a run of 3+ underscores. Authored content uses both "___"
 * and "____", so the slot is located with a run-length regex instead of a
 * fixed literal.
 */
const BLANK = /_{3,}/;

const MAX_INPUT_LENGTH = 60;

export function CompleteCodeExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<CompleteCodeQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  // Seeded from the saved submission so Previous/Next navigation restores it.
  const [value, setValue] = useState(() => savedPayload?.typed ?? '');
  const locked = mode !== 'exam' && result !== null;

  const savedTyped = savedPayload?.typed ?? '';
  const answered = savedTyped.trim().length > 0;
  const dirty = mode === 'exam' && value !== savedTyped;

  const lines = question.code.split('\n');
  const blankLineIndex = lines.findIndex((line) => BLANK.test(line));
  const blankParts = blankLineIndex >= 0 ? lines[blankLineIndex].split(BLANK) : [];
  const before = blankParts[0] ?? '';
  const after = blankParts[1] ?? '';
  const slotText = value.trim().length > 0 ? value : '?';

  const insertHint = (hint: string) => {
    setValue((prev) => {
      const next = prev.length > 0 ? `${prev} ${hint}` : hint;
      return next.slice(0, MAX_INPUT_LENGTH);
    });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.prompt}>{question.prompt}</Text>

      <View style={styles.codeArea}>
        {lines.map((line, index) =>
          index === blankLineIndex ? (
            <View key={`line-${index}`} style={styles.blankLineRow}>
              <Text style={styles.codeText}>{before}</Text>
              <View style={styles.slot}>
                <Text style={styles.slotText} numberOfLines={1}>
                  {slotText}
                </Text>
              </View>
              <Text style={styles.codeText}>{after}</Text>
            </View>
          ) : (
            <Text key={`line-${index}`} style={styles.codeText}>
              {line.length === 0 ? ' ' : line}
            </Text>
          ),
        )}
      </View>

      <TextInput
        style={styles.input}
        value={value}
        onChangeText={setValue}
        editable={!locked}
        placeholder="Type the missing code"
        placeholderTextColor={C.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="done"
        maxLength={MAX_INPUT_LENGTH}
        accessibilityLabel="Missing code input"
      />

      {question.hintBank && question.hintBank.length > 0 && !locked ? (
        <View style={styles.hintArea}>
          <Text style={styles.sectionLabel}>Need a hint? Tap to insert:</Text>
          <View style={styles.chipRow}>
            {question.hintBank.map((hint, index) => (
              <Pressable
                key={`hint-${index}-${hint}`}
                onPress={() => insertHint(hint)}
                accessibilityRole="button"
                accessibilityLabel={`Insert hint: ${hint}`}
                style={({ pressed }) => [styles.hintChip, pressed ? styles.hintChipPressed : null]}
              >
                {({ pressed }) => (
                  <Text style={[styles.hintText, pressed ? styles.hintTextPressed : null]}>{hint}</Text>
                )}
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {!locked ? (
        <NeoButton
          label={mode === 'exam' ? examCtaLabel(answered, dirty) : 'Check answer'}
          icon={mode === 'exam' ? 'save' : 'checkmark'}
          size="lg"
          fullWidth
          disabled={value.trim().length === 0}
          onPress={() => onSubmit({ typed: value })}
        />
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  codeArea: {
    backgroundColor: C.codeBg,
    borderWidth: 2.5,
    borderColor: C.outline,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  blankLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  codeText: {
    fontFamily: FONT.mono,
    fontSize: 14,
    lineHeight: 22,
    color: C.navy,
    flexShrink: 1,
  },
  slot: {
    backgroundColor: C.yellow,
    borderWidth: 2.5,
    borderColor: C.outline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 2,
    minWidth: 44,
    minHeight: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  slotText: {
    fontFamily: FONT.monoBold,
    fontSize: 13,
    color: C.navy,
  },
  input: {
    fontFamily: FONT.mono,
    fontSize: 14,
    color: C.navy,
    borderWidth: 2.5,
    borderColor: C.outline,
    borderRadius: RADIUS.md,
    backgroundColor: C.surface,
    padding: SPACING.md,
    minHeight: 48,
  },
  hintArea: {
    gap: SPACING.sm,
  },
  hintChip: {
    backgroundColor: C.secondaryBlue,
    borderWidth: 2,
    borderColor: C.outline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 44,
    justifyContent: 'center',
  },
  hintChipPressed: {
    backgroundColor: C.primary,
  },
  hintText: {
    fontFamily: FONT.mono,
    fontSize: 13,
    color: C.navy,
  },
  hintTextPressed: {
    color: C.onFill,
  },
});
