/**
 * TraceCodeExercise: guided execution walkthrough (trace_code).
 *
 * The learner steps through the execution one line at a time: the executing
 * line is highlighted, the variable state and console output of the current
 * step are shown, and a short explanation narrates the step. Finishing the
 * walk submits the exercise (practice) or saves the answer (exam).
 */

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CodeBlock } from '@/components/ui/CodeBlock';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoCard } from '@/components/ui/primitives';
import { COLORS, FONT, SPACING } from '@/constants/theme';
import type { TraceCodeQuestion } from '@/types';

import { examCtaLabel, STEP_LABEL, exerciseStyles, type ExerciseProps } from './shared';

export function TraceCodeExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<TraceCodeQuestion>) {
  const steps = question.steps;
  const totalSteps = steps.length;
  // A traced attempt is restored parked on the final step.
  const [stepIndex, setStepIndex] = useState(() =>
    savedPayload?.typed === '__traced__' && totalSteps > 0 ? totalSteps - 1 : 0
  );
  const locked = mode !== 'exam' && result !== null;

  const answered = savedPayload?.typed === '__traced__';
  const safeIndex = totalSteps > 0 ? Math.min(stepIndex, totalSteps - 1) : 0;
  const step = totalSteps > 0 ? steps[safeIndex] : null;
  const atLast = totalSteps > 0 && safeIndex >= totalSteps - 1;
  const variableNames = step ? Object.keys(step.variables) : [];

  return (
    <View style={exerciseStyles.container}>
      <Text style={exerciseStyles.prompt}>{question.prompt}</Text>

      <CodeBlock
        code={question.code}
        tag="trace"
        lineNumbers
        highlightLine={step ? step.line : undefined}
        style={exerciseStyles.codeSpacing}
      />

      {step ? (
        <>
          <NeoCard style={exerciseStyles.noteCard}>
            <Text style={exerciseStyles.sectionLabel}>Variables</Text>
            {variableNames.length > 0 ? (
              <View style={styles.variableList}>
                {variableNames.map((name) => (
                  <View key={name} style={styles.variableRow}>
                    <Text style={exerciseStyles.monoBold}>{name}</Text>
                    <Text style={styles.variableEquals}>=</Text>
                    <View style={styles.variableValue}>
                      <Text style={exerciseStyles.mono}>{step.variables[name]}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={exerciseStyles.caption}>No variables yet</Text>
            )}
          </NeoCard>

          <NeoCard bg={COLORS.secondaryBlue} style={exerciseStyles.noteCard}>
            <Text style={exerciseStyles.sectionLabel}>Output</Text>
            {step.output ? (
              <Text style={styles.outputText}>{step.output}</Text>
            ) : (
              <Text style={exerciseStyles.caption}>(nothing printed yet)</Text>
            )}
          </NeoCard>

          <NeoCard bg={COLORS.yellow} style={exerciseStyles.noteCard}>
            <Text style={exerciseStyles.noteText}>{step.explanation}</Text>
          </NeoCard>

          <Text style={styles.stepLabel}>{STEP_LABEL(safeIndex + 1, totalSteps)}</Text>

          {!locked ? (
            <View style={exerciseStyles.controlsRow}>
              <NeoButton
                label="Replay"
                icon="refresh"
                variant="secondary"
                onPress={() => setStepIndex(0)}
                style={exerciseStyles.controlButton}
              />
              <NeoButton
                label="Back"
                icon="chevron-back"
                variant="secondary"
                disabled={safeIndex === 0}
                onPress={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                style={exerciseStyles.controlButton}
              />
              {atLast ? (
                <NeoButton
                  label={mode === 'exam' ? examCtaLabel(answered, false) : 'Finish tracing'}
                  icon={mode === 'exam' ? 'save' : 'checkmark'}
                  onPress={() => onSubmit({ typed: '__traced__' })}
                  style={exerciseStyles.controlButton}
                />
              ) : (
                <NeoButton
                  label="Next step"
                  icon="chevron-forward"
                  variant="secondary"
                  disabled={atLast}
                  onPress={() => setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1))}
                  style={exerciseStyles.controlButton}
                />
              )}
            </View>
          ) : null}
        </>
      ) : (
        <Text style={exerciseStyles.caption}>This trace has no steps.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  variableList: {
    gap: SPACING.sm,
  },
  variableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  variableEquals: {
    fontFamily: FONT.mono,
    fontSize: 13.5,
    color: COLORS.navy,
  },
  variableValue: {
    backgroundColor: COLORS.codeBg,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: 6,
    padding: 6,
    flexShrink: 1,
  },
  outputText: {
    fontFamily: FONT.mono,
    fontSize: 13.5,
    lineHeight: 21,
    color: COLORS.navy,
  },
  stepLabel: {
    fontFamily: FONT.extrabold,
    fontSize: 16,
    color: COLORS.navy,
  },
});
