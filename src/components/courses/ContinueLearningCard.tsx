import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { DifficultyStars } from '@/components/courses/DifficultyStars';
import { NeoCard, ProgressBar } from '@/components/ui/primitives';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { Course } from '@/types';

export interface ContinueLearningCardProps {
  course: Course;
  /** Up-next lesson title (real data from the loaded course); null = finished. */
  nextLessonTitle: string | null;
  /** Real completion percent (0-100) from the progress state. */
  percent: number;
  doneLessons: number;
  totalLessons: number;
  /** Called after enroll/activate was applied; navigates to the lesson. */
  onContinue: () => void;
}

/**
 * "Continue learning" card for the Courses hub: the learner's active course
 * with REAL progress (never fabricated - all numbers come from the progress
 * state and the loaded course), the current position and the primary
 * continue action. Clean Neo components (the wooden kit pieces were
 * removed): animated Neo progress bar + NeoButton CTA.
 */
export function ContinueLearningCard({
  course,
  nextLessonTitle,
  percent,
  doneLessons,
  totalLessons,
  onContinue,
}: ContinueLearningCardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const finished = nextLessonTitle === null;

  return (
    <NeoCard bg={C.secondaryBlue} style={styles.card}>
      <View style={styles.headerRow}>
        <View style={[styles.iconTile, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Ionicons name={courseIcon(course)} size={22} color={C.navy} />
        </View>
        <View style={styles.headerBody}>
          <Text style={styles.kicker}>Continue learning</Text>
          <Text style={[styles.title, { color: C.navy }]} numberOfLines={1}>
            {course.title}
          </Text>
          <DifficultyStars stars={course.difficultyStars} difficulty={capitalizeDifficulty(course.difficulty)} size={10} style={styles.stars} />
        </View>
        <View style={[styles.percentPill, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.percentText, { color: C.navy }]}>{percent}%</Text>
        </View>
      </View>

      <ProgressBar
        value={percent}
        max={100}
        color={finished ? C.primary : C.success}
        height={14}
        style={styles.progressBar}
      />
      {/* The "x/y lessons completed" line right below carries the same
          numbers for screen readers (ProgressBar exposes no label prop). */}
      <Text style={[styles.progressMeta, { color: C.navy }]}>
        {doneLessons}/{totalLessons} lessons completed
      </Text>

      {finished ? (
        <View style={styles.nextRow}>
          <Ionicons name="checkmark-circle" size={14} color={C.success} />
          <Text style={[styles.nextText, { color: C.navy }]}>
            Course complete - review any lesson anytime.
          </Text>
        </View>
      ) : (
        <View style={styles.nextRow}>
          <Ionicons name="play-circle" size={14} color={C.primary} />
          <Text style={[styles.nextText, { color: C.navy }]} numberOfLines={2}>
            Up next: {nextLessonTitle}
          </Text>
        </View>
      )}

      <NeoButton
        label={finished ? 'Review course' : doneLessons > 0 ? 'Continue lesson' : 'Start course'}
        icon={finished ? 'book' : 'play'}
        fullWidth
        onPress={onContinue}
        style={styles.cta}
      />
    </NeoCard>
  );
}

/** Difficulty word capitalized for the stars label. */
function capitalizeDifficulty(difficulty: string): string {
  return difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
}

/** Icon for the active-course tile: catalog identity or a generic school icon. */
function courseIcon(course: Course): keyof typeof Ionicons.glyphMap {
  switch (course.language) {
    case 'python':
      return 'logo-python';
    case 'csharp':
      return 'terminal';
    case 'javascript':
      return 'logo-javascript';
    case 'sql':
      return 'server';
    case 'ai':
      return 'sparkles';
    default:
      return 'school';
  }
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      gap: SPACING.sm,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    iconTile: {
      width: 46,
      height: 46,
      borderRadius: 14,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerBody: {
      flex: 1,
      gap: 1,
      minWidth: 0,
    },
    kicker: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      color: C.navy,
      opacity: 0.7,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 16.5,
      lineHeight: 21,
    },
    stars: {
      marginTop: 2,
    },
    percentPill: {
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    percentText: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
    },
    progressBar: {
      marginTop: SPACING.xs,
    },
    progressMeta: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      opacity: 0.75,
    },
    nextRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 6,
      marginTop: 2,
    },
    nextText: {
      flex: 1,
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
    },
    cta: {
      marginTop: SPACING.xs,
      alignSelf: 'stretch',
    },
  });
