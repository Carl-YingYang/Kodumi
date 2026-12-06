import { useEffect, useMemo, useState } from 'react';
import { LayoutChangeEvent, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Chip, NeoCard, ProgressBar, SectionTitle } from '@/components/ui/primitives';
import { CourseProgressCard } from '@/components/cards/CourseProgressCard';
import { FONT, RADIUS, SPACING, accentBg, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import { ACHIEVEMENTS } from '@/features/gamification/achievements';
import { availableCourses, getCourse, getModule } from '@/features/learning/courseRegistry';
import {
  displayNameForCourse,
  preheatCustomCourseTitles,
} from '@/features/learning/customCourses';
import { loadJoinedCourses, type JoinedCourse } from '@/features/learning/joinedCourses';
import { loadRecentActivity } from '@/database/repository';
import { useAppState } from '@/state/AppStateProvider';
import { useAuth } from '@/state/AuthProvider';
import { RecentActivityItem } from '@/types';
import { weekdayLetter, friendlyDate } from '@/utils/date';

const KIND_META: Record<
  RecentActivityItem['kind'],
  { icon: keyof typeof Ionicons.glyphMap; label: string }
> = {
  lesson: { icon: 'book', label: 'Lesson' },
  module_exam: { icon: 'library', label: 'Module exam' },
  course_exam: { icon: 'school', label: 'Course exam' },
  diagnostic: { icon: 'rocket', label: 'Jump ahead' },
};

/** Chart geometry: slot height and the pixel height of a 0 XP day stub. */
const CHART_SLOT = 96;
const ZERO_STUB = 3;
const BAR_MIN = 10;
const BAR_MAX = 84;

/** Multi-course progress overview: global stats, weekly history, per-course
 *  accordion, recent activity and achievements. */
export default function ProgressScreen() {
  const { state } = useAppState();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [activity, setActivity] = useState<RecentActivityItem[]>([]);
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  // Custom courses from Games the Player joined (empty for guests / offline).
  const [joinedCustom, setJoinedCustom] = useState<JoinedCourse[]>([]);
  // Real inner width of the achievements grid (inside a padded, bordered card).
  const [achGridWidth, setAchGridWidth] = useState(0);
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  useEffect(() => {
    let alive = true;
    // Hydrate the custom-course title cache first so recent activity rows from
    // Game Master custom courses show friendly names instead of raw ids.
    preheatCustomCourseTitles().then(() => {
      if (!alive) return;
      loadRecentActivity((courseId) => displayNameForCourse(courseId) ?? courseId).then((items) => {
        if (alive) setActivity(items);
      });
    });
    return () => {
      alive = false;
    };
  }, [state]);

  useEffect(() => {
    // Joined courses read through RLS; offline-safe (errors resolve to []).
    let alive = true;
    loadJoinedCourses().then((rows) => {
      if (alive) setJoinedCustom(rows.filter((course) => course.type === 'custom'));
    });
    return () => {
      alive = false;
    };
  }, [user]);

  if (!state) return null;
  const goal = Math.max(1, state.dailyGoalXp);
  const achUnlocked = state.achievements.length;
  const registryCourses = availableCourses();

  // 2x2 stat grid on phones; 4 columns once there is comfortable width.
  const statCols = windowWidth >= 520 ? 4 : 2;
  const statGap = SPACING.md;
  const statTileWidth =
    (windowWidth - 2 * SPACING.lg - (statCols - 1) * statGap) / statCols;

  // The grid lives INSIDE a NeoCard (border + padding), so size the tiles from the
  // grid's measured width, not the window width. Window-based math overflowed the
  // card and wrapped everything into one half-width column.
  const achGap = SPACING.md;
  const achievementCols = achGridWidth >= 460 ? 3 : 2;
  const achTileWidth =
    achGridWidth > 0
      ? Math.floor((achGridWidth - (achievementCols - 1) * achGap) / achievementCols)
      : undefined;
  const onAchGridLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w !== achGridWidth) setAchGridWidth(w);
  };

  const lessonTitle = (lessonId: string) => {
    for (const course of registryCourses) {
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

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle title="Your progress" subtitle="Everything is stored on this device." />

      {/* Global stats - 2x2 on phones so labels never squeeze or truncate */}
      <View style={[styles.statGrid, { gap: statGap }]}>
        <NeoCard bg={C.yellow} shadow={3} style={[styles.statTile, { width: statTileWidth }]}>
          <View style={[styles.statIcon, { borderColor: C.outline, backgroundColor: C.surface }]}>
            <Ionicons name="flash" size={17} color={C.navy} />
          </View>
          <Text style={[styles.statValue, { color: C.navy }]}>{state.totalXp}</Text>
          <Text style={[styles.statLabel, { color: C.textMuted }]}>Total XP</Text>
        </NeoCard>
        <NeoCard bg={C.coral} shadow={3} style={[styles.statTile, { width: statTileWidth }]}>
          <View style={[styles.statIcon, { borderColor: C.outline, backgroundColor: C.surface }]}>
            <Ionicons name="flame" size={17} color={C.danger} />
          </View>
          <Text style={[styles.statValue, { color: C.navy }]}>{state.streak}</Text>
          <Text style={[styles.statLabel, { color: C.textMuted }]}>Day streak</Text>
        </NeoCard>
        <NeoCard bg={C.mint} shadow={3} style={[styles.statTile, { width: statTileWidth }]}>
          <View style={[styles.statIcon, { borderColor: C.outline, backgroundColor: C.surface }]}>
            <Ionicons name="checkmark-circle" size={17} color={C.success} />
          </View>
          <Text style={[styles.statValue, { color: C.navy }]}>
            {registryCourses.reduce(
              (n, c) => n + (state.courses[c.id]?.completedLessonIds.length ?? 0),
              0
            )}
          </Text>
          <Text style={[styles.statLabel, { color: C.textMuted }]}>Lessons done</Text>
        </NeoCard>
        <NeoCard bg={C.lavender} shadow={3} style={[styles.statTile, { width: statTileWidth }]}>
          <View style={[styles.statIcon, { borderColor: C.outline, backgroundColor: C.surface }]}>
            <Ionicons name="medal" size={17} color={C.navy} />
          </View>
          <Text style={[styles.statValue, { color: C.navy }]}>
            {achUnlocked}/{ACHIEVEMENTS.length}
          </Text>
          <Text style={[styles.statLabel, { color: C.textMuted }]}>Achievements</Text>
        </NeoCard>
      </View>

      {/* Weekly goal history - honest zero bars, baseline and goal line */}
      <NeoCard>
        <SectionTitle
          title="Last 7 days"
          subtitle={`Daily goal: ${state.dailyGoalXp} XP`}
          right={<Chip label={`${state.todayXp} XP today`} icon="today" bg={C.secondaryBlue} />}
        />
        <View style={styles.chartArea}>
          {/* Bars row: the bottom border doubles as the shared baseline. */}
          <View style={styles.barsRow}>
            {state.week.map((day) => {
              const isToday = day.date === state.week[state.week.length - 1].date;
              const ratio = Math.min(1, day.xp / goal);
              // Honest heights: 0 XP days stay flat at the baseline.
              const h = day.xp === 0 ? ZERO_STUB : BAR_MIN + ratio * (BAR_MAX - BAR_MIN);
              return (
                <View key={day.date} style={styles.chartCol}>
                  <View style={styles.chartBarSlot}>
                    <View
                      style={[
                        day.xp === 0 ? styles.chartStub : styles.chartBar,
                        {
                          height: h,
                          backgroundColor: day.xp === 0
                            ? C.textFaint
                            : isToday
                              ? C.primary
                              : C.secondaryBlue,
                          borderColor: C.outline,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
            {/* Daily goal guide line (dashed) */}
            <View
              style={[styles.goalLine, { borderBottomColor: C.textFaint }]}
              pointerEvents="none"
            />
          </View>
          <View style={styles.labelsRow}>
            {state.week.map((day) => {
              const isToday = day.date === state.week[state.week.length - 1].date;
              return (
                <Text
                  key={day.date}
                  style={[styles.chartLabel, { color: C.textMuted }, isToday && styles.chartLabelToday]}
                >
                  {weekdayLetter(day.date)}
                </Text>
              );
            })}
          </View>
        </View>
        <View style={[styles.legendRow, { borderTopColor: C.secondaryBlue }]}>
          <View style={[styles.legendDot, { backgroundColor: C.primary, borderColor: C.outline }]} />
          <Text style={[styles.legendText, { color: C.textMuted }]}>XP per day</Text>
          <Text style={[styles.legendHint, { color: C.textFaint }]}>
            dashed line = daily goal, flat = 0 XP
          </Text>
        </View>
      </NeoCard>

      {/* Courses - compact accordion, one expanded at a time */}
      <View style={styles.courseList}>
        {registryCourses.map((course) => (
          <CourseProgressCard
            key={course.id}
            course={course}
            progress={state.courses[course.id]}
            expanded={expandedCourseId === course.id}
            onToggle={() =>
              setExpandedCourseId((prev) => (prev === course.id ? null : course.id))
            }
          />
        ))}

        {/* Joined custom courses - same collapsed row pattern, open the
            course screen on tap (it resolves custom content via cache/RLS). */}
        {joinedCustom.map((course) => {
          const progress = state.courses[course.courseId];
          const done = progress?.completedLessonIds.length ?? 0;
          const total = Math.max(course.lessonCount, done);
          const percent = total > 0 ? Math.round((done / total) * 100) : 0;
          return (
            <View
              key={course.courseId}
              style={[styles.customCard, { backgroundColor: C.surface, borderColor: C.outline }]}
            >
              <Pressable
                onPress={() =>
                  router.push({ pathname: '/course/[courseId]', params: { courseId: course.courseId } })
                }
                accessibilityRole="button"
                accessibilityLabel={`Open custom course ${course.title}, ${percent} percent complete`}
                style={({ pressed }) => [styles.customRow, pressed && styles.customRowPressed]}
              >
                <View style={styles.customTop}>
                  <View style={[styles.customLangBadge, { backgroundColor: C.lavender, borderColor: C.outline }]}>
                    <Text style={styles.customLangText}>{course.language}</Text>
                  </View>
                  <View style={styles.customMain}>
                    <Text style={[styles.customTitle, { color: C.navy }]} numberOfLines={1}>
                      {course.title}
                    </Text>
                    <View style={styles.customChips}>
                      <Chip label="Custom course" icon="sparkles" bg={C.lavender} />
                      <Chip label={`From ${course.gameName}`} icon="game-controller" bg={C.secondaryBlue} />
                    </View>
                  </View>
                  <Text style={[styles.customPercent, { color: C.primary }]}>{percent}%</Text>
                </View>
                <ProgressBar value={percent} max={100} height={10} style={{ marginTop: SPACING.md }} />
                <Text style={[styles.customLessons, { color: C.textMuted }]}>
                  {done} / {total} lessons complete
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      {/* Recent activity */}
      <NeoCard>
        <SectionTitle title="Recent activity" subtitle="Your latest sessions and exams." />
        {activity.length === 0 ? (
          <Text style={[styles.emptyText, { color: C.textMuted }]}>
            Complete a lesson to start your history.
          </Text>
        ) : (
          <View style={styles.activityList}>
            {activity.map((item, index) => {
              const meta = KIND_META[item.kind];
              return (
                <View
                  key={`${item.refId}-${index}`}
                  style={[styles.activityRow, { borderColor: C.outline, backgroundColor: C.surface }]}
                >
                  <View style={[styles.activityIcon, { borderColor: C.outline, backgroundColor: accents[KIND_BG[item.kind]] ?? C.secondaryBlue }]}>
                    <Ionicons name={meta.icon} size={15} color={C.navy} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.activityTitle, { color: C.navy }]} numberOfLines={2}>
                      {item.kind === 'lesson' ? lessonTitle(item.refId) : examTitle(item)}
                    </Text>
                    <Text style={[styles.activityMeta, { color: C.textMuted }]}>
                      {meta.label} - {friendlyDate(item.at.slice(0, 10))}
                    </Text>
                  </View>
                  {item.score !== null ? (
                    <Text style={[styles.activityScore, { color: C.navy }]}>{item.score}%</Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </NeoCard>

      {/* Achievements - compact 2-column grid (3 columns on wide screens) */}
      <NeoCard>
        <SectionTitle
          title="Achievements"
          subtitle={`${achUnlocked} of ${ACHIEVEMENTS.length} unlocked`}
        />
        <View style={[styles.achGrid, { gap: achGap }]} onLayout={onAchGridLayout}>
          {ACHIEVEMENTS.map((ach) => {
            const unlockedAt = state.achievements.find((a) => a.id === ach.id);
            return (
              <View
                key={ach.id}
                style={[
                  styles.achCard,
                  unlockedAt ? styles.achCardUnlocked : styles.achCardLocked,
                  {
                    // Before the first measurement, fall back to two columns.
                    width: achTileWidth ?? '47%',
                    backgroundColor: unlockedAt
                      ? accents[ach.accent] ?? C.secondaryBlue
                      : C.lockedBg,
                    borderColor: C.outline,
                  },
                ]}
              >
                <View style={styles.achHead}>
                  <View style={[styles.achIcon, { borderColor: C.outline, backgroundColor: C.surface }]}>
                    <Ionicons
                      name={ach.icon as keyof typeof Ionicons.glyphMap}
                      size={18}
                      color={unlockedAt ? C.navy : C.textFaint}
                    />
                  </View>
                  {/* State is icon + text, never color alone. */}
                  <Ionicons
                    name={unlockedAt ? 'checkmark-circle' : 'lock-closed'}
                    size={15}
                    color={unlockedAt ? C.success : C.textFaint}
                  />
                </View>
                <Text style={[styles.achTitle, { color: unlockedAt ? C.navy : C.textMuted }]}>
                  {ach.title}
                </Text>
                <Text style={[styles.achDesc, { color: unlockedAt ? C.navy : C.textFaint }]}>
                  {ach.description}
                </Text>
                <Text
                  style={[
                    styles.achStatus,
                    { color: unlockedAt ? C.success : C.textMuted },
                  ]}
                >
                  {unlockedAt
                    ? `Unlocked - ${friendlyDate(unlockedAt.unlockedAt.slice(0, 10))}`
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

/** Activity rows use soft accents instead of full pastel fills. */
const KIND_BG: Record<RecentActivityItem['kind'], string> = {
  lesson: 'blue',
  module_exam: 'lavender',
  course_exam: 'yellow',
  diagnostic: 'mint',
};

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    statGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    statTile: {
      padding: SPACING.md,
      gap: 6,
      alignItems: 'flex-start',
    },
    statIcon: {
      width: 30,
      height: 30,
      borderRadius: 9,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statValue: {
      fontFamily: FONT.extrabold,
      fontSize: 21,
    },
    statLabel: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    chartArea: {
      marginTop: SPACING.lg,
      paddingHorizontal: SPACING.sm,
    },
    barsRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      borderBottomWidth: 2,
      borderBottomColor: C.outline,
    },
    goalLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: BAR_MAX,
      borderBottomWidth: 2,
      borderStyle: 'dashed',
      opacity: 0.6,
    },
    labelsRow: {
      flexDirection: 'row',
    },
    chartCol: {
      alignItems: 'center',
      flex: 1,
    },
    chartBarSlot: {
      height: CHART_SLOT,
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
    chartStub: {
      width: 24,
      borderRadius: 2,
    },
    chartLabel: {
      fontFamily: FONT.bold,
      fontSize: 11,
      marginTop: 6,
      flex: 1,
      textAlign: 'center',
    },
    chartLabelToday: {
      color: C.primary,
    },
    legendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: SPACING.md,
      paddingTop: SPACING.sm,
      borderTopWidth: 2,
    },
    legendDot: {
      width: 10,
      height: 10,
      borderRadius: 4,
      borderWidth: 2,
    },
    legendText: {
      fontFamily: FONT.semibold,
      fontSize: 11,
    },
    legendHint: {
      fontFamily: FONT.regular,
      fontSize: 11,
      flex: 1,
      textAlign: 'right',
    },
    courseList: {
      gap: SPACING.md,
    },
    customCard: {
      borderRadius: RADIUS.lg,
      borderWidth: 2.5,
      overflow: 'hidden',
    },
    customRow: {
      padding: SPACING.lg,
    },
    customRowPressed: {
      backgroundColor: C.secondaryBlue,
    },
    customTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    customLangBadge: {
      minWidth: 46,
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: RADIUS.sm,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    customLangText: {
      fontFamily: FONT.bold,
      fontSize: 11,
      color: C.navy,
    },
    customMain: {
      flex: 1,
    },
    customTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
    },
    customChips: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      marginTop: 4,
    },
    customPercent: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
    },
    customLessons: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      marginTop: SPACING.sm,
    },
    activityList: {
      gap: SPACING.sm,
      marginTop: SPACING.md,
    },
    activityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 56,
    },
    activityIcon: {
      width: 34,
      height: 34,
      borderRadius: 10,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    activityTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
    },
    activityMeta: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      marginTop: 2,
    },
    activityScore: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    emptyText: {
      fontFamily: FONT.regular,
      fontSize: 13,
      marginTop: SPACING.md,
    },
    achGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      marginTop: SPACING.md,
    },
    achCard: {
      borderRadius: RADIUS.md,
      borderWidth: 2,
      padding: SPACING.md,
      gap: 6,
    },
    achCardUnlocked: {
      borderStyle: 'solid',
    },
    achCardLocked: {
      borderStyle: 'dashed',
      opacity: 0.92,
    },
    achHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    achIcon: {
      width: 36,
      height: 36,
      borderRadius: 11,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    achTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      lineHeight: 18,
    },
    achDesc: {
      fontFamily: FONT.regular,
      fontSize: 11.5,
      lineHeight: 15,
    },
    achStatus: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      lineHeight: 14,
      marginTop: 2,
    },
  });
