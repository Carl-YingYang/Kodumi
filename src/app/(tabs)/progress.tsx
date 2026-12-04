import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { ACCENT_BG, Chip, NeoCard, SectionTitle, StatTile } from '@/components/ui/primitives';
import { CourseProgressCard } from '@/components/cards/CourseProgressCard';
import { COLORS, FONT, RADIUS, SPACING } from '@/constants/theme';
import { ACHIEVEMENTS } from '@/features/gamification/achievements';
import {
  availableCourses,
  getCourse,
  getModule,
} from '@/features/learning/courseRegistry';
import { loadRecentActivity } from '@/database/repository';
import { useAppState } from '@/state/AppStateProvider';
import { RecentActivityItem } from '@/types';
import { weekdayLetter, friendlyDate } from '@/utils/date';

const ACTIVITY_PREVIEW_COUNT = 8;

const KIND_META: Record<RecentActivityItem['kind'], { icon: string; label: string; bg: string }> = {
  lesson: { icon: 'book', label: 'Lesson', bg: COLORS.secondaryBlue },
  module_exam: { icon: 'library', label: 'Module exam', bg: COLORS.lavender },
  course_exam: { icon: 'school', label: 'Course exam', bg: COLORS.yellow },
  diagnostic: { icon: 'rocket', label: 'Jump ahead', bg: COLORS.mint },
};

