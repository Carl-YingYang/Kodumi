import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CharacterStage } from '@/components/characters/CharacterStage';
import {
    Card,
    IconTile,
    ProgressBar,
    SectionHeader,
    Skeleton,
    makeText,
} from '@/components/ui/core';
import { FONT, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { getSupabaseClient } from '@/service/supabaseClient';
import {
  courseCompletionPercent,
  getCourse,
  getModule,
  isCourseStarted,
  resolveContinueTarget,
} from '@/features/learning/courseRegistry';
import {
  resolveContinueTargetAsync,
  type ContinueTarget,
} from '@/features/learning/continueTarget';
import { useAppState } from '@/state/AppStateProvider';

/**
 * Home: one clear "what's next" card, the daily goal + streak row, the
 * learner's started courses (max 3) and - only when they exist - assignments
 * due soon from their classes. The companion reacts next to the Continue
 * card. Nothing else competes for attention.
 */

interface DueAssignment {
  id: string;
  title: string;
  courseId: string;
  targetId: string;
  targetType: 'lesson' | 'module_exam' | 'course_exam';
  dueAt: string | null;
  gameId: string;
  gameName: string;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return 'Late-night learning';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function relativeDue(iso: string | null): string {
  if (!iso) return 'No due date';
  const due = new Date(iso);
  if (Number.isNaN(due.getTime())) return 'No due date';
  const now = new Date();
  const days = Math.ceil((due.getTime() - now.getTime()) / 86_400_000);
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days <= 7) return `Due in ${days} days`;
  return `Due ${due.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

export default function HomeScreen() {
  const { state } = useAppState();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const text = useMemo(() => makeText(C), [C]);
  const styles = useMemo(() => makeStyles(C), [C]);

  // Continue-first target: starts with the bundled computation for an instant
  // first paint, then the async refinement lets custom courses take over.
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

  // --- Due soon (signed-in learners with classes only) -------------------
  const [dueAssignments, setDueAssignments] = useState<DueAssignment[] | null>(null);

  const loadDue = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setDueAssignments([]);
      return;
    }
    try {
      const { data: memberRows } = await supabase
        .from('game_members')
        .select('game_id, game:games(id, name)')
        .eq('player_id', user.id)
        .eq('status', 'active');
      const rows = (memberRows ?? []) as unknown as {
        game_id: string;
        game: { id: string; name: string } | null;
      }[];
      if (rows.length === 0) {
        setDueAssignments([]);
        return;
      }
      const gameIds = rows.map((r) => r.game_id);
      const [{ data: assignmentRows }, { data: submissionRows }] = await Promise.all([
        supabase
          .from('game_assignments')
          .select('id, title, course_id, target_id, target_type, due_at, game_id')
          .in('game_id', gameIds)
          .eq('status', 'published'),
        supabase
          .from('assignment_submissions')
          .select('assignment_id')
          .eq('student_id', user.id),
      ]);
      const completed = new Set(((submissionRows ?? []) as { assignment_id: string }[]).map((s) => s.assignment_id));
      const soon: DueAssignment[] = ((assignmentRows ?? []) as {
        id: string;
        title: string;
        course_id: string;
        target_id: string;
        target_type: DueAssignment['targetType'];
        due_at: string | null;
        game_id: string;
      }[])
        .filter((a) => !completed.has(a.id))
        .sort((a, b) => {
          if (!a.due_at) return 1;
          if (!b.due_at) return -1;
          return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
        })
        .slice(0, 3)
        .map((a) => ({
          id: a.id,
          title: a.title,
          courseId: a.course_id,
          targetId: a.target_id,
          targetType: a.target_type,
          dueAt: a.due_at,
          gameId: a.game_id,
          gameName: rows.find((r) => r.game_id === a.game_id)?.game?.name ?? 'Class',
        }));
      setDueAssignments(soon);
    } catch {
      setDueAssignments([]);
    }
  }, [user]);

  useEffect(() => {
    // One-time load of class assignments (external system: Supabase).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDue();
  }, [loadDue]);

  if (!state) return null;

  const companion = state.selectedCompanion;
  const goalDone = state.todayXp >= state.dailyGoalXp;

  const targetCourse = target?.course;
  const targetLesson = target?.lesson;
  const targetUnit = targetCourse && targetLesson ? getModule(targetCourse, targetLesson.moduleId) : undefined;
  const targetPercent = targetCourse && state.courses[targetCourse.id]
    ? courseCompletionPercent(targetCourse, state.courses[targetCourse.id])
    : 0;

  // Only courses the learner actually started or joined, max 3 on Home.
  const activeCourses = Object.values(state.courses)
    .filter((c) => isCourseStarted(c))
    .slice(0, 3);

  const openLesson = () => {
    if (!targetCourse || !targetLesson) return;
    router.push({
      pathname: '/lesson/[courseId]/[lessonId]',
      params: { courseId: targetCourse.id, lessonId: targetLesson.id },
    });
  };

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Greeting + actions: one line, never squeezed */}
      <View style={styles.headerTop}>
        <Text style={text.title} numberOfLines={1} accessibilityRole="header">
          {greeting()}
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            hitSlop={8}
            style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}
          >
            <Ionicons name="settings" size={22} color={C.text} />
          </Pressable>
        </View>
      </View>

      {/* ONE primary continue card */}
      {targetCourse && targetLesson ? (
        <Card style={styles.continueCard}>
          <View style={styles.continueTop}>
            <CharacterStage companion={companion} size="md" />
            <View style={styles.continueHeadline}>
              <Text style={text.caption}>Up next</Text>
              <Text style={text.heading} numberOfLines={2}>
                {targetLesson.title}
              </Text>
              <Text style={text.caption} numberOfLines={1}>
                {targetCourse.title}
                {targetUnit ? ` · ${targetUnit.title}` : ''}
              </Text>
            </View>
          </View>
          <ProgressBar value={targetPercent} max={100} />
          <Text style={text.caption}>{targetPercent}% of this course</Text>
          <Pressable
            onPress={openLesson}
            accessibilityRole="button"
            accessibilityLabel={`Continue ${targetLesson.title}`}
            style={({ pressed }) => [styles.primaryCta, pressed && styles.pressedCta]}
          >
            <Ionicons name="play" size={18} color={C.onPrimary} />
            <Text style={[styles.ctaText, { color: C.onPrimary }]}>
              {targetPercent > 0 ? 'Continue' : 'Start'}
            </Text>
          </Pressable>
        </Card>
      ) : (
        <Card style={styles.continueCard}>
          <View style={styles.continueTop}>
            <CharacterStage companion={companion} size="md" />
            <View style={styles.continueHeadline}>
              <Text style={text.heading}>Choose your first course</Text>
              <Text style={text.caption}>Pick any subject that interests you.</Text>
            </View>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)/courses')}
            accessibilityRole="button"
            accessibilityLabel="Choose a course"
            style={({ pressed }) => [styles.primaryCta, pressed && styles.pressedCta]}
          >
            <Ionicons name="compass" size={18} color={C.onPrimary} />
            <Text style={[styles.ctaText, { color: C.onPrimary }]}>Browse courses</Text>
          </Pressable>
        </Card>
      )}

      {/* Daily goal + streak: single compact row */}
      <Card>
        <View style={styles.goalRow}>
          <View style={styles.goalRing}>
            <ProgressBar
              value={state.todayXp}
              max={state.dailyGoalXp}
              color={goalDone ? C.success : C.primary}
              height={6}
              style={styles.goalBar}
            />
            <Text style={styles.goalValue}>{Math.round(Math.min(100, (state.todayXp / Math.max(1, state.dailyGoalXp)) * 100))}%</Text>
            <Text style={text.caption}>Daily goal</Text>
          </View>
          <View style={[styles.goalDivider, { backgroundColor: C.border }]} />
          <View style={styles.streakBox}>
            <Ionicons name="flame" size={22} color={state.streak > 0 ? C.warning : C.textFaint} />
            <Text style={styles.streakValue}>{state.streak}</Text>
            <Text style={text.caption}>Day streak</Text>
          </View>
          <View style={[styles.goalDivider, { backgroundColor: C.border }]} />
          <View style={styles.streakBox}>
            <Ionicons name="flash" size={22} color={C.primary} />
            <Text style={styles.streakValue}>{state.totalXp}</Text>
            <Text style={text.caption}>Total XP</Text>
          </View>
        </View>
      </Card>

      {/* Your courses: started or joined only */}
      {activeCourses.length > 0 ? (
        <View style={styles.sectionGap}>
          <SectionHeader
            title="Your courses"
            actionLabel="See all"
            onAction={() => router.push('/(tabs)/courses')}
          />
          {activeCourses.map((progress) => {
            const course = getCourse(progress.courseId);
            if (!course) return null;
            const percent = courseCompletionPercent(course, progress);
            return (
              <Pressable
                key={progress.courseId}
                onPress={() => router.push({ pathname: '/course/[courseId]', params: { courseId: course.id } })}
                style={({ pressed }) => [styles.courseRow, pressed && styles.rowPressed]}
                accessibilityRole="button"
                accessibilityLabel={`Open course ${course.title}`}
              >
                <IconTile
                  icon={(course.accent === 'teal' ? 'terminal' : 'book') as keyof typeof Ionicons.glyphMap}
                  accent={course.accent}
                />
                <View style={styles.courseRowText}>
                  <Text style={text.bodyBold} numberOfLines={1}>
                    {course.title}
                  </Text>
                  <ProgressBar value={percent} max={100} height={6} style={styles.courseRowBar} />
                </View>
                <Text style={styles.coursePercent}>{percent}%</Text>
                <Ionicons name="chevron-forward" size={16} color={C.textFaint} />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Due soon: only when classes have open assignments */}
      {dueAssignments === null && user ? (
        <View style={styles.sectionGap}>
          <Skeleton height={18} width={120} />
          <Card style={styles.skeletonCard}>
            <Skeleton height={14} width="70%" />
            <Skeleton height={13} width="40%" />
          </Card>
        </View>
      ) : null}

      {dueAssignments !== null && dueAssignments.length > 0 ? (
        <View style={styles.sectionGap}>
          <SectionHeader title="Due soon" />
          {dueAssignments.map((assignment) => (
            <Pressable
              key={assignment.id}
              onPress={() => {
                if (assignment.targetType === 'lesson') {
                  router.push({
                    pathname: '/lesson/[courseId]/[lessonId]',
                    params: { courseId: assignment.courseId, lessonId: assignment.targetId },
                  });
                } else {
                  const examId =
                    assignment.targetType === 'module_exam'
                      ? `module:${assignment.courseId}:${assignment.targetId}`
                      : `course:${assignment.courseId}`;
                  router.push({ pathname: '/exam/[examId]', params: { examId } });
                }
              }}
              style={({ pressed }) => [styles.courseRow, pressed && styles.rowPressed]}
              accessibilityRole="button"
              accessibilityLabel={`Open assignment ${assignment.title}`}
            >
              <IconTile icon="flag" accent="amber" />
              <View style={styles.courseRowText}>
                <Text style={text.bodyBold} numberOfLines={1}>
                  {assignment.title}
                </Text>
                <Text style={text.caption} numberOfLines={1}>
                  {assignment.gameName} · {relativeDue(assignment.dueAt)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={C.textFaint} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    headerTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.md,
      marginTop: SPACING.sm,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    iconButton: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconPressed: {
      backgroundColor: C.surfaceAlt,
    },
    continueCard: {
      gap: SPACING.md,
    },
    continueTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    continueHeadline: {
      flex: 1,
      gap: 2,
    },
    primaryCta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
      backgroundColor: C.primary,
      borderRadius: 12,
      minHeight: 52,
      marginTop: SPACING.xs,
    },
    pressedCta: {
      backgroundColor: C.primaryPressed,
    },
    ctaText: {
      fontFamily: FONT.semibold,
      fontSize: 16,
    },
    goalRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    goalRing: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
    },
    goalBar: {
      alignSelf: 'stretch',
    },
    goalValue: {
      fontFamily: FONT.bold,
      fontSize: 15,
      color: C.text,
    },
    goalDivider: {
      width: 1,
      height: 40,
    },
    streakBox: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
    },
    streakValue: {
      fontFamily: FONT.bold,
      fontSize: 15,
      color: C.text,
    },
    sectionGap: {
      gap: SPACING.md,
    },
    courseRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      backgroundColor: C.surface,
      borderRadius: 14,
      borderWidth: 0.5,
      borderColor: C.border,
      padding: SPACING.md,
    },
    rowPressed: {
      backgroundColor: C.surfaceAlt,
    },
    courseRowText: {
      flex: 1,
      gap: 6,
    },
    courseRowBar: {
      alignSelf: 'stretch',
    },
    coursePercent: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      color: C.textMuted,
    },
    skeletonCard: {
      gap: SPACING.md,
    },
  });
