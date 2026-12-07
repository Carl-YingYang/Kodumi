import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Download,
  FileJson,
  Plus,
  Save,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';

import { deleteCustomCourse, describeError, getCustomCourse, saveCustomCourse } from '../lib/api';
import type { SaveCustomCourseError } from '../lib/api';
import {
  ACCENTS,
  CHOICE_QUESTION_TYPES,
  CUSTOM_COURSE_EXAMPLE,
  CUSTOM_COURSE_SCHEMA_VERSION,
  CUSTOM_COURSE_TEMPLATE,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPES,
  TOPIC_IDS,
  customCourseOutline,
  validateCustomCourseDocument,
  validateCustomCourseJson,
  type CustomCourseBlueprint,
  type CustomCourseDoc,
} from '../lib/customCourseSchema';
import { ConfirmDialog } from './Modal';

type EditorTab = 'guided' | 'json' | 'preview';

type EditableDoc = {
  schemaVersion: string;
  course: CustomCourseDoc['course'];
  modules: CustomCourseDoc['modules'];
  lessons: CustomCourseDoc['lessons'];
  courseExam?: CustomCourseDoc['courseExam'];
};

function blankDoc(): EditableDoc {
  return {
    schemaVersion: CUSTOM_COURSE_SCHEMA_VERSION,
    course: {
      title: '',
      description: '',
      language: 'en',
      difficulty: 'beginner',
      accent: 'blue',
      objectives: [],
    },
    modules: [],
    lessons: [],
  };
}

/** Deep-ish clone that survives JSON round-trips (editable copies). */
function cloneDoc(doc: EditableDoc): EditableDoc {
  return JSON.parse(JSON.stringify(doc)) as EditableDoc;
}

function newId(prefix: string, existing: Set<string>): string {
  let index = 1;
  for (;;) {
    const candidate = `${prefix}-${index}`;
    if (!existing.has(candidate)) return candidate;
    index += 1;
  }
}

const GUIDED_TYPES = [...CHOICE_QUESTION_TYPES, 'complete_code', 'arrange_code'];

/** Guided tab only shows the JSON-tab hint for the remaining question types. */
const JSON_ONLY_TYPES = QUESTION_TYPES.filter(
  (option) => !GUIDED_TYPES.includes(option as (typeof GUIDED_TYPES)[number]),
);

const OBJECTIVE_MAX_LENGTH = 200;
/** The validator caps blueprint lists at 30 items (schema LIMITS.blueprintItems). */
const MAX_BLUEPRINT_ROWS = 30;

/** Exact guided-tab hint for the question types that only exist in the Advanced editor. */
const JSON_ONLY_HINT = `${JSON_ONLY_TYPES.map((type) => QUESTION_TYPE_LABELS[type] ?? type)
  .slice(0, -1)
  .join(', ')} and ${
  QUESTION_TYPE_LABELS[JSON_ONLY_TYPES[JSON_ONLY_TYPES.length - 1]] ?? ''
} questions are edited in the Advanced editor.`;

/** Fresh exam blueprint whose topic slots already cover the question count. */
function blankBlueprint(): CustomCourseBlueprint {
  return {
    questionCount: 5,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 0,
    blueprint: [{ topicId: 't-problem-solving', count: 5 }],
  };
}

