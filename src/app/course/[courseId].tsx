import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { LessonNode, type LessonNodeStatus } from '@/components/cards/LessonNode';
import { Chip, LoadingView, NeoCard, ProgressBar, SectionTitle } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/Toast';
import { FONT, SPACING, accentBg, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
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
} from '@/features/learning/courseRegistry';
import { useResolvedCourse } from '@/features/learning/customCourses';
import { examIdForCourse, examIdForModule } from '@/features/learning/examEngine';
import { useAppState } from '@/state/AppStateProvider';
import { Lesson } from '@/types';

const ZIGZAG = [0, 44, 14, 48, 22];

/**
 * Course overview + learning path.
 * Top: title, language, difficulty, description, outcomes, progress.
 * Below: per-module paths with lesson nodes, module exams and Jump Ahead.
 * End: the comprehensive course examination.
 */
export default function CourseOverviewScreen() {
  const params = useLocalSearchParams<{ courseId: string }>();
  const courseId = Array.isArray(params.courseId) ? params.courseId[0] : params.courseId;
  const { state } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { show } = useToast();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  // Bundled catalog courses resolve synchronously; custom Game Master courses
  // hydrate from the offline cache and refresh from Supabase.
  const resolved = useResolvedCourse(courseId);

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

  const course = resolved.course;
  if (resolved.loading) {
    return (
      <View style={[styles.root, styles.center]}>
        <LoadingView label="Loading your course..." />
      </View>
    );
  }
  if (!course) {
    return (
      <View style={[styles.root, styles.center]}>
        <NeoCard>
          <Text style={styles.errorTitle}>{resolved.error ?? 'Course not found'}</Text>
          <NeoButton label="Back" icon="arrow-back" onPress={() => router.back()} style={{ marginTop: 12 }} />
        </NeoCard>
      </View>
    );
  }
  const progress = state.courses[course.id] ?? {
    courseId: course.id,
    xp: 0,
    completedLessonIds: [],
    completedQuestionIds: [],
    testedOut: [],
    exams: {},
    timeSpentSec: 0,
    lastActivityAt: null,
  };

  const percent = courseCompletionPercent(course, progress);
  const nextLesson = getNextLesson(course, progress);
  const order = courseOrder(course);
  const completedCount = order.filter((l) => isLessonCompleted(course, l.id, progress)).length;
  const testedCount = order.filter((l) => isScopeTestedOut(progress, 'lesson', l.id)).length;
  const courseExamUnlocked = isCourseExamUnlocked(course, progress);
  const courseExamId = examIdForCourse(course.id);
  const courseExamState = progress.exams[courseExamId];

  const nodeStatus = (lesson: Lesson): LessonNodeStatus => {
    if (isScopeTestedOut(progress, 'lesson', lesson.id)) return 'tested_out';
    if (isLessonCompleted(course, lesson.id, progress)) return 'completed';
    if (!isLessonUnlocked(course, lesson.id, progress)) return 'locked';
    if (nextLesson && nextLesson.id === lesson.id) return 'current';
    return 'available';
  };

  const openLesson = (lessonId: string, status: LessonNodeStatus) => {
    if (status === 'locked') {
      show('Complete the previous lesson to unlock this one.', 'lock-closed');
      return;
    }
    router.push({
      pathname: '/lesson/[courseId]/[lessonId]',
      params: { courseId: course.id, lessonId },
    });
  };

  const openExam = (examId: string) => {
    router.push({ pathname: '/exam/[examId]', params: { examId } });
  };

  const accent = accents[course.accent] ?? C.secondaryBlue;

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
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
      </View>

      <Text style={styles.courseTitle}>{course.title}</Text>
      <Text style={styles.courseDesc}>{course.description}</Text>

      {/* Progress summary */}
      <NeoCard bg={accent}>
        <View style={styles.summaryTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>Course progress</Text>
            <Text style={styles.summaryMeta}>
              {completedCount} completed - {testedCount} tested out - {order.length} total lessons
            </Text>
          </View>
          <Chip label={`${percent}%`} icon="stats-chart" bg={C.surface} />
        </View>
        <ProgressBar value={percent} max={100} style={{ marginTop: SPACING.md }} />
        <View style={styles.summaryChips}>
          <Chip label={`${progress.xp} course XP`} icon="flash" bg={C.yellow} />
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
            label={completedCount + testedCount > 0 ? `Continue: ${nextLesson.title}` : 'Start course'}
            icon="play"
            size="lg"
            fullWidth
            onPress={() => openLesson(nextLesson.id, 'current')}
            style={{ marginTop: SPACING.lg }}
          />
        ) : (
          <NeoButton
            label="Course finished - review any lesson"
            icon="checkmark-circle"
            variant="mint"
            size="lg"
            fullWidth
            onPress={() => openLesson(order[0].id, 'completed')}
            style={{ marginTop: SPACING.lg }}
          />
        )}
      </NeoCard>

      {/* Learning outcomes */}
      <NeoCard>
        <SectionTitle title="What you will learn" />
        <View style={styles.objectivesList}>
          {course.objectives.map((objective) => (
            <View key={objective} style={styles.objectiveRow}>
              <Ionicons name="sparkles" size={14} color={C.gold} />
              <Text style={styles.objectiveText}>{objective}</Text>
            </View>
          ))}
        </View>
      </NeoCard>

      {/* Modules + learning paths */}
      <SectionTitle
        title="Learning path"
        subtitle="Finish or test out of a module to open the next one."
        right={<Chip label={`${completedCount + testedCount}/${order.length}`} icon="checkmark-circle" bg={C.mint} />}
      />

      {course.modules.map((mod) => {
        const lessons = getModuleLessons(course, mod.id);
        const modDone = lessons.filter((l) => isLessonCompleted(course, l.id, progress)).length;
        const modTested = isScopeTestedOut(progress, 'module', mod.id);
        const modComplete = isModuleCompleted(course, mod.id, progress);
        const moduleExamId = examIdForModule(course.id, mod.id);
        const moduleExamState = progress.exams[moduleExamId];
        const examUnlocked = isModuleExamUnlocked(course, mod.id, progress);
        const modAccent = accents[mod.accent] ?? C.secondaryBlue;
        return (
          <View key={mod.id} style={styles.moduleBlock}>
            <NeoCard bg={modAccent} style={styles.moduleHeader}>
              <View style={styles.moduleHeaderTop}>
                <View style={{ flex: 1 }}>
                  <View style={styles.moduleTitleRow}>
                    <Text style={styles.moduleTitle}>{mod.title}</Text>
                    {modTested ? (
                      <Chip label="Tested out" icon="ribbon" bg={C.surface} />
                    ) : null}
                  </View>
                  <Text style={styles.moduleDesc}>{mod.description}</Text>
                </View>
                <Chip label={`${modDone}/${lessons.length}`} icon="checkmark" bg={C.surface} />
              </View>
              <ProgressBar value={modDone} max={lessons.length} height={12} style={{ marginTop: SPACING.md }} />

              {/* Module exam + jump ahead row */}
              <View style={styles.moduleActions}>
                <NeoButton
                  label={moduleExamState ? `Exam: best ${Math.round(moduleExamState.best)}%` : 'Module exam'}
                  icon="library"
                  variant={modComplete ? 'primary' : 'secondary'}
                  size="sm"
                  onPress={() => {
                    if (!examUnlocked) {
                      show('Finish every lesson in the module first.', 'lock-closed');
                      return;
                    }
                    openExam(moduleExamId);
                  }}
                  style={{ flex: 1 }}
                />
                {!modTested ? (
                  <NeoButton
                    label={modComplete ? 'Jump ahead' : 'Jump ahead test'}
                    icon="rocket"
                    variant="lavender"
                    size="sm"
                    onPress={() => openExam(`diagnostic:${course.id}:${mod.id}`)}
                    style={{ flex: 1 }}
                  />
                ) : null}
              </View>
            </NeoCard>
            <View style={styles.path}>
              {lessons.map((lesson) => {
                const status = nodeStatus(lesson);
                const xpTotal = lesson.questions.reduce((sum, q) => sum + q.xp, 0);
                return (
                  <LessonNode
                    key={lesson.id}
                    lesson={lesson}
                    status={status}
                    xpTotal={xpTotal}
                    indent={ZIGZAG[order.findIndex((l) => l.id === lesson.id) % ZIGZAG.length]}
                    onPress={() => openLesson(lesson.id, status)}
                  />
                );
              })}
            </View>
          </View>
        );
      })}

      {/* Course final exam */}
      {course.courseExam ? (
        <NeoCard bg={C.yellow}>
          <View style={styles.examHeader}>
            <Ionicons name="library" size={20} color={C.navy} />
            <Text style={styles.examTitle}>Course examination</Text>
          </View>
          <Text style={styles.examBody}>
            {course.courseExam.questionCount} randomized questions across every topic - {course.courseExam.durationMinutes}{' '}
            minutes, pass at {course.courseExam.passScore}%. Every attempt is a fresh randomized form.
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
            label={courseExamState ? 'Retake final exam' : 'Take final exam'}
            icon="school"
            size="lg"
            fullWidth
            onPress={() => {
              if (!courseExamUnlocked) {
                show('Complete or test out of every module to unlock the final exam.', 'lock-closed');
                return;
              }
              openExam(courseExamId);
            }}
            style={{ marginTop: SPACING.lg }}
          />
          {!courseExamUnlocked ? (
            <Text style={styles.examLockHint}>
              Finishes when every module is completed or tested out.
            </Text>
          ) : null}
        </NeoCard>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    center: {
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
      fontSize: 28,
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
    objectivesList: {
      gap: SPACING.md,
      marginTop: SPACING.md,
    },
    objectiveRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      minHeight: 24,
    },
    objectiveText: {
      fontFamily: FONT.semibold,
      fontSize: 13.5,
      color: C.navy,
      flex: 1,
    },
    moduleBlock: {
      gap: SPACING.lg,
    },
    moduleHeader: {
      gap: SPACING.sm,
    },
    moduleHeaderTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    moduleTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    moduleTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      color: C.navy,
    },
    moduleDesc: {
      fontFamily: FONT.regular,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.navy,
      opacity: 0.75,
      marginTop: 2,
    },
    moduleActions: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginTop: SPACING.sm,
    },
    path: {
      paddingTop: SPACING.sm,
    },
    examHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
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
