import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Chip, NeoCard, ProgressBar, SectionTitle } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { StatusBarScrim } from '@/components/ui/StatusBarScrim';
import { DifficultyStars } from '@/components/courses/DifficultyStars';
import { useToast } from '@/components/ui/Toast';
import {
  LearningPathMilestone,
  LearningPathModule,
  LearningPathObjectives,
  LearningPathSkeleton,
  type LearningPathNodeStatus,
} from '@/components/courses';
import { FONT, SPACING, accentBg, type Palette } from '@/constants/theme';
import { TERMS, TERMS_COPY } from '@/constants/terms';
import { useThemeColors } from '@/state/ThemeProvider';
import { estimatedDurationLabel } from '@/features/learning/courseMeta';
import { useActiveCourse } from '@/hooks/useActiveCourse';
import {
  courseCompletionPercent,
  courseOrder,
  getNextLesson,
  getModuleLessons,
  isCourseExamUnlocked,
  isLessonCompleted,
  isLessonUnlocked,
  isModuleCompleted,
  isModuleExamUnlocked,
  isScopeTestedOut,
  type CourseProgressLike,
} from '@/features/learning/courseRegistry';
import { useResolvedCourse } from '@/features/learning/customCourses';
import { examIdForCourse, examIdForModule } from '@/features/learning/examEngine';
import { useAppState } from '@/state/AppStateProvider';
import { Lesson } from '@/types';

/** Neutral zero progress used before the Player's first lesson (registry contract). */
const EMPTY_PROGRESS: CourseProgressLike = { completedLessonIds: [], testedOut: [] };

/**
 * Course overview + Kodumi Learning Path.
 * Top: course identity, "What you'll learn", real stats (units, lessons,
 * estimated duration), real progress summary and the Start/Continue action.
 * Below: unit banners organized as a visual learning trail - rounded-square
 * lesson waypoints on a dashed progression rail, unit milestone markers and
 * the comprehensive course examination as the trail's terminus.
 * All progress, unlocking, exam and navigation logic is unchanged; opening a
 * lesson enrolls/activates the course (same pointer the Home switcher owns).
 */
