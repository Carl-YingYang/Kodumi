/**
 * TraceCodeExercise: guided execution walkthrough (trace_code).
 *
 * The learner steps through the execution one line at a time: the executing
 * line is highlighted, the variable state and console output of the current
 * step are shown, and a short explanation narrates the step. Finishing the
 * walk submits the exercise (practice) or saves the answer (exam).
 */

import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { CodeBlock } from "@/components/ui/CodeBlock";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoCard } from "@/components/ui/primitives";
import { FONT, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";
import type { TraceCodeQuestion } from "@/types";

import {
    examCtaLabel,
    makeExerciseStyles,
    STEP_LABEL,
    type ExerciseProps,
} from "./shared";

export function TraceCodeExercise({
  question,
  onSubmit,
  result,
  mode = "practice",
  savedPayload,
}: ExerciseProps<TraceCodeQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(
    () => ({ ...makeExerciseStyles(C), ...makeStyles(C) }),
    [C],
  );
  const steps = question.steps;
  const totalSteps = steps.length;
  // A traced attempt is restored parked on the final step.
  const [stepIndex, setStepIndex] = useState(() =>
    savedPayload?.typed === "__traced__" && totalSteps > 0 ? totalSteps - 1 : 0,
  );
  const locked = mode !== "exam" && result !== null;

  const answered = savedPayload?.typed === "__traced__";
  const safeIndex = totalSteps > 0 ? Math.min(stepIndex, totalSteps - 1) : 0;
  const step = totalSteps > 0 ? steps[safeIndex] : null;
  const atLast = totalSteps > 0 && safeIndex >= totalSteps - 1;
  const variableNames = step ? Object.keys(step.variables) : [];

  return (
    <View style={styles.container}>
      <Text style={styles.prompt}>{question.prompt}</Text>

      <CodeBlock
        code={question.code}
        tag="trace"
        lineNumbers
        highlightLine={step ? step.line : undefined}
        style={styles.codeSpacing}
      />

      {step ? (
        <>
          <NeoCard style={styles.noteCard}>
            <Text style={styles.sectionLabel}>Variables</Text>
            {variableNames.length > 0 ? (
              <View style={styles.variableList}>
                {variableNames.map((name) => (
                  <View key={name} style={styles.variableRow}>
                    <Text style={styles.monoBold}>{name}</Text>
                    <Text style={styles.variableEquals}>=</Text>
                    <View style={styles.variableValue}>
                      <Text style={styles.mono}>{step.variables[name]}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.caption}>No variables yet</Text>
            )}
          </NeoCard>

          <NeoCard bg={C.secondaryBlue} style={styles.noteCard}>
            <Text style={styles.sectionLabel}>Output</Text>
            {step.output ? (
              <Text style={styles.outputText}>{step.output}</Text>
            ) : (
              <Text style={styles.caption}>(nothing printed yet)</Text>
            )}
          </NeoCard>

          <NeoCard bg={C.yellow} style={styles.noteCard}>
            <Text style={styles.noteText}>{step.explanation}</Text>
          </NeoCard>

          <Text style={styles.stepLabel}>
            {STEP_LABEL(safeIndex + 1, totalSteps)}
          </Text>

          {!locked ? (
            <>
              {/* Two rows so every label stays readable at 360dp: Replay +
                  Back share the top row; the primary action owns the full
                  width below (a 3-in-a-row chunky row truncates on phones). */}
              <View style={styles.controlsRow}>
                <NeoButton
                  label="Replay"
                  icon="refresh"
                  variant="secondary"
                  onPress={() => setStepIndex(0)}
                  style={styles.controlButton}
                />
                <NeoButton
                  label="Back"
                  icon="chevron-back"
                  variant="secondary"
                  disabled={safeIndex === 0}
                  onPress={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                  style={styles.controlButton}
                />
              </View>
              {atLast ? (
                <NeoButton
                  label={
                    mode === "exam"
                      ? examCtaLabel(answered, false)
                      : "Finish tracing"
                  }
                  icon={mode === "exam" ? "save" : "checkmark"}
                  onPress={() => onSubmit({ typed: "__traced__" })}
                  fullWidth
                  style={styles.primaryControl}
                />
              ) : (
                <NeoButton
                  label="Next step"
                  icon="chevron-forward"
                  variant="secondary"
                  disabled={atLast}
                  onPress={() =>
                    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1))
                  }
                  fullWidth
                  style={styles.primaryControl}
                />
              )}
            </>
          ) : null}
        </>
      ) : (
        <Text style={styles.caption}>This trace has no steps.</Text>
      )}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    variableList: {
      gap: SPACING.sm,
    },
    variableRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: SPACING.sm,
    },
    variableEquals: {
      fontFamily: FONT.mono,
      fontSize: 13.5,
      color: C.navy,
    },
    variableValue: {
      backgroundColor: C.codeBg,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: 6,
      padding: 6,
      flexShrink: 1,
    },
    outputText: {
      fontFamily: FONT.mono,
      fontSize: 13.5,
      lineHeight: 21,
      color: C.navy,
    },
    stepLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
    },
    primaryControl: {
      marginTop: SPACING.sm,
    },
  });
