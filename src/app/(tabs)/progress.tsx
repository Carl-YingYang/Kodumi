import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { ACCENT_BG, Chip, NeoCard, ProgressBar, SectionTitle, StatTile } from '@/components/ui/primitives';
import { COLORS, FONT, RADIUS, SPACING } from '@/constants/theme';
import { ACHIEVEMENTS } from '@/features/gamification/achievements';
import {
  courseCompletionPercent,
  courseOrder,
  getCourse,
  getModule,
  getModuleLessons,
  isLessonCompleted,
  isScopeTestedOut,
} from '@/features/learning/courseRegistry';
import { loadRecentActivity } from '@/database/repository';
import { useAppState } from '@/state/AppStateProvider';
import { RecentActivityItem } from '@/types';
import { weekdayLetter, friendlyDate } from '@/utils/date';

function formatDuration(totalSec: number): string {
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${Math.max(1, Math.round(totalSec / 60))}m`;
}

const KIND_META: Record<RecentActivityItem['kind'], { icon: string; label: string; bg: string }> = {
  lesson: { icon: 'book', label: 'Lesson', bg: COLORS.secondaryBlue },
  module_exam: { icon: 'library', label: 'Module exam', bg: COLORS.lavender },
  course_exam: { icon: 'school', label: 'Course exam', bg: COLORS.yellow },
  diagnostic: { icon: 'rocket', label: 'Jump ahead', bg: COLORS.mint },
};

/** Multi-course progress overview: global stats, per-course metrics, history. */
export default function ProgressScreen() {
  const { state } = useAppState();
  const insets = useSafeAreaInsets();
  const [activity, setActivity] = useState<RecentActivityItem[]>([]);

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
  const courses = Object.values(state.courses);

  const lessonTitle = (lessonId: string) => {
    for (const course of Object.values(state.courses)) {
      const courseObj = getCourse(course.courseId);
      const lesson = courseObj?.lessons.find((l) => l.id === lessonId);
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

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle title="Your progress" subtitle="Everything is stored on this device." />

      {/* Global stats */}
      <View style={styles.statGrid}>
        <StatTile label="Total XP" value={`${state.totalXp}`} icon="flash" bg={COLORS.yellow} />
        <StatTile
          label="Day streak"
          value={`${state.streak}`}
          icon="flame"
          bg={COLORS.coral}
          iconColor={COLORS.danger}
        />
        <StatTile
          label="Lessons done"
          value={`${courses.reduce((n, c) => n + c.completedLessonIds.length, 0)}`}
          icon="checkmark-circle"
          bg={COLORS.mint}
          iconColor={COLORS.success}
        />
        <StatTile
          label="Achievements"
          value={`${achUnlocked}/${ACHIEVEMENTS.length}`}
          icon="medal"
          bg={COLORS.lavender}
        />
      </View>

      {/* Weekly goal history */}
      <NeoCard>
        <SectionTitle
          title="Last 7 days"
          subtitle={`Daily goal: ${state.dailyGoalXp} XP`}
          right={<Chip label={`${state.todayXp} XP today`} icon="today" bg={COLORS.secondaryBlue} />}
        />
        <View style={styles.chart}>
          {state.week.map((day) => {
            const isToday = day.date === state.week[state.week.length - 1].date;
            const ratio = Math.min(1, day.xp / goal);
            const h = 12 + ratio * 84;
            return (
              <View key={day.date} style={styles.chartCol}>
                <View style={styles.chartBarSlot}>
                  <View
                    style={[
                      styles.chartBar,
                      {
                        height: h,
                        backgroundColor: isToday ? COLORS.primary : COLORS.secondaryBlue,
                        borderColor: COLORS.navy,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.chartLabel, isToday && styles.chartLabelToday]}>
                  {weekdayLetter(day.date)}
                </Text>
              </View>
            );
          })}
        </View>
        <View style={styles.legendRow}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.primary }]} />
          <Text style={styles.legendText}>XP earned per day</Text>
          <Text style={styles.legendHint}>bars grow with XP earned that day</Text>
        </View>
      </NeoCard>

      {/* Per-course cards */}
      {courses.map((progress) => {
        const course = getCourse(progress.courseId);
        if (!course) return null;
        const percent = courseCompletionPercent(course, progress);
        const tested = courseOrder(course).filter((l) => isScopeTestedOut(progress, 'lesson', l.id)).length;
        const courseExamId = `course:${course.id}`;
        const courseExam = progress.exams[courseExamId];
        const moduleExamIds = course.modules.map((m) => `module:${course.id}:${m.id}`);
        const bestModuleScore = Math.max(
          0,
          ...moduleExamIds.map((id) => Math.round(progress.exams[id]?.best ?? 0))
        );
        return (
          <NeoCard key={progress.courseId}>
            <SectionTitle
              title={course.title}
              subtitle={`Course XP: ${progress.xp}`}
              right={<Chip label={`${percent}%`} icon="stats-chart" bg={ACCENT_BG[course.accent] ?? COLORS.secondaryBlue} />}
            />
            <ProgressBar value={percent} max={100} style={{ marginTop: SPACING.md }} />
            <View style={styles.courseStatGrid}>
              <View style={styles.courseStat}>
                <Text style={styles.courseStatValue}>{progress.completedLessonIds.length}</Text>
                <Text style={styles.courseStatLabel}>Completed</Text>
              </View>
              <View style={styles.courseStat}>
                <Text style={styles.courseStatValue}>{tested}</Text>
                <Text style={styles.courseStatLabel}>Tested out</Text>
              </View>
              <View style={styles.courseStat}>
                <Text style={styles.courseStatValue}>
                  {courseExam ? `${Math.round(courseExam.best)}%` : '-'}
                </Text>
                <Text style={styles.courseStatLabel}>Best final</Text>
              </View>
              <View style={styles.courseStat}>
                <Text style={styles.courseStatValue}>{bestModuleScore || '-'}</Text>
                <Text style={styles.courseStatLabel}>Best module</Text>
              </View>
              <View style={styles.courseStat}>
                <Text style={styles.courseStatValue}>
                  {courseExam ? `${Math.round(courseExam.latest)}%` : '-'}
                </Text>
                <Text style={styles.courseStatLabel}>Latest exam</Text>
              </View>
              <View style={styles.courseStat}>
                <Text style={styles.courseStatValue}>{formatDuration(progress.timeSpentSec)}</Text>
                <Text style={styles.courseStatLabel}>Time learning</Text>
              </View>
            </View>

            {/* Module progress */}
            <View style={styles.moduleProgressList}>
              {course.modules.map((mod) => {
                const lessons = getModuleLessons(course, mod.id);
                const modDone = lessons.filter(
                  (l) => isLessonCompleted(course, l.id, progress) || isScopeTestedOut(progress, 'lesson', l.id)
                ).length;
                return (
                  <View key={mod.id}>
                    <View style={styles.moduleRow}>
                      <Text style={styles.moduleName}>{mod.title}</Text>
                      <Text style={styles.moduleCount}>
                        {modDone}/{lessons.length}
                      </Text>
                    </View>
                    <ProgressBar
                      value={modDone}
                      max={lessons.length}
                      color={mod.accent === 'lavender' ? COLORS.primary : COLORS.success}
                      style={{ marginTop: 8 }}
                    />
                  </View>
                );
              })}
            </View>
          </NeoCard>
        );
      })}

      {/* Recent activity */}
      <NeoCard>
        <SectionTitle title="Recent activity" subtitle="Your latest sessions and exams." />
        {activity.length === 0 ? (
          <Text style={styles.emptyText}>Complete a lesson to start your history.</Text>
        ) : (
          <View style={styles.activityList}>
            {activity.map((item, index) => {
              const meta = KIND_META[item.kind];
              return (
                <View key={`${item.refId}-${index}`} style={[styles.activityRow, { backgroundColor: meta.bg }]}>
                  <View style={styles.activityIcon}>
                    <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={16} color={COLORS.navy} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.activityTitle} numberOfLines={1}>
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
          </View>
        )}
      </NeoCard>

      {/* Achievements */}
      <NeoCard>
        <SectionTitle
          title="Achievements"
          subtitle={`${achUnlocked} of ${ACHIEVEMENTS.length} unlocked`}
        />
        <View style={{ gap: SPACING.md }}>
          {ACHIEVEMENTS.map((ach) => {
            const unlockedAt = state.achievements.find((a) => a.id === ach.id);
            const bg = unlockedAt ? ACCENT_BG[ach.accent] : COLORS.lockedBg;
            return (
              <View key={ach.id} style={[styles.achCard, { backgroundColor: bg }]}>
                <View style={styles.achIcon}>
                  <Ionicons
                    name={ach.icon as keyof typeof Ionicons.glyphMap}
                    size={20}
                    color={unlockedAt ? COLORS.navy : COLORS.textFaint}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.achTitle, !unlockedAt && { color: COLORS.textFaint }]}>
                    {ach.title}
                  </Text>
                  <Text style={[styles.achDesc, !unlockedAt && { color: COLORS.textFaint }]}>
                    {ach.description}
                  </Text>
                </View>
                <Text style={[styles.achDate, !unlockedAt && { color: COLORS.textFaint }]}>
                  {unlockedAt ? friendlyDate(unlockedAt.unlockedAt.slice(0, 10)) : ach.requirement}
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
    gap: SPACING.lg,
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
    height: 100,
    justifyContent: 'flex-end',
    width: '100%',
    alignItems: 'center',
  },
  chartBar: {
    width: 22,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderRadius: 6,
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
  courseStatGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
    marginTop: SPACING.lg,
  },
  courseStat: {
    width: '30%',
    backgroundColor: COLORS.secondaryBlue,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    alignItems: 'center',
    gap: 2,
  },
  courseStatValue: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
  },
  courseStatLabel: {
    fontFamily: FONT.semibold,
    fontSize: 10.5,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  moduleProgressList: {
    gap: SPACING.lg,
    marginTop: SPACING.lg,
  },
  moduleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  moduleName: {
    fontFamily: FONT.bold,
    fontSize: 14,
    color: COLORS.navy,
  },
  moduleCount: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: COLORS.textMuted,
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
    minHeight: 56,
  },
  activityIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 13.5,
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
  emptyText: {
    fontFamily: FONT.regular,
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: SPACING.md,
  },
  achCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  achIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 14,
    color: COLORS.navy,
  },
  achDesc: {
    fontFamily: FONT.regular,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  achDate: {
    fontFamily: FONT.bold,
    fontSize: 11,
    color: COLORS.navy,
    maxWidth: 76,
    textAlign: 'right',
  },
});
