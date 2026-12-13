/**
 * MatchPairsExercise (interactive coverage phase): tap a LEFT card, then its
 * matching RIGHT card to build the pairing. Tap-first by design — the
 * accessible path IS the primary path (no drag anywhere), targets are >= 44dp,
 * and there are no text inputs so the keyboard can never cover it.
 *
 * Resume-safe: internal state seeds from `savedPayload.pairs` (exam resume
 * and Previous/Next navigation). Submits `{ pairs: MatchPair[] }` once, in
 * LEFT order (validation requires one entry per left id).
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { MatchPair, MatchPairsQuestion } from '@/types';

export function MatchPairsExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<MatchPairsQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  const locked = mode !== 'exam' && result !== null;

  // leftId -> rightId, in question.left order for a stable display.
  const [matches, setMatches] = useState<Record<string, string>>(() => {
    const saved: Record<string, string> = {};
    for (const pair of savedPayload?.pairs ?? []) saved[pair.leftId] = pair.rightId;
    return saved;
  });
  const [pickedLeft, setPickedLeft] = useState<string | null>(null);

  const savedPairs = savedPayload?.pairs ?? null;
  const answered = savedPairs !== null && savedPairs.length === question.left.length;
  const dirty =
    mode === 'exam' &&
    savedPairs !== null &&
    question.left.some((l) => {
      const savedRight = savedPairs.find((p) => p.leftId === l.id)?.rightId;
      return savedRight !== matches[l.id];
    });

  const matchedRightIds = useMemo(() => new Set(Object.values(matches)), [matches]);
  const pairedCount = Object.keys(matches).length;
  const complete = pairedCount === question.left.length;

  const submit = () => {
    if (locked || !complete) return;
    const payload: MatchPair[] = question.left.map((l) => ({ leftId: l.id, rightId: matches[l.id] }));
    onSubmit({ pairs: payload });
  };

  const tapLeft = (leftId: string) => {
    if (locked) return;
    if (pickedLeft === leftId) {
      setPickedLeft(null);
      return;
    }
    setPickedLeft(leftId);
  };

  const tapRight = (rightId: string) => {
    if (locked) return;
    if (pickedLeft === null) return;
    // A right card belongs to at most ONE left card: re-tapping an already-
    // used response is ignored (the duplicate-match bug). To move it, clear
    // the pairing on the left card first. Re-tapping the picked left's own
    // current right card stays a harmless no-op.
    if (matchedRightIds.has(rightId) && matches[pickedLeft] !== rightId) return;
    setMatches((prev) => ({ ...prev, [pickedLeft]: rightId }));
    setPickedLeft(null);
  };

  const clearPair = (leftId: string) => {
    if (locked) return;
    setMatches((prev) => {
      const next = { ...prev };
      delete next[leftId];
      return next;
    });
    setPickedLeft(null);
  };

  const rightTextOf = (rightId: string) => question.right.find((r) => r.id === rightId)?.text ?? '';

  return (
    <View style={styles.container}>
      <Text style={styles.prompt}>{question.prompt}</Text>
      {!locked ? (
        <Text style={styles.hint}>
          {pickedLeft !== null
            ? 'Now tap the matching card on the right.'
            : `Tap a card on the left, then its match on the right. ${pairedCount}/${question.left.length} matched.`}
        </Text>
      ) : null}

      <View style={styles.board}>
        {/* Left cards */}
        <View style={styles.column}>
          {question.left.map((l) => {
            const matched = matches[l.id] !== undefined;
            const picked = pickedLeft === l.id;
            return (
              <Pressable
                key={l.id}
                onPress={() => tapLeft(l.id)}
                disabled={locked}
                accessibilityRole="button"
                accessibilityLabel={`Situation: ${l.text}${matched ? '. Matched.' : picked ? '. Picked.' : ''}`}
                accessibilityState={{ disabled: locked, selected: picked }}
                style={[
                  styles.card,
                  { backgroundColor: picked ? C.secondaryBlue : matched ? C.lockedBg : C.surface, borderColor: picked ? C.primary : C.outline },
                ]}
              >
                <Text style={styles.cardText}>{l.text}</Text>
                {matched ? (
                  <Pressable
                    onPress={() => clearPair(l.id)}
                    disabled={locked}
                    accessibilityRole="button"
                    accessibilityLabel={`Clear the match for ${l.text}`}
                    hitSlop={10}
                    style={styles.clearChip}
                  >
                    <Ionicons name="close" size={12} color={C.textMuted} />
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {/* Right cards */}
        <View style={styles.column}>
          {question.right.map((r) => {
            const used = matchedRightIds.has(r.id);
            // While a left card is picked, unused responses are the live
            // targets; used ones dim further so the choice set is obvious.
            const isTarget = pickedLeft !== null && !used;
            return (
              <Pressable
                key={r.id}
                onPress={() => tapRight(r.id)}
                disabled={locked || pickedLeft === null || used}
                accessibilityRole="button"
                accessibilityLabel={`Response: ${r.text}${used ? '. Already matched to another card. Clear that card first.' : ''}`}
                accessibilityState={{ disabled: locked || pickedLeft === null || used, selected: used }}
                style={({ pressed }) => [
                  styles.card,
                  { backgroundColor: used ? C.lockedBg : C.surface, borderColor: used ? C.gold : C.outline, opacity: used && pickedLeft !== null ? 0.55 : 1 },
                  isTarget && pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.cardText, { opacity: used ? 0.75 : 1 }]}>{r.text}</Text>
                {used ? (
                  <View style={[styles.clearChip, { borderColor: C.gold }]} pointerEvents="none">
                    <Ionicons name="checkmark" size={12} color={C.gold} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Built pairs summary (also the screen-reader friendly transcript) */}
      {pairedCount > 0 ? (
        <View style={styles.pairSummary}>
          {question.left.filter((l) => matches[l.id] !== undefined).map((l) => (
            <Text key={l.id} style={styles.pairLine}>
              {l.text} → {rightTextOf(matches[l.id])}
            </Text>
          ))}
        </View>
      ) : null}

      {mode === 'exam' ? (
        <Pressable
          onPress={submit}
          disabled={locked || !complete}
          accessibilityRole="button"
          accessibilityLabel={examCtaLabel(answered, dirty)}
          accessibilityState={{ disabled: locked || !complete }}
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: complete ? C.primary : C.disabledBg, borderColor: C.outline },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.ctaText, { color: complete ? C.onFill : C.textFaint }]} numberOfLines={1}>
            {examCtaLabel(answered, dirty)}
          </Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={submit}
          disabled={locked || !complete}
          accessibilityRole="button"
          accessibilityLabel={locked ? 'Answer submitted' : 'Check the matches'}
          accessibilityState={{ disabled: locked || !complete }}
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: complete ? C.primary : C.disabledBg, borderColor: C.outline },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.ctaText, { color: complete ? C.onFill : C.textFaint }]} numberOfLines={1}>
            {locked ? 'Answer submitted' : 'Check the matches'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    hint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
      marginTop: -SPACING.sm,
    },
    board: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    column: {
      flex: 1,
      gap: SPACING.sm,
      minWidth: 0,
    },
    card: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.sm,
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
    },
    cardText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      lineHeight: 17,
      flex: 1,
      minWidth: 0,
      color: C.navy,
    },
    clearChip: {
      width: 22,
      height: 22,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: C.outline,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: C.surface,
      marginLeft: 6,
    },
    pairSummary: {
      gap: 3,
    },
    pairLine: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      color: C.textMuted,
    },
    cta: {
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      minHeight: 46,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: SPACING.md,
    },
    ctaText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
  });
