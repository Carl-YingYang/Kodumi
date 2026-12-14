import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { NeoInput } from '@/components/ui/NeoInput';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { BurnerGauge } from './BurnerGauge';
import type { SkyboundQuestion } from '@/features/skybound/types';

/**
 * Question panel: the prompt is the most visually important text; below it
 * the burner heat gauge (timer), the answer field and the submit button.
 * Editing is disabled once the answer is locked (submission or timeout).
 */

export interface QuestionPanelProps {
  question: SkyboundQuestion | null;
  remaining: number;
  totalSeconds: number;
  locked: boolean;
  /** Auto-fills the timed-out text so the reveal matches what was graded. */
  submittedText?: string;
  onSubmit: (text: string) => void;
  onChangeText: (text: string) => void;
}

export function QuestionPanel({
  question,
  remaining,
  totalSeconds,
  locked,
  submittedText,
  onSubmit,
  onChangeText,
}: QuestionPanelProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [text, setText] = useState(submittedText ?? '');

  // New round: clear the field. Locked: freeze the graded answer.
  useEffect(() => {
    if (!locked) setText('');
  }, [question?.id, locked]);

  function submit() {
    if (locked) return;
    const value = text.trim();
    onChangeText(value);
    onSubmit(value);
  }

  return (
    <View style={styles.card}>
      <View style={styles.roundRow}>
        <Text style={styles.category}>{question?.category ?? ''}</Text>
      </View>
      <Text style={styles.prompt}>{question?.prompt ?? ''}</Text>
      {question?.hint ? <Text style={styles.hint}>{question.hint}</Text> : null}

      <View style={styles.gaugeWrap}>
        <BurnerGauge remaining={remaining} total={totalSeconds} />
      </View>

      <NeoInput
        value={text}
        editable={!locked}
        onChangeText={(value) => {
          setText(value);
          onChangeText(value);
        }}
        placeholder={locked ? (submittedText || 'Time!') : 'Type your answer...'}
        placeholderTextColor={C.textFaint}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={submit}
        accessibilityLabel="Answer input"
        style={styles.input}
      />

      <NeoButton
        label={locked ? 'Answer locked' : 'Launch answer'}
        icon={locked ? 'lock-closed' : 'flame'}
        variant={locked ? 'secondary' : 'primary'}
        fullWidth
        disabled={locked}
        onPress={submit}
        accessibilityLabel={locked ? 'Answer locked' : 'Submit your answer'}
        style={{ marginTop: SPACING.md }}
      />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      borderWidth: 2.5,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      backgroundColor: C.surface,
      padding: SPACING.lg,
      ...neoShadow(5, C.shadow),
    },
    roundRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SPACING.sm,
    },
    category: {
      fontFamily: FONT.bold,
      fontSize: 11,
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: C.textMuted,
    },
    prompt: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
      lineHeight: 24,
      color: C.navy,
    },
    hint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
      marginTop: 6,
    },
    gaugeWrap: {
      marginTop: SPACING.md,
    },
    input: {
      marginTop: SPACING.md,
    },
  });
