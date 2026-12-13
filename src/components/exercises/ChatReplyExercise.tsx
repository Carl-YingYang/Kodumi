/**
 * ChatReplyExercise: a mini conversation rendered as chat bubbles.
 *
 * Flow (practice):
 *  - 1-3 incoming bubbles set up the situation (customer / client / teammate).
 *  - The learner taps a reply. A workable reply advances the conversation
 *    (and submits when there is no follow-up turn); an unworkable one gets a
 *    gentle inline nudge ("That could upset the customer - try another") and
 *    can be re-picked. Turn 1 is GUIDED: it never grades the question.
 *  - With a follow-up turn, the second pick IS the graded moment: one
 *    submission carrying both reply ids, validated centrally
 *    (answerValidation.checkAnswer). A wrong follow-up grades the question
 *    wrong and the FeedbackFooter shows the model conversation.
 *
 * Exam mode: exam pools never contain chat_reply; as a safe fallback the
 * component degrades to plain multiple-choice semantics (single Check).
 *
 * Accessibility: bubbles are labeled buttons (48dp+ rows), the nudge is
 * announced, no drag, no keyboard, wraps at 360 width and 130% font scale.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { Answer, ChatReplyQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';

export function ChatReplyExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<ChatReplyQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  const locked = mode !== 'exam' && result !== null;

  // Resume support: seed the conversation state from a saved submission.
  const [turnOneId, setTurnOneId] = useState<string | null>(savedPayload?.answerId ?? null);
  const [followUpId, setFollowUpId] = useState<string | null>(
    savedPayload?.followUpAnswerId ?? null,
  );
  /** Last unworkable turn-1 pick (drives the inline nudge). */
  const [nudgeId, setNudgeId] = useState<string | null>(null);

  const followUp = question.followUp ?? null;

  // Exam fallback: single-choice semantics (never reachable from exam pools).
  if (mode === 'exam') {
    const savedAnswerId = savedPayload?.answerId ?? null;
    const dirty = turnOneId !== savedAnswerId;
    return (
      <View style={styles.container}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        <View style={styles.chatArea}>
          {question.messages.map((message, index) => (
            <View key={index} style={styles.bubbleWrap}>
              <Text style={styles.bubbleFrom}>{message.from}</Text>
              <View style={[styles.bubbleThem, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
                <Text style={styles.bubbleText}>{message.text}</Text>
              </View>
            </View>
          ))}
        </View>
        <View style={styles.optionsList}>
          {question.options.map((option, index) => {
            const selected = turnOneId === option.id;
            return (
              <Pressable
                key={option.id}
                onPress={() => setTurnOneId(option.id)}
                accessibilityRole="button"
                accessibilityLabel={`Reply option ${index + 1}: ${option.text}`}
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.replyOption,
                  { backgroundColor: C.surface, borderColor: selected ? C.primary : C.outline },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.replyText}>{option.text}</Text>
              </Pressable>
            );
          })}
        </View>
        <NeoButton
          label={examCtaLabel(savedAnswerId !== null, dirty)}
          icon="save"
          size="lg"
          fullWidth
          disabled={turnOneId === null}
          onPress={() => turnOneId !== null && onSubmit({ answerId: turnOneId })}
        />
      </View>
    );
  }

  /** Turn-1 tap. No follow-up: the pick IS the graded answer (submits now).
   *  With a follow-up: guided - unworkable replies nudge and re-pick. */
  const pickTurnOne = (option: Answer) => {
    if (locked || turnOneId !== null) return;
    if (!followUp) {
      // Single-turn conversation: first pick is graded, no re-picks.
      setTurnOneId(option.id);
      onSubmit({ answerId: option.id });
      return;
    }
    if (option.id === question.correctAnswerId) {
      setNudgeId(null);
      setTurnOneId(option.id);
    } else {
      setNudgeId(option.id);
    }
  };

  const pickFollowUp = (option: Answer) => {
    if (locked || !followUp || turnOneId === null || followUpId !== null) return;
    setFollowUpId(option.id);
    onSubmit({ answerId: turnOneId, followUpAnswerId: option.id });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.prompt}>{question.prompt}</Text>

      {/* Incoming bubbles */}
      <View style={styles.chatArea}>
        {question.messages.map((message, index) => (
          <View key={index} style={styles.bubbleWrap}>
            <Text style={styles.bubbleFrom}>{message.from}</Text>
            <View style={[styles.bubbleThem, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
              <Text style={styles.bubbleText}>{message.text}</Text>
            </View>
          </View>
        ))}

        {/* The learner's working reply (after turn 1 settles) */}
        {turnOneId ? (
          <View style={styles.bubbleWrapRight}>
            <View style={[styles.bubbleYou, { backgroundColor: C.mint, borderColor: C.success }]}>
              <Text style={styles.bubbleText}>
                {question.options.find((a) => a.id === turnOneId)?.text ?? ''}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Follow-up incoming bubble + graded options */}
        {followUp && turnOneId ? (
          <>
            {followUpId === null ? (
              <View style={styles.bubbleWrap}>
                <View style={[styles.bubbleThem, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
                  <Text style={styles.bubbleText}>One more reply, please.</Text>
                </View>
              </View>
            ) : null}
            <View style={styles.optionsList}>
              {followUp.options.map((option, index) => {
                const isPicked = followUpId === option.id;
                const showCorrect = locked && option.id === followUp.correctAnswerId;
                const showWrong = locked && isPicked && option.id !== followUp.correctAnswerId;
                const bg = showCorrect ? C.mint : showWrong ? C.coral : isPicked ? C.primary : C.surface;
                const border = showCorrect ? C.success : showWrong ? C.danger : isPicked ? C.primary : C.outline;
                return (
                  <Pressable
                    key={option.id}
                    onPress={() => pickFollowUp(option)}
                    disabled={locked || followUpId !== null}
                    accessibilityRole="button"
                    accessibilityLabel={`Second reply option ${index + 1}: ${option.text}`}
                    accessibilityState={{ disabled: locked, selected: isPicked }}
                    style={({ pressed }) => [
                      styles.replyOption,
                      { backgroundColor: bg, borderColor: border },
                      pressed && !locked && styles.pressed,
                    ]}
                  >
                    <Text style={styles.replyText}>{option.text}</Text>
                    {showCorrect ? <Ionicons name="checkmark-circle" size={18} color={C.success} /> : null}
                    {showWrong ? <Ionicons name="close-circle" size={18} color={C.danger} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
      </View>

      {/* Turn-1 options (single-turn conversations submit on pick; with a
          follow-up, wrong picks nudge inline and can be re-picked). */}
      {turnOneId === null ? (
        <View style={styles.optionsList}>
          {question.options.map((option, index) => {
            const nudged = nudgeId === option.id;
            return (
              <Pressable
                key={option.id}
                onPress={() => pickTurnOne(option)}
                disabled={locked}
                accessibilityRole="button"
                accessibilityLabel={`Reply option ${index + 1}: ${option.text}`}
                accessibilityState={{ disabled: locked }}
                style={({ pressed }) => [
                  styles.replyOption,
                  { backgroundColor: C.surface, borderColor: nudged ? C.danger : C.outline },
                  pressed && !locked && styles.pressed,
                ]}
              >
                <Ionicons
                  name={nudged ? 'sad' : 'chatbubble-ellipses'}
                  size={18}
                  color={nudged ? C.danger : C.primary}
                />
                <Text style={styles.replyText}>{option.text}</Text>
              </Pressable>
            );
          })}
          {nudgeId ? (
            <View
              style={styles.nudge}
              accessibilityRole="text"
              accessibilityLiveRegion="polite"
            >
              <Ionicons name="alert-circle" size={15} color={C.danger} />
              <Text style={[styles.nudgeText, { color: C.danger }]}>
                {question.consequences?.[nudgeId] ??
                  'That reply could upset them - try another one.'}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    chatArea: {
      gap: SPACING.md,
    },
    bubbleWrap: {
      alignSelf: 'flex-start',
      maxWidth: '92%',
      gap: 3,
    },
    bubbleWrapRight: {
      alignSelf: 'flex-end',
      maxWidth: '92%',
    },
    bubbleFrom: {
      fontFamily: FONT.bold,
      fontSize: 12,
      color: C.textMuted,
      marginLeft: 4,
    },
    bubbleThem: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      borderBottomLeftRadius: 4,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    bubbleYou: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      borderBottomRightRadius: 4,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    bubbleText: {
      fontFamily: FONT.semibold,
      fontSize: 14.5,
      lineHeight: 21,
      color: C.navy,
      flexShrink: 1,
    },
    optionsList: {
      gap: SPACING.sm,
    },
    replyOption: {
      minHeight: 52,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    replyText: {
      fontFamily: FONT.semibold,
      fontSize: 14.5,
      lineHeight: 20,
      color: C.navy,
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
    },
    nudge: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 6,
      paddingVertical: SPACING.xs,
    },
    nudgeText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      flex: 1,
      flexShrink: 1,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
  });
