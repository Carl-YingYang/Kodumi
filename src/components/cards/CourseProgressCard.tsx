import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
    FadeInDown,
    FadeOutUp,
    ReduceMotion,
} from "react-native-reanimated";

import { ProgressBar } from "@/components/ui/primitives";
import {
    FONT,
    RADIUS,
    SPACING,
    accentBg,
    type Palette,
} from '@/constants/theme';
import {
    courseCompletionPercent,
    courseOrder,
    getModuleLessons,
    isLessonCompleted,
    isScopeTestedOut,
    testedOutLessonCount,
} from "@/features/learning/courseRegistry";
import {
    examIdForCourse,
    examIdForModule,
} from "@/features/learning/examEngine";
import { useThemeColors } from "@/state/ThemeProvider";
import type { Course, CourseProgressState } from "@/types";
import { friendlyDate } from "@/utils/date";

function formatDuration(totalSec: number): string {
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${Math.max(1, Math.round(totalSec / 60))}m`;
}

/** Display-only zero progress (used when a course has no saved rows yet). */
const EMPTY_PROGRESS: CourseProgressState = {
  courseId: "",
  xp: 0,
  completedLessonIds: [],
  completedQuestionIds: [],
  testedOut: [],
  exams: {},
  timeSpentSec: 0,
  lastActivityAt: null,
};

export interface CourseProgressCardProps {
  course: Course;
  /** Persisted progress; undefined = course not started on this device. */
  progress: CourseProgressState | undefined;
  /** Only one course may be expanded at a time (controlled by the screen). */
  expanded: boolean;
  onToggle: () => void;
}

/**
 * Compact per-course accordion card for the Progress screen.
 *
 * Collapsed: title, language, percent, thin progress bar, lesson count and a
 * "View details" affordance. Expanded: XP, completion counts, exam results,
 * time learning, module breakdown and last activity. A course without any
 * saved progress rows still renders fully (display-only zero fallback read
 * from the course registry - nothing is written to the database).
 */
export function CourseProgressCard({
  course,
  progress,
  expanded,
  onToggle,
}: CourseProgressCardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  const effective = progress ?? { ...EMPTY_PROGRESS, courseId: course.id };
  const percent = courseCompletionPercent(course, effective);
  const accent = accents[course.accent] ?? C.secondaryBlue;
  const order = courseOrder(course);
  const completed = effective.completedLessonIds.length;
  const tested = testedOutLessonCount(course, effective);
  const doneTotal = completed + tested;

  const courseExamState = effective.exams[examIdForCourse(course.id)];
  const moduleExamIds = course.modules.map((m) =>
    examIdForModule(course.id, m.id),
  );
  const bestModuleScore = moduleExamIds.reduce(
    (best, id) => Math.max(best, Math.round(effective.exams[id]?.best ?? 0)),
    0,
  );

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: C.surface, borderColor: C.outline },
      ]}
    >
      {/* Collapsed header - always visible, whole area tappable */}
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${course.title}, ${percent} percent complete. ${expanded ? "Hide details" : "View details"}`}
        accessibilityState={{ expanded }}
        style={({ pressed }) => [
          styles.header,
          pressed && styles.headerPressed,
        ]}
      >
        <View style={styles.headerTop}>
          <View
            style={[
              styles.langBadge,
              { backgroundColor: accent, borderColor: C.outline },
            ]}
          >
            <Text style={[styles.langText, { color: C.navy }]}>
              {course.language}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: C.navy }]}>
              {course.title}
            </Text>
            <Text style={[styles.subtitle, { color: C.textMuted }]}>
              {course.description}
            </Text>
          </View>
          <Text style={[styles.percent, { color: C.primary }]}>{percent}%</Text>
        </View>
        <ProgressBar
          value={percent}
          max={100}
          height={10}
          style={{ marginTop: SPACING.md }}
        />
        <View style={styles.headerFooter}>
          <Text style={[styles.lessonCount, { color: C.textMuted }]}>
            {doneTotal} of {order.length} lessons complete
          </Text>
          <View style={styles.viewDetails}>
            <Text style={[styles.viewDetailsText, { color: C.primary }]}>
              {expanded ? "Hide details" : "View details"}
            </Text>
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={16}
              color={C.primary}
            />
          </View>
        </View>
      </Pressable>

      {/* Expanded detail panel (one course open at a time) */}
      {expanded ? (
        <Animated.View
          entering={FadeInDown.duration(180).reduceMotion(ReduceMotion.System)}
          exiting={FadeOutUp.duration(140).reduceMotion(ReduceMotion.System)}
          style={styles.detail}
        >
          <View style={styles.detailGrid}>
            <DetailCell
              C={C}
              styles={styles}
              icon="flash"
              label="Course XP"
              value={`${effective.xp}`}
            />
            <DetailCell
              C={C}
              styles={styles}
              icon="checkmark-circle"
              label="Completed"
              value={`${completed}`}
            />
            <DetailCell
              C={C}
              styles={styles}
              icon="rocket"
              label="Tested out"
              value={`${tested}`}
            />
            <DetailCell
              C={C}
              styles={styles}
              icon="time"
              label="Time learning"
              value={
                effective.timeSpentSec > 0
                  ? formatDuration(effective.timeSpentSec)
                  : "0m"
              }
            />
            <DetailCell
              C={C}
              styles={styles}
              icon="school"
              label="Best final exam"
              value={
                courseExamState
                  ? `${Math.round(courseExamState.best)}%`
                  : "Not attempted"
              }
            />
            <DetailCell
              C={C}
              styles={styles}
              icon="create"
              label="Latest final"
              value={
                courseExamState
                  ? `${Math.round(courseExamState.latest)}%`
                  : "Not attempted"
              }
            />
            <DetailCell
              C={C}
              styles={styles}
              icon="library"
              label="Best module exam"
              value={
                bestModuleScore > 0 ? `${bestModuleScore}%` : "Not attempted"
              }
            />
            <DetailCell
              C={C}
              styles={styles}
              icon="calendar"
              label="Last activity"
              value={
                effective.lastActivityAt
                  ? friendlyDate(effective.lastActivityAt.slice(0, 10))
                  : "No activity yet"
              }
            />
          </View>

          {/* Module breakdown */}
          <View style={styles.moduleList}>
            {course.modules.map((mod) => {
              const lessons = getModuleLessons(course, mod.id);
              const modDone = lessons.filter(
                (l) =>
                  isLessonCompleted(course, l.id, effective) ||
                  isScopeTestedOut(effective, "lesson", l.id),
              ).length;
              const modPercent = lessons.length
                ? Math.round((modDone / lessons.length) * 100)
                : 0;
              return (
                <View key={mod.id} style={styles.moduleRow}>
                  <View style={styles.moduleTextRow}>
                    <Text style={[styles.moduleName, { color: C.navy }]}>
                      {mod.title}
                    </Text>
                    <Text style={[styles.moduleCount, { color: C.textMuted }]}>
                      {modDone}/{lessons.length}
                    </Text>
                  </View>
                  <ProgressBar
                    value={modDone}
                    max={lessons.length}
                    height={8}
                    color={mod.accent === "lavender" ? C.primary : C.success}
                    style={{ marginTop: 6 }}
                  />
                  <Text style={[styles.modulePercent, { color: C.textFaint }]}>
                    {modPercent}%
                  </Text>
                </View>
              );
            })}
          </View>

          {doneTotal === 0 ? (
            <View
              style={[
                styles.emptyNote,
                { backgroundColor: C.lockedBg, borderColor: C.outline },
              ]}
            >
              <Ionicons name="sparkles" size={14} color={C.textMuted} />
              <Text style={[styles.emptyNoteText, { color: C.textMuted }]}>
                No activity yet - open the course to start your first lesson.
              </Text>
            </View>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

type CourseCardStyles = ReturnType<typeof makeStyles>;

function DetailCell({
  C,
  styles,
  icon,
  label,
  value,
}: {
  C: Palette;
  styles: CourseCardStyles;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View
      style={[
        styles.detailCell,
        { backgroundColor: C.secondaryBlue, borderColor: C.outline },
      ]}
    >
      <View style={styles.detailCellHead}>
        <Ionicons name={icon} size={13} color={C.textMuted} />
        {/* Full label, never truncated: cells wrap instead of cutting text. */}
        <Text style={[styles.detailLabel, { color: C.textMuted }]}>
          {label}
        </Text>
      </View>
      <Text style={[styles.detailValue, { color: C.navy }]}>{value}</Text>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      borderRadius: RADIUS.lg,
      borderWidth: 2.5,
      overflow: "hidden",
    },
    header: {
      padding: SPACING.lg,
    },
    headerPressed: {
      backgroundColor: C.secondaryBlue,
    },
    headerTop: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.md,
    },
    langBadge: {
      minWidth: 46,
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: RADIUS.sm,
      borderWidth: 2,
      alignItems: "center",
      justifyContent: "center",
    },
    langText: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
    },
    subtitle: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 16,
      marginTop: 2,
    },
    percent: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
    },
    headerFooter: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: SPACING.md,
      gap: SPACING.sm,
    },
    lessonCount: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      flex: 1,
    },
    viewDetails: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      minHeight: 32,
    },
    viewDetailsText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    detail: {
      borderTopWidth: 2,
      borderTopColor: C.secondaryBlue,
      padding: SPACING.lg,
      paddingTop: SPACING.md,
      gap: SPACING.md,
    },
    detailGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: SPACING.sm,
    },
    detailCell: {
      flexGrow: 1,
      flexBasis: "46%",
      borderRadius: RADIUS.md,
      borderWidth: 2,
      padding: SPACING.md,
      gap: 6,
    },
    detailCellHead: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    detailLabel: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      flexShrink: 1,
    },
    detailValue: {
      fontFamily: FONT.extrabold,
      fontSize: 14.5,
    },
    moduleList: {
      gap: SPACING.md,
      marginTop: SPACING.xs,
    },
    moduleRow: {},
    moduleTextRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: SPACING.sm,
    },
    moduleName: {
      fontFamily: FONT.bold,
      fontSize: 13.5,
      flexShrink: 1,
    },
    moduleCount: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    modulePercent: {
      fontFamily: FONT.semibold,
      fontSize: 11,
      marginTop: 4,
      alignSelf: "flex-end",
    },
    emptyNote: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    emptyNoteText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      flex: 1,
    },
  });
