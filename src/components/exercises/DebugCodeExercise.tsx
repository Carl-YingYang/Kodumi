/**
 * DebugCodeExercise: find and fix the bug (debug_code).
 *
 * Step 1: the learner taps the broken line of the code. Step 2: with a line
 * selected, the learner picks the correct fix among the options. In practice
 * mode a wrong line choice reveals the correct line on a mint background;
 * in exam mode no highlights are shown and both selections stay editable.
 */

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChoiceOption, type ChoiceStatus } from '@/components/ui/ChoiceOption';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import type { DebugCodeQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';

export function DebugCodeExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<DebugCodeQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  // Seeded from the saved submission so Previous/Next navigation restores it.
  const [selectedLine, setSelectedLine] = useState<number | null>(
    savedPayload?.selectedLine ?? null
  );
  const [selectedFix, setSelectedFix] = useState<string | null>(savedPayload?.answerId ?? null);
  const locked = mode !== 'exam' && result !== null;

  const answered = savedPayload?.selectedLine != null && savedPayload?.answerId != null;
  const dirty =
    mode === 'exam' &&
    (selectedLine !== (savedPayload?.selectedLine ?? null) ||
      selectedFix !== (savedPayload?.answerId ?? null));

  const lines = question.code.split('\n');

  const lineBg = (lineNo: number): string => {
    if (locked && lineNo === question.buggyLine) return C.successSoft;
    if (selectedLine === lineNo) return C.dangerSoft;
    return C.surface;
  };

  const fixStatus = (fixId: string): ChoiceStatus => {
    if (!locked) return selectedFix === fixId ? 'selected' : 'idle';
    if (fixId === question.correctFixId) return 'correct';
    if (fixId === selectedFix) return 'wrong';
    return 'muted';
  };

  return (
    <View style={styles.container}>
      <Text style={styles.prompt}>{question.prompt}</Text>

      <Text style={styles.sectionLabel}>Tap the broken line</Text>
      <View>
        {lines.map((line, index) => {
          const lineNo = index + 1;
          const isActive = selectedLine === lineNo || (locked && lineNo === question.buggyLine);
          return (
            <Pressable
              key={`code-line-${lineNo}`}
              onPress={() => setSelectedLine(lineNo)}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel={`Line ${lineNo}: ${line}`}
              accessibilityState={{ disabled: locked, selected: selectedLine === lineNo }}
              style={[styles.lineRow, { backgroundColor: lineBg(lineNo) }]}
            >
              <Text style={[styles.lineNo, isActive ? styles.lineNoActive : null]}>{lineNo}</Text>
              <Text style={styles.lineText}>{line.length === 0 ? ' ' : line}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionLabel}>Choose the correct fix</Text>
      <View style={styles.fixList}>
        {question.fixes.map((fix, index) => (
          <ChoiceOption
            key={fix.id}
            label={fix.text}
            index={index}
            status={fixStatus(fix.id)}
            onPress={() => setSelectedFix(fix.id)}
            disabled={locked || selectedLine === null}
            multiline
          />
        ))}
      </View>

      {!locked ? (
        <NeoButton
          label={mode === 'exam' ? examCtaLabel(answered, dirty) : 'Check answer'}
          icon={mode === 'exam' ? 'save' : 'checkmark'}
          size="lg"
          fullWidth
          disabled={selectedLine === null || selectedFix === null}
          onPress={() => {
            if (selectedLine !== null && selectedFix !== null) {
              onSubmit({ selectedLine, answerId: selectedFix });
            }
          }}
        />
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  lineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    minHeight: 44,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    marginBottom: 6,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    backgroundColor: C.surface,
  },
  lineNo: {
    fontFamily: FONT.mono,
    fontSize: 13,
    lineHeight: 20,
    color: C.textFaint,
    width: 24,
    textAlign: 'right',
  },
  lineNoActive: {
    fontFamily: FONT.monoBold,
    color: C.text,
  },
  lineText: {
    fontFamily: FONT.mono,
    fontSize: 13.5,
    lineHeight: 20,
    color: C.text,
    flex: 1,
    flexWrap: 'wrap',
  },
  fixList: {
    gap: SPACING.sm,
  },
});
