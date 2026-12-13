/**
 * SetupFlow: the fast first-run personalization - THREE questions, skippable,
 * back-able, under 30 seconds. Replaces the generic slide wall as the very
 * first thing a new learner sees.
 *
 *  1. "What do you want to learn?"  - Money / Business / Creative skills /
 *     Tech and AI / Coding
 *  2. "How much time per day?"      - 5 / 10 / 15 minutes
 *  3. "What is your level?"         - Brand new / Some experience
 *
 * The answers are applied by the tutorial route (goal XP + first course via
 * the pure recommender); this component only collects them. The equipped
 * companion (Kodumi before anything is equipped) watches from the corner.
 * Every option is a 56dp+ tap row, everything wraps at 360 width and 130%
 * font scale, and the hardware back steps back a question (never traps).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { CompanionMascot } from '@/components/characters/CompanionMascot';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { SetupInterest, SetupLevel, SetupMinutes } from '@/features/onboarding/recommender';

export interface SetupFlowProps {
  /** Called with the collected answers when the learner finishes question 3. */
  onDone: (answers: { interest: SetupInterest; minutesPerDay: SetupMinutes; level: SetupLevel }) => void;
  /** Called when the learner skips the setup (never blocks first launch). */
  onSkip: () => void;
}

interface OptionRow<T> {
  value: T;
  label: string;
  hint: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const INTEREST_OPTIONS: OptionRow<SetupInterest>[] = [
  { value: 'money', label: 'Money', hint: 'Budgets, saving, debt', icon: 'wallet' },
  { value: 'business', label: 'Business', hint: 'Projects, selling, clients', icon: 'briefcase' },
  { value: 'creative', label: 'Creative skills', hint: 'Design, photos, video', icon: 'color-palette' },
  { value: 'tech-ai', label: 'Tech and AI', hint: 'AI tools for work', icon: 'sparkles' },
  { value: 'coding', label: 'Coding', hint: 'Python step by step', icon: 'code-slash' },
];

const MINUTE_OPTIONS: OptionRow<SetupMinutes>[] = [
  { value: 5, label: '5 minutes', hint: 'Quick daily habit', icon: 'time' },
  { value: 10, label: '10 minutes', hint: 'One short lesson', icon: 'timer' },
  { value: 15, label: '15 minutes', hint: 'A bit faster', icon: 'speedometer' },
];

const LEVEL_OPTIONS: OptionRow<SetupLevel>[] = [
  { value: 'brand-new', label: 'Brand new', hint: 'Start from zero', icon: 'rocket' },
  { value: 'some-experience', label: 'Some experience', hint: 'I know the basics', icon: 'school' },
];

const QUESTIONS = ['What do you want to learn?', 'How much time per day?', 'What is your level?'];

export function SetupFlow({ onDone, onSkip }: SetupFlowProps) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [step, setStep] = useState(0);
  const [interest, setInterest] = useState<SetupInterest | null>(null);
  const [minutesPerDay, setMinutesPerDay] = useState<SetupMinutes | null>(null);
  const [level, setLevel] = useState<SetupLevel | null>(null);

