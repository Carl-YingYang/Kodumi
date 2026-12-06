import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { CharacterStage } from '@/components/characters/CharacterStage';
import { Chip, NeoCard, ProgressBar, SectionTitle } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from "@/constants/theme";
import { useTheme } from '@/state/ThemeProvider';
import { ACHIEVEMENTS } from '@/features/gamification/achievements';
import {
  courseCompletionPercent,
  courseOrder,
  getCourse,
  getModule,
  resolveContinueTarget,
  type CourseProgressStateLike,
} from '@/features/learning/courseRegistry';
import { isCustomCourseId, resolveCourse } from '@/features/learning/customCourses';
import type { Course, Lesson } from '@/types';
import { useAppState } from '@/state/AppStateProvider';
import { friendlyDate } from '@/utils/date';

const TIPS = [
  'Ready for a new quest?',
  'Every line of code makes you stronger!',
  'Small steps, big adventures.',
  'Bugs are just puzzles in disguise.',
  'Consistency beats intensity.',
];

interface ContinueTarget {
  course: Course;
  lesson: Lesson;
}

/**
 * Async continue-target resolution for Home:
 *  - Bundled courses behave exactly like resolveContinueTarget.
 *  - When the last active course is a Game Master custom course (uuid id, not
 *    in the bundled registry), it is resolved through the custom-course loader
 *    (SQLite cache first, Supabase refresh when online) and the continue card
 *    points at its first incomplete lesson.
 *  - Unresolvable ids fall back to the plain bundled logic (discover card).
 */
async function resolveContinueTargetAsync(
  courses: Record<string, CourseProgressStateLike>,
  lastCourseId: string | null,
  lastLessonId: string | null,
): Promise<ContinueTarget | undefined> {
  if (lastCourseId && !getCourse(lastCourseId) && isCustomCourseId(lastCourseId)) {
    const custom = await resolveCourse(lastCourseId);
    if (custom && custom.lessons.length > 0) {
      const progress = courses[lastCourseId];
      const completed = new Set(progress?.completedLessonIds ?? []);
      const tested = new Set(
        (progress?.testedOut ?? [])
          .filter((scope) => scope.scopeType === 'lesson')
          .map((scope) => scope.scopeId),
      );
      // Prefer the stored last lesson when it is still incomplete.
      const stored = lastLessonId
        ? custom.lessons.find((lesson) => lesson.id === lastLessonId)
        : undefined;
      if (stored && !completed.has(stored.id) && !tested.has(stored.id)) {
        return { course: custom, lesson: stored };
      }
      const next = courseOrder(custom).find(
        (lesson) => !completed.has(lesson.id) && !tested.has(lesson.id),
      );
      if (next) return { course: custom, lesson: next };
      // Custom course fully completed: fall through to bundled behavior.
    }
  }
  return resolveContinueTarget(courses, lastCourseId, lastLessonId);
}

