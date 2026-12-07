import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';

import { createGame, describeError, listCourses } from '../lib/api';
import { CoursePicker } from '../components/CoursePicker';
import { Chip, NeoCard, PageHeader, SectionTitle } from '../components/ui';
import { DIFFICULTY_LABELS } from '../lib/customCourseSchema';
import type { Course, GameVisibility } from '../types';

/**
 * Discovery options for the Access selector. The stored values stay
 * 'public' / 'private' (the API contract); only the wording changed.
 */
const VISIBILITY_OPTIONS: { value: GameVisibility; label: string; note: string }[] = [
  {
    value: 'public',
    label: 'Anyone can find this class',
    note: "Listed in discovery - any learner can find and join it while it's open.",
  },
  {
    value: 'private',
    label: 'Only with code',
    note: 'Hidden from discovery - learners join with your class code.',
  },
];

/**
 * Single-page class creation: Name (with collapsed extra options), Courses,
 * Access, and one 'Create class' action. New classes start as drafts; they
 * open from the class page once courses are in place. On success the
 * instructor lands on the new class page.
 */
export default function CreateGamePage() {
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<GameVisibility>('private');
  const [capacity, setCapacity] = useState('');
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourses, setSelectedCourses] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listCourses()
      .then((rows) => {
        if (!cancelled) setCourses(rows);
      })
      .catch((err) => {
        if (!cancelled) setError(describeError(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableCourses = useMemo(() => courses.filter((course) => course.is_available), [courses]);

  const toggleCourse = useCallback((courseId: string) => {
    setSelectedCourses((current) => {
      const next = new Set(current);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });
  }, []);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setError(null);
    if (!name.trim()) {
      setFormError('Give your class a name.');
      return;
    }
    const trimmedCapacity = capacity.trim();
    let maxPlayers: number | null = null;
    if (trimmedCapacity) {
      const parsed = Number.parseInt(trimmedCapacity, 10);
      if (Number.isNaN(parsed) || parsed <= 0 || String(parsed) !== trimmedCapacity) {
        setFormError('Learner limit must be a positive whole number.');
        return;
      }
      maxPlayers = parsed;
    }
    setBusy(true);
    try {
      const newId = await createGame({
        name: name.trim(),
        description: description.trim(),
        status: 'draft',
        courseIds: Array.from(selectedCourses),
        maxPlayers,
        visibility,
      });
      navigate(`/games/${newId}`);
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  const visibleError = formError ?? error;

  return (
    <div className="stack">
      <PageHeader
        title="New class"
        right={
          <Link to="/games" className="btn btn-ghost btn-sm">
            <ArrowLeft size={14} aria-hidden="true" />
            Back to classes
          </Link>
        }
      />

      <form className="stack" onSubmit={onCreate}>
        <NeoCard>
          <SectionTitle title="Name" />
          <div className="form-grid" style={{ marginTop: 8 }}>
            <div className="form-field form-span-2">
              <label htmlFor="class-name">Class name</label>
              <input
                id="class-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Accounting 101"
              />
            </div>
            <details className="more-options form-span-2">
              <summary>More options</summary>
              <div className="more-options-body">
                <div className="form-field">
                  <label htmlFor="class-description">Description</label>
                  <textarea
                    id="class-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What is this class about?"
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="class-capacity">Learner limit (optional)</label>
                  <input
                    id="class-capacity"
                    type="number"
                    min={1}
                    step={1}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    placeholder="Leave empty for no limit"
                  />
                </div>
              </div>
            </details>
          </div>
        </NeoCard>

        <NeoCard>
          <SectionTitle
            title="Courses"
            subtitle="Pick what learners will study. You can add or remove courses later."
            right={<Chip label={`${selectedCourses.size} selected`} bg="mint" />}
          />
          {loading ? (
            <p className="muted">Loading the course library...</p>
          ) : availableCourses.length === 0 ? (
            <p className="faint">
              No courses are available in the library yet. You can add courses to the class later.
            </p>
          ) : (
            <CoursePicker
              courses={availableCourses}
              selectedIds={selectedCourses}
              onToggle={toggleCourse}
              searchPlaceholder="Search courses"
              describeCourse={(course) => DIFFICULTY_LABELS[course.difficulty ?? '']}
              emptyNote="You can add courses to the class later."
            />
          )}
        </NeoCard>

        <NeoCard>
          <SectionTitle title="Access" />
          <div className="form-field form-span-2" role="radiogroup" aria-labelledby="class-access-title">
            <span id="class-access-title" style={{ fontWeight: 700, fontSize: 14, color: 'var(--ink)' }}>
              Who can find this class
            </span>
            <div className="check-grid">
              {VISIBILITY_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={`check-tile${visibility === option.value ? ' checked' : ''}`}
                >
                  <input
                    type="radio"
                    name="class-access"
                    value={option.value}
                    checked={visibility === option.value}
                    onChange={() => setVisibility(option.value)}
                  />
                  <span>
                    {option.label}
                    <span className="faint" style={{ display: 'block', fontSize: 11.5, fontWeight: 600 }}>
                      {option.note}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <span className="helper">
              "Only with code" is the default, so nothing is discoverable by accident. You can
              change this later in the class settings.
            </span>
          </div>
        </NeoCard>

        {visibleError ? (
          <p className="error-box" role="alert">
            <span className="error-text">{visibleError}</span>
          </p>
        ) : null}

        <div className="modal-actions" style={{ marginTop: 0 }}>
          <Link to="/games" className="btn btn-ghost">
            Cancel
          </Link>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Plus size={15} aria-hidden="true" />
            {busy ? 'Creating...' : 'Create class'}
          </button>
        </div>
      </form>
    </div>
  );
}
