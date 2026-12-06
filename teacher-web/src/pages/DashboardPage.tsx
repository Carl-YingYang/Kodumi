import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  CirclePlay,
  ClipboardList,
  Gamepad2,
  GraduationCap,
  Map as MapIcon,
  Target,
  Users,
} from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import {
  countDistinctActivePlayers,
  fetchTeacherSummary,
  listOwnCustomCourses,
  type TeacherSummary,
} from '../lib/api';
import {
  AvatarTile,
  Chip,
  EmptyState,
  ErrorState,
  LoadingState,
  NeoCard,
  PageHeader,
  ProgressBar,
  SectionTitle,
  StatTile,
} from '../components/ui';
import { EXAM_KIND_LABELS, formatDate, formatPercent } from '../theme';
import type { ExamAttemptWithStudent, LessonAttemptWithStudent } from '../types';

type Stats = {
  games: number;
  activeGames: number;
  players: number;
  publishedAssignments: number;
  lessonAttempts: number;
  examAttempts: number;
  /** Overall average accuracy over submitted lesson runs (null when no data). */
  averageAccuracy: number | null;
};

type CourseAverage = {
  courseId: string;
  runs: number;
  averageAccuracy: number;
};

/**
 * Overview: the current state of the learning environment, built exclusively
 * from real database rows. Course accuracy and exam pass rates come from the
 * server-side teacher-summary Edge Function (bounded queries); if that call
 * fails the page still works and falls back to client-side aggregation of the
 * accuracy values that RLS lets this Game Master read. Nothing is fabricated;
 * empty data renders honest empty states instead of placeholder numbers.
 */
