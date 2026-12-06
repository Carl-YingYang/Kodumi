/**
 * Kodumi backend - custom course JSON validator (Edge Function side).
 *
 * Validates and normalizes the versioned custom course document
 * (schemaVersion "1.0") shaped after the Player app's bundled course model:
 *
 *   {
 *     "schemaVersion": "1.0",
 *     "course": { "title", "description", "language", "difficulty", "accent",
 *                 "objectives" },
 *     "modules": [ { "id", "title", "description", "accent", "objectives",
 *                    "lessons": [lessonId...], "exam"?: {...} } ],
 *     "lessons": [ { "id", "moduleId", "title", "subtitle",
 *                    "intro": { "body", "code"?, "output"? },
 *                    "objectives"?, "questions": [ {...} ] } ],
 *     "courseExam"?: { ... }
 *   }
 *
 * The teacher-web dashboard mirrors this validator for instant client-side
 * feedback (teacher-web/src/lib/customCourseSchema.ts). The two copies must
 * stay in sync: the server copy is the source of truth - content that fails
 * here is never persisted.
 *
 * Validation rules:
 *   - JSON syntax + supported schema version + required properties
 *   - unique ids across modules, lessons and questions
 *   - module lesson lists reference real lessons; lessons reference real
 *     modules; module order matches the module lesson arrays
 *   - supported question types + per-type required fields
 *   - answer references resolve (correctAnswerId, correctFixId)
 *   - complete_code contains exactly one "___" blank
 *   - code checks (write_code/mini_challenge) are valid regex-safe patterns
 *   - topic ids come from the Player app's fixed topic list (defaults applied)
 *   - no executable JavaScript / unsafe HTML inside learning materials
 *   - reasonable size limits
 *
 * Unsupported content is REJECTED with understandable errors - never silently
 * discarded. Optional fields receive documented defaults at save time so the
 * stored document is always complete and export-ready.
 */

export const CUSTOM_COURSE_SCHEMA_VERSION = '1.0';

export const TOPIC_IDS = [
  't-syntax',
  't-print',
  't-comments',
  't-variables',
  't-types',
  't-operators',
  't-comparisons',
  't-conditions',
  't-booleans',
  't-loops',
  't-lists',
  't-functions',
  't-debugging',
  't-problem-solving',
] as const;

export const ACCENTS = ['blue', 'lavender', 'mint'] as const;

export const CHOICE_QUESTION_TYPES = [
  'multiple_choice',
  'predict_output',
  'missing_code',
  'correct_syntax',
  'find_error',
] as const;

export const QUESTION_TYPES = [
  ...CHOICE_QUESTION_TYPES,
  'understand_code',
  'trace_code',
  'arrange_code',
  'complete_code',
  'debug_code',
  'write_code',
  'mini_challenge',
] as const;

const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;

const LIMITS = {
  rawJsonBytes: 512 * 1024,
  title: 120,
  description: 500,
  stringField: 4000,
  textField: 8000,
  codeField: 8000,
  modules: 100,
  lessons: 500,
  questions: 3000,
  questionsPerLesson: 100,
  answers: 8,
  blocks: 12,
  acceptedAnswers: 8,
  checks: 12,
  steps: 20,
  objectives: 12,
  blueprintItems: 30,
};

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export interface NormalizedCustomCourse {
  schemaVersion: string;
  course: {
    title: string;
    description: string;
    language: string;
    difficulty: string;
    accent: string;
    objectives: string[];
  };
  modules: {
    id: string;
    title: string;
    description: string;
    accent: string;
    objectives: string[];
    lessons: string[];
    exam?: NormalizedBlueprint;
  }[];
  lessons: {
    id: string;
    moduleId: string;
    title: string;
    subtitle: string;
    intro: { body: string; code?: string; output?: string };
    objectives: string[];
    questions: Record<string, unknown>[];
  }[];
  courseExam?: NormalizedBlueprint;
}

interface NormalizedBlueprint {
  questionCount: number;
  durationMinutes: number;
  passScore: number;
  passBonusXp: number;
  blueprint: { topicId: string; count: number; types?: string[] }[];
}

