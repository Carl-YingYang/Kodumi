import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PreviewUnitAccordion } from '@/components/courses/PreviewUnitAccordion';
import { LoadCourseButton, type LoadButtonState } from '@/components/courses/LoadCourseButton';
import { CourseStatusBadge } from '@/components/courses/CourseStatusBadge';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { getModuleLessons, outlineFor } from '@/features/learning/courseRegistry';
import type { CatalogCardView } from '@/features/learning/coursesCatalog';
import type { Course } from '@/types';

export interface CoursePreviewProps {
  view: CatalogCardView;
  /** Playable course data; undefined for coming-soon courses. */
  course: Course | undefined;
  /** True while the bundled course content is being loaded on demand. */
  loading?: boolean;
  /** Pastel tint for the icon tile (resolved via accentBg). */
  tint: string;
  difficultyLabel: string;
  /** The learner's active course (button switches to "Continue on Home"). */
  active: boolean;
  onBack: () => void;
  /** Enroll + activate + navigate; rejecting keeps the modal open. */
  onAction: () => Promise<void>;
}

/** Total XP available in a course, derived from its real question data. */
function courseTotalXp(course: Course): number {
  return course.lessons.reduce(
    (sum, lesson) => sum + lesson.questions.reduce((qSum, q) => qSum + q.xp, 0),
    0,
  );
}

/**
 * Read-only course preview inside the category modal: identity, description,
 * real stats, and the units as expandable read-only accordions. Nothing here
 * enrolls, activates or writes progress - only the sticky action bar does.
 */
