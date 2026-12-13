import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { NeoButton } from '@/components/ui/NeoButton';
import { Chip, NeoCard, NeoCard as Card, SectionTitle } from '@/components/ui/primitives';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { TERMS } from '@/constants/terms';
import { useThemeColors } from '@/state/ThemeProvider';
import { StatusBarScrim } from '@/components/ui/StatusBarScrim';
import { useAuth } from '@/state/AuthProvider';
import { getSupabaseClient } from '@/service/supabaseClient';

/**
 * Game detail for the joined Player: courses, published quests/assignments
 * with real completion state, and leave-game. Everything comes from the
 * shared Supabase backend under RLS (membership-scoped).
 */

interface CustomCourseSummary {
  id: string;
  title: string;
  description: string;
  language: string;
  difficulty: string;
  lesson_count: number;
  updated_at: string;
}

interface GameOverview {
  id: string;
  name: string;
  description: string;
  status: string;
  created_at: string;
  owner_name: string;
  courses: {
    id: string;
    title: string;
    language: string;
    difficulty: string;
    is_available: boolean;
    lesson_count: number;
  }[];
  custom_courses?: CustomCourseSummary[];
}

interface GameAssignment {
  id: string;
  course_id: string;
  target_type: 'lesson' | 'module_exam' | 'course_exam';
  target_id: string;
  title: string;
  instructions: string;
  start_at: string | null;
  due_at: string | null;
}

interface SubmissionRow {
  assignment_id: string;
  completed_at: string;
}

const GAME_STATUS_LABELS: Record<string, string> = {
  active: 'Active',
  draft: 'Draft',
  paused: 'Paused',
  archived: 'Archived',
};

const TARGET_LABELS: Record<string, string> = {
  lesson: 'Lesson',
  module_exam: TERMS.unitTest,
  course_exam: TERMS.finalTest,
};