export interface ValidationResult {
  ok: boolean;
  doc: NormalizedCustomCourse | null;
  errors: string[];
  /** Derived columns for the custom_courses row. */
  derived: {
    title: string;
    description: string;
    language: string;
    difficulty: string;
    lesson_count: number;
  } | null;
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function isObj(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStr(value: unknown): value is string {
  return typeof value === 'string';
}

function trimmed(value: unknown): string {
  return isStr(value) ? value.trim() : '';
}

/** Text areas must stay plain text: no scripts, event handlers or js: urls. */
const UNSAFE_PATTERNS: { name: string; pattern: RegExp }[] = [
  { name: '<script> tags', pattern: /<\s*script/i },
  { name: 'inline event handlers', pattern: /\son\w+\s*=/i },
  { name: 'javascript: URLs', pattern: /javascript\s*:/i },
  { name: '<iframe> tags', pattern: /<\s*iframe/i },
  { name: 'data: script payloads', pattern: /data\s*:\s*text\/html/i },
];

function unsafeReason(text: string): string | null {
  for (const { name, pattern } of UNSAFE_PATTERNS) {
    if (pattern.test(text)) return name;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Validator
// ---------------------------------------------------------------------------

export function validateCustomCourseDocument(raw: unknown): ValidationResult {
  const errors: string[] = [];

  const fail = (message: string) => {
    errors.push(message);
  };

  if (!isObj(raw)) {
    return {
      ok: false,
      doc: null,
      errors: ['Invalid JSON syntax or payload: expected an object.'],
      derived: null,
    };
  }

  // ---- schemaVersion -----------------------------------------------------
  const schemaVersion = trimmed(raw.schemaVersion);
  if (!schemaVersion) {
    fail('Missing schemaVersion (expected "1.0").');
  } else if (schemaVersion !== CUSTOM_COURSE_SCHEMA_VERSION) {
    fail(
      `Unsupported schemaVersion "${schemaVersion}". This build supports "${CUSTOM_COURSE_SCHEMA_VERSION}".`,
    );
  }

  // ---- course ------------------------------------------------------------
  if (!isObj(raw.course)) {
    fail('Missing course object.');
    return { ok: false, doc: null, errors, derived: null };
  }
  const courseRaw = raw.course;

  const title = trimmed(courseRaw.title);
  if (!title) fail('Missing course title.');
  else if (title.length > LIMITS.title) fail(`Course title is too long (max ${LIMITS.title} characters).`);

  const description = trimmed(courseRaw.description);
  if (description.length > LIMITS.description) {
    fail(`Course description is too long (max ${LIMITS.description} characters).`);
  }

  const unsafeCourse = unsafeReason(`${title} ${description}`);
  if (unsafeCourse) fail(`The course title/description contains unsafe content (${unsafeCourse}).`);

  const language = trimmed(courseRaw.language) || 'en';
  if (language.length > 24) fail('Course language must be 24 characters or fewer.');

  const difficulty = trimmed(courseRaw.difficulty) || 'beginner';
  if (!(DIFFICULTIES as readonly string[]).includes(difficulty)) {
    fail('Course difficulty must be beginner, intermediate or advanced.');
  }

  const accent = trimmed(courseRaw.accent) || 'blue';
  if (!(ACCENTS as readonly string[]).includes(accent)) {
    fail('Course accent must be blue, lavender or mint.');
  }

  const courseObjectives = normalizeStringList(
    courseRaw.objectives,
    'course objectives',
    LIMITS.objectives,
    LIMITS.stringField,
    fail,
  );

  // ---- modules ------------------------------------------------------------
  if (!Array.isArray(raw.modules)) {
    fail('Missing modules array.');
    return { ok: false, doc: null, errors, derived: null };
  }
  if (raw.modules.length === 0) fail('A course needs at least one module.');
  if (raw.modules.length > LIMITS.modules) fail(`Too many modules (max ${LIMITS.modules}).`);

  const moduleIds = new Set<string>();
  interface ModuleDraft {
    id: string;
    title: string;
    description: string;
    accent: string;
    objectives: string[];
    /** Raw lesson references from the author (validated below). */
    rawLessons: unknown[];
    /** Validated ordered lesson ids (filled after the lessons pass). */
    lessons: string[];
    exam?: NormalizedBlueprint;
    rawExam: Record<string, unknown> | null;
  }
  const modules: ModuleDraft[] = [];

  raw.modules.forEach((entry, index) => {
    const where = `Module ${index + 1}`;
    if (!isObj(entry)) {
      fail(`${where} must be an object.`);
      return;
    }
    const id = trimmed(entry.id);
    if (!id) fail(`${where} is missing an id.`);
    else if (!ID_PATTERN.test(id)) {
      fail(`${where} id "${id}" uses unsupported characters (letters, numbers, dot, dash and underscore only).`);
    } else if (moduleIds.has(id)) fail(`Duplicate module id "${id}".`);
    else moduleIds.add(id);

    const mTitle = trimmed(entry.title);
    if (!mTitle) fail(`${where} has no title.`);
    else if (mTitle.length > LIMITS.title) fail(`${where} title is too long (max ${LIMITS.title} characters).`);

    const mDescription = trimmed(entry.description);
    if (mDescription.length > LIMITS.description) {
      fail(`${where} description is too long (max ${LIMITS.description} characters).`);
    }
    const unsafe = unsafeReason(`${mTitle} ${mDescription}`);
    if (unsafe) fail(`${where} contains unsafe content (${unsafe}).`);

    const mAccent = trimmed(entry.accent) || accent;
    if (!(ACCENTS as readonly string[]).includes(mAccent)) {
      fail(`${where} accent must be blue, lavender or mint.`);
    }

    const mObjectives = normalizeStringList(
      entry.objectives,
      `${where} objectives`,
      LIMITS.objectives,
      LIMITS.stringField,
      fail,
    );

    if (!Array.isArray(entry.lessons)) {
      fail(`${where} is missing its lessons array.`);
    }

    modules.push({
      id: id || `module-${index + 1}`,
      title: mTitle,
      description: mDescription,
      accent: mAccent,
      objectives: mObjectives,
      lessons: [],
      rawLessons: Array.isArray(entry.lessons) ? entry.lessons : [],
      rawExam: isObj(entry.exam) ? entry.exam : null,
    });
  });

  // ---- lessons ------------------------------------------------------------
  if (!Array.isArray(raw.lessons)) {
    fail('Missing lessons array.');
    return { ok: false, doc: null, errors, derived: null };
  }
  if (raw.lessons.length === 0) fail('A course needs at least one lesson.');
  if (raw.lessons.length > LIMITS.lessons) fail(`Too many lessons (max ${LIMITS.lessons}).`);

  const lessonIds = new Set<string>();
  const lessonModule = new Map<string, string>();
  const questionIds = new Set<string>();
  interface LessonDraft {
    id: string;
    moduleId: string;
    title: string;
    subtitle: string;
    intro: { body: string; code?: string; output?: string };
    objectives: string[];
    questions: Record<string, unknown>[];
  }
  const lessons: LessonDraft[] = [];

  raw.lessons.forEach((entry, index) => {
    const where = `Lesson ${index + 1}`;
    if (!isObj(entry)) {
      fail(`${where} must be an object.`);
      return;
    }
    const id = trimmed(entry.id);
    if (!id) fail(`${where} is missing an id.`);
    else if (!ID_PATTERN.test(id)) {
      fail(`${where} id "${id}" uses unsupported characters (letters, numbers, dot, dash and underscore only).`);
    } else if (lessonIds.has(id)) fail(`Duplicate lesson id "${id}".`);
    else lessonIds.add(id);

    const moduleId = trimmed(entry.moduleId);
    if (!moduleId) fail(`${where} is missing moduleId.`);
    else if (!moduleIds.has(moduleId)) fail(`${where} references module "${moduleId}" which does not exist.`);

    const lTitle = trimmed(entry.title);
    if (!lTitle) fail(`${where} has no title.`);
    else if (lTitle.length > LIMITS.title) fail(`${where} title is too long (max ${LIMITS.title} characters).`);

    const subtitle = trimmed(entry.subtitle);
    if (subtitle.length > LIMITS.title) fail(`${where} subtitle is too long (max ${LIMITS.title} characters).`);

    const unsafeHeading = unsafeReason(`${lTitle} ${subtitle}`);
    if (unsafeHeading) fail(`${where} contains unsafe content (${unsafeHeading}).`);

    // intro
    let introBody = '';
    let introCode: string | undefined;
    let introOutput: string | undefined;
    if (entry.intro !== undefined && !isObj(entry.intro)) {
      fail(`${where} intro must be an object with body (and optional code/output).`);
    } else if (isObj(entry.intro)) {
      introBody = trimmed(entry.intro.body);
      if (!introBody) fail(`${where} intro.body is required (it is the lesson's main explanation).`);
      else if (introBody.length > LIMITS.textField) {
        fail(`${where} intro.body is too long (max ${LIMITS.textField} characters).`);
      }
      const unsafeBody = unsafeReason(`${introBody} ${trimmed(entry.intro.code)} ${trimmed(entry.intro.output)}`);
      if (unsafeBody) fail(`${where} intro contains unsafe content (${unsafeBody}).`);
      if (trimmed(entry.intro.code)) {
        introCode = trimmed(entry.intro.code).slice(0, LIMITS.codeField);
      }
      if (trimmed(entry.intro.output)) {
        introOutput = trimmed(entry.intro.output).slice(0, LIMITS.codeField);
      }
    }

    const lObjectives = normalizeStringList(
      entry.objectives,
      `${where} objectives`,
      LIMITS.objectives,
      LIMITS.stringField,
      fail,
    );

    // questions
    const questions: Record<string, unknown>[] = [];
    if (!Array.isArray(entry.questions)) {
      fail(`${where} is missing its questions array.`);
    } else if (entry.questions.length === 0) {
      fail(`${where} has no questions. Every lesson needs at least one activity.`);
    } else if (entry.questions.length > LIMITS.questionsPerLesson) {
      fail(`${where} has too many questions (max ${LIMITS.questionsPerLesson}).`);
    } else {
      entry.questions.forEach((questionEntry, qIndex) => {
        const question = validateQuestion(
          questionEntry,
          `Lesson ${index + 1}, question ${qIndex + 1}`,
          fail,
        );
        if (question) {
          const questionId = String(question.id);
          if (questionIds.has(questionId)) {
            fail(`Duplicate question id "${questionId}".`);
          } else {
            questionIds.add(questionId);
          }
          questions.push(question);
        }
      });
    }

    if (id && moduleId) {
      lessonModule.set(id, moduleId);
    }

    lessons.push({
      id: id || `lesson-${index + 1}`,
      moduleId: moduleId || '',
      title: lTitle,
      subtitle,
      intro: {
        body: introBody,
        ...(introCode !== undefined ? { code: introCode } : {}),
        ...(introOutput !== undefined ? { output: introOutput } : {}),
      },
      objectives: lObjectives,
      questions,
    });
  });

  if (lessons.length > LIMITS.lessons) {
    fail(`Too many lessons (max ${LIMITS.lessons}).`);
  }
  const totalQuestions = questionsCount(lessons);
  if (totalQuestions > LIMITS.questions) {
    fail(`Too many questions in total (max ${LIMITS.questions}). Split the course.`);
  }

  // ---- module lesson lists (order + cross-references) ----------------------
  const listedUnder = new Map<string, string>();
  modules.forEach((mod, index) => {
    const where = `Module ${index + 1}`;
    const seen = new Set<string>();
    const ordered: string[] = [];
    mod.rawLessons.forEach((lessonRef) => {
      const ref = trimmed(lessonRef);
      if (!ref) return;
      if (!lessonIds.has(ref)) {
        fail(`${where} lists lesson "${ref}" which does not exist.`);
        return;
      }
      const owner = lessonModule.get(ref);
      if (owner !== mod.id) {
        fail(`Lesson "${ref}" belongs to module "${owner ?? '?'}" but is listed under ${where} (${mod.id}).`);
        return;
      }
      if (seen.has(ref)) {
        fail(`${where} lists lesson "${ref}" more than once.`);
        return;
      }
      seen.add(ref);
      ordered.push(ref);
      listedUnder.set(ref, mod.id);
    });
    mod.lessons = ordered;
    if (ordered.length === 0) fail(`${where} has no lessons.`);
  });

  // Every lesson must be reachable: a lesson that exists in the lessons
  // array but is never listed in its module's lesson list would silently
  // disappear from the Player's ordered path.
  lessons.forEach((lesson) => {
    if (!lesson.id || !lesson.moduleId) return;
    const listedModuleId = listedUnder.get(lesson.id);
    if (!listedModuleId) {
      fail(
        `Lesson "${lesson.id}" is never listed in module "${lesson.moduleId}". ` +
          'Add it to that module\'s lesson list (module order drives the Player path).',
      );
    }
  });

  // ---- module + course exams ------------------------------------------------
  modules.forEach((mod, index) => {
    if (mod.lessons.length === 0) return;
    if (mod.rawExam) {
      mod.exam = validateBlueprint(mod.rawExam, `Module ${index + 1} exam`, fail);
    }
  });

  let courseExam: NormalizedBlueprint | undefined;
  if (raw.courseExam !== undefined) {
    if (!isObj(raw.courseExam)) {
      fail('courseExam must be an object when present.');
    } else {
      courseExam = validateBlueprint(raw.courseExam, 'Course exam', fail);
    }
  }

  if (errors.length > 0) {
    return { ok: false, doc: null, errors, derived: null };
  }

  const doc: NormalizedCustomCourse = {
    schemaVersion: CUSTOM_COURSE_SCHEMA_VERSION,
    course: { title, description, language, difficulty, accent, objectives: courseObjectives },
    modules: modules.map((mod) => ({
      id: mod.id,
      title: mod.title,
      description: mod.description,
      accent: mod.accent,
      objectives: mod.objectives,
      lessons: mod.lessons,
      ...(mod.exam ? { exam: mod.exam } : {}),
    })),
    lessons: lessons.map((lesson) => ({
      id: lesson.id,
      moduleId: lesson.moduleId,
      title: lesson.title,
      subtitle: lesson.subtitle,
      intro: lesson.intro,
      objectives: lesson.objectives,
      questions: lesson.questions,
    })),
    ...(courseExam ? { courseExam } : {}),
  };

  return {
    ok: true,
    doc,
    errors: [],
    derived: {
      title,
      description,
      language,
      difficulty,
      lesson_count: lessons.length,
    },
  };
}

function questionsCount(lessons: { questions: unknown[] }[]): number {
  return lessons.reduce((sum, lesson) => sum + lesson.questions.length, 0);
}

function normalizeStringList(
  value: unknown,
  label: string,
  maxItems: number,
  maxLen: number,
  fail: (message: string) => void,
): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    fail(`${label} must be a list of strings.`);
    return [];
  }
  const out: string[] = [];
  value.forEach((entry, index) => {
    const text = trimmed(entry);
    if (!text) return;
    if (text.length > maxLen) {
      fail(`${label} item ${index + 1} is too long (max ${maxLen} characters).`);
      return;
    }
    const unsafe = unsafeReason(text);
    if (unsafe) {
      fail(`${label} item ${index + 1} contains unsafe content (${unsafe}).`);
      return;
    }
    out.push(text.slice(0, maxLen));
    if (out.length >= maxItems) return;
  });
  return out.slice(0, maxItems);
}

function validateBlueprint(
  raw: Record<string, unknown>,
  label: string,
  fail: (message: string) => void,
): NormalizedBlueprint | undefined {
  const questionCount = Number(raw.questionCount);
  if (!Number.isInteger(questionCount) || questionCount < 1 || questionCount > 50) {
    fail(`${label} questionCount must be a whole number between 1 and 50.`);
    return undefined;
  }
  const durationMinutes = Number(raw.durationMinutes ?? 10);
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 180) {
    fail(`${label} durationMinutes must be a whole number between 1 and 180.`);
    return undefined;
  }
  const passScore = Number(raw.passScore ?? 70);
  if (!Number.isFinite(passScore) || passScore < 1 || passScore > 100) {
    fail(`${label} passScore must be between 1 and 100.`);
    return undefined;
  }
  const passBonusXp = Number(raw.passBonusXp ?? 0);
  if (!Number.isFinite(passBonusXp) || passBonusXp < 0 || passBonusXp > 1000) {
    fail(`${label} passBonusXp must be between 0 and 1000.`);
    return undefined;
  }
  if (!Array.isArray(raw.blueprint) || raw.blueprint.length === 0) {
    fail(`${label} needs a blueprint list (topicId + count pairs).`);
    return undefined;
  }
  if (raw.blueprint.length > LIMITS.blueprintItems) {
    fail(`${label} blueprint has too many items (max ${LIMITS.blueprintItems}).`);
    return undefined;
  }
  const blueprint: { topicId: string; count: number; types?: string[] }[] = [];
  raw.blueprint.forEach((item, index) => {
    if (!isObj(item)) {
      fail(`${label} blueprint item ${index + 1} must be an object.`);
      return;
    }
    const topicId = trimmed(item.topicId);
    if (!(TOPIC_IDS as readonly string[]).includes(topicId)) {
      fail(`${label} blueprint item ${index + 1} has an unsupported topicId "${topicId || ''}".`);
      return;
    }
    const count = Number(item.count);
    if (!Number.isInteger(count) || count < 1 || count > 50) {
      fail(`${label} blueprint item ${index + 1} count must be between 1 and 50.`);
      return;
    }
    let types: string[] | undefined;
    if (Array.isArray(item.types) && item.types.length > 0) {
      const valid = item.types
        .map((t) => trimmed(t))
        .filter((t): t is string => (QUESTION_TYPES as readonly string[]).includes(t));
      if (valid.length !== item.types.length) {
        fail(`${label} blueprint item ${index + 1} contains unsupported question types.`);
        return;
      }
      types = valid;
    }
    blueprint.push(types ? { topicId, count, types } : { topicId, count });
  });
  const total = blueprint.reduce((sum, item) => sum + item.count, 0);
  if (total < questionCount) {
    fail(`${label} blueprint supplies ${total} question(s) but questionCount is ${questionCount}.`);
    return undefined;
  }
  return { questionCount, durationMinutes, passScore, passBonusXp, blueprint };
}

function validateQuestion(
  raw: unknown,
  where: string,
  fail: (message: string) => void,
): Record<string, unknown> | null {
  if (!isObj(raw)) {
    fail(`${where} must be an object.`);
    return null;
  }

  const id = trimmed(raw.id);
  if (!id) fail(`${where} is missing an id.`);
  else if (!ID_PATTERN.test(id)) {
    fail(`${where} id "${id}" uses unsupported characters (letters, numbers, dot, dash and underscore only).`);
  }

  const type = trimmed(raw.type);
  if (!(QUESTION_TYPES as readonly string[]).includes(type)) {
    fail(`${where} has an unsupported question type "${type || ''}".`);
    return null;
  }

  const prompt = trimmed(raw.prompt);
  if (!prompt) fail(`${where} has no prompt.`);
  else if (prompt.length > LIMITS.stringField) fail(`${where} prompt is too long (max ${LIMITS.stringField} characters).`);

  const explanation = trimmed(raw.explanation) || '';
  if (explanation.length > LIMITS.textField) fail(`${where} explanation is too long (max ${LIMITS.textField} characters).`);

  const learningObjective = trimmed(raw.learningObjective) || prompt.slice(0, 120);

  // topicId: required to exist in the Player app topic list; the documented
  // default keeps authoring friendly for non-technical educators.
  let topicId = trimmed(raw.topicId);
  if (!topicId) topicId = 't-problem-solving';
  if (!(TOPIC_IDS as readonly string[]).includes(topicId)) {
    fail(`${where} has an unsupported topicId "${topicId}".`);
    return null;
  }

  let difficulty = Number(raw.difficulty ?? 1);
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 3) difficulty = 1;