export default function DashboardPage() {
  const [stats, setStats] = useState<Stats>({
    games: 0,
    activeGames: 0,
    players: 0,
    publishedAssignments: 0,
    lessonAttempts: 0,
    examAttempts: 0,
    averageAccuracy: null,
  });
  const [averages, setAverages] = useState<CourseAverage[]>([]);
  const [recentLessons, setRecentLessons] = useState<LessonAttemptWithStudent[]>([]);
  const [recentExams, setRecentExams] = useState<ExamAttemptWithStudent[]>([]);
  const [courseTitles, setCourseTitles] = useState<Map<string, string>>(new Map());
  /** Custom-course id -> title, so owned custom courses never show as uuids. */
  const [customTitles, setCustomTitles] = useState<Map<string, string>>(new Map());
  /** Server-aggregated exam rows (course_id + kind). Empty when unavailable. */
  const [examsByCourse, setExamsByCourse] = useState<TeacherSummary['per_course_exams']>([]);
  /** Inline note when the teacher-summary Edge Function could not be loaded. */
  const [summaryNote, setSummaryNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabase();

    async function load() {
      try {
        setLoading(true);
        setError(null);

        // Teacher-summary outcome is captured out-of-band: a failure here
        // must never block the rest of the dashboard.
        const summaryState: { summary: TeacherSummary | null; message: string | null } = {
          summary: null,
          message: null,
        };

        // Game management totals (RLS returns owned rows only). The server
        // summary and custom-course titles load in parallel; both degrade
        // gracefully instead of failing the whole page.
        const [gameCount, activeGameCount, publishedCount, playerCount, customCourseRows] =
          await Promise.all([
            supabase.from('games').select('id', { count: 'exact', head: true }),
            supabase.from('games').select('id', { count: 'exact', head: true }).eq('status', 'active'),
            supabase
              .from('game_assignments')
              .select('id', { count: 'exact', head: true })
              .eq('status', 'published'),
            countDistinctActivePlayers(),
            listOwnCustomCourses().catch(() => []),
            fetchTeacherSummary().then(
              (summary) => {
                summaryState.summary = summary;
              },
              (err: unknown) => {
                summaryState.message = err instanceof Error ? err.message : String(err);
              },
            ),
          ]);

        const [{ count: lessonCount }, { count: examCount }] = await Promise.all([
          supabase.from('lesson_attempts').select('id', { count: 'exact', head: true }),
          supabase.from('exam_attempts').select('id', { count: 'exact', head: true }),
        ]);
        if (gameCount.error) throw gameCount.error;
        if (activeGameCount.error) throw activeGameCount.error;
        if (publishedCount.error) throw publishedCount.error;
        if (lessonCount === null) throw new Error('Could not count lesson attempts.');
        if (examCount === null) throw new Error('Could not count exam attempts.');

        const { data: courseRows, error: courseError } = await supabase
          .from('courses')
          .select('id, title')
          .order('title');
        if (courseError) throw courseError;

        // Recent Player activity: latest lesson runs with the player name
        // resolved through the foreign key to profiles.
        const { data: lessonRows, error: lessonError } = await supabase
          .from('lesson_attempts')
          .select('id, student_id, course_id, lesson_id, accuracy, xp_earned, submitted, created_at, student:profiles(display_name)')
          .order('created_at', { ascending: false })
          .limit(8);
        if (lessonError) throw lessonError;

        const { data: examRows, error: examError } = await supabase
          .from('exam_attempts')
          .select('id, student_id, course_id, kind, score, passed, created_at, student:profiles(display_name)')
          .eq('submitted', true)
          .order('created_at', { ascending: false })
          .limit(8);
        if (examError) throw examError;

        if (cancelled) return;

        // Course performance prefers the bounded server-side summary. When it
        // is unavailable, fall back to the legacy client-side aggregation over
        // submitted lesson rows so the page keeps working end to end.
        let overallAccuracy: number | null = null;
        let courseAverages: CourseAverage[] = [];
        let examSummaryRows: TeacherSummary['per_course_exams'] = [];
        let note: string | null = null;

        if (summaryState.summary) {
          const perCourse = summaryState.summary.per_course_accuracy;
          const totalRuns = perCourse.reduce((sum, row) => sum + row.runs, 0);
          courseAverages = perCourse
            .map((row) => ({
              courseId: row.course_id,
              runs: row.runs,
              averageAccuracy: row.average_accuracy,
            }))
            .sort((a, b) => b.averageAccuracy - a.averageAccuracy);
          overallAccuracy =
            totalRuns === 0
              ? null
              : perCourse.reduce((sum, row) => sum + row.average_accuracy * row.runs, 0) /
                totalRuns;
          examSummaryRows = [...summaryState.summary.per_course_exams].sort(
            (a, b) => a.course_id.localeCompare(b.course_id) || a.kind.localeCompare(b.kind),
          );
        } else {
          note = `Live summary unavailable, so course accuracy is computed in the browser instead. (${summaryState.message ?? 'unknown error'})`;
          try {
            // Accuracy is only meaningful for submitted runs.
            const { data: accuracyRows, error: accuracyError } = await supabase
              .from('lesson_attempts')
              .select('course_id, accuracy')
              .eq('submitted', true);
            if (accuracyError) throw accuracyError;

            const perCourse = new Map<string, { sum: number; runs: number }>();
            let totalSum = 0;
            for (const row of accuracyRows ?? []) {
              const value = Number(row.accuracy ?? 0);
              totalSum += value;
              const entry = perCourse.get(row.course_id) ?? { sum: 0, runs: 0 };
              entry.sum += value;
              entry.runs += 1;
              perCourse.set(row.course_id, entry);
            }
            const totalRuns = (accuracyRows ?? []).length;
            overallAccuracy = totalRuns === 0 ? null : totalSum / totalRuns;
            courseAverages = Array.from(perCourse.entries())
              .map(([courseId, v]) => ({
                courseId,
                runs: v.runs,
                averageAccuracy: v.sum / v.runs,
              }))
              .sort((a, b) => b.averageAccuracy - a.averageAccuracy);
          } catch (fallbackErr) {
            note = `${note} Course accuracy could not be loaded either. (${fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)})`;
          }
        }

        setStats({
          games: gameCount.count ?? 0,
          activeGames: activeGameCount.count ?? 0,
          players: playerCount,
          publishedAssignments: publishedCount.count ?? 0,
          lessonAttempts: lessonCount ?? 0,
          examAttempts: examCount ?? 0,
          averageAccuracy: overallAccuracy,
        });
        setAverages(courseAverages);
        setExamsByCourse(examSummaryRows);
        setSummaryNote(note);
        setCourseTitles(
          new Map((courseRows ?? []).map((course) => [course.id, course.title as string])),
        );
        setCustomTitles(
          new Map(
            (customCourseRows as { id: string; title: string }[]).map((course) => [
              course.id,
              course.title,
            ]),
          ),
        );
        setRecentLessons((lessonRows as unknown as LessonAttemptWithStudent[]) ?? []);
        setRecentExams((examRows as unknown as ExamAttemptWithStudent[]) ?? []);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  // Custom courses win over the catalog: their titles live in a separate
  // table, so a catalog-only lookup would render the raw uuid.
  const titleFor = (courseId: string) => {
    const custom = customTitles.get(courseId);
    if (custom) return `${custom} (custom)`;
    return courseTitles.get(courseId) ?? courseId;
  };

  return (
    <div className="stack">
      <PageHeader
        kicker="Game Master Control Center"
        title="Overview"
        subtitle="The current state of your Kodumi learning world, synced from the mobile app."
        right={
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReloadTick((t) => t + 1)} disabled={loading}>
            <Activity size={14} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {loading ? (
        <NeoCard>
          <LoadingState label="Loading your learning world..." rows={4} />
        </NeoCard>
      ) : null}

      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error ? (
        <>
          <div className="stat-grid">
            <StatTile label="Total games" value={String(stats.games)} icon={Gamepad2} bg="blue" />
            <StatTile label="Active games" value={String(stats.activeGames)} icon={CirclePlay} bg="mint" iconColor="success" />
            <StatTile label="Players" value={String(stats.players)} icon={Users} bg="lavender" />
            <StatTile label="Published assignments" value={String(stats.publishedAssignments)} icon={ClipboardList} bg="yellow" />
          </div>

          <div className="stat-grid">
            <StatTile label="Lesson attempts" value={String(stats.lessonAttempts)} icon={MapIcon} bg="lavender" />
            <StatTile label="Exam attempts" value={String(stats.examAttempts)} icon={ClipboardList} bg="yellow" />
            <StatTile
              label="Average learning accuracy"
              value={stats.averageAccuracy === null ? '--' : formatPercent(stats.averageAccuracy, 1)}
              icon={Target}
              bg="mint"
              iconColor="success"
            />
          </div>
          <p className="footnote">
            The Players count is the number of distinct Players with an active membership in
            at least one of your Games. Accuracy covers submitted lesson runs only. Cards stay
            at 0 or "--" instead of placeholder numbers when no data exists yet.
          </p>

          {summaryNote ? (
            <p className="faint" style={{ fontSize: 12.5 }} role="note">
              {summaryNote}
            </p>
          ) : null}

          <NeoCard>
            <SectionTitle
              title="Course performance"
              subtitle="Average lesson accuracy per course across all Players."
              right={<Chip label={`${averages.length} course${averages.length === 1 ? '' : 's'}`} icon={BarChart3} bg="surface" />}
            />
            <div style={{ marginTop: 14 }}>
              {averages.length === 0 ? (
                <EmptyState
                  title="No submitted lesson runs yet."
                  note="Course performance appears automatically once Players sync their first finished lesson."
                />
              ) : (
                <div className="stack" style={{ gap: 14 }}>
                  {averages.map((row) => (
                    <div key={row.courseId}>
                      <div className="section-row" style={{ marginBottom: 6 }}>
                        <span className="cell-name-text">{titleFor(row.courseId)}</span>
                        <span className="activity-value">{formatPercent(row.averageAccuracy, 1)}</span>
                      </div>
                      <ProgressBar value={row.averageAccuracy * 100} />
                      <div style={{ marginTop: 6 }}>
                        <span className="faint" style={{ fontSize: 12 }}>
                          {row.runs} submitted run{row.runs === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </NeoCard>

          {examsByCourse.length > 0 ? (
            <NeoCard>
              <SectionTitle
                title="Exam results by course"
                subtitle="Submitted exams aggregated per course and kind, computed server-side."
                right={
                  <Chip
                    label={`${examsByCourse.length} row${examsByCourse.length === 1 ? '' : 's'}`}
                    icon={GraduationCap}
                    bg="surface"
                  />
                }
              />
              <div className="table-wrap" style={{ marginTop: 14 }}>
                <table className="table-cards">
                  <thead>
                    <tr>
                      <th scope="col">Course</th>
                      <th scope="col">Kind</th>
                      <th scope="col">Submitted</th>
                      <th scope="col">Pass rate</th>
                      <th scope="col">Avg score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {examsByCourse.map((row) => (
                      <tr key={`${row.course_id}-${row.kind}`}>
                        <td data-label="Course">{titleFor(row.course_id)}</td>
                        <td data-label="Kind">
                          <Chip label={EXAM_KIND_LABELS[row.kind] ?? row.kind} bg="surface" />
                        </td>
                        <td data-label="Submitted">{row.submitted}</td>
                        <td data-label="Pass rate">{formatPercent(row.pass_rate, 1)}</td>
                        <td data-label="Avg score">{formatPercent(row.average_score, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </NeoCard>
          ) : null}

          <NeoCard>
            <SectionTitle
              title="Recent Player activity"
              subtitle="The latest lesson runs synced from the mobile app."
            />
            <div className="activity-list" style={{ marginTop: 10 }}>
              {recentLessons.length === 0 ? (
                <EmptyState
                  title="No lesson activity yet."
                  note="As soon as Players finish lessons with the cloud sync enabled, their runs appear here."
                />
              ) : (
                recentLessons.map((attempt) => (
                  <Link key={attempt.id} to={`/players/${attempt.student_id}`} className="activity-item">
                    <AvatarTile name={attempt.student?.display_name} />
                    <span className="activity-item-text">
                      <span className="activity-name">{attempt.student?.display_name ?? 'Player'}</span>
                      <span className="activity-meta">
                        {titleFor(attempt.course_id)}
                        <span className="code-chip">{attempt.lesson_id}</span>
                      </span>
                    </span>
                    <span className="activity-side">
                      <span className="activity-value">
                        {attempt.submitted ? formatPercent(Number(attempt.accuracy)) : 'In progress'}
                      </span>
                      <span className="activity-date">{formatDate(attempt.created_at)}</span>
                    </span>
                  </Link>
                ))
              )}
            </div>
          </NeoCard>

          <NeoCard>
            <SectionTitle
              title="Recent exam results"
              subtitle="Latest submitted exams with pass marks."
              right={<Chip label="Submitted only" icon={GraduationCap} bg="surface" />}
            />
            <div className="activity-list" style={{ marginTop: 10 }}>
              {recentExams.length === 0 ? (
                <EmptyState
                  title="No submitted exams yet."
                  note="Module, course and jump-ahead results will appear here after the first exam sync."
                />
              ) : (
                recentExams.map((exam) => (
                  <Link key={exam.id} to={`/players/${exam.student_id}`} className="activity-item">
                    <AvatarTile name={exam.student?.display_name} />
                    <span className="activity-item-text">
                      <span className="activity-name">{exam.student?.display_name ?? 'Player'}</span>
                      <span className="activity-meta">
                        {titleFor(exam.course_id)}
                        <Chip
                          label={EXAM_KIND_LABELS[exam.kind] ?? exam.kind}
                          bg="surface"
                        />
                      </span>
                    </span>
                    <span className="activity-side">
                      <span className="activity-value">{formatPercent(Number(exam.score))}</span>
                      <span className="activity-date">{formatDate(exam.created_at)}</span>
                    </span>
                  </Link>
                ))
              )}
            </div>
          </NeoCard>
        </>
      ) : null}
    </div>
  );
}
