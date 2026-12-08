import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { CourseSwitcher, type ActiveCourseSummary, type SwitcherCourseMeta } from '@/components/home/CourseSwitcher';
import { LessonPath } from '@/components/home/LessonPath';
import type { HomeNodeStatus } from '@/components/home/LessonNode';
import { StatsBar } from '@/components/home/StatsBar';
import { UnitBanner } from '@/components/home/UnitBanner';
import { LearningPathSkeleton } from '@/components/courses';
import { NeoCard, ProgressBar } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/Toast';
import { FONT, RADIUS, SPACING, accentBg, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { loadJoinedCourses, type JoinedCourse } from '@/features/learning/joinedCourses';
import { isCustomCourseId, useResolvedCourse } from '@/features/learning/customCourses';
import {
  availableCourses,
  catalogEntry,
  courseCompletionPercent,
  getCourse,
  courseOrder,
  getNextLesson,
  isScopeTestedOut,
} from '@/features/learning/courseRegistry';
import { useActiveCourse } from '@/hooks/useActiveCourse';
import { useAppState } from '@/state/AppStateProvider';
import { useAuth } from '@/state/AuthProvider';

const TIPS = [
  'Consistency beats intensity.',
  'Small steps, big adventures.',
  'Every lesson makes you stronger.',
  'Mistakes are just practice in disguise.',
  'A few minutes a day keeps the streak alive.',
];

const SHORT_NAMES: Record<string, string> = {
  python: 'Python',
  csharp: 'C#',
  javascript: 'JS',
  sql: 'SQL',
};

/** Max content width so the path stays centered on wide windows. */
const CONTENT_MAX_WIDTH = 560;

export default function HomeScreen() {
  const { state } = useAppState();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { show } = useToast();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  const { activeCourseId, resolving, enrolledIds, switchCourse, enrollCourse } = useActiveCourse();
  const resolved = useResolvedCourse(activeCourseId ?? undefined);

  const tip = useMemo(() => {
    const day = Number(new Date().getDate() + new Date().getMonth() * 31);
    return TIPS[day % TIPS.length];
  }, []);

  // Courses joined through Games (signed-in learners; guests get []).
  const [joined, setJoined] = useState<JoinedCourse[]>([]);
  useEffect(() => {
    let alive = true;
    loadJoinedCourses()
      .then((list) => {
        if (alive) setJoined(list);
      })
      .catch(() => {
        if (alive) setJoined([]);
      });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const course = resolved.course;
  const progress = course && state ? state.courses[course.id] : undefined;

  // ---------------------------------------------------------------------------
  // Switcher data (derived, never hardcoded)
  // ---------------------------------------------------------------------------
  const startedIds = useMemo(() => Object.keys(state?.courses ?? {}), [state]);

  const metaFor = useCallback(
    (courseId: string): SwitcherCourseMeta | null => {
      const bundled = getCourse(courseId);
      if (bundled) {
        const entry = catalogEntry(courseId);
        const percent = state?.courses[courseId]
          ? courseCompletionPercent(bundled, state.courses[courseId])
          : 0;
        return {
          id: bundled.id,
          title: bundled.title,
          icon: (entry?.icon as SwitcherCourseMeta['icon']) ?? 'school',
          tint: accents[bundled.accent] ?? C.secondaryBlue,
          percent,
          shortName: SHORT_NAMES[bundled.language] ?? bundled.title.split(' ')[0]?.slice(0, 12),
        };
      }
      if (!isCustomCourseId(courseId)) return null;
      const joinedMeta = joined.find((j) => j.courseId === courseId);
      const isStarted = Boolean(state?.courses[courseId]);
      if (!joinedMeta && !isStarted && activeCourseId !== courseId) return null;
      return {
        id: courseId,
        title: joinedMeta?.title ?? 'My course',
        icon: 'code-slash',
        tint: C.secondaryBlue,
        percent: undefined,
        shortName: 'Course',
      };
    },
    [state, joined, accents, C.secondaryBlue, activeCourseId],
  );

  const myCourses = useMemo(() => {
    const ids: string[] = [];
    const push = (id?: string | null) => {
      if (!id) return;
      if (!ids.includes(id) && (getCourse(id) || isCustomCourseId(id))) ids.push(id);
    };
    push(activeCourseId);
    for (const id of enrolledIds) push(id);
    for (const id of startedIds) push(id);
    for (const j of joined) push(j.courseId);
    return ids.map((id) => metaFor(id)).filter((m): m is SwitcherCourseMeta => m !== null);
  }, [activeCourseId, enrolledIds, startedIds, joined, metaFor]);

  const availableList = useMemo(
    () =>
      availableCourses()
        .filter((c) => c.available !== false && !myCourses.some((m) => m.id === c.id))
        .map<SwitcherCourseMeta>((c) => ({
          id: c.id,
          title: c.title,
          icon: (catalogEntry(c.id)?.icon as SwitcherCourseMeta['icon']) ?? 'school',
          tint: accents[c.accent] ?? C.secondaryBlue,
        })),
    [myCourses, accents, C.secondaryBlue],
  );

  const summary = useMemo<ActiveCourseSummary | null>(() => {
    if (!course || resolved.loading) return null;
    const order = courseOrder(course);
    const done = progress
      ? order.filter(
          (l) =>
            progress.completedLessonIds.includes(l.id) || isScopeTestedOut(progress, 'lesson', l.id),
        ).length
      : 0;
    const entry = catalogEntry(course.id);
    return {
      title: course.title,
      icon: (entry?.icon as ActiveCourseSummary['icon']) ?? 'code-slash',
      tint: accents[course.accent] ?? C.secondaryBlue,
      lessonsDone: done,
      lessonsTotal: order.length,
      xp: progress?.xp ?? 0,
    };
  }, [course, resolved.loading, progress, accents, C.secondaryBlue]);

  // ---------------------------------------------------------------------------
  // Unit banner tracking + auto-scroll to the current node
  // ---------------------------------------------------------------------------
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const scrollYRef = useRef(0);
  const unitYsRef = useRef(new Map<string, number>());
  const jumpVisibleRef = useRef(false);
  const autoScrolledRef = useRef('');
  const [currentNodeY, setCurrentNodeY] = useState<number | null>(null);
  const [bannerModuleId, setBannerModuleId] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [showJump, setShowJump] = useState(false);

  const bannerModule = useMemo(() => {
    if (!course || course.modules.length === 0) return null;
    const found = bannerModuleId ? course.modules.find((m) => m.id === bannerModuleId) : undefined;
    if (found) return found;
    // Default: the unit holding the next lesson, else the first unit.
    const next = getNextLesson(course, progress ?? { completedLessonIds: [], testedOut: [] });
    return course.modules.find((m) => m.id === next?.moduleId) ?? course.modules[0];
  }, [course, bannerModuleId, progress]);
  const bannerIndex = course && bannerModule ? course.modules.findIndex((m) => m.id === bannerModule.id) : 0;

  /**
   * Reset per-course tracking when the active course changes. Ref writes and
   * one-shot state resets are safe here (no external system involved);
   * the compiler rule is disabled per the codebase's established pattern.
   */
  useEffect(() => {
    unitYsRef.current.clear();
    jumpVisibleRef.current = false;
    autoScrolledRef.current = '';
    scrollYRef.current = 0;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrentNodeY(null);
    setBannerModuleId(null);
    setShowJump(false);
  }, [activeCourseId]);

  const registerUnitY = useCallback((moduleId: string, y: number) => {
    unitYsRef.current.set(moduleId, y);
  }, []);

  const handleCurrentNodeLayout = useCallback((y: number | null) => {
    setCurrentNodeY(y);
  }, []);

  const scrollToNode = useCallback((y: number, animated: boolean) => {
    scrollRef.current?.scrollTo({ y: Math.max(0, y - SPACING.sm), animated });
  }, []);

  // One-time auto-scroll per course: bring the current node into view.
  useEffect(() => {
    if (!course || currentNodeY == null) return;
    const started = progress && (progress.completedLessonIds.length > 0 || progress.testedOut.length > 0);
    if (!started) return;
    if (autoScrolledRef.current === course.id) return;
    autoScrolledRef.current = course.id;
    const timer = setTimeout(() => scrollToNode(currentNodeY, false), 380);
    return () => clearTimeout(timer);
  }, [course, currentNodeY, progress, scrollToNode]);

  const handleScroll = useCallback(
    (event: { nativeEvent: { contentOffset: { y: number } } }) => {
      const y = event.nativeEvent.contentOffset.y;
      scrollYRef.current = y;
      // Banner follows the unit currently under the sticky bars.
      if (course) {
        let current: string | null = course.modules[0]?.id ?? null;
        for (const mod of course.modules) {
          const modY = unitYsRef.current.get(mod.id);
          if (modY != null && modY <= y + 12) current = mod.id;
        }
        if (current && current !== bannerModuleId) setBannerModuleId(current);
      }
      // Floating "jump to current lesson" appears when the node is far away.
      const far = currentNodeY != null && Math.abs(currentNodeY - y) > 780;
      if (far !== jumpVisibleRef.current) {
        jumpVisibleRef.current = far;
        setShowJump(far);
      }
    },
    [course, bannerModuleId, currentNodeY],
  );

  const openLesson = useCallback(
    (lessonId: string, status: HomeNodeStatus) => {
      if (!course) return;
      if (status === 'locked') {
        show('Complete the previous lesson to unlock this one.', 'lock-closed');
        return;
      }
      router.push({
        pathname: '/lesson/[courseId]/[lessonId]',
        params: { courseId: course.id, lessonId },
      });
    },
    [course, router, show],
  );

  const openExam = useCallback(
    (examId: string, unlocked: boolean, kind: 'module' | 'course') => {
      if (!unlocked) {
        show(
          kind === 'course'
            ? 'Finish every unit first to unlock the final test.'
            : 'Finish every lesson in this unit first.',
          'lock-closed',
        );
        return;
      }
      router.push({ pathname: '/exam/[examId]', params: { examId } });
    },
    [router, show],
  );

  const openGuidebook = useCallback(() => {
    if (!course) return;
    router.push({ pathname: '/course/[courseId]', params: { courseId: course.id } });
  }, [course, router]);

  // ---------------------------------------------------------------------------
  // Loading / empty / error states
  // ---------------------------------------------------------------------------
  const loading = !state || resolving || (Boolean(activeCourseId) && resolved.loading);
  if (loading) {
    return (
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: insets.top }]}>
          <View style={styles.centerColumn}>
            <StatsBar
              course={null}
              totalXp={state?.totalXp ?? 0}
              streak={state?.streak ?? 0}
              onOpenSwitcher={() => undefined}
              onOpenSettings={() => router.push('/settings')}
            />
          </View>
        </View>
        <View style={styles.centerColumnBody}>
          <LearningPathSkeleton />
        </View>
      </View>
    );
  }

  const statsCourse = activeCourseId ? metaFor(activeCourseId) : null;

  return (
    <View style={styles.root}>
      {/* Sticky top: stats bar + unit banner */}
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.centerColumn}>
          <StatsBar
            course={statsCourse}
            totalXp={state?.totalXp ?? 0}
            streak={state?.streak ?? 0}
            onOpenSwitcher={() => setSwitcherOpen(true)}
            onOpenSettings={() => router.push('/settings')}
          />
          {bannerModule ? (
            <UnitBanner
              unitNumber={bannerIndex + 1}
              title={bannerModule.title}
              accentBg={accents[bannerModule.accent] ?? C.secondaryBlue}
              onGuidebook={openGuidebook}
            />
          ) : null}
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.centerColumn}>
          {course ? (
            <>
              <LessonPath
                course={course}
                progress={progress}
                companion={state?.selectedCompanion ?? 'nimbus'}
                tip={tip}
                onOpenLesson={openLesson}
                onOpenExam={openExam}
                registerUnitY={registerUnitY}
                onCurrentNodeLayout={handleCurrentNodeLayout}
              />
              {/* Compact daily goal row (kept from the previous Home) */}
              <NeoCard bg={C.surface} style={styles.goalCard}>
                <View style={styles.goalRow}>
                  <Ionicons name="flag" size={17} color={C.success} />
                  <Text style={[styles.goalTitle, { color: C.navy }]}>Daily goal</Text>
                  <View style={styles.goalTrack}>
                    <ProgressBar
                      value={state?.todayXp ?? 0}
                      max={Math.max(1, state?.dailyGoalXp ?? 30)}
                      color={C.success}
                      height={10}
                    />
                  </View>
                  <Text style={[styles.goalCount, { color: C.navy }]}>
                    {state?.todayXp ?? 0} / {state?.dailyGoalXp ?? 30} XP
                  </Text>
                </View>
              </NeoCard>
            </>
          ) : (
            <NeoCard bg={C.mint} style={styles.emptyCard}>
              <Text style={[styles.emptyTitle, { color: C.navy }]}>
                {resolved.error ? 'This course is unavailable' : 'Pick your first course'}
              </Text>
              <Text style={[styles.emptyBody, { color: C.navy }]} numberOfLines={3}>
                {resolved.error ?? 'Choose a course from the library to start your path.'}
              </Text>
              <Pressable
                onPress={() => setSwitcherOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Open the course switcher"
                style={({ pressed }) => [styles.emptyButton, { backgroundColor: C.surface, borderColor: C.outline }, pressed && { opacity: 0.85 }]}
              >
                <Ionicons name="options" size={16} color={C.navy} />
                <Text style={[styles.emptyButtonText, { color: C.navy }]}>Choose a course</Text>
              </Pressable>
            </NeoCard>
          )}
        </View>
      </ScrollView>

      {/* Floating jump-to-current button */}
      {showJump && currentNodeY != null ? (
        <Pressable
          onPress={() => scrollToNode(currentNodeY, true)}
          accessibilityRole="button"
          accessibilityLabel="Jump to your current lesson"
          style={({ pressed }) => [styles.jumpButton, { backgroundColor: C.primary, borderColor: C.outline }, pressed && { opacity: 0.9 }]}
        >
          <Ionicons name="locate" size={22} color={C.onFill} />
        </Pressable>
      ) : null}

      <CourseSwitcher
        visible={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
        myCourses={myCourses}
        availableCourses={availableList}
        activeCourseId={activeCourseId}
        summary={summary}
        onSelectCourse={switchCourse}
        onEnrollCourse={enrollCourse}
        onAddCourse={() => setSwitcherOpen(false)}
      />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    header: {
      backgroundColor: C.background,
    },
    centerColumn: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
    },
    centerColumnBody: {
      flex: 1,
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.lg,
    },
    scrollContent: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.lg,
      paddingBottom: 160,
    },
    goalCard: {
      marginTop: SPACING.md,
    },
    goalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    goalTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
    },
    goalTrack: {
      flex: 1,
      minWidth: 0,
    },
    goalCount: {
      fontFamily: FONT.bold,
      fontSize: 12,
    },
    emptyCard: {
      gap: SPACING.sm,
      paddingVertical: SPACING.xl,
    },
    emptyTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
    },
    emptyBody: {
      fontFamily: FONT.regular,
      fontSize: 14,
      lineHeight: 20,
    },
    emptyButton: {
      minHeight: 46,
      marginTop: SPACING.sm,
      borderRadius: RADIUS.md,
      borderWidth: 2,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      alignSelf: 'flex-start',
      paddingHorizontal: SPACING.lg,
    },
    emptyButtonText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    jumpButton: {
      position: 'absolute',
      bottom: 120,
      right: SPACING.lg,
      width: 52,
      height: 52,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
