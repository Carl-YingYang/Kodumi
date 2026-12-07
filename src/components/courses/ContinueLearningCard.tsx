import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Chip, NeoCard, ProgressBar } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface ContinueLearningCardProps {
  courseTitle: string;
  moduleTitle?: string;
  lessonTitle: string;
  /** Real percent of the course finished (0 when not computable). */
  percent: number;
  /** False for custom courses whose lesson totals load asynchronously. */
  progressKnown?: boolean;
  /** Real XP earned inside this course. */
  xpInCourse: number;
  /** Opens the next lesson directly (existing lesson route). */
  onContinue: () => void;
  /** Opens the course learning path. */
  onOpenCourse: () => void;
}

/**
 * The most prominent element of the library: identifies the course, the
 * current unit/lesson, real progress and one clear Continue action.
 */
export function ContinueLearningCard({
  courseTitle,
  moduleTitle,
  lessonTitle,
  percent,
  progressKnown = true,
  xpInCourse,
  onContinue,
  onOpenCourse,
}: ContinueLearningCardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <NeoCard bg={C.secondaryBlue} style={styles.card}>
      <Pressable
        onPress={onOpenCourse}
        accessibilityRole="button"
        accessibilityLabel={`Open course ${courseTitle}`}
        style={styles.body}
      >
        <View style={styles.kickerRow}>
          <Ionicons name="play-circle" size={17} color={C.primary} />
          <Text style={styles.kicker}>Continue learning</Text>
          <Ionicons name="chevron-forward" size={14} color={C.primary} style={{ marginLeft: 'auto' }} />
        </View>
        <Text style={styles.courseTitle}>{courseTitle}</Text>
        <Text style={styles.metaText} numberOfLines={2}>
          {moduleTitle ? `${moduleTitle} · ` : ''}
          {percent > 0 ? 'Up next: ' : 'Start with: '}
          {lessonTitle}
        </Text>
        {progressKnown ? (
          <ProgressBar value={percent} max={100} style={{ marginTop: SPACING.md }} />
        ) : null}
        {progressKnown ? (
          <View style={styles.chipRow}>
            <Text style={styles.percentText}>{percent}% of the course</Text>
            {xpInCourse > 0 ? <Chip label={`${xpInCourse} XP`} icon="flash" bg={C.yellow} /> : null}
          </View>
        ) : xpInCourse > 0 ? (
          <View style={styles.chipRow}>
            <Chip label={`${xpInCourse} XP earned here`} icon="flash" bg={C.yellow} />
          </View>
        ) : null}
      </Pressable>
      <NeoButton
        label={progressKnown && percent > 0 ? `Continue: ${lessonTitle}` : `Start: ${lessonTitle}`}
        icon="play"
        size="lg"
        fullWidth
        onPress={onContinue}
        style={{ marginTop: SPACING.lg }}
      />
    </NeoCard>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      gap: SPACING.sm,
    },
    body: {
      gap: 4,
    },
    kickerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    kicker: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      color: C.primary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      flex: 1,
    },
    courseTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 21,
      lineHeight: 27,
      color: C.navy,
      marginTop: 4,
    },
    metaText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.navy,
      opacity: 0.75,
      marginTop: 2,
    },
    chipRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.md,
      marginTop: SPACING.sm,
      flexWrap: 'wrap',
    },
    percentText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      color: C.navy,
    },
  });