  let xp = Number(raw.xp ?? 10);
  if (!Number.isFinite(xp) || xp < 0 || xp > 100) xp = 10;

  const unsafeText = unsafeReason(`${prompt} ${explanation} ${trimmed(raw.code)}`);
  if (unsafeText) {
    fail(`${where} contains unsafe content (${unsafeText}).`);
    return null;
  }

  const question: Record<string, unknown> = {
    id: id || `${type}-question`,
    type,
    topicId,
    difficulty,
    xp,
    learningObjective: learningObjective.slice(0, LIMITS.stringField),
    prompt,
    explanation,
  };

  const code = trimmed(raw.code);
  if (code) {
    if (code.length > LIMITS.codeField) {
      fail(`${where} code is too long (max ${LIMITS.codeField} characters).`);
      return null;
    }
    question.code = code;
  }

  switch (type) {
    case 'multiple_choice':
    case 'predict_output':
    case 'missing_code':
    case 'correct_syntax':
    case 'find_error': {
      const answers = normalizeAnswers(raw.answers, where, fail);
      if (!answers) return null;
      const correctAnswerId = trimmed(raw.correctAnswerId);
      if (!correctAnswerId) {
        fail(`${where} is missing correctAnswerId.`);
        return null;
      }
      if (!answers.some((a) => a.id === correctAnswerId)) {
        fail(`${where} references an option that does not exist (correctAnswerId "${correctAnswerId}").`);
        return null;
      }
      question.answers = answers;
      question.correctAnswerId = correctAnswerId;
      break;
    }
    case 'understand_code': {
      if (!code) {
        fail(`${where} needs code for the understand_code walkthrough.`);
        return null;
      }
      // Tokens drive the Player's tap-to-inspect renderer. They used to be
      // optional (and were silently dropped by this sanitizer), which crashed
      // the Player app for EVERY understand_code question - now they are
      // required, strictly shaped, and preserved.
      if (!Array.isArray(raw.tokens) || raw.tokens.length < 1) {
        fail(`${where} understand_code needs a tokens list (annotated code parts the Player can tap; 3+ recommended).`);
        return null;
      }
      if (raw.tokens.length > 40) {
        fail(`${where} understand_code has too many tokens (max 40).`);
        return null;
      }
      const tokens: Record<string, unknown>[] = [];
      let tokensOk = true;
      raw.tokens.forEach((token, index) => {
        if (!isObj(token)) {
          fail(`${where} token ${index + 1} must be an object with text, note and kind.`);
          tokensOk = false;
          return;
        }
        const text = trimmed(token.text);
        const note = trimmed(token.note);
        const kind = trimmed(token.kind);
        if (!text || text.length > 120 || !note || note.length > 300) {
          fail(`${where} token ${index + 1} needs text (1-120 chars) and a note (1-300 chars).`);
          tokensOk = false;
          return;
        }
        if (!['variable', 'value', 'operator', 'function', 'keyword', 'syntax'].includes(kind)) {
          fail(`${where} token ${index + 1} kind must be variable, value, operator, function, keyword or syntax.`);
          tokensOk = false;
          return;
        }
        const unsafeToken = unsafeReason(`${text} ${note}`);
        if (unsafeToken) {
          fail(`${where} token ${index + 1} contains unsafe content (${unsafeToken}).`);
          tokensOk = false;
          return;
        }
        tokens.push({ text, note, kind });
      });
      if (!tokensOk || tokens.length === 0) return null;
      question.tokens = tokens;
      break;
    }
    case 'trace_code': {
      if (!code) {
        fail(`${where} needs code for the trace_code walkthrough.`);
        return null;
      }
      if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
        fail(`${where} trace_code needs a steps list.`);
        return null;
      }
      if (raw.steps.length > LIMITS.steps) {
        fail(`${where} trace_code has too many steps (max ${LIMITS.steps}).`);
        return null;
      }
      const steps: Record<string, unknown>[] = [];
      let ok = true;
      raw.steps.forEach((step, index) => {
        if (!isObj(step)) {
          fail(`${where} step ${index + 1} must be an object.`);
          ok = false;
          return;
        }
        const line = Number(step.line);
        if (!Number.isInteger(line) || line < 1 || line > 500) {
          fail(`${where} step ${index + 1} line must be between 1 and 500.`);
          ok = false;
          return;
        }
        const variables: Record<string, string> = {};
        if (isObj(step.variables)) {
          for (const [key, value] of Object.entries(step.variables)) {
            variables[key.slice(0, 60)] = String(value).slice(0, 200);
          }
        }
        const stepExplanation = trimmed(step.explanation);
        if (stepExplanation.length > LIMITS.stringField) {
          fail(`${where} step ${index + 1} explanation is too long.`);
          ok = false;
          return;
        }
        const entry: Record<string, unknown> = { line, variables, explanation: stepExplanation };
        const output = trimmed(step.output);
        if (output) entry.output = output.slice(0, 500);
        steps.push(entry);
      });
      if (!ok) return null;
      question.steps = steps;
      break;
    }
    case 'arrange_code': {
      if (!Array.isArray(raw.blocks) || raw.blocks.length < 2) {
        fail(`${where} arrange_code needs at least two blocks (the correct order).`);
        return null;
      }
      if (raw.blocks.length > LIMITS.blocks) {
        fail(`${where} arrange_code has too many blocks (max ${LIMITS.blocks}).`);
        return null;
      }
      const blocks: string[] = [];
      let ok = true;
      raw.blocks.forEach((block, index) => {
        const text = trimmed(block);
        if (!text) {
          fail(`${where} block ${index + 1} is empty.`);
          ok = false;
          return;
        }
        if (text.length > LIMITS.stringField) {
          fail(`${where} block ${index + 1} is too long (max ${LIMITS.stringField} characters).`);
          ok = false;
          return;
        }
        blocks.push(text);
      });
      if (!ok) return null;
      question.blocks = blocks;
      break;
    }
    case 'complete_code': {
      if (!code) {
        fail(`${where} complete_code needs code containing exactly one "___" blank.`);
        return null;
      }
      const blanks = code.split('___').length - 1;
      if (blanks !== 1) {
        fail(`${where} complete_code must contain exactly one "___" blank (found ${blanks}).`);
        return null;
      }
      const acceptedAnswers: string[] = [];
      if (!Array.isArray(raw.acceptedAnswers) || raw.acceptedAnswers.length === 0) {
        fail(`${where} complete_code needs acceptedAnswers.`);
        return null;
      }
      raw.acceptedAnswers.forEach((answer, index) => {
        const text = trimmed(answer);
        if (!text) {
          fail(`${where} acceptedAnswers item ${index + 1} is empty.`);
          return;
        }
        if (text.length > 300) {
          fail(`${where} acceptedAnswers item ${index + 1} is too long (max 300 characters).`);
          return;
        }
        acceptedAnswers.push(text);
      });
      if (acceptedAnswers.length === 0 || acceptedAnswers.length > LIMITS.acceptedAnswers) {
        fail(`${where} acceptedAnswers must contain 1 to ${LIMITS.acceptedAnswers} answers.`);
        return null;
      }
      question.acceptedAnswers = acceptedAnswers;
      const hintBank = normalizeStringList(raw.hintBank, `${where} hintBank`, 6, 200, fail);
      if (hintBank.length > 0) question.hintBank = hintBank;
      break;
    }
    case 'debug_code': {
      if (!code) {
        fail(`${where} debug_code needs code.`);
        return null;
      }
      const lineCount = code.split('\n').length;
      const buggyLine = Number(raw.buggyLine);
      if (!Number.isInteger(buggyLine) || buggyLine < 1 || buggyLine > lineCount) {
        fail(`${where} debug_code buggyLine must point at a real code line (1-${lineCount}).`);
        return null;
      }
      const fixes = normalizeAnswers(raw.fixes, where, fail);
      if (!fixes) return null;
      const correctFixId = trimmed(raw.correctFixId);
      if (!correctFixId || !fixes.some((f) => f.id === correctFixId)) {
        fail(`${where} debug_code references a fix that does not exist (correctFixId).`);
        return null;
      }
      question.buggyLine = buggyLine;
      question.fixes = fixes;
      question.correctFixId = correctFixId;
      break;
    }
    case 'write_code':
    case 'mini_challenge': {
      const checks: Record<string, unknown>[] = [];
      if (!Array.isArray(raw.checks) || raw.checks.length === 0) {
        fail(`${where} ${type} needs at least one code check.`);
        return null;
      }
      if (raw.checks.length > LIMITS.checks) {
        fail(`${where} ${type} has too many checks (max ${LIMITS.checks}).`);
        return null;
      }
      let ok = true;
      raw.checks.forEach((check, index) => {
        if (!isObj(check)) {
          fail(`${where} check ${index + 1} must be an object.`);
          ok = false;
          return;
        }
        const label = trimmed(check.label);
        const pattern = trimmed(check.pattern);
        if (!label) {
          fail(`${where} check ${index + 1} is missing a label.`);
          ok = false;
          return;
        }
        if (!pattern) {
          fail(`${where} check ${index + 1} is missing a pattern.`);
          ok = false;
          return;
        }
        const entry: Record<string, unknown> = {
          id: trimmed(check.id) || `check-${index + 1}`,
          label: label.slice(0, 200),
          pattern: pattern.slice(0, 500),
          regex: check.regex === true,
          multiline: check.multiline === true,
        };
        if (entry.regex === true) {
          try {
            new RegExp(pattern, entry.multiline ? 'm' : '');
          } catch {
            fail(`${where} check ${index + 1} pattern is not a valid regular expression.`);
            ok = false;
            return;
          }
        }
        checks.push(entry);
      });
      if (!ok) return null;
      question.checks = checks;
      const sampleSolution = trimmed(raw.sampleSolution);
      if (!sampleSolution) {
        fail(`${where} ${type} needs a sampleSolution.`);
        return null;
      }
      question.sampleSolution = sampleSolution.slice(0, LIMITS.codeField);
      const starter = trimmed(raw.starter);
      if (starter) question.starter = starter.slice(0, LIMITS.codeField);
      break;
    }
    default:
      break;
  }

  return question;
}