export default function CourseOverviewScreen() {
  const params = useLocalSearchParams<{ courseId: string }>();
  const courseId = Array.isArray(params.courseId) ? params.courseId[0] : params.courseId;
  const { state } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { show } = useToast();
  const { enrollCourse } = useActiveCourse();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  // Bundled catalog courses load on demand; custom Game Master courses
  // hydrate from the offline cache and refresh from Supabase.
  const resolved = useResolvedCourse(courseId);

  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const scrolledOnceRef = useRef(false);

  /**
   * Unit expansion state, keyed by course so returning from a lesson keeps
   * the Player's position. Defaults: only the unit holding the next lesson
   * is expanded; completed and locked units start collapsed but stay browsable.
   */
  const [expansion, setExpansion] = useState<{
    courseId: string;
    map: Record<string, boolean>;
  } | null>(null);

  const course = resolved.course;
  const progress = course && state ? state.courses[course.id] : undefined;

  const nextLesson = course ? getNextLesson(course, progress ?? EMPTY_PROGRESS) : undefined;
  const percent = course ? courseCompletionPercent(course, progress ?? EMPTY_PROGRESS) : 0;

  // Default expansion (pure): current unit open, everything else collapsed.
  const effectiveExpansion = useMemo(() => {
    if (!course) return {} as Record<string, boolean>;
    if (expansion && expansion.courseId === course.id) return expansion.map;
    const defaults: Record<string, boolean> = {};
    for (const mod of course.modules) {
      defaults[mod.id] = Boolean(nextLesson && nextLesson.moduleId === mod.id);
    }
    return defaults;
  }, [course, expansion, nextLesson]);

  const toggleModule = useCallback(
    (moduleId: string) => {
      if (!course) return;
      setExpansion((current) => {
        const base =
          current && current.courseId === course.id
            ? current.map
            : (() => {
                const defaults: Record<string, boolean> = {};
                for (const mod of course.modules) {
                  defaults[mod.id] = Boolean(nextLesson && nextLesson.moduleId === mod.id);
                }
                return defaults;
              })();
        return { courseId: course.id, map: { ...base, [moduleId]: !base[moduleId] } };
      });
    },
    [course, nextLesson],
  );

  // One-time scroll positioning: bring the current unit into view when the
  // Player has real progress. Runs from onLayout (never during render) and
  // never re-runs when returning from a lesson.
  const handleModuleLayout = useCallback(
    (moduleId: string) => (event: LayoutChangeEvent) => {
      if (scrolledOnceRef.current) return;
      if (!nextLesson || moduleId !== nextLesson.moduleId) return;
      if (percent <= 0 || percent >= 100) return;
      const y = event.nativeEvent.layout.y;
      scrolledOnceRef.current = true;
      setTimeout(() => {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 90), animated: true });
      }, 320);
    },
    [nextLesson, percent],
  );

  const nodeStatus = useCallback(
    (lesson: Lesson): LearningPathNodeStatus => {
      if (!course) return 'locked';
      const active = progress ?? EMPTY_PROGRESS;
      if (isScopeTestedOut(active, 'lesson', lesson.id)) return 'tested_out';
      if (isLessonCompleted(course, lesson.id, active)) return 'completed';
      if (!isLessonUnlocked(course, lesson.id, active)) return 'locked';
      if (nextLesson && nextLesson.id === lesson.id) return 'current';
      return 'available';
    },
    [course, progress, nextLesson],
  );

  const openLesson = useCallback(
    (lessonId: string, status: LearningPathNodeStatus) => {
      if (!course) return;
      if (status === 'locked') {
        show('Complete the previous lesson to unlock this one.', 'lock-closed');
        return;
      }
      // Opening any lesson makes this course the learner's active one
      // (same enroll + activate flow the Home switcher and Courses hub use).
      enrollCourse(course.id);
      router.push({
        pathname: '/lesson/[courseId]/[lessonId]',
        params: { courseId: course.id, lessonId },
      });
    },
    [course, enrollCourse, router, show],
  );

  const openExam = useCallback(
    (examId: string) => {
      router.push({ pathname: '/exam/[examId]', params: { examId } });
    },
    [router],
  );

  if (!state) return null;
  if (!courseId) {
    return (
      <View style={[styles.root, styles.center]}>
        <NeoCard>
          <Text style={styles.errorTitle}>Course not found</Text>
          <NeoButton label="Back" icon="arrow-back" onPress={() => router.back()} style={{ marginTop: 12 }} />
        </NeoCard>
      </View>
    );
  }

  if (resolved.loading) {
    return (
      <View style={[styles.root, styles.content, { paddingTop: insets.top + SPACING.lg }]}>
        <LearningPathSkeleton />
      </View>
    );
  }
  if (!course) {
    return (
      <View style={[styles.root, styles.center]}>
        <NeoCard>
          <Text style={styles.errorTitle}>{resolved.error ?? 'Course not found'}</Text>
          {resolved.error ? (
            <NeoButton label="Try again" icon="refresh" onPress={resolved.retry} style={{ marginTop: 12 }} />
          ) : null}
          <NeoButton label="Back" icon="arrow-back" onPress={() => router.back()} style={{ marginTop: 12 }} />
        </NeoCard>
      </View>
    );
  }

  // Same empty-progress fallback the previous screen used (never fabricated -
  // it is the neutral zero state before the first lesson).
  const activeProgress = progress ?? {
    courseId: course.id,
    xp: 0,
    completedLessonIds: [],
    completedQuestionIds: [],
    testedOut: [],
    exams: {},
    timeSpentSec: 0,
    lastActivityAt: null,
  };

  const order = courseOrder(course);
  const completedCount = order.filter((l) => isLessonCompleted(course, l.id, activeProgress)).length;
  const testedCount = order.filter((l) => isScopeTestedOut(activeProgress, 'lesson', l.id)).length;
  const courseExamUnlocked = isCourseExamUnlocked(course, activeProgress);
  const courseExamId = examIdForCourse(course.id);
  const courseExamState = activeProgress.exams[courseExamId];
  const accent = accents[course.accent] ?? C.secondaryBlue;
  const courseStarted = completedCount + testedCount > 0;
  const courseFinished = !nextLesson;
  const totalQuestionXp = order.reduce(
    (sum, lesson) => sum + lesson.questions.reduce((qSum, q) => qSum + q.xp, 0),
    0,
  );

  return (
    <View style={styles.root}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + SPACING.lg, paddingBottom: 60 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={10}
            style={({ pressed }: { pressed: boolean }) => [styles.backButton, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="chevron-back" size={26} color={C.navy} />
          </Pressable>
          <Chip label={course.language} icon="code-slash" bg={accent} />
          <Chip
            label={course.difficulty}
            icon="barbell"
            bg={C.surface}
            textStyle={{ textTransform: 'capitalize' }}
          />
          <DifficultyStars stars={course.difficultyStars} difficulty={course.difficulty} size={12} style={{ marginLeft: 4 }} />
        </View>

        <Text style={styles.courseTitle}>{course.title}</Text>
        <Text style={styles.courseDesc}>{course.description}</Text>

        {/* Real stats row: units, lessons, estimated duration, XP potential */}
        <View style={styles.statsRow}>
          <View style={[styles.stat, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="layers" size={13} color={C.textMuted} />
            <Text style={[styles.statText, { color: C.navy }]}>
              {course.modules.length} unit{course.modules.length === 1 ? '' : 's'}
            </Text>
          </View>
          <View style={[styles.stat, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="book-outline" size={13} color={C.textMuted} />
            <Text style={[styles.statText, { color: C.navy }]}>
              {order.length} lesson{order.length === 1 ? '' : 's'}
            </Text>
          </View>
          <View style={[styles.stat, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="time-outline" size={13} color={C.textMuted} />
            <Text style={[styles.statText, { color: C.navy }]} numberOfLines={1}>
              Est. {estimatedDurationLabel(order.length)}
            </Text>
          </View>
          <View style={[styles.stat, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="flash" size={13} color={C.gold} />
            <Text style={[styles.statText, { color: C.navy }]}>{totalQuestionXp} XP</Text>
          </View>
        </View>

        {/* Progress summary + continue action */}
        <NeoCard bg={accent}>
          <View style={styles.summaryTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryTitle}>Course progress</Text>
              <Text style={styles.summaryMeta}>
                {completedCount} completed · {testedCount} tested out · {order.length} total lessons
              </Text>
            </View>
            <Chip label={`${percent}%`} icon="stats-chart" bg={C.surface} />
          </View>
          <ProgressBar value={percent} max={100} style={{ marginTop: SPACING.md }} />
          <View style={styles.summaryChips}>
            <Chip label={`${activeProgress.xp} course XP`} icon="flash" bg={C.yellow} />
            {course.courseExam ? (
              <Chip
                label={`Final exam: ${course.courseExam.questionCount} questions`}
                icon="library"
                bg={C.surface}
              />
            ) : null}
          </View>
          {nextLesson ? (
            <NeoButton
              label={courseStarted ? `Continue: ${nextLesson.title}` : 'Start course'}
              icon="play"
              fullWidth
              labelLines={2}
              onPress={() => openLesson(nextLesson.id, 'current')}
              style={{ marginTop: SPACING.lg }}
            />
          ) : (
            <NeoButton
              label="Course finished - review any lesson"
              icon="book"
              fullWidth
              onPress={() => openLesson(order[0].id, 'completed')}
              style={{ marginTop: SPACING.lg }}
            />
          )}
        </NeoCard>

        {/* Objectives - collapsible so the trail is reached faster */}
        <LearningPathObjectives objectives={course.objectives} defaultExpanded={false} />

        {/* Learning trail */}
        <SectionTitle
          title="Learning path"
          subtitle="Finish or test out of a unit to open the next one."
          right={<Chip label={`${completedCount + testedCount}/${order.length}`} icon="checkmark-circle" bg={C.mint} />}
        />

        {course.modules.map((mod, index) => {
          const lessons = getModuleLessons(course, mod.id);
          const statuses = lessons.map((lesson) => nodeStatus(lesson));
          const doneCount = lessons.filter((l) => isLessonCompleted(course, l.id, activeProgress)).length;
          const modTested = isScopeTestedOut(activeProgress, 'module', mod.id);
          const modComplete = isModuleCompleted(course, mod.id, activeProgress);
          const moduleExamId = examIdForModule(course.id, mod.id);
          const moduleExamState = activeProgress.exams[moduleExamId];
          const examUnlocked = isModuleExamUnlocked(course, mod.id, activeProgress);
          const modAccent = accents[mod.accent] ?? C.secondaryBlue;
          const isCurrentModule = Boolean(nextLesson && nextLesson.moduleId === mod.id);
          return (
            <View key={mod.id} onLayout={handleModuleLayout(mod.id)}>
              <LearningPathModule
                module={mod}
                unitNumber={index + 1}
                lessons={lessons}
                statuses={statuses}
                doneCount={doneCount}
                testedOut={modTested}
                complete={modComplete}
                isCurrent={isCurrentModule}
                expanded={effectiveExpansion[mod.id] === true}
                onToggleExpanded={() => toggleModule(mod.id)}
                accentBg={modAccent}
                examLabel={
                  moduleExamState ? `Best ${Math.round(moduleExamState.best)}%` : TERMS.unitTest
                }
                examUnlocked={examUnlocked}
                examComplete={Boolean(moduleExamState?.passed)}
                onOpenExam={() => {
                  if (!examUnlocked) {
                    show('Finish every lesson in this unit first.', 'lock-closed');
                    return;
                  }
                  openExam(moduleExamId);
                }}
                showJumpAhead={!modTested}
                onOpenJumpAhead={() => openExam(`diagnostic:${course.id}:${mod.id}`)}
                onOpenLesson={openLesson}
              />
            </View>
          );
        })}

        {/* Course final exam - the trail's terminus milestone */}
        {course.courseExam ? (
          <>
            <LearningPathMilestone
              title={`Finish line: ${TERMS.finalTest}`}
              subtitle={
                courseExamState
                  ? `Best score: ${Math.round(courseExamState.best)}%${courseExamState.passed ? ' · passed' : ''}`
                  : `${course.courseExam.questionCount} randomized questions · pass at ${course.courseExam.passScore}%`
              }
              icon="school"
              variant={courseExamState?.passed ? 'complete' : 'ahead'}
            />
            <NeoCard bg={C.yellow}>
              <View style={styles.examHeader}>
                <View style={[styles.examDiamond, { backgroundColor: C.surface, borderColor: C.outline }]}>
                  <Ionicons name="school" size={17} color={C.navy} />
                </View>
                <Text style={styles.examTitle}>{TERMS.finalTest}</Text>
              </View>
              <Text style={styles.examBody}>
                {course.courseExam.questionCount} randomized questions across every topic ·{' '}
                {course.courseExam.durationMinutes} minutes, pass at {course.courseExam.passScore}%. Every
                attempt is a fresh randomized form.
              </Text>
              {courseExamState ? (
                <View style={styles.examScoreRow}>
                  <Chip label={`Best: ${Math.round(courseExamState.best)}%`} icon="ribbon" bg={C.surface} />
                  <Chip
                    label={courseExamState.passed ? 'Passed' : 'Needs review'}
                    icon={courseExamState.passed ? 'checkmark-circle' : 'close-circle'}
                    bg={courseExamState.passed ? C.mint : C.coral}
                  />
                </View>
              ) : null}
              <NeoButton
                label={courseExamState ? 'Retake final test' : 'Take final test'}
                icon="school"
                size="lg"
                fullWidth
                onPress={() => {
                  if (!courseExamUnlocked) {
                    show('Complete or test out of every unit to unlock the final test.', 'lock-closed');
                    return;
                  }
                  openExam(courseExamId);
                }}
                style={{ marginTop: SPACING.lg }}
              />
              {!courseExamUnlocked ? (
                <Text style={styles.examLockHint}>
                  Finishes when every {TERMS_COPY.unitLower} is completed or tested out.
                </Text>
              ) : null}
            </NeoCard>
          </>
        ) : null}

        {courseFinished ? (
          <NeoCard bg={C.mint} style={styles.finishedCard}>
            <View style={styles.milestoneHeader}>
              <View style={styles.finishedDiamond}>
                <Ionicons name="trophy" size={16} color={C.navy} />
              </View>
              <Text style={styles.finishedTitle}>Course complete!</Text>
            </View>
            <Text style={styles.finishedBody}>
              Every lesson finished or tested out - your companion could not be prouder. Review any
              lesson anytime, or take the final exam again to keep your score sharp.
            </Text>
          </NeoCard>
        ) : null}
      </ScrollView>
      {/* Scrim above scrolling content: nothing glides under the status bar. */}
      <StatusBarScrim insetTop={insets.top} />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: SPACING.xl,
    },
    errorTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
      color: C.navy,
    },
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    backButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    courseTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 27,
      lineHeight: 34,
      color: C.navy,
    },
    courseDesc: {
      fontFamily: FONT.regular,
      fontSize: 14.5,
      lineHeight: 21,
      color: C.navy,
      opacity: 0.8,
      marginTop: -SPACING.md,
    },
    summaryTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    summaryTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
    },
    summaryMeta: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      color: C.navy,
      opacity: 0.75,
      marginTop: 2,
    },
    summaryChips: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginTop: SPACING.md,
      flexWrap: 'wrap',
    },
    statsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      marginTop: -SPACING.sm,
    },
    stat: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 1.5,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    statText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
    milestoneHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    finishedCard: {
      gap: SPACING.sm,
    },
    finishedDiamond: {
      width: 32,
      height: 32,
      borderRadius: 9,
      borderWidth: 2,
      transform: [{ rotate: '45deg' }],
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: C.surface,
      borderColor: C.outline,
      marginLeft: 4,
    },
    finishedTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
      color: C.navy,
    },
    finishedBody: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 19,
      color: C.navy,
      opacity: 0.85,
    },
    examHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    examDiamond: {
      width: 30,
      height: 30,
      borderRadius: 9,
      borderWidth: 2,
      transform: [{ rotate: '45deg' }],
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 4,
    },
    examTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      color: C.navy,
    },
    examBody: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.navy,
      opacity: 0.85,
      marginTop: SPACING.sm,
    },
    examScoreRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginTop: SPACING.md,
      flexWrap: 'wrap',
    },
    examLockHint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
      marginTop: SPACING.md,
      textAlign: 'center',
    },
  });