export default function HomeScreen() {
  const { state } = useAppState();
  const { colors: C, resolved, setMode } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(C), [C]);

  const tip = useMemo(() => {
    const day = Number(new Date().getDate() + new Date().getMonth() * 31);
    return TIPS[day % TIPS.length];
  }, []);

  // Continue-first target: starts with the bundled computation for an instant
  // first paint, then the async refinement lets Game Master custom courses
  // take over (see resolveContinueTargetAsync).
  const [target, setTarget] = useState<ContinueTarget | undefined>(() =>
    state ? resolveContinueTarget(state.courses, state.lastCourseId, state.lastLessonId) : undefined,
  );

  useEffect(() => {
    if (!state) return;
    let alive = true;
    resolveContinueTargetAsync(state.courses, state.lastCourseId, state.lastLessonId).then((next) => {
      if (alive) setTarget(next);
    });
    return () => {
      alive = false;
    };
  }, [state]);

  if (!state) return null;

  const companion = state.selectedCompanion;
  const goalDone = state.todayXp >= state.dailyGoalXp;
  const latestAch = state.achievements[state.achievements.length - 1];
  const latestAchDef = latestAch ? ACHIEVEMENTS.find((a) => a.id === latestAch.id) : undefined;

  const targetCourse = target?.course;
  const targetLesson = target?.lesson;
  const targetModule = targetCourse && targetLesson ? getModule(targetCourse, targetLesson.moduleId) : undefined;
  const targetPercent = targetCourse && state.courses[targetCourse.id]
    ? courseCompletionPercent(targetCourse, state.courses[targetCourse.id])
    : 0;

  const activeCourses = Object.values(state.courses).filter((c) => c.completedLessonIds.length > 0);

  const openLesson = () => {
    if (!targetCourse || !targetLesson) return;
    router.push({
      pathname: '/lesson/[courseId]/[lessonId]',
      params: { courseId: targetCourse.id, lessonId: targetLesson.id },
    });
  };

  /** One-tap toggle: switching from 'system' starts an explicit light/dark choice. */
  const toggleDark = () => setMode(resolved === 'dark' ? 'light' : 'dark');

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header: brand + actions on one row, stat chips on their own row */}
      <View style={styles.headerBlock}>
        <View style={styles.headerTop}>
          <View style={styles.brand}>
            <Text style={styles.appName} numberOfLines={1}>
              Kodumi
            </Text>
            <Text style={styles.appTag} numberOfLines={2}>
              Learn to code with pixel friends
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={toggleDark}
              accessibilityRole="button"
              accessibilityLabel={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              accessibilityState={{ selected: resolved === 'dark' }}
              hitSlop={8}
              style={({ pressed }) => [styles.gearButton, pressed && styles.gearPressed]}
            >
              <Ionicons
                name={resolved === 'dark' ? 'sunny' : 'moon'}
                size={21}
                color={C.navy}
              />
            </Pressable>
            <Pressable
              onPress={() => router.push('/settings')}
              accessibilityRole="button"
              accessibilityLabel="Open settings"
              hitSlop={8}
              style={({ pressed }) => [styles.gearButton, pressed && styles.gearPressed]}
            >
              <Ionicons name="settings" size={22} color={C.navy} />
            </Pressable>
          </View>
        </View>
        <View style={styles.statRow}>
          <Chip label={`${state.totalXp} XP`} icon="flash" bg={C.yellow} />
          <Chip label={`${state.streak} day${state.streak === 1 ? '' : 's'}`} icon="flame" bg={C.coral} />
        </View>
      </View>

      {/* Mascot hero card */}
      <NeoCard bg={C.lavender} style={styles.heroCard}>
        <CharacterStage companion={companion} size="hero" style={{ flex: 1 }} />
        <View style={styles.bubbleWrap}>
          <View style={[styles.bubble, neoShadow(3, C.shadow), { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Text style={[styles.bubbleText, { color: C.navy }]}>{tip}</Text>
          </View>
          <View style={[styles.bubbleTail, { backgroundColor: C.surface, borderColor: C.outline }]} />
        </View>
      </NeoCard>

      {/* PICK UP WHERE YOU LEFT OFF - the most prominent section */}
      <NeoCard bg={C.secondaryBlue} style={styles.cardGap}>
        <View style={styles.continueHeader}>
          <Ionicons name="play-circle" size={18} color={C.primary} />
          <Text style={styles.continueTitle}>Pick up where you left off</Text>
        </View>
        {targetCourse && targetLesson ? (
          <>
            <Text style={styles.continueCourse}>{targetCourse.title}</Text>
            <Text style={styles.continueMeta}>
              {targetModule?.title} - Lesson: {targetLesson.title}
            </Text>
            <ProgressBar value={targetPercent} max={100} style={{ marginTop: SPACING.md }} />
            <View style={styles.progressRow}>
              <Text style={styles.progressLabel}>{targetPercent}% of the course</Text>
              <Chip
                label={`${state.courses[targetCourse.id]?.xp ?? 0} XP in course`}
                icon="flash"
                bg={C.yellow}
              />
            </View>
            <NeoButton
              label={targetPercent > 0 ? `Continue: ${targetLesson.title}` : `Start: ${targetLesson.title}`}
              icon="play"
              size="lg"
              fullWidth
              onPress={openLesson}
              style={{ marginTop: SPACING.lg }}
            />
          </>
        ) : (
          <>
            <Text style={styles.continueCourse}>Your adventure awaits</Text>
            <Text style={styles.continueMeta}>
              Every course is finished or not started yet. Visit the course library to pick your next
              quest.
            </Text>
            <NeoButton
              label="Browse courses"
              icon="map"
              size="lg"
              fullWidth
              onPress={() => router.push('/(tabs)/courses')}
              style={{ marginTop: SPACING.lg }}
            />
          </>
        )}
      </NeoCard>

      {/* Daily goal / quest */}
      <NeoCard style={styles.cardGap}>
        <View style={styles.goalRow}>
          <CharacterStage companion="moss" size="md" style={styles.goalSprite} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={styles.sectionMini}>
              <Text style={styles.todayQuest}>Today&apos;s quest</Text>
              <Chip
                label={goalDone ? 'Goal reached' : `${Math.max(0, state.dailyGoalXp - state.todayXp)} XP to go`}
                icon={goalDone ? 'checkmark-circle' : 'flag'}
                bg={goalDone ? C.mint : C.secondaryBlue}
              />
            </View>
            <Text style={styles.caption}>
              Earn {state.dailyGoalXp} XP today to keep your streak growing.
            </Text>
            <ProgressBar value={state.todayXp} max={state.dailyGoalXp} color={C.success} />
            <Text style={styles.goalCount}>
              {state.todayXp} / {state.dailyGoalXp} XP
            </Text>
          </View>
        </View>
      </NeoCard>

      {/* Active courses */}
      {activeCourses.length > 0 ? (
        <NeoCard style={styles.cardGap}>
          <SectionTitle
            title="Your courses"
            subtitle="Progress is tracked per course."
            right={
              <Chip label={`${activeCourses.length} active`} icon="albums" bg={C.mint} />
            }
          />
          <View style={styles.moduleList}>
            {activeCourses.map((progress) => {
              const course = getCourse(progress.courseId);
              if (!course) return null;
              const percent = courseCompletionPercent(course, progress);
              return (
                <Pressable
                  key={progress.courseId}
                  onPress={() => router.push({ pathname: '/course/[courseId]', params: { courseId: course.id } })}
                  style={({ pressed }) => [styles.courseRow, pressed && { opacity: 0.8 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Open course ${course.title}`}
                >
                  <View style={[styles.moduleDot, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.moduleName} numberOfLines={1}>
                      {course.title}
                    </Text>
                    <ProgressBar value={percent} max={100} height={10} style={{ marginTop: 6 }} />
                  </View>
                  <Text style={styles.moduleCount}>{percent}%</Text>
                  <Ionicons name="chevron-forward" size={16} color={C.textMuted} />
                </Pressable>
              );
            })}
          </View>
        </NeoCard>
      ) : (
        <NeoCard bg={C.mint} style={styles.cardGap}>
          <Pressable
            onPress={() => router.push('/(tabs)/courses')}
            accessibilityRole="button"
            accessibilityLabel="Discover courses"
            style={({ pressed }) => [styles.discoverRow, pressed && { opacity: 0.8 }]}
          >
            <View style={[styles.discoverIcon, { borderColor: C.outline, backgroundColor: C.surface }]}>
              <Ionicons name="compass" size={22} color={C.navy} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.discoverTitle}>Discover courses</Text>
              <Text style={styles.caption}>
                Start Python Foundations or peek at what comes next.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.navy} />
          </Pressable>
        </NeoCard>
      )}

      {/* Latest achievement */}
      <NeoCard bg={C.yellow} style={styles.cardGap}>
        <Pressable
          onPress={() => router.push('/(tabs)/progress')}
          accessibilityRole="button"
          accessibilityLabel="View progress and achievements"
          style={({ pressed }) => [styles.achRow, pressed && { opacity: 0.85 }]}
        >
          <View style={[styles.achIcon, { borderColor: C.outline, backgroundColor: C.surface }]}>
            <Ionicons
              name={latestAchDef ? (latestAchDef.icon as keyof typeof Ionicons.glyphMap) : 'medal'}
              size={22}
              color={C.navy}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.achTitle}>
              {latestAchDef ? latestAchDef.title : 'No achievements yet'}
            </Text>
            <Text style={styles.achSub}>
              {latestAch && latestAchDef
                ? `Unlocked ${friendlyDate(latestAch.unlockedAt.slice(0, 10))}`
                : 'Finish your first lesson to earn one.'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.navy} />
        </Pressable>
      </NeoCard>
    </ScrollView>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    headerBlock: {
      gap: SPACING.md,
    },
    headerTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.md,
    },
    brand: {
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
    },
    appName: {
      fontFamily: FONT.extrabold,
      fontSize: 30,
      lineHeight: 36,
      color: C.navy,
      letterSpacing: 0.3,
    },
    appTag: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.textMuted,
      marginTop: 2,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    statRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    gearButton: {
      width: 44,
      height: 44,
      borderRadius: 14,
      borderWidth: 2.5,
      borderColor: C.outline,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gearPressed: {
      transform: [{ translateY: 1 }],
      backgroundColor: C.secondaryBlue,
    },
    heroCard: {
      paddingVertical: SPACING.lg,
      backgroundColor: C.lavender,
    },
    bubbleWrap: {
      alignItems: 'center',
      marginTop: -6,
    },
    bubble: {
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md,
      maxWidth: '92%',
    },
    bubbleTail: {
      width: 12,
      height: 12,
      borderRightWidth: 2.5,
      borderBottomWidth: 2.5,
      transform: [{ rotate: '45deg' }],
      marginTop: -8,
    },
    bubbleText: {
      fontFamily: FONT.bold,
      fontSize: 14,
      textAlign: 'center',
    },
    cardGap: {
      gap: SPACING.lg,
    },
    continueHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    continueTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      color: C.primary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    continueCourse: {
      fontFamily: FONT.extrabold,
      fontSize: 22,
      color: C.navy,
    },
    continueMeta: {
      fontFamily: FONT.semibold,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.navy,
      opacity: 0.75,
      marginTop: 2,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.md,
      marginTop: SPACING.md,
    },
    progressLabel: {
      fontFamily: FONT.bold,
      fontSize: 13,
      color: C.navy,
    },
    goalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    goalSprite: {
      marginLeft: -8,
    },
    sectionMini: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
    },
    todayQuest: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
    },
    caption: {
      fontFamily: FONT.regular,
      fontSize: 13,
      lineHeight: 18,
      color: C.textMuted,
    },
    goalCount: {
      fontFamily: FONT.bold,
      fontSize: 13,
      color: C.navy,
      textAlign: 'right',
    },
    moduleList: {
      gap: SPACING.md,
    },
    courseRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      minHeight: 44,
    },
    moduleDot: {
      width: 14,
      height: 14,
      borderRadius: 5,
      borderWidth: 2,
    },
    moduleName: {
      fontFamily: FONT.bold,
      fontSize: 14,
      color: C.navy,
      flex: 1,
    },
    moduleCount: {
      fontFamily: FONT.bold,
      fontSize: 12,
      color: C.textMuted,
      width: 38,
      textAlign: 'right',
    },
    discoverRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      minHeight: 44,
    },
    discoverIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    discoverTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      color: C.navy,
    },
    achRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      minHeight: 44,
    },
    achIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    achTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      color: C.navy,
    },
    achSub: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.navy,
      opacity: 0.7,
      marginTop: 2,
    },
  });
