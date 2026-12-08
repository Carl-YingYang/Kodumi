import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { CharacterStage } from '@/components/characters/CharacterStage';
import { LessonNode, HOME_NODE_SIZE, type HomeNodeStatus } from '@/components/home/LessonNode';
import { Chip, NeoCard } from '@/components/ui/primitives';
import { FONT, SPACING, accentBg as accentMap, type Palette } from '@/constants/theme';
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
import { CompanionId, Course, CourseProgressState, Lesson } from '@/types';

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

/** Horizontal zig-zag fractions of the path width (Duolingo-style winding). */
const OFFSET_CYCLE = [0.5, 0.18, 0.5, 0.82];
const ROW_HEIGHT = 104;

export interface LessonPathProps {
  course: Course;
  /** Live progress row for this course (undefined = nothing started yet). */
  progress: CourseProgressState | undefined;
  companion: CompanionId;
  /** Small dismissible motivational tip shown above the trail. */
  tip: string;
  onOpenLesson: (lessonId: string, status: HomeNodeStatus) => void;
  onOpenExam: (examId: string, unlocked: boolean, kind: 'module' | 'course') => void;
  /** Fires when a unit section settles at a content-space y (banner tracking). */
  registerUnitY: (moduleId: string, y: number) => void;
  /** Fires once the current node row settles (content-space y for auto-scroll). */
  onCurrentNodeLayout: (y: number | null) => void;
}

/**
 * The winding Home lesson path: circular nodes grouped by unit, diagonal
 * dashed connectors, unit-test waypoints, the mascot peeking beside the
 * current node and the final test card closing the trail.
 */