/** Shared string-list editor for course / module / lesson objectives. */
function ObjectivesEditor({
  heading,
  values,
  max,
  onChange,
}: {
  heading: string;
  values: string[];
  max: number;
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="form-field form-span-2">
      <label>{heading}</label>
      {values.map((objective, index) => (
        <div key={index} className="builder-answer-row">
          <input
            type="text"
            value={objective}
            maxLength={OBJECTIVE_MAX_LENGTH}
            onChange={(e) => onChange(values.map((value, i) => (i === index ? e.target.value : value)))}
            placeholder={`Objective ${index + 1}`}
            aria-label={`${heading} ${index + 1}`}
          />
          <button
            type="button"
            className="icon-btn"
            aria-label={`Remove ${heading.toLowerCase()} ${index + 1}`}
            onClick={() => onChange(values.filter((_, i) => i !== index))}
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => onChange([...values, ''])}
        disabled={values.length >= max}
      >
        <Plus size={14} aria-hidden="true" />
        Add objective ({values.length}/{max})
      </button>
    </div>
  );
}

/**
 * Editor for a module exam or the course-level final exam (Blueprint shape).
 * Row edits spread the existing item so optional `types` filters authored in
 * the JSON tab survive the round-trip.
 */
function BlueprintEditor({
  heading,
  note,
  value,
  onChange,
}: {
  heading: string;
  note: string;
  value: CustomCourseBlueprint | undefined;
  onChange: (next: CustomCourseBlueprint | undefined) => void;
}) {
  const enabled = Boolean(value);
  const rows = value?.blueprint ?? [];
  const covered = rows.reduce((sum, item) => sum + item.count, 0);

  function patchNumber(field: 'questionCount' | 'durationMinutes' | 'passScore' | 'passBonusXp', raw: string) {
    if (!value) return;
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    onChange({ ...value, [field]: parsed });
  }

  function patchRowCount(index: number, raw: string) {
    if (!value) return;
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    onChange({
      ...value,
      blueprint: value.blueprint.map((item, i) => (i === index ? { ...item, count: parsed } : item)),
    });
  }

  function patchRowTopic(index: number, topicId: string) {
    if (!value) return;
    onChange({
      ...value,
      blueprint: value.blueprint.map((item, i) => (i === index ? { ...item, topicId } : item)),
    });
  }

  return (
    <div className="form-field form-span-2">
      <label className="builder-radio">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onChange(e.target.checked ? blankBlueprint() : undefined)}
        />
        {heading}
      </label>
      <span className="helper">{note}</span>
      {enabled && value ? (
        <>
          <div className="form-grid" style={{ width: '100%' }}>
            <div className="form-field">
              <label>Questions (1-50)</label>
              <input
                type="number"
                min={1}
                max={50}
                value={String(value.questionCount ?? 5)}
                onChange={(e) => patchNumber('questionCount', e.target.value)}
                aria-label="Final test question count"
              />
            </div>
            <div className="form-field">
              <label>Duration (minutes, 1-180)</label>
              <input
                type="number"
                min={1}
                max={180}
                value={String(value.durationMinutes ?? 10)}
                onChange={(e) => patchNumber('durationMinutes', e.target.value)}
                aria-label="Final test duration in minutes"
              />
            </div>
            <div className="form-field">
              <label>Pass score % (1-100)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={String(value.passScore ?? 70)}
                onChange={(e) => patchNumber('passScore', e.target.value)}
                aria-label="Final test pass score percent"
              />
            </div>
            <div className="form-field">
              <label>Pass bonus XP (0-1000)</label>
              <input
                type="number"
                min={0}
                max={1000}
                value={String(value.passBonusXp ?? 0)}
                onChange={(e) => patchNumber('passBonusXp', e.target.value)}
                aria-label="Final test pass bonus XP"
              />
            </div>
          </div>
          <label style={{ fontWeight: 700, fontSize: 13, marginTop: 4 }}>Topic slots (questions drawn per topic)</label>
          {value.blueprint.map((item, index) => (
            <div key={index} className="builder-answer-row">
              <select
                value={item.topicId}
                onChange={(e) => patchRowTopic(index, e.target.value)}
                aria-label={`Topic slot ${index + 1}`}
                style={{ flex: 1, minWidth: 0 }}
              >
                {TOPIC_IDS.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={50}
                value={String(item.count ?? 1)}
                onChange={(e) => patchRowCount(index, e.target.value)}
                aria-label={`Questions from topic slot ${index + 1}`}
                style={{ maxWidth: 90 }}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={`Remove topic slot ${index + 1}`}
                onClick={() => onChange({ ...value, blueprint: value.blueprint.filter((_, i) => i !== index) })}
                disabled={value.blueprint.length <= 1}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onChange({ ...value, blueprint: [...value.blueprint, { topicId: TOPIC_IDS[0], count: 1 }] })}
            disabled={value.blueprint.length >= MAX_BLUEPRINT_ROWS}
          >
            <Plus size={14} aria-hidden="true" />
            Add topic slot
          </button>
          {covered < (value.questionCount ?? 0) ? (
            <p className="helper" role="status" style={{ color: 'var(--danger)' }}>
              Topic slots cover {covered} of {value.questionCount ?? 0} questions — add more topic slots.
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/**
 * The custom course builder: guided form editing for educators, a full JSON
 * editor for advanced content, and a live preview - shared by the Create
 * Game wizard and the Game detail Courses tab.
 *
 * All saves go through the save-custom-course Edge Function, which re-runs
 * the full validation server-side before anything is persisted.
 */
export default function CustomCourseBuilder({
  courseId,
  initialDoc,
  gameId = null,
  onClose,
  onSaved,
}: {
  /** Edit mode: load this custom course from the server. */
  courseId?: string;
  /** Create mode: optional prefill document. */
  initialDoc?: EditableDoc;
  /** Game to attach the (new) course to. */
  gameId?: string | null;
  onClose: () => void;
  /** Called after a successful save with the course id and saved document. */
  onSaved: (id: string, doc?: CustomCourseDoc) => void;
}) {
  const [doc, setDoc] = useState<EditableDoc>(() => cloneDoc(initialDoc ?? blankDoc()));
  const [tab, setTab] = useState<EditorTab>('guided');
  const [jsonText, setJsonText] = useState('');
  const [validationErrors, setValidationErrors] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  /** Double-submit guard: stays true from validate to save completion. */
  const saveInFlightRef = useRef(false);
  const [expandedLesson, setExpandedLesson] = useState<string | null>(null);
  /** Edit mode loads an existing course; create mode starts blank. */
  const isEdit = Boolean(courseId);

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    setBusy(true);
    getCustomCourse(courseId)
      .then((row) => {
        if (cancelled) return;
        setDoc(row.content as EditableDoc);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(describeError(err));
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  // Guided edits live in `doc`; JSON edits live in `jsonText` and merge back
  // into `doc` when the GM switches tabs after a successful validation.
  const switchTab = useCallback(
    (next: EditorTab) => {
      setInfoMessage(null);
      if (next === 'json') {
        setJsonText(JSON.stringify(doc, null, 2));
        setTab('json');
        return;
      }
      if (tab === 'json') {
        const result = validateCustomCourseJson(jsonText);
        if (!result.ok) {
          setValidationErrors(result.errors);
          setTab('json');
          return;
        }
        setDoc(result.doc as unknown as EditableDoc);
      }
      setValidationErrors(null);
      setTab(next);
    },
    [doc, jsonText, tab],
  );

  const outline = useMemo(() => {
    const result = validateCustomCourseDocument(doc);
    return result.ok ? customCourseOutline(result.doc) : null;
  }, [doc]);

  function validateCurrent(): EditableDoc | null {
    setSaveError(null);
    if (tab === 'json') {
      const result = validateCustomCourseJson(jsonText);
      if (!result.ok) {
        setValidationErrors(result.errors);
        return null;
      }
      return result.doc as unknown as EditableDoc;
    }
    const result = validateCustomCourseDocument(doc);
    if (!result.ok) {
      setValidationErrors(result.errors);
      return null;
    }
    return result.doc as unknown as EditableDoc;
  }

  async function onSave() {
    // Double-submit prevention: a second click while the request is in flight
    // is ignored, and the Save button is disabled through `busy` as well.
    if (saveInFlightRef.current) return;
    const validDoc = validateCurrent();
    if (!validDoc) return;
    saveInFlightRef.current = true;
    setBusy(true);
    setSaveError(null);
    try {
      if (isEdit && courseId) {
        await saveCustomCourse({ action: 'update', id: courseId, content: validDoc });
        onSaved(courseId, validDoc);
        onClose();
        return;
      }
      const { id } = await saveCustomCourse({ action: 'create', gameId, content: validDoc });
      if (!id) throw new Error('server_error');
      onSaved(id, validDoc);
      onClose();
    } catch (err) {
      const coded = err as Error & SaveCustomCourseError;
      if (coded.errors && coded.errors.length > 0) {
        setSaveError(`Kodumi found problems in the content: ${coded.errors.join(' ')}`);
      } else if (coded.code === 'not_authenticated') {
        setSaveError('Your session expired. Sign in again and retry.');
      } else if (coded.code === 'forbidden_role') {
        setSaveError('Only instructor accounts can save courses.');
      } else if (coded.code === 'course_has_player_progress') {
        setSaveError('This course still has learner progress, so it cannot be deleted.');
      } else if (coded.message === 'server_error' || coded.code === 'server_error') {
        setSaveError('Something went wrong while saving. Please try again.');
      } else {
        setSaveError(describeError(err));
      }
      setBusy(false);
    } finally {
      saveInFlightRef.current = false;
    }
  }

  function onDelete() {
    if (!courseId) return;
    setBusy(true);
    deleteCustomCourse(courseId)
      .then(() => {
        setBusy(false);
        setConfirmDelete(false);
        onSaved(courseId, undefined);
        onClose();
      })
      .catch((err) => {
        setBusy(false);
        setConfirmDelete(false);
        const coded = err as Error & SaveCustomCourseError;
        if (coded.code === 'course_has_player_progress') {
          setSaveError(
            'Learners already have progress in this course, so deleting it is blocked. Remove it from the class instead - that keeps the learning content.',
          );
        } else {
          setSaveError(describeError(err));
        }
      });
  }

  function importFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      setTab('json');
      setJsonText(text);
      const result = validateCustomCourseJson(text);
      if (result.ok) {
        setDoc(result.doc as unknown as EditableDoc);
        setValidationErrors(null);
        setInfoMessage('Import succeeded and passed validation.');
      } else {
        setValidationErrors(result.errors);
        setInfoMessage(null);
      }
    };
    reader.onerror = () => setLoadError('The file could not be read. Please try again.');
    reader.readAsText(file);
  }

  function exportFile() {
    const validDoc = validateCurrent();
    if (!validDoc) return;
    const blob = new Blob([JSON.stringify(validDoc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const safeName = (validDoc.course.title || 'custom-course')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-course';
    anchor.href = url;
    anchor.download = `${safeName}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  function formatJson() {
    try {
      setJsonText(JSON.stringify(JSON.parse(jsonText), null, 2));
      setInfoMessage(null);
    } catch {
      setValidationErrors(['Invalid JSON syntax - formatting needs valid JSON.']);
    }
  }

  // ---- guided editing helpers ---------------------------------------------

  const allLessonIds = useMemo(() => new Set(doc.lessons.map((lesson) => lesson.id)), [doc.lessons]);

  function update(mutator: (draft: EditableDoc) => void) {
    setDoc((current) => {
      const draft = cloneDoc(current);
      mutator(draft);
      return draft;
    });
  }

  function setCourseField<K extends keyof EditableDoc['course']>(field: K, value: EditableDoc['course'][K]) {
    update((draft) => {
      draft.course[field] = value;
    });
  }

  function addModule() {
    update((draft) => {
      const id = newId('module', new Set(draft.modules.map((m) => m.id)));
      draft.modules.push({
        id,
        title: '',
        description: '',
        accent: draft.course.accent,
        objectives: [],
        lessons: [],
      });
    });
  }

  function addLesson(moduleId: string) {
    update((draft) => {
      const mod = draft.modules.find((m) => m.id === moduleId);
      if (!mod) return;
      const id = newId('lesson', allLessonIds);
      draft.lessons.push({
        id,
        moduleId,
        title: '',
        subtitle: '',
        intro: { body: '' },
        objectives: [],
        questions: [],
      });
      mod.lessons.push(id);
    });
  }

  function addQuestion(lessonId: string) {
    update((draft) => {
      const lesson = draft.lessons.find((l) => l.id === lessonId);
      if (!lesson) return;
      const id = newId('q', new Set(lesson.questions.map((q) => String(q.id ?? ''))));
      lesson.questions.push({
        id,
        type: 'multiple_choice',
        topicId: 't-problem-solving',
        difficulty: 1,
        xp: 10,
        prompt: '',
        explanation: '',
        answers: [
          { id: 'a', text: '' },
          { id: 'b', text: '' },
        ],
        correctAnswerId: 'a',
      });
    });
  }

  function changeQuestionType(lessonId: string, questionId: string, nextType: string) {
    update((draft) => {
      const lesson = draft.lessons.find((l) => l.id === lessonId);
      if (!lesson) return;
      const question = lesson.questions.find((q) => q.id === questionId);
      if (!question) return;
      question.type = nextType;
      // Reset type-specific fields so no stale shape survives a type change.
      const keep: Record<string, unknown> = {
        id: question.id,
        type: nextType,
        topicId: question.topicId ?? 't-problem-solving',
        difficulty: question.difficulty ?? 1,
        xp: question.xp ?? 10,
        prompt: question.prompt ?? '',
        explanation: question.explanation ?? '',
      };
      if (nextType === 'understand_code' || nextType === 'trace_code') keep.code = question.code ?? '';
      if (nextType === 'trace_code') keep.steps = [{ line: 1, variables: {}, explanation: '' }];
      if (nextType === 'arrange_code') keep.blocks = ['', ''];
      if (nextType === 'complete_code') {
        keep.code = '';
        keep.acceptedAnswers = [''];
      }
      if (nextType === 'debug_code') {
        keep.code = question.code ?? '';
        keep.buggyLine = 1;
        keep.fixes = [
          { id: 'a', text: '' },
          { id: 'b', text: '' },
        ];
        keep.correctFixId = 'a';
      }
      if (nextType === 'write_code' || nextType === 'mini_challenge') {
        keep.starter = '';
        keep.checks = [{ id: 'check-1', label: '', pattern: '', regex: false, multiline: false }];
        keep.sampleSolution = '';
      }
      if (CHOICE_QUESTION_TYPES.includes(nextType as (typeof CHOICE_QUESTION_TYPES)[number])) {
        keep.answers = (question.answers as { id: string; text: string }[] | undefined) ?? [
          { id: 'a', text: '' },
          { id: 'b', text: '' },
        ];
        keep.correctAnswerId = question.correctAnswerId ?? 'a';
      }
      Object.keys(question).forEach((key) => delete question[key]);
      Object.assign(question, keep);
    });
  }

  function moveLesson(moduleId: string, lessonId: string, direction: -1 | 1) {
    update((draft) => {
      const mod = draft.modules.find((m) => m.id === moduleId);
      if (!mod) return;
      const index = mod.lessons.indexOf(lessonId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= mod.lessons.length) return;
      const [moved] = mod.lessons.splice(index, 1);
      mod.lessons.splice(target, 0, moved);
    });
  }

  function moveModule(index: number, direction: -1 | 1) {
    update((draft) => {
      const target = index + direction;
      if (target < 0 || target >= draft.modules.length) return;
      const [moved] = draft.modules.splice(index, 1);
      draft.modules.splice(target, 0, moved);
    });
  }

  function moveQuestion(lessonId: string, questionId: string, direction: -1 | 1) {
    update((draft) => {
      const lesson = draft.lessons.find((l) => l.id === lessonId);
      if (!lesson) return;
      const index = lesson.questions.findIndex((q) => q.id === questionId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= lesson.questions.length) return;
      const [moved] = lesson.questions.splice(index, 1);
      lesson.questions.splice(target, 0, moved);
    });
  }

  return (
    <div className="builder-overlay" onClick={onClose}>
      <section
        className="neo-card builder-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="builder-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="builder-title" className="section-title">
            <Wand2 size={18} aria-hidden="true" style={{ verticalAlign: -3, marginRight: 6 }} />
            {isEdit ? 'Edit your course' : 'Create your course'}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close builder">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="builder-tabs" role="tablist" aria-label="Editor mode">
          {(['guided', 'json', 'preview'] as EditorTab[]).map((mode) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={tab === mode}
              className={`chip-btn${tab === mode ? ' active' : ''}`}
              onClick={() => switchTab(mode)}
            >
              {mode === 'guided' ? 'Guided editor' : mode === 'json' ? 'Advanced' : 'Preview'}
            </button>
          ))}
        </div>

        {loadError ? (
          <p className="error-box" role="alert">
            <span className="error-text">{loadError}</span>
          </p>
        ) : null}

        {/* Edit mode: the course is still being fetched (doc is still blank). */}
        {busy && isEdit && !doc.lessons.length && !loadError ? <p className="muted">Loading...</p> : null}

        {validationErrors ? (
          <div className="error-box" role="alert" style={{ marginTop: 10 }}>
            <span className="error-text" style={{ display: 'block', marginBottom: 6 }}>
              Fix {validationErrors.length} problem{validationErrors.length === 1 ? '' : 's'} before saving:
            </span>
            <ul className="builder-errors">
              {validationErrors.map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {saveError ? (
          <p className="error-box" role="alert" style={{ marginTop: 10 }}>
            <span className="error-text">{saveError}</span>
          </p>
        ) : null}

        {infoMessage ? (
          <div className="success-box" role="status" style={{ marginTop: 10 }}>
            <span className="success-text">{infoMessage}</span>
          </div>
        ) : null}

        <div className="builder-body">
          {tab === 'guided' ? (
            <div className="builder-guided">
              <fieldset className="builder-fieldset">
                <legend>Course details</legend>
                <div className="form-grid">
                  <div className="form-field form-span-2">
                    <label htmlFor="cc-title">Course title</label>
                    <input
                      id="cc-title"
                      type="text"
                      value={doc.course.title}
                      onChange={(e) => setCourseField('title', e.target.value)}
                      placeholder="e.g. Introduction to Fractions"
                    />
                  </div>
                  <div className="form-field form-span-2">
                    <label htmlFor="cc-description">Description</label>
                    <textarea
                      id="cc-description"
                      value={doc.course.description}
                      onChange={(e) => setCourseField('description', e.target.value)}
                      placeholder="What will learners learn?"
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="cc-difficulty">Difficulty</label>
                    <select
                      id="cc-difficulty"
                      value={doc.course.difficulty}
                      onChange={(e) => setCourseField('difficulty', e.target.value)}
                    >
                      <option value="beginner">Beginner</option>
                      <option value="intermediate">Intermediate</option>
                      <option value="advanced">Advanced</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="cc-accent">Color theme</label>
                    <select
                      id="cc-accent"
                      value={doc.course.accent}
                      onChange={(e) => setCourseField('accent', e.target.value)}
                    >
                      {ACCENTS.map((accent) => (
                        <option key={accent} value={accent}>
                          {accent}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="cc-language">Language</label>
                    <input
                      id="cc-language"
                      type="text"
                      value={doc.course.language || 'en'}
                      maxLength={24}
                      onChange={(e) => setCourseField('language', e.target.value || 'en')}
                      placeholder="en"
                    />
                  </div>
                </div>
                <ObjectivesEditor
                  heading="Course objectives"
                  values={doc.course.objectives ?? []}
                  max={12}
                  onChange={(next) => setCourseField('objectives', next)}
                />
              </fieldset>

              <fieldset className="builder-fieldset">
                <legend>Final test</legend>
                <BlueprintEditor
                  heading="Enable final test"
                  note="Optional test learners take after finishing the whole course."
                  value={doc.courseExam}
                  onChange={(next) =>
                    update((draft) => {
                      if (next) draft.courseExam = next;
                      else delete draft.courseExam;
                    })
                  }
                />
              </fieldset>

              <div className="builder-section-head">
                <h3>Units</h3>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addModule}>
                  <Plus size={14} aria-hidden="true" />
                  Add unit
                </button>
              </div>
              {doc.modules.length === 0 ? (
                <p className="faint">No units yet. Add the first unit to start building.</p>
              ) : null}
              {doc.modules.map((mod, modIndex) => (
                <fieldset key={mod.id} className="builder-fieldset">
                  <legend>
                    Unit {modIndex + 1}
                    <span className="faint"> ({mod.id})</span>
                  </legend>
                  <div className="builder-row-actions">
                    <button type="button" className="icon-btn" aria-label="Move unit up" onClick={() => moveModule(modIndex, -1)} disabled={modIndex === 0}>
                      <ChevronUp size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Move unit down"
                      onClick={() => moveModule(modIndex, 1)}
                      disabled={modIndex === doc.modules.length - 1}
                    >
                      <ChevronDown size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Remove unit ${modIndex + 1}`}
                      onClick={() =>
                        update((draft) => {
                          const removed = draft.modules[modIndex];
                          draft.modules.splice(modIndex, 1);
                          const removedIds = new Set(removed.lessons);
                          draft.lessons = draft.lessons.filter((lesson) => !removedIds.has(lesson.id));
                        })
                      }
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="form-grid">
                    <div className="form-field form-span-2">
                      <label htmlFor={`mod-title-${mod.id}`}>Unit title</label>
                      <input
                        id={`mod-title-${mod.id}`}
                        type="text"
                        value={mod.title}
                        onChange={(e) =>
                          update((draft) => {
                            draft.modules[modIndex].title = e.target.value;
                          })
                        }
                        placeholder="e.g. First steps"
                      />
                    </div>
                    <div className="form-field form-span-2">
                      <label htmlFor={`mod-desc-${mod.id}`}>Unit description</label>
                      <input
                        id={`mod-desc-${mod.id}`}
                        type="text"
                        value={mod.description}
                        onChange={(e) =>
                          update((draft) => {
                            draft.modules[modIndex].description = e.target.value;
                          })
                        }
                        placeholder="What this unit covers"
                      />
                    </div>
                    <ObjectivesEditor
                      heading="Unit objectives"
                      values={mod.objectives ?? []}
                      max={8}
                      onChange={(next) =>
                        update((draft) => {
                          draft.modules[modIndex].objectives = next;
                        })
                      }
                    />
                    <BlueprintEditor
                      heading="Enable unit test"
                      note="Optional test learners take after finishing this unit."
                      value={mod.exam}
                      onChange={(next) =>
                        update((draft) => {
                          const target = draft.modules[modIndex];
                          if (!target) return;
                          if (next) target.exam = next;
                          else delete target.exam;
                        })
                      }
                    />
                  </div>

                  <div className="builder-section-head" style={{ marginTop: 8 }}>
                    <h4>Lessons</h4>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => addLesson(mod.id)}>
                      <Plus size={14} aria-hidden="true" />
                      Add lesson
                    </button>
                  </div>
                  {mod.lessons.length === 0 ? (
                    <p className="faint">This unit has no lessons yet.</p>
                  ) : (
                    mod.lessons.map((lessonId, lessonIndex) => {
                      const lesson = doc.lessons.find((l) => l.id === lessonId);
                      if (!lesson) return null;
                      const expanded = expandedLesson === lessonId;
                      // Questions of JSON-only types are shown read-only below;
                      // count them so the guided view never silently hides them.
                      const unsupportedCount = lesson.questions.filter(
                        (question) => !GUIDED_TYPES.includes(String(question.type) as (typeof GUIDED_TYPES)[number]),
                      ).length;
                      return (
                        <div key={lessonId} className="builder-lesson">
                          <div className="builder-lesson-head">
                            <button
                              type="button"
                              className="builder-lesson-toggle"
                              onClick={() => setExpandedLesson(expanded ? null : lessonId)}
                              aria-expanded={expanded}
                            >
                              <BookOpen size={14} aria-hidden="true" />
                              {lesson.title || `Lesson ${lessonIndex + 1}`}
                              <span className="faint">
                                {' '}
                                ({lesson.questions.length} question{lesson.questions.length === 1 ? '' : 's'})
                              </span>
                            </button>
                            <span className="builder-row-actions">
                              <button type="button" className="icon-btn" aria-label="Move lesson up" onClick={() => moveLesson(mod.id, lessonId, -1)} disabled={lessonIndex === 0}>
                                <ChevronUp size={14} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                aria-label="Move lesson down"
                                onClick={() => moveLesson(mod.id, lessonId, 1)}
                                disabled={lessonIndex === mod.lessons.length - 1}
                              >
                                <ChevronDown size={14} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                aria-label={`Remove lesson ${lessonIndex + 1}`}
                                onClick={() =>
                                  update((draft) => {
                                    const modDraft = draft.modules.find((m) => m.id === mod.id);
                                    if (modDraft) modDraft.lessons = modDraft.lessons.filter((id) => id !== lessonId);
                                    draft.lessons = draft.lessons.filter((l) => l.id !== lessonId);
                                  })
                                }
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </span>
                          </div>

                          {expanded ? (
                            <div className="builder-lesson-body">
                              <div className="form-grid">
                                <div className="form-field">
                                  <label htmlFor={`lesson-title-${lesson.id}`}>Lesson title</label>
                                  <input
                                    id={`lesson-title-${lesson.id}`}
                                    type="text"
                                    value={lesson.title}
                                    onChange={(e) =>
                                      update((draft) => {
                                        const target = draft.lessons.find((l) => l.id === lessonId);
                                        if (target) target.title = e.target.value;
                                      })
                                    }
                                    placeholder="e.g. What are fractions?"
                                  />
                                </div>
                                <div className="form-field">
                                  <label htmlFor={`lesson-subtitle-${lesson.id}`}>Subtitle</label>
                                  <input
                                    id={`lesson-subtitle-${lesson.id}`}
                                    type="text"
                                    value={lesson.subtitle}
                                    onChange={(e) =>
                                      update((draft) => {
                                        const target = draft.lessons.find((l) => l.id === lessonId);
                                        if (target) target.subtitle = e.target.value;
                                      })
                                    }
                                    placeholder="A friendly one-line summary"
                                  />
                                </div>
                                <div className="form-field form-span-2">
                                  <label htmlFor={`lesson-body-${lesson.id}`}>Lesson explanation (main text)</label>
                                  <textarea
                                    id={`lesson-body-${lesson.id}`}
                                    value={lesson.intro.body}
                                    onChange={(e) =>
                                      update((draft) => {
                                        const target = draft.lessons.find((l) => l.id === lessonId);
                                        if (target) target.intro.body = e.target.value;
                                      })
                                    }
                                    placeholder="The explanation learners read before the activities. Plain text only."
                                  />
                                </div>
                                <div className="form-field form-span-2">
                                  <label htmlFor={`lesson-code-${lesson.id}`}>Code snippet (optional)</label>
                                  <textarea
                                    id={`lesson-code-${lesson.id}`}
                                    className="mono-input"
                                    value={lesson.intro.code ?? ''}
                                    onChange={(e) =>
                                      update((draft) => {
                                        const target = draft.lessons.find((l) => l.id === lessonId);
                                        if (target) target.intro.code = e.target.value || undefined;
                                      })
                                    }
                                    placeholder={'print("Hello Kodumi!")'}
                                  />
                                </div>
                                <div className="form-field form-span-2">
                                  <label htmlFor={`lesson-output-${lesson.id}`}>Expected output (optional)</label>
                                  <input
                                    id={`lesson-output-${lesson.id}`}
                                    className="mono-input"
                                    type="text"
                                    value={lesson.intro.output ?? ''}
                                    onChange={(e) =>
                                      update((draft) => {
                                        const target = draft.lessons.find((l) => l.id === lessonId);
                                        if (target) target.intro.output = e.target.value || undefined;
                                      })
                                    }
                                    placeholder="Hello Kodumi!"
                                  />
                                </div>
                                <ObjectivesEditor
                                  heading="Lesson objectives"
                                  values={lesson.objectives ?? []}
                                  max={6}
                                  onChange={(next) =>
                                    update((draft) => {
                                      const target = draft.lessons.find((l) => l.id === lessonId);
                                      if (target) target.objectives = next;
                                    })
                                  }
                                />
                              </div>

                              <div className="builder-section-head">
                                <h4>Questions</h4>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => addQuestion(lessonId)}>
                                  <Plus size={14} aria-hidden="true" />
                                  Add question
                                </button>
                              </div>
                              <p className="helper">{JSON_ONLY_HINT}</p>
                              {unsupportedCount > 0 ? (
                                <p className="helper" role="status">
                                  This lesson has {unsupportedCount} question{unsupportedCount === 1 ? '' : 's'} of a
                                  type edited in the Advanced editor.
                                </p>
                              ) : null}
                              {lesson.questions.length === 0 ? (
                                <p className="faint">No questions yet - add at least one activity.</p>
                              ) : null}
                              {lesson.questions.map((question, qIndex) => {
                                const type = String(question.type);
                                const guided = GUIDED_TYPES.includes(type as (typeof GUIDED_TYPES)[number]);
                                return (
                                  <div key={String(question.id)} className="builder-question">
                                    <div className="builder-lesson-head">
                                      <strong>
                                        Q{qIndex + 1}: {QUESTION_TYPE_LABELS[type] ?? type}
                                      </strong>
                                      <span className="builder-row-actions">
                                        <button type="button" className="icon-btn" aria-label="Move question up" onClick={() => moveQuestion(lessonId, String(question.id), -1)} disabled={qIndex === 0}>
                                          <ChevronUp size={14} aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          className="icon-btn"
                                          aria-label="Move question down"
                                          onClick={() => moveQuestion(lessonId, String(question.id), 1)}
                                          disabled={qIndex === lesson.questions.length - 1}
                                        >
                                          <ChevronDown size={14} aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          className="icon-btn"
                                          aria-label={`Remove question ${qIndex + 1}`}
                                          onClick={() =>
                                            update((draft) => {
                                              const target = draft.lessons.find((l) => l.id === lessonId);
                                              if (target) target.questions.splice(qIndex, 1);
                                            })
                                          }
                                        >
                                          <Trash2 size={14} aria-hidden="true" />
                                        </button>
                                      </span>
                                    </div>

                                    <div className="form-grid">
                                      <div className="form-field">
                                        <label htmlFor={`q-type-${question.id}`}>Question type</label>
                                        <select
                                          id={`q-type-${question.id}`}
                                          value={type}
                                          onChange={(e) => changeQuestionType(lessonId, String(question.id), e.target.value)}
                                        >
                                          {QUESTION_TYPES.map((option) => (
                                            <option key={option} value={option}>
                                              {QUESTION_TYPE_LABELS[option]}
                                              {GUIDED_TYPES.includes(option as (typeof GUIDED_TYPES)[number]) ? '' : ' (Advanced editor only)'}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                      <div className="form-field">
                                        <label htmlFor={`q-topic-${question.id}`}>Topic</label>
                                        <select
                                          id={`q-topic-${question.id}`}
                                          value={String(question.topicId ?? 't-problem-solving')}
                                          onChange={(e) =>
                                            update((draft) => {
                                              const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id);
                                              if (target) target.topicId = e.target.value;
                                            })
                                          }
                                        >
                                          {TOPIC_IDS.map((topic) => (
                                            <option key={topic} value={topic}>
                                              {topic}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                      {guided ? (
                                        <>
                                          <div className="form-field">
                                            <label htmlFor={`q-xp-${question.id}`}>XP (0-100)</label>
                                            <input
                                              id={`q-xp-${question.id}`}
                                              type="number"
                                              min={0}
                                              max={100}
                                              value={String(question.xp ?? 10)}
                                              onChange={(e) => {
                                                const parsed = Number.parseInt(e.target.value, 10);
                                                if (Number.isNaN(parsed)) return;
                                                update((draft) => {
                                                  const target = draft.lessons
                                                    .find((l) => l.id === lessonId)
                                                    ?.questions.find((q) => q.id === question.id);
                                                  if (target) target.xp = Math.max(0, Math.min(100, parsed));
                                                });
                                              }}
                                            />
                                          </div>
                                          <div className="form-field">
                                            <label htmlFor={`q-difficulty-${question.id}`}>Difficulty</label>
                                            <select
                                              id={`q-difficulty-${question.id}`}
                                              value={String(question.difficulty ?? 1)}
                                              onChange={(e) =>
                                                update((draft) => {
                                                  const target = draft.lessons
                                                    .find((l) => l.id === lessonId)
                                                    ?.questions.find((q) => q.id === question.id);
                                                  if (target) target.difficulty = Number(e.target.value);
                                                })
                                              }
                                            >
                                              <option value="1">Easy</option>
                                              <option value="2">Medium</option>
                                              <option value="3">Hard</option>
                                            </select>
                                          </div>
                                        </>
                                      ) : null}
                                      <div className="form-field form-span-2">
                                        <label htmlFor={`q-prompt-${question.id}`}>Prompt</label>
                                        <textarea
                                          id={`q-prompt-${question.id}`}
                                          value={String(question.prompt ?? '')}
                                          onChange={(e) =>
                                            update((draft) => {
                                              const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id);
                                              if (target) target.prompt = e.target.value;
                                            })
                                          }
                                          placeholder="What are you asking the learner?"
                                        />
                                      </div>
                                      {guided ? (
                                        <div className="form-field form-span-2">
                                          <label htmlFor={`q-code-${question.id}`}>Code (optional)</label>
                                          <textarea
                                            id={`q-code-${question.id}`}
                                            className="mono-input"
                                            value={String(question.code ?? '')}
                                            onChange={(e) =>
                                              update((draft) => {
                                                const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id);
                                                if (target) {
                                                  if (e.target.value) target.code = e.target.value;
                                                  else delete target.code;
                                                }
                                              })
                                            }
                                          />
                                        </div>
                                      ) : null}

                                      {guided && CHOICE_QUESTION_TYPES.includes(type as (typeof CHOICE_QUESTION_TYPES)[number]) ? (
                                        <div className="form-field form-span-2">
                                          <label>Answer options (mark the correct one)</label>
                                          {(question.answers as { id: string; text: string }[] | undefined)?.map((answer, aIndex) => (
                                            <div key={answer.id} className="builder-answer-row">
                                              <label className="builder-radio">
                                                <input
                                                  type="radio"
                                                  name={`correct-${question.id}`}
                                                  checked={String(question.correctAnswerId) === answer.id}
                                                  onChange={() =>
                                                    update((draft) => {
                                                      const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id);
                                                      if (target) target.correctAnswerId = answer.id;
                                                    })
                                                  }
                                                  aria-label={`Mark option ${aIndex + 1} as correct`}
                                                />
                                              </label>
                                              <input
                                                type="text"
                                                value={answer.text}
                                                onChange={(e) =>
                                                  update((draft) => {
                                                    const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id) as Record<string, unknown> | undefined;
                                                    const answers = target?.answers as { id: string; text: string }[] | undefined;
                                                    if (answers) answers[aIndex].text = e.target.value;
                                                  })
                                                }
                                                placeholder={`Option ${aIndex + 1}`}
                                              />
                                              <button
                                                type="button"
                                                className="icon-btn"
                                                aria-label={`Remove option ${aIndex + 1}`}
                                                onClick={() =>
                                                  update((draft) => {
                                                    const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id) as Record<string, unknown> | undefined;
                                                    const answers = target?.answers as { id: string; text: string }[] | undefined;
                                                    if (!answers || answers.length <= 2) return;
                                                    answers.splice(aIndex, 1);
                                                  })
                                                }
                                                disabled={((question.answers as unknown[]) ?? []).length <= 2}
                                              >
                                                <Trash2 size={14} aria-hidden="true" />
                                              </button>
                                            </div>
                                          ))}
                                          <button
                                            type="button"
                                            className="btn btn-ghost btn-sm"
                                            onClick={() =>
                                              update((draft) => {
                                                const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id) as Record<string, unknown> | undefined;
                                                const answers = target?.answers as { id: string; text: string }[] | undefined;
                                                if (!answers || answers.length >= 8) return;
                                                const used = new Set(answers.map((a) => a.id));
                                                const nextId = newId('option', used).slice('option-'.length) || 'a';
                                                answers.push({ id: nextId, text: '' });
                                              })
                                            }
                                          >
                                            <Plus size={14} aria-hidden="true" />
                                            Add option
                                          </button>
                                        </div>
                                      ) : null}

                                      {guided && type === 'complete_code' ? (
                                        <>
                                          <div className="form-field form-span-2">
                                            <label htmlFor={`q-blank-${question.id}`}>Code with one ___ blank</label>
                                            <textarea
                                              id={`q-blank-${question.id}`}
                                              className="mono-input"
                                              value={String(question.code ?? '')}
                                              onChange={(e) =>
                                                update((draft) => {
                                                  const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id);
                                                  if (target) target.code = e.target.value;
                                                })
                                              }
                                              placeholder={'print("___")'}
                                            />
                                          </div>
                                          <div className="form-field form-span-2">
                                            <label htmlFor={`q-accepted-${question.id}`}>Accepted answers (comma separated)</label>
                                            <input
                                              id={`q-accepted-${question.id}`}
                                              className="mono-input"
                                              type="text"
                                              value={((question.acceptedAnswers as string[]) ?? []).join(', ')}
                                              onChange={(e) =>
                                                update((draft) => {
                                                  const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id);
                                                  if (target) {
                                                    target.acceptedAnswers = e.target.value
                                                      .split(',')
                                                      .map((part) => part.trim())
                                                      .filter(Boolean);
                                                  }
                                                })
                                              }
                                              placeholder="print, Print"
                                            />
                                          </div>
                                        </>
                                      ) : null}

                                      {guided && type === 'arrange_code' ? (
                                        <div className="form-field form-span-2">
                                          <label>Code blocks in the correct order</label>
                                          {(question.blocks as string[] | undefined)?.map((block, bIndex) => (
                                            <div key={bIndex} className="builder-answer-row">
                                              <span className="faint">{bIndex + 1}.</span>
                                              <input
                                                type="text"
                                                className="mono-input"
                                                value={block}
                                                onChange={(e) =>
                                                  update((draft) => {
                                                    const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id) as Record<string, unknown> | undefined;
                                                    const blocks = target?.blocks as string[] | undefined;
                                                    if (blocks) blocks[bIndex] = e.target.value;
                                                  })
                                                }
                                              />
                                              <button
                                                type="button"
                                                className="icon-btn"
                                                aria-label={`Remove block ${bIndex + 1}`}
                                                onClick={() =>
                                                  update((draft) => {
                                                    const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id) as Record<string, unknown> | undefined;
                                                    const blocks = target?.blocks as string[] | undefined;
                                                    if (!blocks || blocks.length <= 2) return;
                                                    blocks.splice(bIndex, 1);
                                                  })
                                                }
                                                disabled={((question.blocks as unknown[]) ?? []).length <= 2}
                                              >
                                                <Trash2 size={14} aria-hidden="true" />
                                              </button>
                                            </div>
                                          ))}
                                          <button
                                            type="button"
                                            className="btn btn-ghost btn-sm"
                                            onClick={() =>
                                              update((draft) => {
                                                const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id) as Record<string, unknown> | undefined;
                                                const blocks = target?.blocks as string[] | undefined;
                                                if (!blocks || blocks.length >= 12) return;
                                                blocks.push('');
                                              })
                                            }
                                          >
                                            <Plus size={14} aria-hidden="true" />
                                            Add block
                                          </button>
                                        </div>
                                      ) : null}

                                      {!guided ? (
                                        <div className="form-field form-span-2">
                                          <span className="helper">
                                            This question type is edited in the Advanced editor.
                                          </span>
                                        </div>
                                      ) : null}

                                      <div className="form-field form-span-2">
                                        <label htmlFor={`q-explain-${question.id}`}>Explanation (shown after answering)</label>
                                        <textarea
                                          id={`q-explain-${question.id}`}
                                          value={String(question.explanation ?? '')}
                                          onChange={(e) =>
                                            update((draft) => {
                                              const target = draft.lessons.find((l) => l.id === lessonId)?.questions.find((q) => q.id === question.id);
                                              if (target) target.explanation = e.target.value;
                                            })
                                          }
                                          placeholder="Why is the answer correct?"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </fieldset>
              ))}
            </div>
          ) : null}

          {tab === 'json' ? (
            <div className="builder-json">
              <p className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                Direct editing for course content. Most instructors use the Guided editor.
              </p>
              <div className="builder-toolbar">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setJsonText(JSON.stringify(cloneDoc(CUSTOM_COURSE_TEMPLATE as unknown as EditableDoc), null, 2)); setInfoMessage(null); }}>
                  <FileJson size={14} aria-hidden="true" />
                  Load template
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setJsonText(JSON.stringify(cloneDoc(CUSTOM_COURSE_EXAMPLE as unknown as EditableDoc), null, 2)); setInfoMessage(null); }}>
                  <FileJson size={14} aria-hidden="true" />
                  Load example
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={14} aria-hidden="true" />
                  Import .json
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={exportFile}>
                  <Download size={14} aria-hidden="true" />
                  Export .json
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={formatJson}>
                  Format
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const result = validateCustomCourseJson(jsonText);
                    if (result.ok) {
                      setDoc(result.doc as unknown as EditableDoc);
                      setValidationErrors(null);
                      setInfoMessage('Validation passed. Your edits are saved in this builder session.');
                    } else {
                      setValidationErrors(result.errors);
                      setInfoMessage(null);
                    }
                  }}
                >
                  Validate
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) importFile(file);
                    e.target.value = '';
                  }}
                />
              </div>
              <textarea
                className="builder-json-textarea"
                aria-label="Your course content (JSON)"
                spellCheck={false}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                placeholder="Paste or edit the course JSON here, or load the template."
              />
              <p className="faint" style={{ fontSize: 12 }}>
                The JSON must validate before saving. The template and example show every
                supported field; unsupported content is rejected with a clear error, never
                silently dropped.
              </p>
            </div>
          ) : null}

          {tab === 'preview' ? (
            <div className="builder-preview">
              {outline ? (
                <>
                  <h3>{outline.title || 'Untitled course'}</h3>
                  <p className="muted">{outline.description || 'No description yet.'}</p>
                  <div className="meta-row">
                    <span className="chip chip-surface">{outline.difficulty}</span>
                    <span className="chip chip-surface">{outline.language}</span>
                    <span className="chip chip-surface">
                      {outline.moduleCount} module{outline.moduleCount === 1 ? '' : 's'}
                    </span>
                    <span className="chip chip-surface">
                      {outline.lessonCount} lesson{outline.lessonCount === 1 ? '' : 's'}
                    </span>
                    <span className="chip chip-surface">
                      {outline.questionCount} question{outline.questionCount === 1 ? '' : 's'}
                    </span>
                    {outline.hasCourseExam ? <span className="chip chip-surface">Final test</span> : null}
                  </div>
                  {outline.modules.map((mod) => (
                    <div key={mod.id} className="builder-preview-module">
                      <h4>{mod.title || mod.id}</h4>
                      <ol>
                        {mod.lessons.map((lesson) => (
                          <li key={lesson.id}>
                            <strong>{lesson.title || lesson.id}</strong>
                            <span className="faint">
                              {' '}
                              - {lesson.questionCount} question{lesson.questionCount === 1 ? '' : 's'}
                              {lesson.hasCode ? ' + code snippet' : ''}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </>
              ) : (
                <p className="muted">Fix the validation errors above to see the preview.</p>
              )}
            </div>
          ) : null}
        </div>

        <div className="modal-actions builder-actions">
          {isEdit ? (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
              <Trash2 size={15} aria-hidden="true" />
              Delete course
            </button>
          ) : null}
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={onSave} disabled={busy}>
            <Save size={15} aria-hidden="true" />
            {busy ? 'Saving...' : isEdit ? 'Save changes' : 'Create course'}
          </button>
        </div>

        {confirmDelete ? (
          <ConfirmDialog
            title="Delete this course permanently?"
            message="This permanently removes the course content. It is blocked while learners still have progress in it. Removing it from a class never deletes the content."
            confirmLabel="Delete course"
            danger
            busy={busy}
            onConfirm={onDelete}
            onCancel={() => setConfirmDelete(false)}
          />
        ) : null}
      </section>
    </div>
  );
}
