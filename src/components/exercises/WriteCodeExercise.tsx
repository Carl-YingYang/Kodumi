/**
 * WriteCodeExercise: free code writing validated by a static checklist
 * (write_code).
 *
 * The learner writes code in a monospace editor (optionally seeded with a
 * starter snippet) and submits it against requirement checks. In practice
 * mode the checklist shows its pass/fail result after evaluation and a
 * correct submission reveals the sample solution; in exam mode the checklist
 * stays neutral, no solution is revealed and the code stays editable (the
 * previous submission is restored from savedPayload).
 *
 * Exports the shared CodeWritingBody + runCheck helper reused by
 * MiniChallengeExercise (both files keep their own exports).
 */

import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { NeoButton } from "@/components/ui/NeoButton";
import { Chip, NeoCard } from "@/components/ui/primitives";
import { FONT, RADIUS, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";
import type {
    AnswerCheckResult,
    MiniChallengeQuestion,
    SubmissionPayload,
    WriteCodeQuestion,
} from "@/types";

import {
    examCtaLabel,
    makeExerciseStyles,
    type ExerciseMode,
    type ExerciseProps,
} from "./shared";

// ---------------------------------------------------------------------------
// Local static check helper
// ---------------------------------------------------------------------------

/** Strips Python-style comments from every line before matching. */
function stripComments(code: string): string {
  return code
    .split("\n")
    .map((line) => line.replace(/#.*$/, ""))
    .join("\n");
}

/**
 * Re-runs one static check pattern against the submitted code.
 * When `regex` is true the pattern is compiled (with the multiline flag when
 * requested) and tested; otherwise it is matched as a plain substring.
 * Comments are stripped first; invalid patterns never match.
 */
export function runCheck(
  pattern: string,
  regex: boolean,
  multiline: boolean,
  code: string,
): boolean {
  const target = stripComments(code);
  try {
    if (regex) {
      return new RegExp(pattern, multiline ? "m" : "").test(target);
    }
    return target.includes(pattern);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Shared writing body (also used by MiniChallengeExercise)
// ---------------------------------------------------------------------------

export interface CodeWritingBodyProps {
  question: WriteCodeQuestion | MiniChallengeQuestion;
  onSubmit: (payload: SubmissionPayload) => void;
  result: AnswerCheckResult | null;
  /** 'practice' (default) or 'exam'; exam hides pass/fail + sample solution. */
  mode?: ExerciseMode;
  /** Saved submission for this question (exam Previous/Next restore). */
  savedPayload?: SubmissionPayload;
  /** Optional header chip label (mini challenge framing). */
  headerChipLabel?: string;
  /** Optional header chip icon. */
  headerChipIcon?: keyof typeof Ionicons.glyphMap;
  /** Label above the checklist ("Your code must:" / "The challenge:"). */
  requirementsLabel: string;
}

export function CodeWritingBody({
  question,
  onSubmit,
  result,
  mode = "practice",
  savedPayload,
  headerChipLabel,
  headerChipIcon,
  requirementsLabel,
}: CodeWritingBodyProps) {
  const C = useThemeColors();
  const styles = useMemo(
    () => ({ ...makeExerciseStyles(C), ...makeStyles(C) }),
    [C],
  );
  // Seeded from the saved submission so Previous/Next navigation restores it.
  const [code, setCode] = useState<string>(
    () => savedPayload?.typed ?? question.starter ?? "",
  );
  const locked = mode !== "exam" && result !== null;

  const savedTyped = savedPayload?.typed ?? "";
  const answered = savedTyped.trim().length > 0;
  const dirty = mode === "exam" && code !== savedTyped;

  return (
    <View style={styles.container}>
      {headerChipLabel ? (
        <Chip
          label={headerChipLabel}
          icon={headerChipIcon}
          bg={C.warningSoft}
          textStyle={styles.challengeChipText}
        />
      ) : null}

      <Text style={styles.prompt}>{question.prompt}</Text>

      <NeoCard bg={C.primarySoft} style={styles.noteCard}>
        <Text style={styles.sectionLabel}>{requirementsLabel}</Text>
        <View style={styles.checkList}>
          {question.checks.map((check) => {
            if (!locked) {
              return (
                <View key={check.id} style={styles.checkRow}>
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    color={C.primary}
                  />
                  <Text style={styles.checkLabel}>{check.label}</Text>
                </View>
              );
            }
            const passed = runCheck(
              check.pattern,
              check.regex === true,
              check.multiline === true,
              code,
            );
            return (
              <View key={check.id} style={styles.checkRow}>
                <Ionicons
                  name={passed ? "checkmark-circle" : "close-circle"}
                  size={18}
                  color={passed ? C.success : C.danger}
                />
                <Text style={styles.checkLabel}>{check.label}</Text>
                <View
                  style={[
                    styles.checkState,
                    { backgroundColor: passed ? C.successSoft : C.dangerSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.checkStateText,
                      { color: passed ? C.success : C.danger },
                    ]}
                  >
                    {passed ? "passed" : "not yet"}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </NeoCard>

      <TextInput
        style={styles.editor}
        value={code}
        onChangeText={setCode}
        editable={!locked}
        multiline
        textAlignVertical="top"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        placeholder="Type your code here..."
        placeholderTextColor={C.textFaint}
        accessibilityLabel="Code editor"
      />

      {!locked ? (
        <NeoButton
          label={
            mode === "exam" ? examCtaLabel(answered, dirty) : "Check my code"
          }
          icon={mode === "exam" ? "save" : "checkmark-circle"}
          size="lg"
          fullWidth
          disabled={code.trim().length === 0}
          onPress={() => onSubmit({ typed: code })}
        />
      ) : null}

      {result !== null && result.correct ? (
        <NeoCard bg={C.successSoft} style={styles.noteCard}>
          <Text style={styles.sectionLabel}>Sample solution</Text>
          <Text style={styles.solutionCode}>{question.sampleSolution}</Text>
        </NeoCard>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Public write_code exercise
// ---------------------------------------------------------------------------

export function WriteCodeExercise(props: ExerciseProps<WriteCodeQuestion>) {
  return (
    <CodeWritingBody
      question={props.question}
      onSubmit={props.onSubmit}
      result={props.result}
      mode={props.mode}
      savedPayload={props.savedPayload}
      requirementsLabel="Your code must:"
    />
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    challengeChipText: {
      fontFamily: FONT.bold,
      fontSize: 12,
      letterSpacing: 0.6,
    },
    checkList: {
      gap: SPACING.sm,
    },
    checkRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
    },
    checkLabel: {
      fontFamily: FONT.semibold,
      fontSize: 14,
      lineHeight: 20,
      color: C.text,
      flex: 1,
    },
    checkState: {
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      paddingVertical: 2,
    },
    checkStateText: {
      fontFamily: FONT.bold,
      fontSize: 11,
      letterSpacing: 0.3,
    },
    editor: {
      fontFamily: FONT.mono,
      fontSize: 14,
      lineHeight: 21,
      minHeight: 160,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: RADIUS.md,
      backgroundColor: C.surface,
      padding: SPACING.md,
      color: C.text,
      textAlignVertical: "top",
    },
    solutionCode: {
      fontFamily: FONT.mono,
      fontSize: 13.5,
      lineHeight: 21,
      color: C.text,
    },
  });
