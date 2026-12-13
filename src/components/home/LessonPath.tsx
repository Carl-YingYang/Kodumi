import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { CompanionSidekick } from '@/components/home/CompanionSidekick';
import {
  LearningPathModule,
  type LearningPathNodeStatus,
} from '@/components/courses';
import { Chip, NeoCard } from '@/components/ui/primitives';
import { FONT, SPACING, accentBg as accentMap, type Palette } from '@/constants/theme';
import { TERMS } from '@/constants/terms';
import { useThemeColors } from '@/state/ThemeProvider';
import {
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
import { examIdForCourse, examIdForModule } from '@/features/learning/examEngine';
import { Course, CourseProgressState, Lesson } from '@/types';

/** Neutral zero progress used before the learner's first lesson. */
interface ExamProgressLike {
  best: number;
  passed: boolean;
}

/** Progress shape the path needs (superset of the registry contract). */
type PathProgress = CourseProgressLike & {
  exams?: Record<string, ExamProgressLike>;
};

const EMPTY_PROGRESS: PathProgress = { completedLessonIds: [], testedOut: [] };

export interface LessonPathProps {
  course: Course;
  /** Live progress row for this course (undefined = nothing started yet). */
  progress: CourseProgressState | undefined;
  /** Equipped catalog companion id (rendered by CompanionSidekick). */
  companion: string;
  /** Small dismissible motivational tip shown in the companion's bubble. */
  tip: string;
  /** Reserved right-gutter width that docks the companion beside the rows. */
  gutterWidth: number;
  /** Below 380px: smaller sprite + tip bubble above instead of beside. */
  narrow: boolean;
  /** True while the current row is off-screen (companion fades out). */
  companionHidden: boolean;
  /** Narrow screens: surface the companion tip via a separate non-obstructive panel. */
  onTipRequest?: (tip: string) => void;
  /** Per-unit expand/collapse map (owned by the screen, remembered per course). */
  expansion: Record<string, boolean>;
  onToggleUnit: (moduleId: string) => void;
  onOpenLesson: (lessonId: string, status: LearningPathNodeStatus) => void;
  onOpenExam: (examId: string, unlocked: boolean, kind: 'module' | 'course') => void;
  /** Fires when a unit block settles (y + height in content space). */
  registerUnitLayout: (moduleId: string, y: number, h: number) => void;
  /** Fires the current row's y inside the active unit's path column. */
  onCurrentRowLayout: (unitId: string, y: number) => void;
  /** Fires the path column's y inside its unit block (scroll anchoring). */
  onPathLayout: (unitId: string, y: number) => void;
}

/**
 * The Home lesson path, linear edition: collapsible unit cards over a
 * strictly vertical rail of lesson rows (straight dotted connectors), the
 * final test card closing the trail. The pixel companion is docked once, in
 * a reserved right gutter beside the current lesson row.
 */
export function LessonPath({
  course,
  progress,
  companion,
  tip,
  gutterWidth,
  narrow,
  companionHidden,
  onTipRequest,
  expansion,
  onToggleUnit,
  onOpenLesson,
  onOpenExam,
  registerUnitLayout,
  onCurrentRowLayout,
  onPathLayout,
}: LessonPathProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentMap(C), [C]);

  const active = (progress ?? EMPTY_PROGRESS) as PathProgress;
  const nextLesson = useMemo(() => getNextLesson(course, active), [course, active]);

  /** Y of the current lesson row inside its unit's path column (companion dock). */
  const [rowAnchor, setRowAnchor] = useState<{ unitId: string; y: number } | null>(null);

  const nodeStatus = useCallback(
    (lesson: Lesson): LearningPathNodeStatus => {
      if (isScopeTestedOut(active, 'lesson', lesson.id)) return 'tested_out';
      if (isLessonCompleted(course, lesson.id, active)) return 'completed';
      if (!isLessonUnlocked(course, lesson.id, active)) return 'locked';
      if (nextLesson && nextLesson.id === lesson.id) return 'current';
      return 'available';
    },
    [course, active, nextLesson],
  );

  const handleUnitLayout = useCallback(
    (moduleId: string) => (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      registerUnitLayout(moduleId, y, height);
    },
    [registerUnitLayout],
  );

  const handlePathLayout = useCallback(
    (unitId: string) => (y: number) => {
      onPathLayout(unitId, y);
    },
    [onPathLayout],
  );

  const handleCurrentRowLayout = useCallback(
    (unitId: string) => (y: number) => {
      setRowAnchor({ unitId, y });
      onCurrentRowLayout(unitId, y);
    },
    [onCurrentRowLayout],
  );

  const courseExam = course.courseExam;
  const courseExamId = courseExam ? examIdForCourse(course.id) : null;
  const courseExamState = courseExamId ? active.exams?.[courseExamId] : undefined;
  const courseExamUnlocked = isCourseExamUnlocked(course, active);
  const courseFinished = !nextLesson;

  return (
    <View style={styles.root}>
      {course.modules.length === 0 || course.lessons.length === 0 ? (
        <NeoCard bg={C.surface} style={styles.emptyCard}>
          <Text style={[styles.emptyTitle, { color: C.navy }]}>No lessons here yet</Text>
          <Text style={[styles.emptyBody, { color: C.textMuted }]}>
            This course does not have any lessons right now.
          </Text>
        </NeoCard>
      ) : null}

      {course.modules.map((mod, unitIndex) => {
        const lessons = getModuleLessons(course, mod.id);
        const statuses = lessons.map((lesson) => nodeStatus(lesson));
        const doneCount = lessons.filter((l) => isLessonCompleted(course, l.id, active)).length;
        const modTested = isScopeTestedOut(active, 'module', mod.id);
        const modComplete = isModuleCompleted(course, mod.id, active);
        const moduleExamId = mod.exam ? examIdForModule(course.id, mod.id) : null;
        const moduleExamState = moduleExamId ? active.exams?.[moduleExamId] : undefined;
        const examUnlocked = moduleExamId
          ? isModuleExamUnlocked(course, mod.id, active)
          : false;
        const modAccent = accents[mod.accent] ?? C.secondaryBlue;
        const isCurrentModule = Boolean(nextLesson && nextLesson.moduleId === mod.id);
        const expanded = expansion[mod.id] === true;
        const companionTop =
          isCurrentModule && expanded && rowAnchor && rowAnchor.unitId === mod.id
            ? Math.max(0, rowAnchor.y - 10)
            : null;

        return (
          <View key={mod.id} onLayout={handleUnitLayout(mod.id)}>
            <LearningPathModule
              module={mod}
              unitNumber={unitIndex + 1}
              lessons={lessons}
              statuses={statuses}
              doneCount={doneCount}
              testedOut={modTested}
              complete={modComplete}
              isCurrent={isCurrentModule}
              expanded={expanded}
              onToggleExpanded={() => onToggleUnit(mod.id)}
              accentBg={modAccent}
              examLabel={
                moduleExamState
                  ? `Best ${Math.round(moduleExamState.best)}%`
                  : TERMS.unitTest
              }
              examUnlocked={examUnlocked}
              examComplete={Boolean(moduleExamState?.passed)}
              onOpenExam={() => onOpenExam(moduleExamId ?? '', examUnlocked, 'module')}
              showJumpAhead={!modTested}
              onOpenJumpAhead={() =>
                onOpenExam(`diagnostic:${course.id}:${mod.id}`, true, 'module')
              }
              onOpenLesson={onOpenLesson}
              showActions={isCurrentModule}
              actionLabelLines={2}
              showCompletedKicker={false}
              sideGutterWidth={gutterWidth}
              sideSlot={
                companionTop != null ? (
                  <CompanionSidekick
                    companion={companion}
                    tip={tip}
                    top={companionTop}
                    gutterWidth={gutterWidth}
                    narrow={narrow}
                    hidden={companionHidden}
                    onTipRequest={onTipRequest}
                  />
                ) : null
              }
              onPathLayout={handlePathLayout(mod.id)}
              onCurrentRowLayout={handleCurrentRowLayout(mod.id)}
            />
          </View>
        );
      })}

      {/* Final test card closes the trail */}
      {courseExam && courseExamId ? (
        <NeoCard bg={C.yellow} style={styles.finalCard}>
          <View style={styles.finalHeader}>
            <Ionicons name="school" size={18} color={C.navy} />
            <Text style={[styles.finalTitle, { color: C.navy }]}>Final test</Text>
            {courseExamState ? (
              <Chip
                label={courseExamState.passed ? 'Passed' : `Best ${Math.round(courseExamState.best)}%`}
                icon={courseExamState.passed ? 'checkmark-circle' : 'ribbon'}
                bg={C.surface}
              />
            ) : null}
          </View>
          <Text style={[styles.finalBody, { color: C.navy }]}>
            {courseExam.questionCount} randomized questions · pass at {courseExam.passScore}%
          </Text>
          <Pressable
            onPress={() => onOpenExam(courseExamId, courseExamUnlocked, 'course')}
            accessibilityRole="button"
            accessibilityLabel="Open the final test"
            style={({ pressed }) => [styles.finalButton, { backgroundColor: C.surface, borderColor: C.outline }, pressed && { opacity: 0.85 }]}
          >
            <Ionicons
              name={courseExamUnlocked ? 'school' : 'lock-closed'}
              size={16}
              color={C.navy}
            />
            <Text style={[styles.finalButtonText, { color: C.navy }]}>
              {courseExamState ? 'Retake final test' : 'Take final test'}
            </Text>
          </Pressable>
        </NeoCard>
      ) : null}

      {courseFinished ? (
        <NeoCard bg={C.mint} style={styles.finalCard}>
          <Text style={[styles.finishedTitle, { color: C.success }]}>Course complete!</Text>
          <Text style={[styles.emptyBody, { color: C.navy }]}>
            Every lesson finished or tested out. Review anything, anytime.
          </Text>
        </NeoCard>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      gap: SPACING.lg,
      paddingBottom: 40,
    },
    emptyCard: {
      gap: SPACING.xs,
    },
    emptyTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
    },
    emptyBody: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
    },
    finalCard: {
      gap: SPACING.sm,
    },
    finalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    finalTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      flex: 1,
    },
    finalBody: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      opacity: 0.8,
    },
    finalButton: {
      minHeight: 46,
      borderRadius: 12,
      borderWidth: 2,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      marginTop: SPACING.xs,
    },
    finalButtonText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    finishedTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
    },
  });
