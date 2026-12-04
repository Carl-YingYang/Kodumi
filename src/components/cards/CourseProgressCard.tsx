import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

import { ACCENT_BG, Chip, NeoCard, ProgressBar } from '@/components/ui/primitives';
import { COLORS, FONT, RADIUS, SPACING } from '@/constants/theme';
import {
  courseCompletionPercent,
  courseOrder,
  getModuleLessons,
  isLessonCompleted,
  isScopeTestedOut,
} from '@/features/learning/courseRegistry';
import { Course, CourseProgressState } from '@/types';
import { friendlyDate } from '@/utils/date';

export interface CourseProgressCardProps {
  course: Course;
  /** Persisted progress for this course; null = no database row yet (display only). */
  progress: CourseProgressState | null;
  expanded: boolean;
  onToggle: () => void;
}

/** Display-only zero-progress fallback. Never written to SQLite. */
function emptyCourseProgress(courseId: string): CourseProgressState {
  return {
    courseId,
    xp: 0,
    completedLessonIds: [],
    completedQuestionIds: [],
    testedOut: [],
    exams: {},
    timeSpentSec: 0,
    lastActivityAt: null,
  };
}

function formatDuration(totalSec: number): string {
  if (totalSec <= 0) return '0m';
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${Math.max(1, Math.round(totalSec / 60))}m`;
}

function languageLabel(language: string): string {
  if (language === 'csharp') return 'C#';
  return language.charAt(0).toUpperCase() + language.slice(1);
}

/** One small metric cell inside the expanded details grid. */
function DetailMetric({ label, value, empty = false }: { label: string; value: string; empty?: boolean }) {
  return (
    <View style={styles.metric}>
      <Text style={[styles.metricValue, empty && styles.metricValueEmpty]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

/**
 * Compact course summary that expands inline on tap.
 *
 * Collapsed: title, language, completion percentage, slim progress bar,
 * lessons done / total and a disclosure control. Expanded: course metrics in
 * a two-column grid plus per-module progress. Works for every course in the
 * registry - courses without a progress row render a display-only zero state.
 */
export function CourseProgressCard({ course, progress, expanded, onToggle }: CourseProgressCardProps) {
  const effective = progress ?? emptyCourseProgress(course.id);
  const order = courseOrder(course);
  const total = order.length;
  const done = order.filter(
    (l) => isLessonCompleted(course, l.id, effective) || isScopeTestedOut(effective, 'lesson', l.id)
  ).length;
  const percent = courseCompletionPercent(course, effective);
  const accentBg = ACCENT_BG[course.accent] ?? COLORS.secondaryBlue;

  const hasNoActivity =
    !progress ||
    (effective.completedLessonIds.length === 0 &&
      effective.completedQuestionIds.length === 0 &&
      effective.testedOut.length === 0 &&
      Object.keys(effective.exams).length === 0 &&
      effective.xp === 0);

  // Expanded-details height animation (Reanimated, ~300ms).
  const [contentH, setContentH] = useState(0);
  const panelHeight = useSharedValue(0);
  const chevron = useSharedValue(0);

  useEffect(() => {
    panelHeight.value = withTiming(expanded && contentH > 0 ? contentH : 0, {
      duration: 300,
      easing: Easing.out(Easing.cubic),
    });
  }, [expanded, contentH, panelHeight]);

  useEffect(() => {
    chevron.value = withTiming(expanded ? 1 : 0, { duration: 240, easing: Easing.out(Easing.cubic) });
  }, [expanded, chevron]);

  const panelStyle = useAnimatedStyle(() => ({
    height: panelHeight.value,
    opacity: panelHeight.value > 0 ? 1 : 0,
  }));

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevron.value * 180}deg` }],
  }));

  // Expanded metric values (empty state: "Not attempted" / neutral text).
  const courseExam = effective.exams[`course:${course.id}`];
  const moduleExamIds = course.modules.map((m) => `module:${course.id}:${m.id}`);
  const hasModuleExam = moduleExamIds.some((id) => effective.exams[id]);
  const bestModuleScore = moduleExamIds.reduce(
    (max, id) => Math.max(max, Math.round(effective.exams[id]?.best ?? 0)),
    0
  );

  const a11yLabel = `${course.title}, ${languageLabel(course.language)}. ${percent} percent complete. ${done} of ${total} lessons. ${expanded ? 'Hide details' : 'View details'}.`;

  return (
    <NeoCard style={styles.card}>
      {/* Entire collapsed summary is the tap target */}
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={a11yLabel}
        style={({ pressed }) => (pressed ? styles.headerPressed : undefined)}
      >
        <View style={styles.header}>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>{course.title}</Text>
            <Text style={styles.language}>{languageLabel(course.language)}</Text>
          </View>
          <Chip
            label={`${percent}%`}
            icon="stats-chart"
            bg={accentBg}
          />
        </View>

        <ProgressBar value={percent} max={100} height={10} style={styles.bar} />

        <View style={styles.summaryRow}>
          <Text style={styles.summaryText}>
            {done}/{total} lessons
          </Text>
          <Text style={styles.summaryDot}>{'  ·  '}</Text>
          <Text style={styles.summaryText}>{effective.xp} XP</Text>
          <View style={styles.disclosure}>
            <Text style={styles.disclosureText}>{expanded ? 'Hide details' : 'View details'}</Text>
            <Animated.View style={chevronStyle}>
              <Ionicons name="chevron-down" size={16} color={COLORS.primary} />
            </Animated.View>
          </View>
        </View>
      </Pressable>

      {/* Inline expandable details */}
      <Animated.View style={[styles.expandWrap, panelStyle]} pointerEvents={expanded ? 'auto' : 'none'}>
        <View style={styles.expandInner} onLayout={(e) => setContentH(e.nativeEvent.layout.height)}>
          {hasNoActivity ? (
            <View style={styles.emptyNote}>
              <Ionicons name="sparkles" size={15} color={COLORS.success} />
              <Text style={styles.emptyNoteText}>No activity yet - start this course from the Courses tab.</Text>
            </View>
          ) : null}

          <View style={styles.metricGrid}>
            <DetailMetric label="Course XP" value={`${effective.xp}`} />
            <DetailMetric label="Completed lessons" value={`${effective.completedLessonIds.length}`} />
            <DetailMetric label="Tested out" value={`${effective.testedOut.length}`} />
            <DetailMetric label="Time learning" value={formatDuration(effective.timeSpentSec)} />
            <DetailMetric
              label="Best final exam"
              value={courseExam ? `${Math.round(courseExam.best)}%` : 'Not attempted'}
              empty={!courseExam}
            />
            <DetailMetric
              label="Latest final exam"
              value={courseExam ? `${Math.round(courseExam.latest)}%` : 'Not attempted'}
              empty={!courseExam}
            />
            <DetailMetric
              label="Best module exam"
              value={hasModuleExam ? `${bestModuleScore}%` : 'Not attempted'}
              empty={!hasModuleExam}
            />
            <DetailMetric
              label="Last activity"
              value={effective.lastActivityAt ? friendlyDate(effective.lastActivityAt.slice(0, 10)) : 'Never'}
              empty={!effective.lastActivityAt}
            />
          </View>

          <View style={styles.moduleList}>
            {course.modules.map((mod) => {
              const lessons = getModuleLessons(course, mod.id);
              const modDone = lessons.filter(
                (l) => isLessonCompleted(course, l.id, effective) || isScopeTestedOut(effective, 'lesson', l.id)
              ).length;
              return (
                <View key={mod.id}>
                  <View style={styles.moduleRow}>
                    <Text style={styles.moduleName} numberOfLines={2}>
                      {mod.title}
                    </Text>
                    <Text style={styles.moduleCount}>
                      {modDone}/{lessons.length}
                    </Text>
                  </View>
                  <ProgressBar
                    value={modDone}
                    max={lessons.length}
                    color={mod.accent === 'lavender' ? COLORS.primary : COLORS.success}
                    style={styles.moduleBar}
                  />
                </View>
              );
            })}
          </View>
        </View>
      </Animated.View>
    </NeoCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  headerPressed: {
    opacity: 0.85,
  },
  titleBlock: {
    flex: 1,
  },
  title: {
    fontFamily: FONT.extrabold,
    fontSize: 16.5,
    lineHeight: 22,
    color: COLORS.navy,
  },
  language: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  bar: {
    marginTop: SPACING.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.sm,
    minHeight: 26,
  },
  summaryText: {
    fontFamily: FONT.bold,
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  summaryDot: {
    fontFamily: FONT.bold,
    fontSize: 12.5,
    color: COLORS.textFaint,
  },
  disclosure: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto',
  },
  disclosureText: {
    fontFamily: FONT.bold,
    fontSize: 12.5,
    color: COLORS.primary,
  },
  expandWrap: {
    overflow: 'hidden',
  },
  expandInner: {
    paddingTop: SPACING.lg,
    gap: SPACING.lg,
  },
  emptyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.mint,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  emptyNoteText: {
    flex: 1,
    fontFamily: FONT.semibold,
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.navy,
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  metric: {
    flexGrow: 1,
    flexBasis: '44%',
    backgroundColor: COLORS.secondaryBlue,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 4,
    alignItems: 'flex-start',
  },
  metricValue: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
  },
  metricValueEmpty: {
    fontFamily: FONT.semibold,
    fontSize: 12.5,
    color: COLORS.textFaint,
  },
  metricLabel: {
    fontFamily: FONT.semibold,
    fontSize: 11,
    lineHeight: 15,
    color: COLORS.textMuted,
  },
  moduleList: {
    gap: SPACING.lg,
  },
  moduleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.md,
  },
  moduleName: {
    flex: 1,
    fontFamily: FONT.bold,
    fontSize: 13.5,
    lineHeight: 18,
    color: COLORS.navy,
  },
  moduleCount: {
    fontFamily: FONT.bold,
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  moduleBar: {
    marginTop: 8,
    height: 10,
  },
});