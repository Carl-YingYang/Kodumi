import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { NeoCard, ProgressBar } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { CourseStatusBadge } from '@/components/courses/CourseTile';
import type { JoinedCourse } from '@/features/learning/joinedCourses';

export interface JoinedCourseCardProps {
  course: JoinedCourse;
  /** Real progress when the Player already started this course. */
  progress?: { percent: number; doneLessons: number; totalLessons: number };
  onPress: () => void;
}

/** Card for courses assigned to Games the Player joined (existing source). */
export function JoinedCourseCard({ course, progress, onPress }: JoinedCourseCardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const isCustom = course.type === 'custom';

  const completed = progress ? progress.percent >= 100 : false;

  return (
    <NeoCard bg={isCustom ? C.primarySoft : C.successSoft} style={styles.card}>
      <View style={styles.top}>
        <View style={[styles.iconBox, { backgroundColor: C.surface, borderColor: C.border }]}>
          <Ionicons name={isCustom ? 'sparkles' : 'library'} size={24} color={C.text} />
        </View>
        <View style={styles.info}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={2}>
              {course.title}
            </Text>
          </View>
          <View style={styles.badgeRow}>
            <View style={[styles.gameBadge, { backgroundColor: C.surface, borderColor: C.border }]}>
              <Ionicons name="game-controller" size={11} color={C.textMuted} />
              <Text style={styles.gameBadgeText} numberOfLines={1}>
                {course.gameName}
              </Text>
            </View>
            {isCustom ? <CourseStatusBadge status={{ tone: 'joined', label: 'Custom course' }} /> : null}
            {completed ? <CourseStatusBadge status={{ tone: 'completed', label: 'Completed' }} /> : null}
          </View>
          {course.description ? (
            <Text style={styles.desc} numberOfLines={2}>
              {course.description}
            </Text>
          ) : null}
          <Text style={styles.meta} numberOfLines={1}>
            {(course.difficulty.charAt(0).toUpperCase() + course.difficulty.slice(1))} · {course.lessonCount} lesson
            {course.lessonCount === 1 ? '' : 's'}
          </Text>
          {progress && !completed ? (
            <View style={styles.progressWrap}>
              <ProgressBar value={progress.percent} max={100} height={10} />
              <Text style={styles.progressLabel}>{progress.percent}%</Text>
            </View>
          ) : null}
        </View>
      </View>
      <NeoButton
        label={completed ? 'Review course' : progress ? 'Continue course' : 'View course'}
        icon={completed ? 'eye' : progress ? 'play' : 'arrow-forward'}
        fullWidth
        size="lg"
        onPress={onPress}
      />
    </NeoCard>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      gap: SPACING.lg,
    },
    top: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    iconBox: {
      width: 50,
      height: 50,
      borderRadius: 16,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    info: {
      flex: 1,
      minWidth: 0,
      gap: 5,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    title: {
      fontFamily: FONT.bold,
      fontSize: 17,
      lineHeight: 23,
      color: C.text,
      flexShrink: 1,
      minWidth: 0,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    gameBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 3,
      maxWidth: '100%',
    },
    gameBadgeText: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      color: C.textMuted,
      flexShrink: 1,
    },
    desc: {
      fontFamily: FONT.regular,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.text,
      opacity: 0.8,
    },
    meta: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      color: C.textMuted,
    },
    progressWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      marginTop: 2,
    },
    progressLabel: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
      color: C.text,
    },
  });
