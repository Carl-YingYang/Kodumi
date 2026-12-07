import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ChevronLeft,
  ClipboardList,
  Clock,
  Flame,
  GraduationCap,
  Map as MapIcon,
  School,
  Target,
  Zap,
} from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import {
  GAME_STATUS_LABELS,
  gmPlayerRollups,
  listPlayerGames,
  listSubmissionsForPlayer,
  type PlayerRollup,
} from '../lib/api';
import { courseOutlineFor } from '../lib/courseOutlines';
import {
  AvatarTile,
  Chip,
  DetailCell,
  EmptyState,
  ErrorState,
  LoadingState,
  NeoCard,
  ProgressBar,
  SectionTitle,
  StatTile,
} from '../components/ui';
import { formatDate, formatDateTime, formatDuration, formatPercent } from '../theme';
import type { ExamAttempt, LessonAttempt, Profile } from '../types';
import type { PlayerGameMembership, SubmissionWithAssignment } from '../types';

/**
 * Visible labels for assignment targets and test kinds. The database values
 * (module_exam / course_exam / module / course) stay internal; the catalog
 * itself calls these "unit test" and "final test".
 */
const ASSIGNMENT_TARGET_LABELS: Record<string, string> = {
  lesson: 'Lesson',
  module_exam: 'Unit test',
  course_exam: 'Final test',
};

const TEST_KIND_LABELS: Record<string, string> = {
  module: 'Unit test',
  course: 'Final test',
  jump_ahead: 'Skip ahead',
};

/** True only when a due date exists and the submission finished after it. */
function isLate(submission: SubmissionWithAssignment): boolean {
  const dueAt = submission.assignment?.due_at;
  if (!dueAt) return false;
  return new Date(submission.completed_at).getTime() > new Date(dueAt).getTime();
}

/**
 * Per-learner profile: real counts, real accuracy, the classes this learner
 * belongs to and their assignment submissions. Lifetime totals (lesson runs,
 * exam attempts, XP, distinct lessons completed, average accuracy, last
 * activity) come from the gm_player_rollups aggregate over every synced
 * attempt; the run lists below show only the most recent 50. Lesson and test
 * names are resolved from the generated course outlines so internal ids are
 * never shown; anything that cannot be resolved reads "--" or "Lesson" plus
 * the run date instead. Nothing is invented.
 */