/** Multi-course progress dashboard: global stats, weekly chart, compact course summaries, history. */
export default function ProgressScreen() {
  const { state } = useAppState();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [activity, setActivity] = useState<RecentActivityItem[]>([]);
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadRecentActivity((courseId) => getCourse(courseId)?.title ?? courseId).then((items) => {
      if (alive) setActivity(items);
    });
    return () => {
      alive = false;
    };
  }, [state]);

  if (!state) return null;

  const goal = Math.max(1, state.dailyGoalXp);
  const achUnlocked = state.achievements.length;
  const courses = availableCourses();
  const totalLessonsDone = Object.values(state.courses).reduce(
    (n, c) => n + c.completedLessonIds.length,
    0
  );

  // Responsive grids: 2 columns on phone widths, wider screens may use more
  // columns while every label stays fully readable.
  const statCols = width >= 700 ? 4 : 2;
  const gridGap = SPACING.md;
  const sidePadding = SPACING.lg;
  const statWidth = (width - sidePadding * 2 - gridGap * (statCols - 1)) / statCols;
  const achCols = width >= 700 ? 3 : 2;
  const achWidth = (width - sidePadding * 2 - gridGap * (achCols - 1)) / achCols;

  const lessonTitle = (lessonId: string) => {
    for (const course of courses) {
      const lesson = course.lessons.find((l) => l.id === lessonId);
      if (lesson) return lesson.title;
    }
    return lessonId;
  };

  const examTitle = (item: RecentActivityItem) => {
    const course = getCourse(item.refId.split(':')[1]);
    if (!course) return item.title;
    if (item.kind === 'module_exam') {
      const modId = item.refId.split(':')[2];
      return `${course.title} - ${getModule(course, modId)?.title ?? modId} exam`;
    }
    if (item.kind === 'course_exam') return `${course.title} final exam`;
    const modId = item.refId.split(':')[2];
    return `${course.title} - Jump ahead: ${getModule(course, modId)?.title ?? modId}`;
  };

  const todayDate = state.week.length > 0 ? state.week[state.week.length - 1].date : null;
  const visibleActivity = activity.slice(0, ACTIVITY_PREVIEW_COUNT);

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle title="Your progress" subtitle="Everything is stored on this device." />

      {/* Global summary metrics - 2x2 grid on phone widths, full labels always */}
      <View style={styles.statGrid}>
        <StatTile
          label="Total XP"
          value={`${state.totalXp}`}
          icon="flash"
          bg={COLORS.yellow}
          style={{ width: statWidth }}
        />
        <StatTile
          label="Day streak"
          value={`${state.streak}`}
          icon="flame"
          bg={COLORS.coral}
          iconColor={COLORS.danger}
          style={{ width: statWidth }}
        />
        <StatTile
          label="Lessons done"
          value={`${totalLessonsDone}`}
          icon="checkmark-circle"
          bg={COLORS.mint}
          iconColor={COLORS.success}
          style={{ width: statWidth }}
        />
        <StatTile
          label="Achievements"
          value={`${achUnlocked}/${ACHIEVEMENTS.length}`}
          icon="medal"
          bg={COLORS.lavender}
          style={{ width: statWidth }}
        />
      </View>

      {/* Weekly XP chart */}
      {state.week.length > 0 ? (
        <NeoCard>
          <SectionTitle
            title="Last 7 days"
            subtitle={`Daily goal: ${state.dailyGoalXp} XP`}
            right={<Chip label={`${state.todayXp} XP today`} icon="today" bg={COLORS.secondaryBlue} />}
          />
          <View style={styles.chart}>
            {state.week.map((day) => {
              const isToday = day.date === todayDate;
              const ratio = Math.min(1, day.xp / goal);
              const barHeight = day.xp > 0 ? Math.max(6, Math.round(ratio * 76)) : 0;
              return (
                <View
                  key={day.date}
                  style={styles.chartCol}
                  accessible
                  accessibilityLabel={`${friendlyDate(day.date)}: ${day.xp} XP`}
                >
                  <View style={styles.chartBarSlot}>
                    {day.xp > 0 ? (
                      <View
                        style={[
                          styles.chartBar,
                          {
                            height: barHeight,
                            backgroundColor: isToday ? COLORS.primary : COLORS.secondaryBlue,
                            borderColor: COLORS.navy,
                          },
                        ]}
                      />
                    ) : null}
                  </View>
                  <Text style={[styles.chartLabel, isToday && styles.chartLabelToday]}>
                    {weekdayLetter(day.date)}
                  </Text>
                </View>
              );
            })}
          </View>
          {/* Baseline: keeps 0-XP days visible without implying activity */}
          <View style={styles.chartBaseline} />
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.primary }]} />
            <Text style={styles.legendText}>XP earned per day</Text>
            <Text style={styles.legendHint}>today is highlighted</Text>
          </View>
        </NeoCard>
      ) : null}

      {/* Course progress - compact summaries, one expanded at a time */}
      <SectionTitle title="Courses" subtitle="Tap a course to see its details." />
      <View style={styles.courseList}>
        {courses.map((course) => {
          const progress = state.courses[course.id] ?? null;
          return (
            <CourseProgressCard
              key={course.id}
              course={course}
              progress={progress}
              expanded={expandedCourseId === course.id}
              onToggle={() =>
                setExpandedCourseId((current) => (current === course.id ? null : course.id))
              }
            />
          );
        })}
      </View>

      {/* Recent activity */}
      <NeoCard>
        <SectionTitle title="Recent activity" subtitle="Your latest sessions and exams." />
        {visibleActivity.length === 0 ? (
          <Text style={styles.emptyText}>Complete a lesson to start your history.</Text>
        ) : (
          <View style={styles.activityList}>
            {visibleActivity.map((item, index) => {
              const meta = KIND_META[item.kind];
              return (
                <View key={`${item.refId}-${index}`} style={[styles.activityRow, { backgroundColor: meta.bg }]}>
                  <View style={styles.activityIcon}>
                    <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={16} color={COLORS.navy} />
                  </View>
                  <View style={styles.activityBody}>
                    <Text style={styles.activityTitle}>
                      {item.kind === 'lesson' ? lessonTitle(item.refId) : examTitle(item)}
                    </Text>
                    <Text style={styles.activityMeta}>
                      {meta.label} - {friendlyDate(item.at.slice(0, 10))}
                    </Text>
                  </View>
                  {item.score !== null ? (
                    <Text style={styles.activityScore}>{item.score}%</Text>
                  ) : null}
                </View>
              );
            })}
            {activity.length > visibleActivity.length ? (
              <Text style={styles.activityMore}>
                +{activity.length - visibleActivity.length} earlier sessions in your history
              </Text>
            ) : null}
          </View>
        )}
      </NeoCard>

      {/* Achievements - compact grid */}
      <NeoCard>
        <SectionTitle
          title="Achievements"
          subtitle={`${achUnlocked} of ${ACHIEVEMENTS.length} unlocked`}
        />
        <View style={styles.achGrid}>
          {ACHIEVEMENTS.map((ach) => {
            const unlockedAt = state.achievements.find((a) => a.id === ach.id);
            const unlocked = Boolean(unlockedAt);
            const bg = unlocked ? ACCENT_BG[ach.accent] : COLORS.lockedBg;
            return (
              <View key={ach.id} style={[styles.achTile, { backgroundColor: bg, width: achWidth }]}>
                <View style={styles.achTopRow}>
                  <View style={styles.achIcon}>
                    <Ionicons
                      name={ach.icon as keyof typeof Ionicons.glyphMap}
                      size={18}
                      color={unlocked ? COLORS.navy : COLORS.textFaint}
                    />
                  </View>
                  {unlocked ? (
                    <Ionicons name="checkmark-circle" size={16} color={COLORS.success} />
                  ) : (
                    <Ionicons name="lock-closed" size={14} color={COLORS.textFaint} />
                  )}
                </View>
                <Text style={[styles.achTitle, !unlocked && styles.achTitleLocked]}>{ach.title}</Text>
                <Text style={styles.achDesc}>{ach.description}</Text>
                <Text style={[styles.achState, !unlocked && styles.achStateLocked]}>
                  {unlocked
                    ? `Unlocked - ${friendlyDate(unlockedAt!.unlockedAt.slice(0, 10))}`
                    : `Locked - ${ach.requirement}`}
                </Text>
              </View>
            );
          })}
        </View>
      </NeoCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.xl,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: SPACING.lg,
    paddingHorizontal: SPACING.sm,
  },
  chartCol: {
    alignItems: 'center',
    flex: 1,
  },
  chartBarSlot: {
    height: 88,
    justifyContent: 'flex-end',
    width: '100%',
    alignItems: 'center',
  },
  chartBar: {
    width: 24,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderRadius: 6,
  },
  chartBaseline: {
    height: 2,
    backgroundColor: COLORS.shadow,
    marginHorizontal: SPACING.sm,
  },
  chartLabel: {
    fontFamily: FONT.bold,
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 6,
  },
  chartLabelToday: {
    color: COLORS.primary,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: SPACING.md,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: COLORS.navy,
  },
  legendText: {
    fontFamily: FONT.semibold,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  legendHint: {
    fontFamily: FONT.regular,
    fontSize: 11,
    color: COLORS.textFaint,
    flex: 1,
    textAlign: 'right',
  },
  courseList: {
    gap: SPACING.md,
  },
  activityList: {
    gap: SPACING.md,
    marginTop: SPACING.md,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    minHeight: 52,
  },
  activityIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityBody: {
    flex: 1,
  },
  activityTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.navy,
  },
  activityMeta: {
    fontFamily: FONT.semibold,
    fontSize: 11.5,
    color: COLORS.navy,
    opacity: 0.7,
    marginTop: 2,
  },
  activityScore: {
    fontFamily: FONT.extrabold,
    fontSize: 14,
    color: COLORS.navy,
  },
  activityMore: {
    fontFamily: FONT.semibold,
    fontSize: 11.5,
    color: COLORS.textFaint,
    textAlign: 'center',
    marginTop: 2,
  },
  emptyText: {
    fontFamily: FONT.regular,
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: SPACING.md,
  },
  achGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
    marginTop: SPACING.md,
  },
  achTile: {
    alignItems: 'flex-start',
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 6,
  },
  achTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
  },
  achIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 13.5,
    lineHeight: 18,
    color: COLORS.navy,
  },
  achTitleLocked: {
    color: COLORS.textFaint,
  },
  achDesc: {
    fontFamily: FONT.regular,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.textMuted,
  },
  achState: {
    fontFamily: FONT.bold,
    fontSize: 11,
    lineHeight: 15,
    color: COLORS.success,
    marginTop: 2,
  },
  achStateLocked: {
    color: COLORS.textMuted,
  },
});