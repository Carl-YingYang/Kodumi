import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CirclePause,
  ClipboardList,
  Clock,
  Gamepad2,
  Plus,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { cached, describeError, listAssignments, listGameSummaries } from '../lib/api';
import type { AssignmentWithGame } from '../types';
import type { GameSummary } from '../lib/api';
import { ClassCard, loadLearnersByClass, type LearnersByClass } from './GamesPage';
import { ErrorState, NeoCard, PageHeader, SectionTitle, StatTile } from '../components/ui';

/** Time-of-day greeting for the page title (computed once per mount). */
function greetingForNow(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

type AttentionItem = {
  icon: LucideIcon;
  text: string;
  gameId: string;
};

type FirstRunStep = {
  label: string;
  hint: string;
  actionLabel: string;
  actionTo: string;
  done: boolean;
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Published assignments whose due date falls within the next 7 days. */
function dueThisWeekCount(assignments: AssignmentWithGame[]): number {
  const now = Date.now();
  return assignments.filter((assignment) => {
    if (assignment.status !== 'published' || !assignment.due_at) return false;
    const due = new Date(assignment.due_at).getTime();
    return due > now && due <= now + WEEK_MS;
  }).length;
}

/** Published assignments whose due date is already past. */
function overdueAssignments(assignments: AssignmentWithGame[]): AssignmentWithGame[] {
  const now = Date.now();
  return assignments.filter((assignment) => {
    if (assignment.status !== 'published' || !assignment.due_at) return false;
    return new Date(assignment.due_at).getTime() < now;
  });
}

/**
 * Home: a small, honest overview. It only loads what it needs (the class
 * list, one bulk learners query, and the assignment list for the due/overdue
 * counts) through the session cache, so revisits are instant. Everything on
 * screen is derived from real rows; nothing is estimated.
 */
export default function HomePage() {
  const [summaries, setSummaries] = useState<GameSummary[]>([]);
  const [learners, setLearners] = useState<LearnersByClass>({ total: 0, byGame: new Map() });
  const [assignments, setAssignments] = useState<AssignmentWithGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const rows = await cached('summaries', listGameSummaries);
        const [learnerData, assignmentRows] = await Promise.all([
          cached('learners-by-class', loadLearnersByClass),
          cached('assignments', () => listAssignments()),
        ]);
        if (cancelled) return;
        setSummaries(rows);
        setLearners(learnerData);
        setAssignments(assignmentRows);
      } catch (err) {
        if (!cancelled) setError(describeError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  // 'Needs attention' is computed only from the data Home already loaded.
  // Classes without courses are intentionally not flagged: course counts are
  // not part of Home's query budget (see GameSummary), so flagging them here
  // would mean an extra query the overview does not need.
  const attention: AttentionItem[] = [];
  for (const cls of summaries) {
    if (cls.status !== 'active') {
      const reason =
        cls.status === 'archived'
          ? 'is archived.'
          : cls.status === 'paused'
            ? 'is not open for joining right now.'
            : 'is a draft - learners cannot join yet.';
      attention.push({ icon: CirclePause, text: `${cls.name} ${reason}`, gameId: cls.id });
    }
  }
  for (const assignment of overdueAssignments(assignments)) {
    const className = assignment.game?.name ?? 'your class';
    attention.push({
      icon: Clock,
      text: `${assignment.title} in ${className} is past its due date.`,
      gameId: assignment.game_id,
    });
  }

  // First-run checklist: steps tick only when the loaded data proves it.
  // Course counts are not loaded here, so step 2 stays unticked until a
  // class exists (its courses are picked during creation).
  const firstRunSteps: FirstRunStep[] = [
    {
      label: 'Create a class',
      hint: 'Set up a class group for your learners.',
      actionLabel: 'New class',
      actionTo: '/games/new',
      done: summaries.length >= 1,
    },
    {
      label: 'Add a course',
      hint: 'Pick courses from the library while creating a class.',
      actionLabel: 'Browse courses',
      actionTo: '/courses',
      done: false,
    },
    {
      label: 'Invite learners',
      hint: 'Share the class join code so learners can sign in and join.',
      actionLabel: 'New class',
      actionTo: '/games/new',
      done: learners.total >= 1,
    },
  ];

  return (
    <div className="stack">
      <PageHeader
        title={greetingForNow()}
        right={
          <Link to="/games/new" className="btn btn-primary">
            <Plus size={16} aria-hidden="true" />
            New class
          </Link>
        }
      />

      {loading ? (
        <>
          <div className="stat-grid" aria-hidden="true">
            <div className="skeleton-tile" />
            <div className="skeleton-tile" />
            <div className="skeleton-tile" />
          </div>
          <NeoCard>
            <div className="stack" style={{ gap: 12, padding: '4px 0' }}>
              <div className="skeleton-bar" style={{ width: '38%' }} />
              <div className="skeleton-bar" style={{ width: '86%' }} />
              <div className="skeleton-bar" style={{ width: '64%' }} />
            </div>
          </NeoCard>
        </>
      ) : null}

      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error ? (
        <>
          <div className="stat-grid">
            <StatTile label="Classes" value={String(summaries.length)} icon={Gamepad2} bg="blue" />
            <StatTile label="Learners" value={String(learners.total)} icon={Users} bg="lavender" />
            <StatTile
              label="Due this week"
              value={String(dueThisWeekCount(assignments))}
              icon={ClipboardList}
              bg="mint"
              iconColor="success"
            />
          </div>

          {summaries.length === 0 ? (
            <NeoCard>
              <SectionTitle title="Set up your first class" subtitle="Three steps and you are ready." />
              <ol className="checklist">
                {firstRunSteps.map((step, index) => (
                  <li key={step.label} className={`checklist-row${step.done ? ' done' : ''}`}>
                    <span className="checklist-badge" aria-hidden="true">
                      {step.done ? <Check size={14} /> : index + 1}
                    </span>
                    <span className="checklist-body">
                      <span className="checklist-step">{step.label}</span>
                      {!step.done ? <span className="checklist-hint">{step.hint}</span> : null}
                    </span>
                    {!step.done ? (
                      <span className="checklist-action">
                        <Link to={step.actionTo} className="btn btn-ghost btn-sm">
                          {step.actionLabel}
                        </Link>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </NeoCard>
          ) : null}

          {attention.length > 0 ? (
            <NeoCard>
              <SectionTitle title="Needs attention" />
              <div className="list-rows">
                {attention.map((item, index) => {
                  const Icon = item.icon;
                  return (
                    <div key={`${item.gameId}-${index}`} className="list-row">
                      <span className="list-row-icon" aria-hidden="true">
                        <Icon size={15} />
                      </span>
                      <span className="list-row-text">{item.text}</span>
                      <Link to={`/games/${item.gameId}`} className="btn btn-ghost btn-sm">
                        Open class
                      </Link>
                    </div>
                  );
                })}
              </div>
            </NeoCard>
          ) : null}

          {summaries.length > 0 ? (
            <section className="stack" style={{ gap: 12 }}>
              <SectionTitle title="Your classes" />
              <div className="class-grid">
                {summaries.map((cls) => (
                  <ClassCard key={cls.id} cls={cls} learners={learners.byGame.get(cls.id) ?? 0} />
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
