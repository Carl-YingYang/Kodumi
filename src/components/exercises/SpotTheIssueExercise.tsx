/**
 * SpotTheIssueExercise: a short message / ad / caption / plan (max 40 words)
 * split into tappable chunks that flow as a wrapping paragraph inside an
 * "under review" problem surface. The learner taps every problem part, then
 * checks; the tapped id set is graded as a whole (every issue found, no
 * false accusations) by the central validator.
 *
 * After the verdict: found issues get a green outline, false accusations a
 * red outline, missed issues a dashed red outline - color is never the only
 * signal (each state also carries an icon/text). No drag, no keyboard, wraps
 * at 360 width and 130% font scale, 48dp+ tap rows via padding.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { SpotTheIssueQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';
import { PressableScale } from './motion';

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
      {/* Prompt + live hint travel together (one gap, no negative margins) */}
      <View style={styles.promptBlock}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        {!locked ? (
          <Text
            style={[styles.selectedHint, { color: C.textMuted }]}
            accessibilityRole="text"
            accessibilityLiveRegion="polite"
          >
            {selected.length === 0
              ? 'Tap the parts of the message that are problems.'
              : `${selected.length} part${selected.length === 1 ? '' : 's'} marked. Tap a marked part to unmark it.`}
          </Text>
        ) : null}
      </View>

      {/* The problem surface under review: chunks wrap as tappable zones */}
      <View style={[styles.surface, { borderColor: C.outline, backgroundColor: C.background }]}>
        <View style={styles.surfaceHeader}>
          <Ionicons name="search" size={13} color={C.textMuted} />
          <Text style={styles.surfaceHeaderText}>MESSAGE UNDER REVIEW</Text>
        </View>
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
              <PressableScale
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
                style={[
                  styles.chunk,
                  { backgroundColor: bg, borderColor: border, borderStyle },
                ]}
              >
                <Text style={styles.chunkText}>{chunk.text}</Text>
                {found ? <Ionicons name="checkmark-circle" size={13} color={C.success} /> : null}
                {falseAlarm ? <Ionicons name="close-circle" size={13} color={C.danger} /> : null}
                {missed ? <Ionicons name="help-circle" size={13} color={C.danger} /> : null}
                {!locked && picked ? <Ionicons name="flag" size={13} color={C.primary} /> : null}
              </PressableScale>
            );
          })}
        </View>
      </View>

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
    promptBlock: {
      gap: 4,
    },
    surface: {
      borderWidth: 2,
      borderStyle: 'dashed',
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    surfaceHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    surfaceHeaderText: {
      fontFamily: FONT.extrabold,
      fontSize: 10.5,
      letterSpacing: 1,
      color: C.textMuted,
    },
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
