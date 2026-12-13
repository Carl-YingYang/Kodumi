/**
 * AllocateBudgetExercise renders the allocate_budget type.
 *
 * Visual metaphor: ENVELOPE budgeting — each category is an envelope card
 * with an accent-tinted header strip (mail badge + label + amount pill) and
 * an allocation bar (slider) below; a live total meter tracks the wallet.
 * Each category gets a slider (coarse) plus fine +/- steppers so any exact
 * amount within [0, total] is reachable. A live remaining-total indicator
 * shows how much is still unallocated; validity feedback on submit comes
 * from the standard answer check (ranges + sum within tolerance) surfaced
 * through the parent's FeedbackFooter.
 */

import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NeoButton } from '@/components/ui/NeoButton';
import { NeoSlider } from '@/components/ui/NeoSlider';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { AllocateBudgetQuestion } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';
import { PressableScale } from './motion';

/** Amounts are whole numbers (authoring contract uses integer money). */
function roundAmount(value: number): number {
  return Math.max(0, Math.round(value));
}

export function AllocateBudgetExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<AllocateBudgetQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  const currency = question.currencyLabel ?? '$';

  // categoryId -> allocated amount (0 default; the sum rule fails until the
  // learner actually distributes the total, so untouched categories are safe).
  const [allocation, setAllocation] = useState<Record<string, number>>(
    () => seedAllocation(question, savedPayload)
  );
  const locked = mode !== 'exam' && result !== null;

  const savedAllocation = savedPayload?.allocation ?? null;
  const answered = savedAllocation !== null && Object.keys(savedAllocation).length > 0;
  const dirty =
    mode === 'exam' &&
    savedAllocation !== null &&
    question.categories.some((c) => (allocation[c.id] ?? 0) !== (savedAllocation[c.id] ?? 0));

  const sum = question.categories.reduce((acc, c) => acc + (allocation[c.id] ?? 0), 0);
  const remaining = roundAmount(question.total - sum);
  const balanced = remaining === 0;
  // Negative remaining = overspent (shown in coral by the caller styles).
  const overBudget = remaining < 0;

  /** Accent rotation so every envelope reads as its own slot. */
  const envelopeAccents = [C.secondaryBlue, C.lavender, C.mint, C.yellow];

  const setAmount = (categoryId: string, value: number) => {
    if (locked) return;
    setAllocation((current) => ({ ...current, [categoryId]: Math.max(0, roundAmount(value)) }));
  };

  const adjust = (categoryId: string, delta: number, max: number) => {
    if (locked) return;
    setAllocation((current) => {
      const next = Math.max(0, Math.min(max, (current[categoryId] ?? 0) + delta));
      return { ...current, [categoryId]: next };
    });
  };

  const hint = !locked
    ? overBudget
      ? `Over budget by ${currency} ${Math.abs(remaining)} — reduce an envelope.`
      : balanced
        ? 'Fully allocated — check the budget when you are ready.'
        : `${currency} ${remaining} left to allocate — spread it across the envelopes.`
    : null;

  return (
    <View style={styles.container}>
      {/* Prompt + live hint travel together (one gap, no negative margins) */}
      <View style={styles.promptBlock}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        {hint ? (
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {hint}
          </Text>
        ) : null}
      </View>

      {/* Live total meter */}
      <View
        style={[
          styles.totalCard,
          { backgroundColor: balanced ? C.mint : overBudget ? C.coral : C.secondaryBlue, borderColor: C.outline },
        ]}
      >
        <View style={styles.totalRow}>
          <Ionicons name="wallet" size={16} color={C.navy} />
          <Text style={[styles.totalLabel, { color: C.navy }]}>
            {balanced ? 'Fully allocated' : overBudget ? 'Over budget' : 'Remaining to allocate'}
          </Text>
          <View style={[styles.remainingPill, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Text style={[styles.remainingText, { color: C.navy }]}>
              {currency} {Math.abs(remaining)}
            </Text>
          </View>
        </View>
        <Text style={[styles.totalMeta, { color: C.navy }]}>
          Budget: {currency} {question.total} · Allocated: {currency} {roundAmount(sum)}
        </Text>
      </View>

      {/* Envelope rows */}
      <View style={styles.rows}>
        {question.categories.map((category, index) => {
          const value = allocation[category.id] ?? 0;
          const sliderMax = Math.max(category.max ?? question.total, question.total === 0 ? 1 : question.total);
          return (
            <View
              key={category.id}
              style={[styles.categoryCard, { backgroundColor: C.surface, borderColor: C.outline }]}
            >
              <View
                style={[
                  styles.envelopeHeader,
                  { backgroundColor: envelopeAccents[index % envelopeAccents.length], borderColor: C.outline },
                ]}
              >
                <Ionicons name="mail" size={14} color={C.navy} />
                <Text style={[styles.categoryLabel, { color: C.navy }]} numberOfLines={1}>
                  {category.label}
                </Text>
                <View style={[styles.amountPill, { backgroundColor: C.surface, borderColor: C.outline }]}>
                  <Text style={[styles.amountText, { color: C.navy }]}>
                    {currency} {value}
                  </Text>
                </View>
              </View>
              {!locked ? (
                <NeoSlider
                  value={sliderMax === 0 ? 0 : value / sliderMax}
                  onChange={(fraction) => setAmount(category.id, fraction * sliderMax)}
                  label={`Allocate ${category.label}`}
                  disabled={locked}
                />
              ) : (
                <View style={styles.lockedTrack}>
                  <View
                    style={[
                      styles.lockedFill,
                      { backgroundColor: C.primary, width: `${Math.round((sliderMax === 0 ? 0 : value / sliderMax) * 100)}%` },
                    ]}
                  />
                </View>
              )}
              {!locked ? (
                <View style={styles.stepperRow}>
                  <PressableScale
                    onPress={() => adjust(category.id, -1, sliderMax)}
                    accessibilityRole="button"
                    accessibilityLabel={`Decrease ${category.label} by one`}
                    hitSlop={8}
                    style={[styles.stepperButton, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}
                  >
                    <Ionicons name="remove" size={16} color={C.navy} />
                  </PressableScale>
                  <PressableScale
                    onPress={() => adjust(category.id, 1, sliderMax)}
                    accessibilityRole="button"
                    accessibilityLabel={`Increase ${category.label} by one`}
                    hitSlop={8}
                    style={[styles.stepperButton, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}
                  >
                    <Ionicons name="add" size={16} color={C.navy} />
                  </PressableScale>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      {!locked ? (
        <NeoButton
          label={mode === 'exam' ? examCtaLabel(answered, dirty) : 'Check budget'}
          icon={mode === 'exam' ? 'save' : 'checkmark'}
          size="lg"
          fullWidth
          onPress={() => {
            const payload: Record<string, number> = {};
            for (const category of question.categories) {
              payload[category.id] = allocation[category.id] ?? 0;
            }
            onSubmit({ allocation: payload });
          }}
        />
      ) : null}
    </View>
  );
}

/** Seeds the allocation state from a saved submission (exam resume). */
function seedAllocation(
  question: AllocateBudgetQuestion,
  savedPayload: { allocation?: Record<string, number> } | undefined
): Record<string, number> {
  const base: Record<string, number> = {};
  for (const category of question.categories) {
    const saved = savedPayload?.allocation?.[category.id];
    base[category.id] = typeof saved === 'number' && Number.isFinite(saved) ? saved : 0;
  }
  return base;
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
    totalCard: {
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      padding: SPACING.lg,
      gap: SPACING.xs,
    },
    totalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    totalLabel: {
      flex: 1,
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    remainingPill: {
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 12,
      paddingVertical: 4,
    },
    remainingText: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    totalMeta: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      opacity: 0.75,
    },
    rows: {
      gap: SPACING.md,
    },
    categoryCard: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: SPACING.xs,
    },
    envelopeHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 6,
    },
    categoryLabel: {
      flex: 1,
      minWidth: 0,
      fontFamily: FONT.bold,
      fontSize: 14.5,
    },
    amountPill: {
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      paddingVertical: 3,
      minWidth: 64,
      alignItems: 'flex-end',
    },
    amountText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    lockedTrack: {
      height: 14,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      borderColor: C.outline,
      backgroundColor: C.secondaryBlue,
      overflow: 'hidden',
    },
    lockedFill: {
      height: '100%',
      borderRadius: RADIUS.pill,
    },
    stepperRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: SPACING.sm,
    },
    stepperButton: {
      width: 44,
      height: 44,
      borderRadius: 12,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