function normalizeAnswers(
  raw: unknown,
  where: string,
  fail: (message: string) => void,
): { id: string; text: string }[] | null {
  if (!Array.isArray(raw) || raw.length < 2) {
    fail(`${where} needs at least two answer options.`);
    return null;
  }
  if (raw.length > LIMITS.answers) {
    fail(`${where} has too many answer options (max ${LIMITS.answers}).`);
    return null;
  }
  const answers: { id: string; text: string }[] = [];
  const ids = new Set<string>();
  let ok = true;
  raw.forEach((entry, index) => {
    if (!isObj(entry)) {
      fail(`${where} answer ${index + 1} must be an object with id and text.`);
      ok = false;
      return;
    }
    const answerId = trimmed(entry.id);
    const text = trimmed(entry.text);
    if (!answerId) {
      fail(`${where} answer ${index + 1} is missing an id.`);
      ok = false;
      return;
    }
    if (!ID_PATTERN.test(answerId)) {
      fail(`${where} answer id "${answerId}" uses unsupported characters.`);
      ok = false;
      return;
    }
    if (ids.has(answerId)) {
      fail(`${where} has a duplicate answer id "${answerId}".`);
      ok = false;
      return;
    }
    if (!text) {
      fail(`${where} answer ${index + 1} has no text.`);
      ok = false;
      return;
    }
    if (text.length > LIMITS.stringField) {
      fail(`${where} answer ${index + 1} is too long (max ${LIMITS.stringField} characters).`);
      ok = false;
      return;
    }
    const unsafe = unsafeReason(text);
    if (unsafe) {
      fail(`${where} answer ${index + 1} contains unsafe content (${unsafe}).`);
      ok = false;
      return;
    }
    ids.add(answerId);
    answers.push({ id: answerId, text });
  });
  if (!ok) return null;
  return answers;
}

/**
 * Validates a raw JSON text (from a request body or an uploaded file).
 * Returns the normalized document plus the derived columns for persistence.
 */
export function validateCustomCourseRawJson(text: string): ValidationResult {
  if (text.length > LIMITS.rawJsonBytes) {
    return {
      ok: false,
      doc: null,
      errors: [
        `The JSON document is too large (max ${Math.round(LIMITS.rawJsonBytes / 1024)} KB).`,
      ],
      derived: null,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      ok: false,
      doc: null,
      errors: [
        `Invalid JSON syntax: ${error instanceof Error ? error.message : 'could not parse'}.`,
      ],
      derived: null,
    };
  }
  return validateCustomCourseDocument(parsed);
}