  // Android hardware back steps a question back; from question 1 it opens the
  // skip path so nobody gets trapped.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step > 0) {
        setStep((s) => s - 1);
        return true;
      }
      onSkip();
      return true;
    });
    return () => sub.remove();
  }, [step, onSkip]);

  const options = step === 0 ? INTEREST_OPTIONS : step === 1 ? MINUTE_OPTIONS : LEVEL_OPTIONS;
  const currentValue =
    step === 0 ? interest : step === 1 ? minutesPerDay : level;
  const setValue = useCallback(
    (value: SetupInterest | SetupMinutes | SetupLevel) => {
      if (step === 0) setInterest(value as SetupInterest);
      else if (step === 1) setMinutesPerDay(value as SetupMinutes);
      else setLevel(value as SetupLevel);
    },
    [step],
  );

  const canContinue =
    (step === 0 && interest !== null) ||
    (step === 1 && minutesPerDay !== null) ||
    (step === 2 && level !== null);

  const handleContinue = useCallback(() => {
    if (!canContinue) return;
    if (step < 2) {
      setStep((s) => s + 1);
      return;
    }
    if (interest !== null && minutesPerDay !== null && level !== null) {
      onDone({ interest, minutesPerDay, level });
    }
  }, [canContinue, step, interest, minutesPerDay, level, onDone]);

  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: insets.bottom + SPACING.lg },
      ]}
    >
      {/* Header: step count + skip */}
      <View style={styles.header}>
        <Text style={styles.stepText}>
          Question {step + 1} of 3
        </Text>
        <Pressable
          onPress={onSkip}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Skip setup"
          style={({ pressed }) => [styles.skipButton, pressed && styles.skipPressed]}
        >
          <Text style={[styles.skipText, { color: C.primary }]}>Skip</Text>
        </Pressable>
      </View>

      {/* Question + options */}
      <View style={styles.body}>
        <Text style={[styles.question, { color: C.navy }]}>{QUESTIONS[step]}</Text>
        <CompanionMascot size={72} state="idle" animate={false} style={styles.mascot} />

        <View style={styles.options}>
          {options.map((option) => {
            const selected = currentValue === option.value;
            return (
              <Pressable
                key={String(option.value)}
                onPress={() => setValue(option.value)}
                accessibilityRole="button"
                accessibilityLabel={`${option.label}. ${option.hint}`}
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.optionRow,
                  {
                    backgroundColor: selected ? C.secondaryBlue : C.surface,
                    borderColor: selected ? C.primary : C.outline,
                  },
                  pressed && styles.optionPressed,
                ]}
              >
                <View
                  style={[styles.optionIcon, { backgroundColor: C.surface, borderColor: C.outline }]}
                >
                  <Ionicons name={option.icon} size={20} color={C.primary} />
                </View>
                <View style={styles.optionText}>
                  <Text style={[styles.optionLabel, { color: C.navy }]}>{option.label}</Text>
                  <Text style={[styles.optionHint, { color: C.textMuted }]}>{option.hint}</Text>
                </View>
                <Ionicons
                  name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={selected ? C.success : C.textFaint}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Back + Continue */}
      <View style={styles.controls}>
        {step > 0 ? (
          <NeoButton
            label="Back"
            icon="chevron-back"
            variant="secondary"
            onPress={() => setStep((s) => Math.max(0, s - 1))}
            style={{ flex: 1 }}
          />
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <NeoButton
          label={step === 2 ? 'Set me up' : 'Continue'}
          icon="arrow-forward"
          disabled={!canContinue}
          onPress={handleContinue}
          style={{ flex: 2 }}
        />
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 40,
    },
    stepText: {
      fontFamily: FONT.bold,
      fontSize: 13,
      color: C.textMuted,
    },
    skipButton: {
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: RADIUS.sm,
      minHeight: 40,
      justifyContent: 'center',
    },
    skipPressed: {
      backgroundColor: C.secondaryBlue,
    },
    skipText: {
      fontFamily: FONT.bold,
      fontSize: 14,
    },
    body: {
      flex: 1,
      gap: SPACING.md,
    },
    question: {
      fontFamily: FONT.extrabold,
      fontSize: 22,
      lineHeight: 30,
    },
    mascot: {
      alignSelf: 'flex-end',
      transform: [{ translateY: -8 }],
    },
    options: {
      gap: SPACING.sm,
    },
    optionRow: {
      minHeight: 60,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    optionPressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    optionIcon: {
      width: 40,
      height: 40,
      borderRadius: 12,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    optionText: {
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
      gap: 1,
    },
    optionLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    optionHint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 16,
    },
    controls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      minHeight: 48,
    },
  });
