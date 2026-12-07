import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Gamepad2, Plus, Sparkles, Wand2, X } from 'lucide-react';

import { attachCustomCourse, createGame, describeError, listCourses } from '../lib/api';
import CustomCourseBuilder from '../components/CustomCourseBuilder';
import { CoursePicker } from '../components/CoursePicker';
import { Chip, EmptyState, NeoCard, PageHeader, SectionTitle } from '../components/ui';
import { DIFFICULTY_LABELS } from '../lib/customCourseSchema';
import type { Course, GameVisibility } from '../types';

/**
 * Discovery options for the visibility selector (step 1). Copy mirrors the
 * Settings tab of the Game detail page.
 */
const VISIBILITY_OPTIONS: { value: GameVisibility; label: string; note: string }[] = [
  {
    value: 'public',
    label: 'Public',
    note: "Listed in Player discovery — any Player can find and join it while it's active.",
  },
  {
    value: 'private',
    label: 'Private',
    note: 'Hidden from discovery — Players join with your join code.',
  },
];

/**
 * The multi-step Create Game experience:
 *   Step 1 - basic Game information (all existing settings kept)
 *   Step 2 - learning content: existing Kodumi catalog courses, custom JSON
 *            courses created right here, or any combination of both.
 *
 * Creation order: the Game is created through the create_game RPC with the
 * selected catalog course ids; each custom course is created through the
 * save-custom-course Edge Function (server-validated JSON) and then attached
 * to the new Game via its association table (RLS-scoped to the owner).
 */
