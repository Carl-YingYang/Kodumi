import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  ClipboardList,
  GraduationCap,
  Map as MapIcon,
  Target,
  Users,
} from 'lucide-react';
import { getSupabase } from '../lib/supabase';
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
  students: number;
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
 * from real Supabase rows (counts + client-side aggregation of the accuracy
 * values that RLS lets this Game Master read). Nothing here is fabricated;
 * empty data renders honest empty states instead of placeholder numbers.
 */
export default function DashboardPage() {
  const [stats, setStats] = useState<Stats>({
    students: 0,
    lessonAttempts: 0,
    examAttempts: 0,
    averageAccuracy: null,
  });
  const [averages, setAverages] = useState<CourseAverage[]>([]);
  const [recentLessons, setRecentLessons] = useState<LessonAttemptWithStudent[]>([]);
  const [recentExams, setRecentExams] = useState<ExamAttemptWithStudent[]>([]);
  const [courseTitles, setCourseTitles] = useState<Map<string, string>>(new Map());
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

        const [{ count: studentCount }, { count: lessonCount }, { count: examCount }] =
          await Promise.all([
            supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
            supabase.from('lesson_attempts').select('id', { count: 'exact', head: true }),
            supabase.from('exam_attempts').select('id', { count: 'exact', head: true }),
          ]);

        // Accuracy is only meaningful for submitted runs.
        const { data: accuracyRows, error: accuracyError } = await supabase
          .from('lesson_attempts')
          .select('course_id, accuracy')
          .eq('submitted', true);
        if (accuracyError) throw accuracyError;

        const { data: courseRows, error: courseError } = await supabase
          .from('courses')
          .select('id, title')
          .order('title');
        if (courseError) throw courseError;

        // Recent student activity: latest lesson runs with the student name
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

        setStats({
          students: studentCount ?? 0,
          lessonAttempts: lessonCount ?? 0,
          examAttempts: examCount ?? 0,
          averageAccuracy: totalRuns === 0 ? null : totalSum / totalRuns,
        });
        setAverages(
          Array.from(perCourse.entries())
            .map(([courseId, v]) => ({
              courseId,
              runs: v.runs,
              averageAccuracy: v.sum / v.runs,
            }))
            .sort((a, b) => b.averageAccuracy - a.averageAccuracy),
        );
        setCourseTitles(
          new Map((courseRows ?? []).map((course) => [course.id, course.title as string])),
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

  const titleFor = (courseId: string) => courseTitles.get(courseId) ?? courseId;

  return (
    <div className="stack">
      <PageHeader
        kicker="Game Master Control Center"
        title="Overview"
        subtitle="The current state of your Kodumi learning world, synced from the Student App."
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
            <StatTile label="Total students" value={String(stats.students)} icon={Users} bg="blue" />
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
            Accuracy covers submitted lesson runs only. Cards stay empty instead of
            showing placeholder numbers when no data exists yet.
          </p>

          <NeoCard>
            <SectionTitle
              title="Course performance"
              subtitle="Average lesson accuracy per course across all students."
              right={<Chip label={`${averages.length} course${averages.length === 1 ? '' : 's'}`} icon={BarChart3} bg="surface" />}
            />
            <div style={{ marginTop: 14 }}>
              {averages.length === 0 ? (
                <EmptyState
                  title="No submitted lesson runs yet."
                  note="Course performance appears automatically once students sync their first finished lesson."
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

          <NeoCard>
            <SectionTitle
              title="Recent student activity"
              subtitle="The latest lesson runs synced from the Student App."
            />
            <div className="activity-list" style={{ marginTop: 10 }}>
              {recentLessons.length === 0 ? (
                <EmptyState
                  title="No lesson activity yet."
                  note="As soon as students finish lessons with the cloud sync enabled, their runs appear here."
                />
              ) : (
                recentLessons.map((attempt) => (
                  <Link key={attempt.id} to={`/students/${attempt.student_id}`} className="activity-item">
                    <AvatarTile name={attempt.student?.display_name} />
                    <span className="activity-item-text">
                      <span className="activity-name">{attempt.student?.display_name ?? 'Student'}</span>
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
                  <Link key={exam.id} to={`/students/${exam.student_id}`} className="activity-item">
                    <AvatarTile name={exam.student?.display_name} />
                    <span className="activity-item-text">
                      <span className="activity-name">{exam.student?.display_name ?? 'Student'}</span>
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