export default function PlayerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [player, setPlayer] = useState<Profile | null>(null);
  const [lessons, setLessons] = useState<LessonAttempt[]>([]);
  const [exams, setExams] = useState<ExamAttempt[]>([]);
  const [lessonTotal, setLessonTotal] = useState(0);
  const [examTotal, setExamTotal] = useState(0);
  const [memberships, setMemberships] = useState<PlayerGameMembership[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionWithAssignment[]>([]);
  const [courseTitles, setCourseTitles] = useState<Map<string, string>>(new Map());
  /** Lifetime rollup from gm_player_rollups; null when unavailable. */
  const [rollup, setRollup] = useState<PlayerRollup | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!id) return;
    // Captured after the guard so load() sees a plain string id.
    const playerId = id;
    let cancelled = false;
    const supabase = getSupabase();

    async function load() {
      try {
        setLoading(true);
        setError(null);

        const [{ data: profile, error: profileError }, { count: lessonCount }, { count: examCount }] =
          await Promise.all([
            supabase.from('profiles').select('*').eq('id', id).single(),
            supabase.from('lesson_attempts').select('id', { count: 'exact', head: true }).eq('student_id', id),
            supabase.from('exam_attempts').select('id', { count: 'exact', head: true }).eq('student_id', id),
          ]);
        if (profileError) throw profileError;

        const [{ data: lessonRows, error: lessonError }, { data: examRows, error: examError }] =
          await Promise.all([
            supabase
              .from('lesson_attempts')
              .select('*')
              .eq('student_id', id)
              .order('created_at', { ascending: false })
              .limit(50),
            supabase
              .from('exam_attempts')
              .select('*')
              .eq('student_id', id)
              .order('created_at', { ascending: false })
              .limit(50),
          ]);
        if (lessonError) throw lessonError;
        if (examError) throw examError;

        const [membershipRows, submissionRows, courseRows, rollupRows] = await Promise.all([
          listPlayerGames(playerId),
          listSubmissionsForPlayer(playerId),
          supabase.from('courses').select('id, title').order('title'),
          // Lifetime aggregates; a failure here degrades the stat tiles to
          // count-query fallbacks and "--" without breaking the page.
          gmPlayerRollups([playerId]).catch(() => [] as PlayerRollup[]),
        ]);
        if (courseRows.error) throw courseRows.error;

        if (cancelled) return;
        setPlayer(profile as Profile);
        setLessons((lessonRows as LessonAttempt[]) ?? []);
        setExams((examRows as ExamAttempt[]) ?? []);
        setLessonTotal(lessonCount ?? 0);
        setExamTotal(examCount ?? 0);
        setMemberships(membershipRows);
        setSubmissions(submissionRows);
        setRollup(rollupRows[0] ?? null);
        setCourseTitles(
          new Map(((courseRows.data as { id: string; title: string }[]) ?? []).map((course) => [course.id, course.title])),
        );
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
  }, [id, reloadTick]);

  if (loading) {
    return (
      <div className="stack">
        <NeoCard>
          <LoadingState label="Loading learner profile..." rows={4} />
        </NeoCard>
      </div>
    );
  }

  if (error) {
    return (
      <div className="stack">
        <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      </div>
    );
  }

  if (!player) {
    return (
      <div className="stack">
        <EmptyState title="Learner not found." note="This profile may have been removed." />
      </div>
    );
  }

  /** Catalog course title, or "--" when the course is not in the catalog. */
  const titleFor = (courseId: string) => courseTitles.get(courseId) ?? '--';

  /** Lesson title from the generated outline, or '' when it cannot be resolved. */
  const lessonTitleFor = (courseId: string, lessonId: string): string => {
    const outline = courseOutlineFor(courseId);
    if (!outline) return '';
    for (const unit of outline.units) {
      const lesson = unit.lessons.find((entry) => entry.id === lessonId);
      if (lesson) return lesson.title;
    }
    return '';
  };

  // Lifetime totals from the gm_player_rollups aggregate. Falls back to the
  // exact count queries for run/exam totals when the rollup is unavailable;
  // accuracy/XP/lessons then render "--" honestly instead of slicing the
  // recent-50 list.
  const lessonRunsTotal = rollup?.lesson_runs ?? lessonTotal;
  const examRunsTotal = rollup?.exam_runs ?? examTotal;

  // Submitted runs within the recent-50 slice feed the per-course breakdown
  // and the summary cells below (the rollup has no per-course data).
  const submittedRuns = lessons.filter((lesson) => lesson.submitted);

  // Course activity: group the fetched lesson runs by course.
  const perCourse = new Map<string, { sum: number; runs: number }>();
  for (const lesson of submittedRuns) {
    const entry = perCourse.get(lesson.course_id) ?? { sum: 0, runs: 0 };
    entry.sum += Number(lesson.accuracy ?? 0);
    entry.runs += 1;
    perCourse.set(lesson.course_id, entry);
  }
  const courseActivity = Array.from(perCourse.entries())
    .map(([courseId, v]) => ({ courseId, runs: v.runs, averageAccuracy: v.sum / v.runs }))
    .sort((a, b) => b.averageAccuracy - a.averageAccuracy);

  const mistakesCorrected = submittedRuns.reduce(
    (sum, lesson) => sum + Number(lesson.corrected ?? 0),
    0,
  );

  return (
    <div className="stack">
      <p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}>
          <ChevronLeft size={14} aria-hidden="true" />
          Back
        </button>
      </p>

      <NeoCard bg="lavender">
        <div className="cell-name" style={{ gap: 16 }}>
          <AvatarTile name={player.display_name} size="lg" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 className="page-title">{player.display_name}</h1>
            <p className="page-subtitle">Joined {formatDate(player.created_at)}</p>
            <div className="meta-row" style={{ marginTop: 8 }}>
              <Chip label={`${lessonRunsTotal} lesson run${lessonRunsTotal === 1 ? '' : 's'}`} bg="surface" />
              <Chip label={`${examRunsTotal} exam attempt${examRunsTotal === 1 ? '' : 's'}`} bg="surface" />
              <Chip
                label={
                  rollup?.last_activity
                    ? `Last activity ${formatDate(rollup.last_activity)}`
                    : 'Last activity --'
                }
                bg="surface"
              />
            </div>
          </div>
        </div>
      </NeoCard>

      <div className="stat-grid">
        <StatTile label="Lesson runs" value={String(lessonRunsTotal)} icon={MapIcon} bg="blue" />
        <StatTile label="Exam attempts" value={String(examRunsTotal)} icon={ClipboardList} bg="yellow" />
        <StatTile
          label="Lessons completed"
          value={rollup ? String(rollup.lessons_completed) : '--'}
          icon={GraduationCap}
          bg="lavender"
        />
        <StatTile
          label="Average accuracy"
          value={rollup?.avg_accuracy == null ? '--' : formatPercent(rollup.avg_accuracy, 1)}
          icon={Target}
          bg="mint"
          iconColor="success"
        />
        <StatTile
          label="XP (synced runs)"
          value={rollup ? String(rollup.xp_from_runs) : '--'}
          icon={Zap}
          bg="coral"
          iconColor="gold"
        />
      </div>

      <NeoCard>
        <SectionTitle title="Classes" subtitle="Classes this learner has joined." />
        <div style={{ marginTop: 10 }}>
          {memberships.length === 0 ? (
            <EmptyState
              icon={School}
              title="This learner has not joined any of your classes yet."
              note="They can join with the class code shown on a class page."
            />
          ) : (
            <div className="table-wrap">
              <table className="table-cards">
                <thead>
                  <tr>
                    <th scope="col">Class</th>
                    <th scope="col">Status</th>
                    <th scope="col">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {memberships.map((membership) => (
                    <tr key={membership.id}>
                      <td data-label="Class">
                        <Link className="cell-name-text" to={`/games/${membership.game_id}`}>
                          {membership.game?.name ?? '--'}
                        </Link>
                      </td>
                      <td data-label="Status">
                        <Chip
                          className={`status-${membership.game?.status ?? 'draft'}`}
                          bg="surface"
                          label={membership.game ? GAME_STATUS_LABELS[membership.game.status] : 'Unknown'}
                        />
                      </td>
                      <td data-label="Joined">{formatDate(membership.joined_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </NeoCard>

      <NeoCard>
        <SectionTitle
          title="Assignment submissions"
          subtitle="Completed assignments, newest first. Submissions come from synced attempts."
        />
        <div style={{ marginTop: 10 }}>
          {submissions.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No assignment submissions yet."
              note="Submissions appear here once the learner completes published assignments in the Kodumi app."
            />
          ) : (
            <div className="table-wrap">
              <table className="table-cards">
                <thead>
                  <tr>
                    <th scope="col">Assignment</th>
                    <th scope="col">Course</th>
                    <th scope="col">Completed</th>
                    <th scope="col">Timing</th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((submission) => (
                    <tr key={submission.id}>
                      <td data-label="Assignment">
                        <span className="cell-name-text">
                          {submission.assignment?.title ?? '--'}
                        </span>
                      </td>
                      <td data-label="Course">
                        {submission.assignment
                          ? titleFor(submission.assignment.course_id)
                          : '--'}
                        {submission.assignment ? (
                          <span className="faint" style={{ marginLeft: 8, fontSize: 12 }}>
                            {ASSIGNMENT_TARGET_LABELS[submission.assignment.target_type] ?? 'Lesson'}
                          </span>
                        ) : null}
                      </td>
                      <td data-label="Completed">{formatDateTime(submission.completed_at)}</td>
                      <td data-label="Timing">
                        {submission.assignment?.due_at ? (
                          <Chip
                            className={isLate(submission) ? 'status-late' : 'status-completed'}
                            bg="surface"
                            label={isLate(submission) ? 'Late' : 'On time'}
                          />
                        ) : (
                          <span className="faint" style={{ fontSize: 12 }}>No due date</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <p className="faint" style={{ fontSize: 12, marginTop: 8 }}>
          "Late" is shown only when the assignment has a due date and the submission finished
          after it. The latest 50 submissions are listed.
        </p>
      </NeoCard>

      <NeoCard>
        <SectionTitle
          title="Per-course progress"
          subtitle="Average accuracy per course, from submitted runs."
          right={<Chip label="Recent runs" bg="surface" />}
        />
        <div style={{ marginTop: 14 }}>
          {courseActivity.length === 0 ? (
            <EmptyState
              title="No finished lesson runs yet."
              note="Once the learner completes lessons with cloud sync on, per-course accuracy appears here."
            />
          ) : (
            <div className="stack" style={{ gap: 14 }}>
              {courseActivity.map((row) => (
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
        <SectionTitle title="Recent activity" subtitle="The latest synced lesson runs, newest first." />
        <div className="table-wrap" style={{ marginTop: 12 }}>
          {lessons.length === 0 ? (
            <EmptyState title="No lesson runs synced yet." />
          ) : (
            <table className="table-cards">
              <thead>
                <tr>
                  <th scope="col">Course</th>
                  <th scope="col">Lesson</th>
                  <th scope="col">Accuracy</th>
                  <th scope="col">XP</th>
                  <th scope="col">Duration</th>
                  <th scope="col">When</th>
                </tr>
              </thead>
              <tbody>
                {lessons.slice(0, 15).map((lesson) => {
                  const lessonTitle = lessonTitleFor(lesson.course_id, lesson.lesson_id);
                  return (
                    <tr key={lesson.id}>
                      <td data-label="Course">{titleFor(lesson.course_id)}</td>
                      <td data-label="Lesson">
                        {lessonTitle || `Lesson - ${formatDate(lesson.created_at)}`}
                      </td>
                      <td data-label="Accuracy">
                        {lesson.submitted
                          ? `${formatPercent(Number(lesson.accuracy))} (${lesson.first_correct}/${lesson.total})`
                          : 'In progress'}
                      </td>
                      <td data-label="XP">{lesson.submitted ? lesson.xp_earned : '-'}</td>
                      <td data-label="Duration">{formatDuration(lesson.duration_sec)}</td>
                      <td data-label="When">{formatDate(lesson.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {lessons.length > 15 ? (
          <p className="faint" style={{ fontSize: 12.5, marginTop: 10 }}>
            Showing the 15 most recent of {lessons.length} synced runs.
          </p>
        ) : null}
      </NeoCard>

      <NeoCard>
        <SectionTitle
          title="Test results"
          subtitle="Submitted unit tests, final tests and jump-ahead checks."
        />
        <div className="table-wrap" style={{ marginTop: 12 }}>
          {exams.length === 0 ? (
            <EmptyState title="No test attempts synced yet." />
          ) : (
            <table className="table-cards">
              <thead>
                <tr>
                  <th scope="col">Course</th>
                  <th scope="col">Kind</th>
                  <th scope="col">Score</th>
                  <th scope="col">Result</th>
                  <th scope="col">When</th>
                </tr>
              </thead>
              <tbody>
                {exams.map((exam) => (
                  <tr key={exam.id}>
                    <td data-label="Course">{titleFor(exam.course_id)}</td>
                    <td data-label="Kind">
                      <Chip label={TEST_KIND_LABELS[exam.kind] ?? 'Test'} bg="surface" />
                    </td>
                    <td data-label="Score">
                      {exam.submitted ? formatPercent(Number(exam.score)) : 'In progress'}
                    </td>
                    <td data-label="Result">
                      {exam.submitted ? (
                        <span className={exam.passed ? 'detail-value' : 'hotspot-count'}>
                          {exam.passed ? 'Passed' : 'Not passed'}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td data-label="When">{formatDateTime(exam.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </NeoCard>

      <NeoCard>
        <SectionTitle title="Summary" subtitle="Quick facts from recent activity." />
        <div className="detail-grid" style={{ marginTop: 14 }}>
          <DetailCell
            label="Last submitted"
            value={submittedRuns.length > 0 ? formatDateTime(submittedRuns[0].created_at) : 'No runs yet'}
            icon={Clock}
          />
          <DetailCell
            label="Mistakes corrected"
            value={String(mistakesCorrected)}
            icon={Flame}
          />
          <DetailCell
            label="Classes"
            value={String(courseActivity.length)}
            icon={MapIcon}
          />
        </div>
      </NeoCard>
    </div>
  );
}