export default function CreateGamePage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);

  // ---- step 1: basic game info -------------------------------------------
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'draft' | 'active'>('draft');
  const [visibility, setVisibility] = useState<GameVisibility>('private');
  const [capacity, setCapacity] = useState('');
  const [stepError, setStepError] = useState<string | null>(null);

  // ---- step 2: content ----------------------------------------------------
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourses, setSelectedCourses] = useState<Set<string>>(new Set());
  /** Custom courses created in this wizard session (saved to the backend). */
  const [createdCustom, setCreatedCustom] = useState<{ id: string; title: string }[]>([]);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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

  /** Titles for the selected-courses summary chips (real titles, id fallback). */
  const selectedCourseList = useMemo(
    () =>
      Array.from(selectedCourses).map((id) => ({
        id,
        title: courses.find((course) => course.id === id)?.title ?? id,
      })),
    [selectedCourses, courses],
  );

  const toggleCourse = useCallback((courseId: string) => {
    setSelectedCourses((current) => {
      const next = new Set(current);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });
  }, []);

  function goToStep2() {
    setStepError(null);
    if (!name.trim()) {
      setStepError('Give your Game a name.');
      return;
    }
    const trimmedCapacity = capacity.trim();
    if (trimmedCapacity) {
      const parsed = Number.parseInt(trimmedCapacity, 10);
      if (Number.isNaN(parsed) || parsed <= 0 || String(parsed) !== trimmedCapacity) {
        setStepError('Player capacity must be a positive whole number.');
        return;
      }
    }
    setStep(2);
  }

  function goToStep1() {
    setStepError(null);
    setError(null);
    setStep(1);
  }

  async function onCreate() {
    setError(null);
    if (!name.trim()) {
      goToStep1();
      return;
    }
    const trimmedCapacity = capacity.trim();
    let maxPlayers: number | null = null;
    if (trimmedCapacity) {
      maxPlayers = Number.parseInt(trimmedCapacity, 10);
    }
    setBusy(true);
    try {
      const newId = await createGame({
        name: name.trim(),
        description: description.trim(),
        status,
        courseIds: Array.from(selectedCourses),
        maxPlayers,
        visibility,
      });
      // Attach the custom courses created during this wizard session.
      for (const custom of createdCustom) {
        await attachCustomCourse(newId, custom.id);
      }
      navigate(`/games/${newId}`);
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <PageHeader
        kicker="Game management"
        title="Create game"
        subtitle="Step 1: describe your Game. Step 2: choose what Players will learn - Kodumi catalog courses, your own custom courses, or both."
        right={
          <Link to="/games" className="btn btn-ghost btn-sm">
            <ArrowLeft size={14} aria-hidden="true" />
            Back to games
          </Link>
        }
      />

      <NeoCard>
        <div className="create-steps" role="list" aria-label="Creation steps">
          <button
            type="button"
            role="listitem"
            className={`create-step${step === 1 ? ' active' : ''}`}
            onClick={goToStep1}
            disabled={busy}
          >
            <span className="create-step-badge">{step === 2 ? <Check size={13} aria-hidden="true" /> : '1'}</span>
            Game information
          </button>
          <span className="create-step-sep" aria-hidden="true" />
          <button
            type="button"
            role="listitem"
            className={`create-step${step === 2 ? ' active' : ''}`}
            onClick={() => {
              if (step === 1) goToStep2();
            }}
            disabled={busy}
          >
            <span className="create-step-badge">2</span>
            Learning content
          </button>
        </div>
      </NeoCard>

      {step === 1 ? (
        <NeoCard>
          <SectionTitle
            title="Basic game information"
            subtitle="Players see these details when they join - with your join code or from Player discovery (public Games)."
          />
          <form
            onSubmit={(event) => {
              event.preventDefault();
              goToStep2();
            }}
            className="form-grid"
            style={{ marginTop: 8 }}
          >
            <div className="form-field form-span-2">
              <label htmlFor="game-name">Name</label>
              <input
                id="game-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Spring Coding League"
              />
            </div>
            <div className="form-field form-span-2">
              <label htmlFor="game-description">Description</label>
              <textarea
                id="game-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this Game about?"
              />
            </div>
            <div className="form-field">
              <label htmlFor="game-status">Initial status</label>
              <select
                id="game-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'draft' | 'active')}
              >
                <option value="draft">Draft (prepares, Players cannot join yet)</option>
                <option value="active">Active (ready for Players)</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="game-capacity">Player capacity (optional)</label>
              <input
                id="game-capacity"
                type="number"
                min={1}
                step={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="Leave empty for no limit"
              />
            </div>
            <div
              className="form-field form-span-2"
              role="radiogroup"
              aria-labelledby="game-visibility-title"
            >
              <span id="game-visibility-title" style={{ fontWeight: 700, fontSize: 14, color: 'var(--ink)' }}>
                Visibility
              </span>
              <div className="check-grid">
                {VISIBILITY_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={`check-tile${visibility === option.value ? ' checked' : ''}`}
                  >
                    <input
                      type="radio"
                      name="game-visibility"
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
                Private is the default so nothing is discoverable by accident. You can change this
                later in the Game's settings.
              </span>
            </div>
            {stepError ? (
              <div className="form-field form-span-2">
                <p className="error-box" role="alert">
                  <span className="error-text">{stepError}</span>
                </p>
              </div>
            ) : null}
            <div className="form-field form-span-2">
              <div className="modal-actions" style={{ marginTop: 0 }}>
                <Link to="/games" className="btn btn-ghost">
                  Cancel
                </Link>
                <button type="submit" className="btn btn-primary">
                  Next: learning content
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          </form>
        </NeoCard>
      ) : (
        <div className="stack">
          <NeoCard>
            <SectionTitle
              title="Option 1 - existing Kodumi courses"
              subtitle="Pick from the shared catalog. Combine freely with your own custom courses."
              right={<Chip label={`${selectedCourses.size} selected`} bg="surface" />}
            />
            {loading ? (
              <p className="muted">Loading the catalog...</p>
            ) : availableCourses.length === 0 ? (
              <p className="faint">
                No available courses in the catalog yet. You can attach courses later from the
                Game's Courses tab, or build your own below.
              </p>
            ) : (
              <CoursePicker
                courses={availableCourses}
                selectedIds={selectedCourses}
                onToggle={toggleCourse}
                searchPlaceholder="Search catalog courses"
                describeCourse={(course) => DIFFICULTY_LABELS[course.difficulty ?? '']}
                emptyNote="You can attach courses later from the Game's Courses tab, or build your own below."
              />
            )}

            {selectedCourses.size > 0 ? (
              <div className="selected-summary">
                <p className="selected-summary-title">
                  Selected catalog courses ({selectedCourses.size}) - click a chip to remove it
                </p>
                <div className="meta-row">
                  {selectedCourseList.map((course) => (
                    <button
                      key={course.id}
                      type="button"
                      className="chip-btn"
                      onClick={() => toggleCourse(course.id)}
                      aria-label={`Remove ${course.title} from selection`}
                    >
                      {course.title}
                      <X size={13} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </NeoCard>

          <NeoCard>
            <SectionTitle
              title="Option 2 - create your own custom course"
              subtitle="Build learning content with the guided editor or import your own JSON. Each course is validated and saved immediately; it attaches to this Game when you press Create game."
              right={<Chip label={`${createdCustom.length} created`} bg="surface" />}
            />
            <div className="meta-row" style={{ marginTop: 8 }}>
              <button type="button" className="btn btn-primary" onClick={() => setBuilderOpen(true)} disabled={busy}>
                <Wand2 size={15} aria-hidden="true" />
                Create custom course
              </button>
            </div>
            {createdCustom.length === 0 ? (
              <p className="faint" style={{ marginTop: 10 }}>
                Nothing custom yet. A Game does not need a custom course - existing catalog
                courses are enough.
              </p>
            ) : (
              <div className="meta-row" style={{ marginTop: 10 }}>
                {createdCustom.map((custom) => (
                  <Chip key={custom.id} label={custom.title || 'Custom course'} icon={Sparkles} bg="surface" />
                ))}
              </div>
            )}
          </NeoCard>

          {selectedCourses.size === 0 && createdCustom.length === 0 ? (
            <NeoCard>
              <EmptyState
                icon={Gamepad2}
                mascot="/companions/moss.png"
                title="No learning content selected yet."
                note="Choose at least one catalog course or create a custom course so Players have something to learn."
              />
            </NeoCard>
          ) : null}

          <NeoCard>
            {error ? (
              <p className="error-box" role="alert" style={{ marginBottom: 10 }}>
                <span className="error-text">{error}</span>
              </p>
            ) : null}
            <div className="modal-actions" style={{ marginTop: 0 }}>
              <button type="button" className="btn btn-ghost" onClick={goToStep1} disabled={busy}>
                <ArrowLeft size={15} aria-hidden="true" />
                Back
              </button>
              <button type="button" className="btn btn-primary" onClick={onCreate} disabled={busy}>
                <Plus size={15} aria-hidden="true" />
                {busy ? 'Creating...' : 'Create game'}
              </button>
            </div>
          </NeoCard>
        </div>
      )}

      {builderOpen ? (
        <CustomCourseBuilder
          gameId={null}
          onClose={() => setBuilderOpen(false)}
          onSaved={(id, doc) => {
            setBuilderOpen(false);
            const title = doc?.course?.title ?? '';
            setCreatedCustom((current) => [...current, { id, title }]);
          }}
        />
      ) : null}
    </div>
  );
}
