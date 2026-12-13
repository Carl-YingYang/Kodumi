/**
 * SpotTheIssueExercise: a short message / ad / caption / plan (max 40 words)
 * split into tappable chunks that flow as a wrapping paragraph. The learner
 * taps every problem part, then checks; the tapped id set is graded as a
 * whole (every issue found, no false accusations) by the central validator.
 *
 * After the verdict: found issues get a green outline, false accusations a
 * red outline, missed issues a dashed red outline - color is never the only
 * signal (each state also carries an icon/text). No drag, no keyboard, wraps
 * at 360 width and 130% font scale, 48dp+ tap rows via padding.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { SpotTheIssueQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';

export function SpotTheIssueExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<SpotTheIssueQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  const locked = mode !== 'exam' && result !== null;

  const [selected, setSelected] = useState<string[]>(() => {
    const seeded = savedPayload?.chunkIds;
    return Array.isArray(seeded) ? seeded : [];
  });

  const toggle = (id: string) => {
    if (locked) return;
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
  };

  const submit = () => {
    if (locked) return;
    onSubmit({ chunkIds: selected });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.prompt}>{question.prompt}</Text>

      {/* The chunked message: wraps as a paragraph of tappable fragments */}
      <View style={styles.chunkFlow}>
        {question.chunks.map((chunk) => {
          const picked = selected.includes(chunk.id);
          const issue = chunk.isIssue;
          const found = Boolean(result) && issue && picked;
          const falseAlarm = Boolean(result) && !issue && picked;
          const missed = Boolean(result) && issue && !picked;
          const bg = found ? C.mint : falseAlarm || missed ? C.coral : picked ? C.yellow : C.surface;
          const border = found
            ? C.success
            : falseAlarm || missed
              ? C.danger
              : picked
                ? C.primary
                : C.outline;
          const borderStyle = missed ? 'dashed' : 'solid';
          return (
            <Pressable
              key={chunk.id}
              onPress={() => toggle(chunk.id)}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel={`Part: ${chunk.text}`}
              accessibilityHint={
                picked
                  ? 'Marked as a problem. Double-tap to unmark.'
                  : 'Double-tap to mark this part as a problem'
              }
              accessibilityState={{ selected: picked, disabled: locked }}
              style={({ pressed }) => [
                styles.chunk,
                { backgroundColor: bg, borderColor: border, borderStyle },
                pressed && !locked && styles.chunkPressed,
              ]}
            >
              <Text style={styles.chunkText}>{chunk.text}</Text>
              {found ? <Ionicons name="checkmark-circle" size={13} color={C.success} /> : null}
              {falseAlarm ? <Ionicons name="close-circle" size={13} color={C.danger} /> : null}
            </Pressable>
          );
        })}
      </View>

      {/* Live selection counter doubles as the screen-reader state summary */}
      <Text
        style={[styles.selectedHint, { color: C.textMuted }]}
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
      >
        {selected.length === 0
          ? 'Tap the parts that are problems.'
          : `${selected.length} part${selected.length === 1 ? '' : 's'} marked.`}
      </Text>

      <NeoButton
        label={mode === 'exam' ? examCtaLabel(selected.length > 0, false) : 'Check answers'}
        icon={mode === 'exam' ? 'save' : 'checkmark'}
        size="lg"
        fullWidth
        disabled={selected.length === 0}
        onPress={submit}
      />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    chunkFlow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    chunk: {
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      paddingHorizontal: 10,
      paddingVertical: 8,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 44,
      maxWidth: '100%',
    },
    chunkPressed: {
      opacity: 0.85,
    },
    chunkText: {
      fontFamily: FONT.semibold,
      fontSize: 15,
      lineHeight: 21,
      color: C.navy,
      flexShrink: 1,
    },
    selectedHint: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
    },
  });