export function LessonPath({
  course,
  progress,
  companion,
  tip,
  onOpenLesson,
  onOpenExam,
  registerUnitY,
  onCurrentNodeLayout,
}: LessonPathProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentMap(C), [C]);

  const [width, setWidth] = useState(0);
  const [tipVisible, setTipVisible] = useState(true);

  const active = (progress ?? EMPTY_PROGRESS) as PathProgress;
  const nextLesson = useMemo(() => getNextLesson(course, active), [course, active]);

  const nodeStatus = useCallback(
    (lesson: Lesson): HomeNodeStatus => {
      if (isScopeTestedOut(active, 'lesson', lesson.id)) return 'tested_out';
      if (isLessonCompleted(course, lesson.id, active)) return 'completed';
      if (!isLessonUnlocked(course, lesson.id, active)) return 'locked';
      if (nextLesson && nextLesson.id === lesson.id) return 'current';
      return 'available';
    },
    [course, active, nextLesson],
  );

  /** Running node counter so the zig-zag keeps winding across units. */

  const handleContainerLayout = useCallback((event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  }, []);

  const handleUnitLayout = useCallback(
    (moduleId: string) => (event: LayoutChangeEvent) => {
      registerUnitY(moduleId, event.nativeEvent.layout.y);
    },
    [registerUnitY],
  );

  const handleCurrentRowLayout = useCallback(
    (event: LayoutChangeEvent) => {
      onCurrentNodeLayout(event.nativeEvent.layout.y);
    },
    [onCurrentNodeLayout],
  );

  const sections = useMemo(() => {
    let zig = 0;
    return course.modules.map((mod, unitIndex) => {
      const lessons = getModuleLessons(course, mod.id);
      const rows: SectionRow[] = lessons.map((lesson) => {
        const idx = zig++;
        return {
          kind: 'lesson' as const,
          lesson,
          status: nodeStatus(lesson),
          fraction: OFFSET_CYCLE[idx % OFFSET_CYCLE.length],
        };
      });
      const examId = mod.exam ? examIdForModule(course.id, mod.id) : null;
      const examPassed = examId ? Boolean(active.exams?.[examId]?.passed) : false;
      const examUnlocked = isModuleExamUnlocked(course, mod.id, active);
      if (examId) {
        const idx = zig++;
        rows.push({
          kind: 'exam',
          lesson: undefined,
          examId,
          examPassed,
          status: examPassed ? 'completed' : examUnlocked ? 'available' : 'locked',
          fraction: OFFSET_CYCLE[idx % OFFSET_CYCLE.length],
        });
      }
      const modComplete = isModuleCompleted(course, mod.id, active);
      return { mod, unitIndex, rows, modComplete, examUnlocked };
    });
  }, [course, active, nodeStatus]);

  // Node x-centers for the diagonal dashed connectors.
  const centerXFor = useCallback(
    (fraction: number) => fraction * Math.max(0, width - HOME_NODE_SIZE) + HOME_NODE_SIZE / 2,
    [width],
  );

  const courseExam = course.courseExam;
  const courseExamId = courseExam ? examIdForCourse(course.id) : null;
  const courseExamState = courseExamId ? active.exams?.[courseExamId] : undefined;
  const courseExamUnlocked = isCourseExamUnlocked(course, active);
  const courseFinished = !nextLesson;

  return (
    <View style={styles.root} onLayout={handleContainerLayout}>
      {/* Dismissible mascot tip (small, replaces the old hero card bubble) */}
      {tipVisible ? (
        <View style={styles.tipRow}>
          <View style={styles.tipSprite}>
            <CharacterStage companion={companion} size="md" />
          </View>
          <View style={[styles.tipBubble, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Text style={[styles.tipText, { color: C.navy }]}>{tip}</Text>
            <Pressable
              onPress={() => setTipVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Dismiss tip"
              hitSlop={10}
              style={styles.tipClose}
            >
              <Ionicons name="close" size={15} color={C.textMuted} />
            </Pressable>
          </View>
        </View>
      ) : null}

      {course.modules.length === 0 || course.lessons.length === 0 ? (
        <NeoCard bg={C.surface} style={styles.emptyCard}>
          <Text style={[styles.emptyTitle, { color: C.navy }]}>No lessons here yet</Text>
          <Text style={[styles.emptyBody, { color: C.textMuted }]}>
            This course does not have any lessons right now.
          </Text>
        </NeoCard>
      ) : null}

      {width > 0
        ? sections.map(({ mod, unitIndex, rows, modComplete, examUnlocked }) => {
            const modAccent = accents[mod.accent] ?? C.secondaryBlue;
            const doneCount = rows.filter((r) => r.kind === 'lesson' && r.status === 'completed').length;
            return (
              <View key={mod.id} onLayout={handleUnitLayout(mod.id)}>
                {/* In-trail unit divider (mirrored by the sticky banner) */}
                <View style={[styles.unitDivider, { backgroundColor: modAccent, borderColor: C.outline }]}>
                  <Text style={[styles.unitKicker, { color: C.navy }]} numberOfLines={1}>
                    Unit {unitIndex + 1}
                  </Text>
                  <Text style={[styles.unitTitle, { color: C.navy }]} numberOfLines={1}>
                    {mod.title}
                  </Text>
                  <View style={styles.unitRight}>
                    {modComplete ? <Chip label="Done" icon="checkmark-circle" bg={C.surface} /> : null}
                    <Chip label={`${doneCount}/${rows.filter((r) => r.kind === 'lesson').length}`} icon="layers" bg={C.surface} />
                  </View>
                </View>

                {rows.map((row, i) => {
                  const prev = i > 0 ? rows[i - 1] : null;
                  const nodeLeft = row.fraction * Math.max(0, width - HOME_NODE_SIZE);
                  const isCurrentRow = row.kind === 'lesson' && row.status === 'current';
                  const myCenter = centerXFor(row.fraction);
                  // Diagonal dashed connector from the previous node center.
                  let connector: { left: number; width: number; angle: number } | null = null;
                  if (prev) {
                    const prevCenter = centerXFor(prev.fraction);
                    const dx = myCenter - prevCenter;
                    const dy = ROW_HEIGHT;
                    const length = Math.hypot(dx, dy);
                    connector =
                      length > 0
                        ? {
                            left: (prevCenter + myCenter) / 2 - length / 2,
                            width: length,
                            angle: (Math.atan2(dy, dx) * 180) / Math.PI,
                          }
                        : null;
                  }
                  return (
                    <View key={row.kind === 'lesson' ? row.lesson.id : row.examId ?? 'exam'} style={styles.rowSlot}>
                      {connector ? (
                        <View
                          pointerEvents="none"
                          style={[
                            styles.connector,
                            {
                              left: connector.left,
                              top: ROW_HEIGHT / 2,
                              width: connector.width,
                              borderTopColor: C.outline,
                              transform: [{ rotate: `${connector.angle}deg` }],
                            },
                          ]}
                        />
                      ) : null}
                      <View
                        style={[styles.nodeHolder, { left: nodeLeft }]}
                        onLayout={isCurrentRow ? handleCurrentRowLayout : undefined}
                      >
                        {row.kind === 'lesson' ? (
                          <LessonNode
                            accentBg={modAccent}
                            status={row.status}
                            kind="lesson"
                            label={row.lesson.title}
                            onPress={() => onOpenLesson(row.lesson.id, row.status)}
                          />
                        ) : (
                          <LessonNode
                            accentBg={modAccent}
                            status={row.status}
                            kind="exam"
                            passed={row.examPassed}
                            label={`${mod.title} test`}
                            onPress={() => onOpenExam(row.examId ?? '', examUnlocked, 'module')}
                          />
                        )}
                        <Text
                          style={[styles.nodeCaption, { color: C.navy }]}
                          numberOfLines={2}
                        >
                          {row.kind === 'lesson' ? row.lesson.title : 'Unit test'}
                        </Text>
                      </View>
                      {/* Companion peeks beside the current node */}
                      {isCurrentRow ? (
                        <View
                          pointerEvents="none"
                          style={[
                            styles.mascot,
                            row.fraction <= 0.5 ? { right: SPACING.lg } : { left: SPACING.lg },
                          ]}
                        >
                          <CharacterStage companion={companion} size="md" />
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            );
          })
        : null}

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

type SectionRow =
  | {
      kind: 'lesson';
      lesson: Lesson;
      status: HomeNodeStatus;
      fraction: number;
    }
  | {
      kind: 'exam';
      lesson: undefined;
      examId: string | null;
      examPassed: boolean;
      status: HomeNodeStatus;
      fraction: number;
    };

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      gap: SPACING.lg,
      paddingBottom: 40,
    },
    tipRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      marginTop: SPACING.xs,
    },
    tipSprite: {
      marginBottom: -14,
      zIndex: 1,
    },
    tipBubble: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: 14,
      borderTopLeftRadius: 4,
      marginLeft: -22,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      minWidth: 0,
    },
    tipText: {
      fontFamily: FONT.bold,
      fontSize: 13,
      lineHeight: 17,
      flex: 1,
    },
    tipClose: {
      width: 28,
      height: 28,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: 0.7,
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
    unitDivider: {
      minHeight: 52,
      borderWidth: 2,
      borderRadius: 16,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      marginBottom: SPACING.lg,
    },
    unitKicker: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      letterSpacing: 1,
      textTransform: 'uppercase',
      opacity: 0.75,
    },
    unitTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      flex: 1,
      minWidth: 0,
    },
    unitRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
    },
    rowSlot: {
      height: ROW_HEIGHT,
      justifyContent: 'flex-start',
      alignItems: 'flex-start',
    },
    connector: {
      position: 'absolute',
      height: 0,
      borderTopWidth: 2.5,
      borderStyle: 'dashed',
      opacity: 0.5,
    },
    nodeHolder: {
      position: 'absolute',
      top: 14,
      alignItems: 'center',
      width: HOME_NODE_SIZE,
    },
    nodeCaption: {
      fontFamily: FONT.semibold,
      fontSize: 11,
      lineHeight: 14,
      textAlign: 'center',
      marginTop: 6,
      width: 132,
      marginLeft: (HOME_NODE_SIZE - 132) / 2,
      opacity: 0.85,
    },
    mascot: {
      position: 'absolute',
      top: 2,
      zIndex: 0,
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
