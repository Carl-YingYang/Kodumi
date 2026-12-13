/**
 * MiniChallengeExercise: the mini_challenge type.
 *
 * Same static-checklist code writing interaction as write_code, framed as a
 * MISSION CARD: a coral objective header (flag badge + "MINI CHALLENGE" /
 * "Your mission") sits above the shared CodeWritingBody, so the prompt reads
 * as the mission objective. Implemented by sharing the CodeWritingBody from
 * WriteCodeExercise; this file keeps its own public export.
 */

import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { MiniChallengeQuestion } from '@/types';

import type { ExerciseProps } from './shared';
import { CodeWritingBody } from './WriteCodeExercise';

export function MiniChallengeExercise({
  question,
  onSubmit,
  result,
  mode,
  savedPayload,
}: ExerciseProps<MiniChallengeQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const locked = mode !== 'exam' && result !== null;

  return (
    <View style={styles.missionWrap}>
      {/* Objective header: reads as a mission briefing card */}
      <View style={[styles.missionBanner, { backgroundColor: C.coral, borderColor: C.outline }]}>
        <View style={[styles.missionIcon, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Ionicons name="flag" size={16} color={C.navy} />
        </View>
        <View style={styles.missionCopy}>
          <Text style={[styles.missionKicker, { color: C.navy }]}>MINI CHALLENGE</Text>
          <Text style={[styles.missionTitle, { color: C.navy }]}>Your mission</Text>
        </View>
      </View>
      {!locked ? (
        <Text style={[styles.missionHint, { color: C.textMuted }]} accessibilityLiveRegion="polite">
          Write your code in the editor below, then check it against the mission checklist.
        </Text>
      ) : null}

      <CodeWritingBody
        question={question}
        onSubmit={onSubmit}
        result={result}
        mode={mode}
        savedPayload={savedPayload}
        requirementsLabel="The challenge:"
      />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    missionWrap: {
      gap: SPACING.lg,
    },
    missionHint: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
    },
    missionBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm + 2,
    },
    missionIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    missionCopy: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    missionKicker: {
      fontFamily: FONT.extrabold,
      fontSize: 10.5,
      letterSpacing: 1.2,
    },
    missionTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      lineHeight: 21,
    },
  });