function friendlyDate(iso: string | null): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function GameDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user } = useAuth();
  const { gameId } = useLocalSearchParams<{ gameId: string }>();

  const [overview, setOverview] = useState<GameOverview | null>(null);
  const [assignments, setAssignments] = useState<GameAssignment[]>([]);
  const [submissions, setSubmissions] = useState<Map<string, string>>(new Map());
  const [joinedAt, setJoinedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [leaveVisible, setLeaveVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user || typeof gameId !== 'string') return;
    setLoading(true);
    setError(null);
    try {
      const { data: overviewData, error: overviewError } = await supabase.rpc(
        'get_game_overview',
        { p_game_id: gameId },
      );
      const result = overviewData as { error: string | null } & GameOverview;
      if (overviewError || result.error) {
        throw new Error('This Game is not available to your account.');
      }
      setOverview(result);

      const [{ data: memberRow }, { data: assignmentRows, error: assignmentError }] =
        await Promise.all([
          supabase
            .from('game_members')
            .select('joined_at')
            .eq('game_id', gameId)
            .eq('player_id', user.id)
            .eq('status', 'active')
            .maybeSingle(),
          supabase
            .from('game_assignments')
            .select('id, course_id, target_type, target_id, title, instructions, start_at, due_at')
            .eq('game_id', gameId)
            .eq('status', 'published')
            .order('created_at', { ascending: false }),
        ]);
      if (assignmentError) throw assignmentError;
      setAssignments((assignmentRows as GameAssignment[]) ?? []);
      setJoinedAt(((memberRow as { joined_at: string } | null) ?? null)?.joined_at ?? null);

      // Real completion state for this Player's assignments.
      const ids = ((assignmentRows as GameAssignment[]) ?? []).map((a) => a.id);
      const completed = new Map<string, string>();
      if (ids.length > 0) {
        const { data: submissionRows } = await supabase
          .from('assignment_submissions')
          .select('assignment_id, completed_at')
          .eq('student_id', user.id)
          .in('assignment_id', ids);
        for (const row of (submissionRows as SubmissionRow[]) ?? []) {
          completed.set(row.assignment_id, row.completed_at);
        }
      }
      setSubmissions(completed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this Game.');
    } finally {
      setLoading(false);
    }
  }, [gameId, user]);

  useEffect(() => {
    // One-time load of this Game (external system: Supabase).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, reloadTick]);

  function openAssignmentTarget(assignment: GameAssignment) {
    if (assignment.target_type === 'lesson') {
      router.push({
        pathname: '/lesson/[courseId]/[lessonId]',
        params: { courseId: assignment.course_id, lessonId: assignment.target_id },
      });
      return;
    }
    const examId =
      assignment.target_type === 'module_exam'
        ? `module:${assignment.course_id}:${assignment.target_id}`
        : `course:${assignment.course_id}`;
    router.push({ pathname: '/exam/[examId]', params: { examId } });
  }

  /** Friendly course name for quest rows (catalog or custom courses). */
  function courseNameFor(courseId: string): string {
    const custom = overview?.custom_courses?.find((course) => course.id === courseId);
    if (custom) return custom.title;
    const catalog = overview?.courses.find((course) => course.id === courseId);
    return catalog?.title ?? courseId;
  }

  async function leaveGame() {
    const supabase = getSupabaseClient();
    if (!supabase || typeof gameId !== 'string') return;
    setLeaving(true);
    try {
      await supabase.rpc('leave_game', { p_game_id: gameId });
      router.back();
    } catch {
      setLeaveVisible(false);
      setLeaving(false);
    }
  }

  const headerTitle = overview?.name ?? 'Game';
  const isArchived = overview?.status === 'archived';

  return (
    <View style={styles.root}>
      <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 }]}
      showsVerticalScrollIndicator={false}
    >
      <NeoButton label="Back" icon="chevron-back" variant="secondary" size="sm" onPress={() => router.back()} />

      {loading ? (
        <NeoCard>
          <Text style={styles.mutedText}>Loading Game...</Text>
        </NeoCard>
      ) : null}

      {!loading && error ? (
        <NeoCard bg={C.coral}>
          <Text style={styles.errorText}>{error}</Text>
          <NeoButton label="Retry" icon="refresh" size="sm" variant="secondary" onPress={() => setReloadTick((t) => t + 1)} style={{ marginTop: SPACING.md }} />
        </NeoCard>
      ) : null}

      {!loading && overview ? (
        <>
          {/* Status honesty banners */}
          {overview.status === 'archived' ? (
            <NeoCard bg={C.coral}>
              <Text style={styles.bannerText}>
                This game is archived. Learning history stays on your device, but
                quests no longer count.
              </Text>
            </NeoCard>
          ) : null}
          {overview.status === 'paused' ? (
            <NeoCard bg={C.lavender}>
              <Text style={styles.bannerText}>
                This game is paused. You can keep learning — new players can&apos;t
                join right now.
              </Text>
            </NeoCard>
          ) : null}
          {overview.status === 'draft' ? (
            <NeoCard bg={C.lockedBg}>
              <Text style={styles.bannerText}>This game is still a draft.</Text>
            </NeoCard>
          ) : null}

          <NeoCard bg={overview.status === 'active' ? C.mint : C.lockedBg}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.gameName}>{headerTitle}</Text>
                <Text style={styles.gameOwner}>Game Master: {overview.owner_name}</Text>
              </View>
              <Chip label={GAME_STATUS_LABELS[overview.status] ?? overview.status} bg={C.surface} />
            </View>
            {overview.description ? <Text style={styles.gameDesc}>{overview.description}</Text> : null}
            <View style={styles.metaRow}>
              <Chip label={`Joined ${friendlyDate(joinedAt)}`} icon="calendar" bg={C.surface} />
              <Chip label={`${assignments.length} quest${assignments.length === 1 ? '' : 's'}`} icon="flag" bg={C.surface} />
            </View>
          </NeoCard>

          {/* Courses */}
          <SectionTitle
            title="Courses in this Game"
            subtitle="What your Game Master set up for this world."
          />
          {overview.courses.length === 0 && (overview.custom_courses ?? []).length === 0 ? (
            <NeoCard bg={C.lockedBg}>
              <Text style={styles.emptyText}>No courses attached to this Game yet.</Text>
            </NeoCard>
          ) : (
            <>
              {overview.courses.map((course) => (
                <Card key={course.id} bg={C.secondaryBlue}>
                  <View style={styles.courseRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.courseTitle}>{course.title}</Text>
                      <Text style={styles.courseMeta}>
                        {course.language} - {course.difficulty}
                      </Text>
                    </View>
                    {course.is_available ? (
                      <Chip label="Available" icon="checkmark" bg={C.mint} />
                    ) : (
                      <Chip label="Coming soon" icon="time" bg={C.lockedBg} />
                    )}
                  </View>
                  {course.is_available ? (
                    <NeoButton
                      label="Open course"
                      icon="play"
                      size="sm"
                      variant="secondary"
                      onPress={() =>
                        router.push({
                          pathname: '/course/[courseId]',
                          params: { courseId: course.id },
                        })
                      }
                      style={{ marginTop: SPACING.md }}
                    />
                  ) : null}
                </Card>
              ))}
              {(overview.custom_courses ?? []).map((course) => (
                <Card key={course.id} bg={C.lavender}>
                  <View style={styles.courseRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.courseTitle}>{course.title}</Text>
                      <Text style={styles.courseMeta} numberOfLines={2}>
                        {course.description || 'Custom course from your Game Master'}
                      </Text>
                      <Text style={styles.courseMeta}>
                        {course.language} - {course.difficulty} - {course.lesson_count} lesson
                        {course.lesson_count === 1 ? '' : 's'}
                      </Text>
                    </View>
                    <Chip label="Custom" icon="sparkles" bg={C.surface} />
                  </View>
                  <NeoButton
                    label="Open course"
                    icon="play"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      router.push({
                        pathname: '/course/[courseId]',
                        params: { courseId: course.id },
                      })
                    }
                    style={{ marginTop: SPACING.md }}
                  />
                </Card>
              ))}
            </>
          )}

          {/* Assignments / quests */}
          <SectionTitle
            title="Quests"
            subtitle="Published assignments from your Game Master."
            right={<Chip label={`${submissions.size}/${assignments.length} done`} bg={submissions.size === assignments.length && assignments.length > 0 ? C.mint : C.yellow} />}
          />
          {assignments.length === 0 ? (
            <NeoCard bg={C.lockedBg}>
              <View style={styles.emptyIconRow}>
                <Ionicons name="flag" size={24} color={C.textMuted} />
              </View>
              <Text style={styles.emptyTitle}>No quests yet</Text>
              <Text style={styles.emptyText}>
                When your Game Master publishes a quest, it appears here with its
                due date.
              </Text>
            </NeoCard>
          ) : (
            <>
              {isArchived ? (
                <NeoCard bg={C.lockedBg}>
                  <Text style={styles.questClosedText}>
                    Quests are closed — this Game is archived, so quests no longer count.
                  </Text>
                </NeoCard>
              ) : null}
              {assignments.map((assignment) => {
              const completedAt = submissions.get(assignment.id);
              const late =
                Boolean(completedAt) &&
                Boolean(assignment.due_at) &&
                new Date(completedAt as string) > new Date(assignment.due_at as string);
              return (
                <NeoCard key={assignment.id} bg={completedAt ? C.mint : C.surface}>
                  <View style={styles.headerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.assignmentTitle}>{assignment.title}</Text>
                      <Text style={styles.assignmentMeta}>
                        {TARGET_LABELS[assignment.target_type] ?? assignment.target_type} -{' '}
                        {courseNameFor(assignment.course_id)}
                      </Text>
                    </View>
                    {completedAt ? (
                      <Chip label={late ? 'Completed late' : 'Completed'} icon="checkmark" bg={late ? C.yellow : C.mint} />
                    ) : (
                      <Chip label="To do" icon="flag" bg={C.yellow} />
                    )}
                  </View>
                  {assignment.instructions ? (
                    <Text style={styles.assignmentInstructions}>{assignment.instructions}</Text>
                  ) : null}
                  <View style={styles.metaRow}>
                    <Chip label={`Due ${friendlyDate(assignment.due_at)}`} icon="calendar" bg={C.surface} />
                  </View>
                  {!completedAt ? (
                    <NeoButton
                      label="Start quest"
                      icon="play"
                      fullWidth
                      disabled={isArchived}
                      onPress={() => openAssignmentTarget(assignment)}
                      style={{ marginTop: SPACING.md }}
                    />
                  ) : (
                    <NeoButton
                      label="Open again"
                      icon="refresh"
                      size="sm"
                      variant="secondary"
                      onPress={() => openAssignmentTarget(assignment)}
                      style={{ marginTop: SPACING.md }}
                    />
                  )}
                </NeoCard>
              );
              })}
            </>
          )}

          {/* Leave game */}
          <NeoCard bg={C.coral}>
            <SectionTitle
              title="Leave this Game"
              subtitle="Your learning progress is never deleted - only the connection ends."
            />
            <NeoButton
              label={leaving ? 'Leaving...' : 'Leave Game'}
              icon="log-out"
              variant="coral"
              fullWidth
              disabled={leaving}
              onPress={() => setLeaveVisible(true)}
              style={{ marginTop: SPACING.md }}
            />
          </NeoCard>
        </>
      ) : null}

      <ConfirmDialog
        visible={leaveVisible}
        title={`Leave "${headerTitle}"?`}
        message="This Game disappears from your list and its quests stop syncing. Your lessons, exams, XP and achievements stay untouched."
        confirmLabel="Leave Game"
        cancelLabel="Stay connected"
        destructive
        onConfirm={() => {
          setLeaveVisible(false);
          void leaveGame();
        }}
        onCancel={() => setLeaveVisible(false)}
      />
    </ScrollView>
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
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.md,
    },
    gameName: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
      color: C.navy,
    },
    gameOwner: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      color: C.textMuted,
      marginTop: 2,
    },
    gameDesc: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.navy,
      opacity: 0.85,
      marginTop: SPACING.md,
    },
    metaRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      marginTop: SPACING.md,
    },
    courseRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    courseTitle: {
      fontFamily: FONT.bold,
      fontSize: 15,
      color: C.navy,
    },
    courseMeta: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
      marginTop: 2,
    },
    assignmentTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
    },
    assignmentMeta: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
      marginTop: 2,
    },
    assignmentInstructions: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.navy,
      opacity: 0.85,
      marginTop: SPACING.md,
    },
    emptyIconRow: {
      alignItems: 'center',
      paddingVertical: SPACING.sm,
    },
    emptyTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
      textAlign: 'center',
      marginTop: SPACING.sm,
    },
    emptyText: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.textMuted,
      textAlign: 'center',
      marginTop: SPACING.sm,
    },
    mutedText: {
      fontFamily: FONT.semibold,
      fontSize: 13.5,
      color: C.textMuted,
    },
    errorText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.danger,
    },
    bannerText: {
      fontFamily: FONT.semibold,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.navy,
    },
    questClosedText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.textMuted,
      textAlign: 'center',
    },
  });