export function CoursePreview({
  view,
  course,
  loading = false,
  tint,
  difficultyLabel,
  active,
  onBack,
  onAction,
}: CoursePreviewProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { entry } = view;

  const units = course?.modules ?? [];
  const plannedUnits = entry.plannedUnits ?? [];
  const outline = entry.available ? outlineFor(entry.id) : undefined;

  const stats = useMemo(() => {
    if (course) {
      return {
        units: `${units.length} unit${units.length === 1 ? '' : 's'}`,
        lessons: `${course.lessons.length} lesson${course.lessons.length === 1 ? '' : 's'}`,
        xp: `${courseTotalXp(course)} XP`,
      };
    }
    // While content loads, metadata keeps the preview honest (no fake "coming").
    if (loading && outline) {
      const lessonCount = outline.lessonCount;
      return {
        units: `${outline.modules.length} unit${outline.modules.length === 1 ? '' : 's'}`,
        lessons: `${lessonCount} lesson${lessonCount === 1 ? '' : 's'}`,
        xp: null,
      };
    }
    return {
      units: `${plannedUnits.length} planned unit${plannedUnits.length === 1 ? '' : 's'}`,
      lessons: 'Lessons coming soon',
      xp: null,
    };
  }, [course, units.length, plannedUnits.length, loading, outline]);

  const actionState: LoadButtonState = !entry.available
    ? 'coming-soon'
    : active
      ? 'continue'
      : 'load';

  const progressLabel =
    view.doneLessons != null && view.totalLessons != null && view.doneLessons > 0
      ? `${view.doneLessons}/${view.totalLessons} lessons completed`
      : null;

  return (
    <View style={styles.fill}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* In-modal navigation: back arrow steps to the course list */}
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={`Back to ${entry.category ?? 'category'} courses`}
          hitSlop={8}
          style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
        >
          <Ionicons name="arrow-back" size={18} color={C.navy} />
          <Text style={[styles.backText, { color: C.navy }]}>Preview</Text>
        </Pressable>

        {/* Identity */}
        <View style={styles.identityRow}>
          <View
            style={[styles.iconTile, { backgroundColor: tint, borderColor: C.outline }, neoShadow(3, C.shadow)]}
          >
            <Ionicons
              name={entry.icon as keyof typeof Ionicons.glyphMap}
              size={32}
              color={entry.available ? C.navy : C.textFaint}
            />
          </View>
          <View style={styles.identityBody}>
            <Text style={[styles.title, { color: C.navy }]}>{entry.title}</Text>
            <View style={styles.badgeRow}>
              <CourseStatusBadge status={view.status} />
              <View style={[styles.pill, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
                <Ionicons name="barbell-outline" size={11} color={C.textMuted} />
                <Text style={[styles.pillText, { color: C.navy }]}>{difficultyLabel}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Progress summary (only when already started) */}
        {progressLabel ? (
          <View
            style={[styles.progressCard, { backgroundColor: C.mint, borderColor: C.outline }]}
            accessibilityLabel={`Your progress: ${progressLabel}`}
          >
            <Ionicons name="checkmark-circle" size={15} color={C.success} />
            <Text style={[styles.progressText, { color: C.navy }]}>{progressLabel}</Text>
          </View>
        ) : null}

        {/* Full description */}
        <Text style={[styles.desc, { color: C.textMuted }]}>{entry.description}</Text>

        {/* Stats row - real data only */}
        <View style={styles.statsRow}>
          <View style={[styles.stat, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="layers" size={14} color={C.textMuted} />
            <Text style={[styles.statText, { color: C.navy }]}>{stats.units}</Text>
          </View>
          <View style={[styles.stat, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="book-outline" size={14} color={C.textMuted} />
            <Text style={[styles.statText, { color: C.navy }]} numberOfLines={1}>
              {stats.lessons}
            </Text>
          </View>
          {stats.xp ? (
            <View style={[styles.stat, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <Ionicons name="flash" size={14} color={C.gold} />
              <Text style={[styles.statText, { color: C.navy }]}>{stats.xp}</Text>
            </View>
          ) : null}
        </View>

        {/* What's inside - read-only accordions */}
        <Text style={[styles.sectionLabel, { color: C.textMuted }]}>{"WHAT'S INSIDE"}</Text>
        <View style={styles.units}>
          {course
            ? units.map((mod, index) => {
                const lessons = getModuleLessons(course, mod.id).map((l) => ({
                  title: l.title,
                  subtitle: l.subtitle,
                }));
                return (
                  <PreviewUnitAccordion
                    key={mod.id}
                    title={`Unit ${index + 1} - ${mod.title}`}
                    description={mod.description}
                    lessons={lessons}
                    tint={tint}
                    defaultExpanded={index === 0}
                  />
                );
              })
            : plannedUnits.map((unit, index) => (
                <PreviewUnitAccordion
                  key={`${unit.title}-${index}`}
                  title={`Unit ${index + 1} - ${unit.title}`}
                  description={unit.description}
                  lessons={unit.lessons.map((title) => ({ title }))}
                  tint={tint}
                  defaultExpanded={index === 0}
                />
              ))}
          {!course && plannedUnits.length === 0 ? (
            <View style={[styles.emptyUnits, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <Text style={[styles.emptyUnitsText, { color: C.textMuted }]}>
                {loading
                  ? 'Loading the course preview...'
                  : 'The unit plan for this course will appear here once it is ready.'}
              </Text>
            </View>
          ) : null}
        </View>

        <Text style={[styles.previewNote, { color: C.textFaint }]}>
          This is a read-only preview. Load the course to play it on Home.
        </Text>
      </ScrollView>

      {/* Sticky bottom action bar */}
      <View style={[styles.actionBar, { backgroundColor: C.background, borderColor: C.lockedBg }]}>
        <LoadCourseButton state={actionState} onAction={onAction} />
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    fill: {
      flex: 1,
      minHeight: 0,
    },
    scroll: {
      flex: 1,
    },
    content: {
      padding: SPACING.lg,
      gap: SPACING.md,
      paddingBottom: SPACING.lg,
    },
    back: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      minHeight: 44,
      paddingRight: SPACING.sm,
    },
    backPressed: {
      opacity: 0.7,
    },
    backText: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
    },
    identityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    iconTile: {
      width: 72,
      height: 72,
      borderRadius: 22,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    identityBody: {
      flex: 1,
      gap: 6,
      minWidth: 0,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      lineHeight: 24,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    pillText: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
    },
    progressCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    progressText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    desc: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
    },
    statsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
    },
    stat: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 1.5,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 6,
    },
    statText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
    sectionLabel: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
      letterSpacing: 0.8,
      marginTop: SPACING.xs,
    },
    units: {
      gap: SPACING.sm,
    },
    emptyUnits: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.lg,
    },
    emptyUnitsText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      textAlign: 'center',
    },
    previewNote: {
      fontFamily: FONT.semibold,
      fontSize: 11,
      textAlign: 'center',
      paddingBottom: SPACING.xs,
    },
    actionBar: {
      borderTopWidth: 2,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      paddingBottom: SPACING.lg,
    },
  });
