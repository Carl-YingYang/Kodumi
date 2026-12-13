/**
 * SwipeCardsExercise: 5-6 short statements classified one by one between two
 * big always-visible buttons (True/False, Good/Bad, Needs/Wants...).
 *
 * Visual metaphor: a CARD DECK — deck edges peek above the active statement
 * card, which carries left/right swipe-direction badges so every verdict has
 * a visible destination. Buttons are the PRIMARY input (spec: no drag
 * required). Pressing a button records the verdict and the card slides off
 * in that direction (reanimated, reduced-motion aware: static swap instead).
 * Every verdict is final for the attempt; once all cards are classified the
 * central validator grades the whole set in one submission (`cardVerdicts`).
 *
 * Resume-safe: verdicts recorded so far live in the internal state and seed
 * from a saved payload. Fix-loop and lesson flows both grade the full set.
 */
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  runOnJS,
  useReducedMotion,
} from 'react-native-reanimated';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { SwipeCardsQuestion } from '@/types';

import { makeExerciseStyles, type ExerciseProps } from './shared';
import { PopIn, PressableScale } from './motion';

export function SwipeCardsExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<SwipeCardsQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  const reducedMotion = useReducedMotion();
  const locked = mode !== 'exam' && result !== null;

  /** cardId -> verdict (true = rightLabel side). Seeded for resume. */
  const [verdicts, setVerdicts] = useState<Record<string, boolean>>(() => {
    const seeded: Record<string, boolean> = {};
    for (const entry of savedPayload?.cardVerdicts ?? []) {
      seeded[entry.cardId] = entry.verdict;
    }
    return seeded;
  });
  /** Index of the card currently being classified. */
  const [cursor, setCursor] = useState(() => {
    const answered = savedPayload?.cardVerdicts?.length ?? 0;
    return Math.min(answered, question.cards.length - 1);
  });
  /** Guard against double-taps racing the slide animation. */
  const animatingRef = useRef(false);

  const slideX = useSharedValue(0);
  const slideOpacity = useSharedValue(1);

  const submitted = verdictsCount(verdicts) >= question.cards.length;
  const card = question.cards[Math.min(cursor, question.cards.length - 1)];
  const cardVerdict = verdicts[card?.id ?? ''];

  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slideX.value }],
    opacity: slideOpacity.value,
  }));

  /** Records a verdict, animates the card off, advances (or enables Check). */
  const classify = (verdict: boolean) => {
    if (locked || !card || animatingRef.current) return;
    const next = { ...verdicts, [card.id]: verdict };
    setVerdicts(next);
    const isLastCard = verdictsCount(next) >= question.cards.length;
    const advance = () => {
      animatingRef.current = false;
      // eslint-disable-next-line react-hooks/immutability -- shared value write (reanimated API): reset the slide for the next card.
      slideX.value = 0;
      // eslint-disable-next-line react-hooks/immutability -- shared value write (reanimated API).
      slideOpacity.value = 1;
      setCursor((c) => Math.min(question.cards.length - 1, c + 1));
    };
    if (reducedMotion) {
      advance();
      return;
    }
    animatingRef.current = true;
    slideX.value = withTiming(verdict ? 160 : -160, { duration: 180 }, () => {
      runOnJS(advance)();
    });
    slideOpacity.value = withTiming(0, { duration: 140 });
    void isLastCard;
  };

  const submit = () => {
    if (locked || verdictsCount(verdicts) < question.cards.length) return;
    onSubmit({
      cardVerdicts: question.cards.map((c) => ({ cardId: c.id, verdict: Boolean(verdicts[c.id]) })),
    });
  };

  // All cards classified: show the completed stack + Check (or, once graded,
  // the per-card verdict colors).
  if (submitted) {
    return (
      <View style={styles.container}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        <View style={styles.summaryList}>
          {question.cards.map((c) => {
            const verdict = verdicts[c.id];
            const verdictText = verdict ? question.rightLabel : question.leftLabel;
            const isRight = verdict === c.correct;
            const state = !result ? 'idle' : isRight ? 'correct' : 'wrong';
            return (
              <View
                key={c.id}
                style={[
                  styles.summaryRow,
                  {
                    backgroundColor:
                      state === 'correct' ? C.mint : state === 'wrong' ? C.coral : C.surface,
                    borderColor:
                      state === 'correct' ? C.success : state === 'wrong' ? C.danger : C.outline,
                  },
                ]}
                accessibilityRole="text"
                accessibilityLabel={`${verdictText}: ${c.text}`}
              >
                <Ionicons
                  name={
                    state === 'correct'
                      ? 'checkmark-circle'
                      : state === 'wrong'
                        ? 'close-circle'
                        : verdict
                          ? 'arrow-forward'
                          : 'arrow-back'
                  }
                  size={16}
                  color={state === 'correct' ? C.success : state === 'wrong' ? C.danger : C.textMuted}
                />
                <Text style={styles.summaryText}>{c.text}</Text>
                <Text
                  style={[
                    styles.summaryVerdict,
                    { color: state === 'wrong' ? C.danger : C.navy },
                  ]}
                >
                  {verdictText}
                </Text>
              </View>
            );
          })}
        </View>
        {!locked ? (
          <NeoButton
            label="Check answers"
            icon="checkmark"
            size="lg"
            fullWidth
            onPress={submit}
          />
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Prompt + live hint travel together (one gap, no negative margins) */}
      <View style={styles.promptBlock}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        {!locked ? (
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            Read the card, then tap the verdict button for your answer.
          </Text>
        ) : null}
      </View>

      <View style={styles.counterRow}>
        <View
          style={[styles.counterChip, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}
          accessibilityRole="text"
          accessibilityLabel={`Card ${cursor + 1} of ${question.cards.length}`}
        >
          <Text style={styles.counterText}>
            {cursor + 1} of {question.cards.length}
          </Text>
        </View>
        <View style={styles.progressDots}>
          {question.cards.map((c, index) => (
            <View
              key={c.id}
              style={[
                styles.dot,
                {
                  backgroundColor:
                    verdicts[c.id] !== undefined
                      ? C.success
                      : index === cursor
                        ? C.primary
                        : C.disabledBg,
                  borderColor: C.outline,
                },
              ]}
            />
          ))}
        </View>
      </View>

      {/* Card deck: edges of the cards still to come peek above the active card */}
      <View style={styles.deck}>
        <View style={[styles.deckEdge, { width: '84%', backgroundColor: C.lockedBg, borderColor: C.outline }]} />
        <View style={[styles.deckEdge, { width: '92%', backgroundColor: C.surface, borderColor: C.outline }]} />
        {/* THE statement card */}
        <Animated.View
          style={[
            styles.statementCard,
            { backgroundColor: C.secondaryBlue, borderColor: C.outline },
            slideStyle,
          ]}
        >
          <PopIn key={card?.id ?? 'card'} from={0.9}>
            <View style={styles.cardContent}>
              <Text style={styles.statementText}>{card?.text ?? ''}</Text>
              {cardVerdict !== undefined && !locked ? (
                <Text style={[styles.statementHint, { color: C.navy }]}>
                  You said: {cardVerdict ? question.rightLabel : question.leftLabel}
                </Text>
              ) : null}
              {/* Swipe direction badges: where each verdict sends this card */}
              <View style={styles.directionRow}>
                <View style={[styles.directionBadge, { backgroundColor: C.surface, borderColor: C.outline }]}>
                  <Ionicons name="arrow-back" size={12} color={C.textMuted} />
                  <Text style={[styles.directionText, { color: C.textMuted }]} numberOfLines={1}>
                    {question.leftLabel}
                  </Text>
                </View>
                <View style={[styles.directionBadge, { backgroundColor: C.surface, borderColor: C.outline }]}>
                  <Text style={[styles.directionText, { color: C.textMuted }]} numberOfLines={1}>
                    {question.rightLabel}
                  </Text>
                  <Ionicons name="arrow-forward" size={12} color={C.textMuted} />
                </View>
              </View>
            </View>
          </PopIn>
        </Animated.View>
      </View>

      {/* Always-visible classification buttons (the primary input) */}
      <View style={styles.buttonsRow}>
        {([false, true] as const).map((verdict) => {
          const isRight = verdict;
          const label = isRight ? question.rightLabel : question.leftLabel;
          const reveal = Boolean(result) && cardVerdict !== undefined;
          const thisCardCorrect = card ? card.correct : false;
          const isCorrectPick = reveal && verdict === thisCardCorrect;
          const isWrongPick = reveal && cardVerdict === verdict && verdict !== thisCardCorrect;
          const bg = isCorrectPick ? C.mint : isWrongPick ? C.coral : C.surface;
          const border = isCorrectPick ? C.success : isWrongPick ? C.danger : C.outline;
          return (
            <PressableScale
              key={label}
              onPress={() => classify(verdict)}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel={`Classify as ${label}`}
              accessibilityState={{ disabled: locked }}
              style={[
                styles.classifyButton,
                { backgroundColor: bg, borderColor: border },
              ]}
            >
              <Ionicons
                name={isRight ? 'arrow-forward' : 'arrow-back'}
                size={18}
                color={isWrongPick ? C.danger : C.primary}
              />
              <Text style={styles.classifyText}>{label}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

function verdictsCount(verdicts: Record<string, boolean>): number {
  return Object.keys(verdicts).length;
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    promptBlock: {
      gap: 4,
    },
    hint: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      color: C.textMuted,
    },
    counterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    counterChip: {
      borderWidth: 2,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 4,
    },
    counterText: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
      color: C.navy,
    },
    progressDots: {
      flexDirection: 'row',
      gap: 5,
      flexWrap: 'wrap',
    },
    dot: {
      width: 11,
      height: 11,
      borderRadius: 6,
      borderWidth: 2,
    },
    deck: {
      alignItems: 'center',
    },
    deckEdge: {
      height: 10,
      borderTopLeftRadius: RADIUS.sm,
      borderTopRightRadius: RADIUS.sm,
      borderWidth: 2,
      borderBottomWidth: 0,
    },
    statementCard: {
      alignSelf: 'stretch',
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
    },
    cardContent: {
      gap: 8,
    },
    statementText: {
      fontFamily: FONT.bold,
      fontSize: 17,
      lineHeight: 25,
      color: C.navy,
    },
    statementHint: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      opacity: 0.75,
    },
    directionRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: SPACING.sm,
    },
    directionBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 3,
      flexGrow: 1,
      justifyContent: 'center',
    },
    directionText: {
      fontFamily: FONT.bold,
      fontSize: 11,
      flexShrink: 1,
    },
    buttonsRow: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    classifyButton: {
      flex: 1,
      minHeight: 56,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: SPACING.sm,
    },
    classifyText: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      color: C.navy,
      flexShrink: 1,
    },
    summaryList: {
      gap: SPACING.sm,
    },
    summaryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    summaryText: {
      fontFamily: FONT.semibold,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.navy,
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
    },
    summaryVerdict: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
      flexShrink: 0,
    },
  });
