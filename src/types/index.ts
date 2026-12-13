/**
 * Kodumi shared types: multi-course learning content, the exercise engine,
 * randomized assessments, companions and gamification state.
 */

// ---------------------------------------------------------------------------
// Exercise types
// ---------------------------------------------------------------------------

/**
 * Every exercise kind supported by the engine. The first five are the legacy
 * choice-based types (kept for backwards compatibility with migrated content);
 * the rest are interactive coding experiences rendered by dedicated components.
 * The last four are the interactive life-skills types (scenario decisions,
 * step ordering, budget allocation and visual comparison) - they render in
 * lessons only and are never drawn into randomized exams.
 */
export type ExerciseType =
  | 'multiple_choice'
  | 'predict_output'
  | 'missing_code'
  | 'correct_syntax'
  | 'find_error'
  | 'understand_code'
  | 'trace_code'
  | 'arrange_code'
  | 'complete_code'
  | 'debug_code'
  | 'write_code'
  | 'mini_challenge'
  | 'scenario_choice'
  | 'order_steps'
  | 'allocate_budget'
  | 'visual_compare'
  | 'match_pairs'
  | 'sort_buckets'
  | 'true_false'
  | 'word_bank'
  | 'chat_reply'
  | 'swipe_cards'
  | 'spot_the_issue'
  | 'picture_flashcard';

/** Choice-based types are all rendered by MultipleChoiceExercise. */
export const CHOICE_TYPES: ExerciseType[] = [
  'multiple_choice',
  'predict_output',
  'missing_code',
  'correct_syntax',
  'find_error',
];

/**
 * Interactive life-skills exercise types. They are valid lesson questions
 * (validated + scored like every other type) but stay OUT of randomized
 * exams: exam blueprints only draw choice/code questions, so these types are
 * filtered from every exam question pool (see examEngine.generateExamForm).
 */
export const INTERACTIVE_LESSON_TYPES: ExerciseType[] = [
  'scenario_choice',
  'order_steps',
  'allocate_budget',
  'visual_compare',
  'match_pairs',
  'sort_buckets',
  'true_false',
  'word_bank',
  // Tap-first conversation / classification / spot-the-problem types
  // (teach-one-test-one phase): lessons only, exam pools never contain them.
  'chat_reply',
  'swipe_cards',
  'spot_the_issue',
  // Picture flashcards (cartoon card + tap the matching word/phrase):
  // lessons only, exam pools never contain them.
  'picture_flashcard',
];

/** True when the exercise type must never appear inside a randomized exam. */
export function isInteractiveLessonType(type: ExerciseType): boolean {
  return INTERACTIVE_LESSON_TYPES.includes(type);
}

export function isChoiceType(type: ExerciseType): boolean {
  return CHOICE_TYPES.includes(type);
}

export const EXERCISE_TYPE_LABELS: Record<ExerciseType, string> = {
  multiple_choice: 'Multiple choice',
  predict_output: 'Predict the output',
  missing_code: 'Fill the blank',
  correct_syntax: 'Pick the valid code',
  find_error: 'Find the bug',
  understand_code: 'Understand the code',
  trace_code: 'Trace the code',
  arrange_code: 'Arrange the code',
  complete_code: 'Complete the code',
  debug_code: 'Debug the code',
  write_code: 'Write your code',
  mini_challenge: 'Mini challenge',
  scenario_choice: 'Scenario decision',
  order_steps: 'Order the steps',
  allocate_budget: 'Allocate the budget',
  visual_compare: 'Compare the visuals',
  match_pairs: 'Match the pairs',
  sort_buckets: 'Sort into buckets',
  true_false: 'True or false',
  word_bank: 'Complete the sentence',
  chat_reply: 'Choose your reply',
  swipe_cards: 'Sort the cards',
  spot_the_issue: 'Spot the problem',
  picture_flashcard: 'Picture flashcard',
};

export interface Answer {
  /** Stable answer id - stays correct after any shuffle. */
  id: string;
  text: string;
}

/** Topic taxonomy used by exam blueprints and coverage reporting. */
export type TopicId =
  | 't-syntax'
  | 't-print'
  | 't-comments'
  | 't-variables'
  | 't-types'
  | 't-operators'
  | 't-comparisons'
  | 't-conditions'
  | 't-booleans'
  | 't-loops'
  | 't-lists'
  | 't-functions'
  | 't-debugging'
  | 't-problem-solving'
  | 't-ai-concepts'
  | 't-ai-learning'
  | 't-ai-responsibility'
  | 't-prompting'
  | 't-entrepreneurship'
  | 't-marketing'
  | 't-project-management'
  | 't-customer-service'
  | 't-freelancing'
  | 't-personal-finance'
  | 't-budgeting'
  | 't-banking'
  | 't-credit-debt'
  | 't-investing'
  | 't-graphic-design'
  | 't-photography'
  | 't-video-editing'
  | 't-digital-writing'
  | 't-public-speaking';

export const TOPIC_LABELS: Record<TopicId, string> = {
  't-syntax': 'Program structure',
  't-print': 'Printing and output',
  't-comments': 'Comments',
  't-variables': 'Variables',
  't-types': 'Data types',
  't-operators': 'Operators and arithmetic',
  't-comparisons': 'Comparisons',
  't-conditions': 'Conditions (if / else)',
  't-booleans': 'Boolean logic',
  't-loops': 'Loops',
  't-lists': 'Lists',
  't-functions': 'Functions',
  't-debugging': 'Debugging',
  't-problem-solving': 'Problem solving',
  't-ai-concepts': 'AI concepts',
  't-ai-learning': 'How models learn',
  't-ai-responsibility': 'Using AI responsibly',
  't-prompting': 'Prompting skills',
  't-entrepreneurship': 'Entrepreneurship',
  't-marketing': 'Marketing',
  't-project-management': 'Project management',
  't-customer-service': 'Customer service and sales',
  't-freelancing': 'Freelancing',
  't-personal-finance': 'Personal finance',
  't-budgeting': 'Budgeting and saving',
  't-banking': 'Banking and digital payments',
  't-credit-debt': 'Credit, debt and loans',
  't-investing': 'Investing',
  't-graphic-design': 'Graphic design',
  't-photography': 'Photography',
  't-video-editing': 'Video editing and storytelling',
  't-digital-writing': 'Digital writing',
  't-public-speaking': 'Public speaking',
};

export type Difficulty = 1 | 2 | 3;

export interface BaseQuestion {
  /** Globally unique, stable question id, e.g. "l04-q2" or "l04-x1". */
  id: string;
  courseId: string;
  moduleId: string;
  lessonId: string;
  topicId: TopicId;
  learningObjective: string;
  type: ExerciseType;
  difficulty: Difficulty;
  prompt: string;
  /** Code snippet shown in a code block when applicable. */
  code?: string;
  explanation: string;
  /** XP awarded once for the first correct answer (10-20). */
  xp: number;
  tags?: string[];
  /**
   * ADDITIVE (teach-one-test-one): 0-based learn-card this question belongs
   * to in the interleaved lesson flow. Absent questions are distributed
   * evenly across the lesson's cards automatically (see lessonPlan.ts).
   */
  cardIndex?: number;
}

/** A choice-based question with shuffled-safe stable answer ids. */
export interface ChoiceQuestion extends BaseQuestion {
  type: 'multiple_choice' | 'predict_output' | 'missing_code' | 'correct_syntax' | 'find_error';
  answers: Answer[];
  correctAnswerId: string;
}

/** Tap-to-inspect token annotations for the Understand the Code experience. */
export interface CodeToken {
  /** Exact text shown on the tappable chip. */
  text: string;
  /** Short explanation shown when the learner taps the token. */
  note: string;
  kind: 'variable' | 'value' | 'operator' | 'function' | 'keyword' | 'syntax';
}

export interface UnderstandCodeQuestion extends BaseQuestion {
  type: 'understand_code';
  code: string;
  tokens: CodeToken[];
}

/** One step of a code-tracing walkthrough. */
export interface TraceStep {
  /** 1-based index of the executing line. */
  line: number;
  /** Variable state AFTER this step (variable name -> display value). */
  variables: Record<string, string>;
  /** Accumulated console output after this step. */
  output?: string;
  explanation: string;
}

export interface TraceCodeQuestion extends BaseQuestion {
  type: 'trace_code';
  code: string;
  steps: TraceStep[];
}

export interface ArrangeCodeQuestion extends BaseQuestion {
  type: 'arrange_code';
  /** Correct sequence of code lines. Renderers shuffle for the attempt. */
  blocks: string[];
}

export interface CompleteCodeQuestion extends BaseQuestion {
  type: 'complete_code';
  /** Code containing exactly one "___" blank. */
  code: string;
  /** Accepted answers (whitespace-trimmed, case-insensitive by default). */
  acceptedAnswers: string[];
  /** Optional beginner scaffolding: tappable keywords. */
  hintBank?: string[];
}

export interface DebugCodeQuestion extends BaseQuestion {
  type: 'debug_code';
  /** Buggy code; the learner must first select the broken line. */
  code: string;
  /** 1-based line number of the bug. */
  buggyLine: number;
  /** Replacement options for the broken line (stable ids). */
  fixes: Answer[];
  correctFixId: string;
}

/** A static checklist item for write_code / mini_challenge validation. */
export interface CodeCheck {
  id: string;
  label: string;
  /** Substring or regex source tested against the submitted code. */
  pattern: string;
  /** When true `pattern` is treated as a regular expression. */
  regex?: boolean;
  /** Adds the multiline flag to the regex (per-line anchors). */
  multiline?: boolean;
}

export interface WriteCodeQuestion extends BaseQuestion {
  type: 'write_code';
  starter?: string;
  checks: CodeCheck[];
  sampleSolution: string;
}

export interface MiniChallengeQuestion extends BaseQuestion {
  type: 'mini_challenge';
  starter?: string;
  checks: CodeCheck[];
  sampleSolution: string;
}

/** A realistic decision scenario with a consequence per answer choice. */
export interface ScenarioChoiceQuestion extends BaseQuestion {
  type: 'scenario_choice';
  /** The situation the learner is placed in (rendered in a distinct card). */
  scenario: string;
  /** Optional role label, e.g. "You are the treasurer". */
  role?: string;
  /** Same shape as ChoiceQuestion.answers ({ id, text }). */
  answers: Answer[];
  correctAnswerId: string;
  /** answerId -> consequence text shown after answering. */
  consequences: Record<string, string>;
}

/** Put the steps of a process into the correct order (tap to pick up / drop). */
export interface OrderStepsQuestion extends BaseQuestion {
  type: 'order_steps';
  steps: { id: string; text: string }[];
  /** Step ids in the correct order. */
  correctOrder: string[];
}

/** Distribute a total amount across categories within target ranges. */
export interface AllocateBudgetQuestion extends BaseQuestion {
  type: 'allocate_budget';
  /** Currency symbol shown next to amounts, e.g. "\u20b1". Defaults to "$". */
  currencyLabel?: string;
  /** The exact sum the allocation must land on (within tolerance). */
  total: number;
  /** Allowed |sum - total| deviation (default 0). */
  tolerance?: number;
  categories: { id: string; label: string; min?: number; max?: number }[];
  /** categoryId -> inclusive acceptable range. */
  target: Record<string, [number, number]>;
}

/** Code-drawn visual comparison: pick the better-designed option. */
export interface VisualCompareQuestion extends BaseQuestion {
  type: 'visual_compare';
  /** Exactly two options. */
  options: { id: string; label: string; spec: VisualSpec }[];
  correctAnswerId: string;
}

/** Declarative spec the VisualCompareExercise draws with pure Views (no images). */
export interface VisualSpec {
  layout: 'poster' | 'slide' | 'photo-frame' | 'palette';
  bg: string;
  fg: string;
  accent: string;
  title?: string;
  body?: string;
  alignment?: 'left' | 'center' | 'right';
  /** 1 default; <1 = cramped/small text, >1 = emphasized. */
  bodyScale?: number;
  contrast?: 'low' | 'ok' | 'high';
  /** Simulated image crop quality inside photo-frame layouts. */
  crop?: 'center' | 'edge' | 'cut' | 'tight';
  cluttered?: boolean;
}

export interface MatchPair {
  leftId: string;
  rightId: string;
}
/** Match-pairs exercise: tap a LEFT card, then the matching RIGHT card. */
export interface MatchPairsQuestion {
  id: string;
  courseId: string;
  moduleId: string;
  lessonId: string;
  topicId: TopicId;
  learningObjective?: string;
  type: 'match_pairs';
  difficulty: 1 | 2 | 3;
  prompt: string;
  explanation: string;
  xp: number;
  /** ADDITIVE: 0-based learn card this question belongs to (interleaving). */
  cardIndex?: number;
  /** Left cards (situations/terms). */
  left: Answer[];
  /** Right cards (responses/definitions; same count as left). */
  right: Answer[];
  /** The one correct pairing (bijection over left ids). */
  correctPairs: MatchPair[];
}

/** Sort-into-buckets exercise: tap an item, then the bucket it belongs to. */
export interface SortBucketsQuestion {
  id: string;
  courseId: string;
  moduleId: string;
  lessonId: string;
  topicId: TopicId;
  learningObjective?: string;
  type: 'sort_buckets';
  difficulty: 1 | 2 | 3;
  prompt: string;
  explanation: string;
  xp: number;
  /** ADDITIVE: 0-based learn card this question belongs to (interleaving). */
  cardIndex?: number;
  /** 2-3 labeled buckets. */
  buckets: { id: string; label: string }[];
  /** 4-6 items, each with its correct bucket. */
  items: { id: string; text: string; bucketId: string }[];
}

/**
 * Picture flashcard: a big emoji "cartoon" card with a tap-to-choose word or
 * phrase. Duolingo-style visual vocabulary drill: the learner sees the
 * picture first, then picks the matching term. Same answer semantics as
 * multiple_choice (stable ids, shuffled display order).
 */
export interface PictureFlashcardQuestion extends BaseQuestion {
  type: 'picture_flashcard';
  /** Large emoji rendered as the flashcard picture (1-3 glyphs). */
  emoji: string;
  /** Optional context caption under the picture (NOT the answer). */
  caption?: string;
  /** Soft scene tint behind the picture card. Defaults to 'sky'. */
  scene?: 'mint' | 'lavender' | 'yellow' | 'coral' | 'sky';
  /** 3-4 choices ({ id, text }). */
  answers: Answer[];
  correctAnswerId: string;
}

export type Question =
  | ChoiceQuestion
  | UnderstandCodeQuestion
  | TraceCodeQuestion
  | ArrangeCodeQuestion
  | CompleteCodeQuestion
  | DebugCodeQuestion
  | WriteCodeQuestion
  | MiniChallengeQuestion
  | ScenarioChoiceQuestion
  | OrderStepsQuestion
  | AllocateBudgetQuestion
  | VisualCompareQuestion
  | MatchPairsQuestion
  | SortBucketsQuestion
  | TrueFalseQuestion
  | WordBankQuestion
  | ChatReplyQuestion
  | SwipeCardsQuestion
  | SpotTheIssueQuestion
  | PictureFlashcardQuestion;

/**
 * True/False exercise: a statement card with two big tap targets. The
 * statement lives in `prompt`; grading compares the submitted boolean against
 * `correctAnswer`. Tap-only, keyboard-free, exam pools never contain it.
 */
export interface TrueFalseQuestion extends BaseQuestion {
  type: 'true_false';
  /** The judged statement (True/False). */
  correctAnswer: boolean;
}

/**
 * Word-bank exercise: complete a short sentence by tapping bank chips in
 * order into ONE blank. `sentence` contains exactly one `___` placeholder;
 * `bank` holds the correct words plus distractors; the submission lists the
 * tapped chip ids in order and grading compares against `correctWordIds`.
 */
export interface WordBankQuestion extends BaseQuestion {
  type: 'word_bank';
  /** Sentence template with exactly one `___` blank. */
  sentence: string;
  /** Tap chips (correct words + distractors), 4-6 entries. */
  bank: Answer[];
  /** Bank chip ids that correctly fill the blank, in order (1-3 words). */
  correctWordIds: string[];
}

// ---------------------------------------------------------------------------
// Tap-first conversation / classification / spotting types (additive).
// Lessons only: INTERACTIVE_LESSON_TYPES keeps them out of every exam pool.
// ---------------------------------------------------------------------------

/** One incoming chat bubble (the customer / client / teammate side). */
export interface ChatMessage {
  /** Sender display name shown above the bubble. */
  from: string;
  text: string;
}

/** One graded reply turn: exactly three short options, one correct. */
export interface ChatTurn {
  options: Answer[];
  correctAnswerId: string;
}

/**
 * Chat-reply exercise: a mini conversation with 1-3 incoming bubbles. The
 * learner taps the best reply (turn 1 guides until a workable reply is
 * chosen - wrong picks get a gentle inline nudge and can be re-picked);
 * with an optional second turn, the follow-up pick IS the graded moment.
 * The final submission carries both ids; grading requires every turn to be
 * correct. Fits customer service, freelancing, speaking, writing, PM.
 */
export interface ChatReplyQuestion extends BaseQuestion {
  type: 'chat_reply';
  /** 1-3 incoming bubbles that set up the situation. */
  messages: ChatMessage[];
  /** Turn-1 options (3 short replies). */
  options: Answer[];
  correctAnswerId: string;
  /** Optional second turn, shown after a correct first reply. */
  followUp?: ChatTurn;
  /** Optional one-line consequence per turn-1 option (shown as a nudge). */
  consequences?: Record<string, string>;
}

/**
 * Swipe-cards exercise: 5-6 short statements classified one by one between
 * two always-visible buttons (left/right - True/False, Good/Bad,
 * Needs/Wants...). Every statement's verdict is recorded; the graded
 * submission lists one verdict per card. Buttons are the primary input; the
 * card animates off in the chosen direction as feedback.
 */
export interface SwipeCardsQuestion extends BaseQuestion {
  type: 'swipe_cards';
  /** 5-6 short statements with their correct side. */
  cards: { id: string; text: string; correct: boolean }[];
  /** Label of the LEFT button, e.g. "False" / "Bad" / "Want". */
  leftLabel: string;
  /** Label of the RIGHT button, e.g. "True" / "Good" / "Need". */
  rightLabel: string;
}

/** One tappable fragment of a spot-the-issue message. */
export interface SpotChunk {
  id: string;
  text: string;
  /** True = this chunk is a problem the learner must spot. */
  isIssue: boolean;
}

/**
 * Spot-the-issue exercise: a short message, ad, caption or plan (max 40
 * words) split into tappable chunks flowing as a paragraph. The learner
 * taps every problem part; grading compares the tapped id set with the
 * issue id set (exact match, both directions). Fits scams, ads, writing,
 * designs, budgets.
 */
export interface SpotTheIssueQuestion extends BaseQuestion {
  type: 'spot_the_issue';
  /** 3-6 chunks that together read as one short message. */
  chunks: SpotChunk[];
}

/** What an exercise component hands back to the lesson runner on submit. */
export interface SubmissionPayload {
  /** Chosen answer id (choice questions, debug fixes, visual_compare). */
  answerId?: string;
  /** 1-based selected line (debug questions). */
  selectedLine?: number;
  /** Arranged block indices into question.blocks, in submitted order. */
  arranged?: number[];
  /** Typed text (complete_code, write_code, mini_challenge). */
  typed?: string;
  /** Submitted step ids in order (order_steps). */
  orderedIds?: string[];
  /** categoryId -> allocated amount (allocate_budget). */
  allocation?: Record<string, number>;
  /** Submitted left->right matches (match_pairs; one entry per LEFT id). */
  pairs?: MatchPair[];
  /** itemId -> bucketId placement (sort_buckets). */
  placement?: Record<string, string>;
  /** True/False verdict (true_false). Undefined = not answered. */
  booleanAnswer?: boolean;
  /** Bank chip ids tapped in order, filling the blank (word_bank). */
  wordIds?: string[];
  /** Follow-up turn reply id (chat_reply). Required when the question has a followUp. */
  followUpAnswerId?: string;
  /** One verdict per statement card (swipe_cards; exactly one entry per card). */
  cardVerdicts?: { cardId: string; verdict: boolean }[];
  /** Tapped problem-chunk ids (spot_the_issue). */
  chunkIds?: string[];
}

export interface AnswerCheckResult {
  correct: boolean;
  /** Human readable correct answer for the feedback sheet. */
  correctAnswerText: string;
}

// ---------------------------------------------------------------------------
// Course model
// ---------------------------------------------------------------------------

export type ModuleAccent = 'blue' | 'lavender' | 'mint';

export interface BlueprintItem {
  topicId: TopicId;
  count: number;
  /** Preferred exercise types for this coverage slice (best effort). */
  types?: ExerciseType[];
}

export interface ExamBlueprint {
  /** Total questions across all blueprint items. */
  questionCount: number;
  /** Exam duration in minutes (0 or omitted = untimed). */
  durationMinutes: number;
  /** Pass percentage (0-100). */
  passScore: number;
  /** One-time XP bonus for the first passing attempt (module exams). */
  passBonusXp?: number;
  blueprint: BlueprintItem[];
}

export interface CourseModule {
  id: string;
  title: string;
  description: string;
  accent: ModuleAccent;
  /** Ordered lesson ids belonging to this module. */
  lessons: string[];
  objectives?: string[];
  /** Formal module examination configuration. */
  exam?: ExamBlueprint;
}

export interface LessonIntro {
  body: string;
  code?: string;
  output?: string;
  /**
   * Duolingo-style learn cards (3-4). ADDITIVE field: when present the lesson
   * intro renders as a one-card-per-screen flow; when absent the classic
   * `body` paragraph renders exactly as before. Kept in sync by the course
   * validator (word limits + icon whitelist).
   */
  cards?: LessonIntroCard[];
}

/** One learn card: one idea, one or two short sentences, optional visual. */
export interface LessonIntroCard {
  /** Card text - max 28 words (one or two short sentences). */
  text: string;
  /** Ionicons name; must be in the LESSON_CARD_ICONS whitelist. */
  icon?: LessonCardIcon;
  /** Optional concrete example, max 14 words. */
  example?: string;
  /**
   * Optional small illustration that TEACHES the card's idea visually
   * (ADDITIVE field: cards without it render exactly as before, and the
   * validator word-limits every label so visuals stay glanceable).
   */
  visual?: LessonCardVisual;
}

/**
 * Optional learn-card illustration data. Every variant is rendered with
 * plain themed Views (offline-first, no remote assets, no new dependencies).
 * Labels are short by design — the diagram replaces prose, not duplicates it.
 */
export type LessonCardVisual =
  | {
      /** Connected step-by-step flow (2-4 steps, e.g. how a program runs). */
      kind: 'steps';
      steps: { label: string }[];
    }
  | {
      /** Before/after comparison (e.g. cluttered vs clear design). */
      kind: 'compare';
      beforeLabel: string;
      afterLabel: string;
      beforeNote?: string;
      afterNote?: string;
    }
  | {
      /** Sequence blocks read left-to-right (e.g. an editing timeline). */
      kind: 'timeline';
      blocks: { label: string }[];
    }
  | {
      /** Small classified board: 2-3 groups with tiny items (e.g. folders). */
      kind: 'board';
      groups: { label: string; items: string[] }[];
    };

/**
 * Whitelist of Ionicons names allowed on learn cards. Validated against the
 * actual glyph map (tools/validate-courses.mjs + the generated check below)
 * so a typo can never crash the lesson intro.
 */
export const LESSON_CARD_ICONS = [
  'book', 'school', 'bulb', 'options', 'cash', 'time', 'pulse', 'people',
  'pricetag', 'cart', 'chatbubbles', 'briefcase', 'calculator', 'pie-chart',
  'wallet', 'card', 'stats-chart', 'home', 'business', 'create', 'image',
  'camera', 'videocam', 'document-text', 'megaphone', 'mic', 'layers',
  'color-palette', 'flash', 'checkmark-circle', 'help-circle',
  'information-circle', 'star', 'trophy', 'flag', 'map', 'compass', 'key',
  'lock-open', 'rocket', 'thumbs-up', 'hand-left', 'git-branch', 'repeat',
  'swap-horizontal', 'funnel', 'list', 'grid', 'cloud', 'globe',
  'shield-checkmark', 'cube', 'build', 'hardware-chip', 'code-slash',
  'terminal', 'search', 'speedometer', 'trending-up', 'trending-down',
  'alert-circle', 'close-circle', 'calendar', 'person', 'ribbon', 'medal',
  'sparkles', 'gift', 'heart', 'planet', 'scale', 'timer', 'eye',
  'chatbox', 'clipboard', 'pencil', 'location', 'albums', 'archive',
] as const;

export type LessonCardIcon = (typeof LESSON_CARD_ICONS)[number];

export interface Lesson {
  id: string;
  moduleId: string;
  title: string;
  subtitle: string;
  intro: LessonIntro;
  objectives?: string[];
  questions: Question[];
}

export type CourseDifficulty = 'beginner' | 'intermediate' | 'advanced';

export interface CourseExamConfig extends ExamBlueprint {
  /** One-time XP bonus for the first passing course exam attempt. */
  passBonusXp: number;
}

export interface Course {
  id: string;
  title: string;
  language: string;
  description: string;
  difficulty: CourseDifficulty;
  /**
   * Optional 1..5 star difficulty shown on cards/detail. Additive field:
   * when absent, UI falls back to the difficulty word alone. Explicit
   * values exist for every bundled course (validator-checked).
   */
  difficultyStars?: number;
  /** Whether the course can be studied (false = placeholder only). */
  available: boolean;
  accent: ModuleAccent;
  objectives: string[];
  modules: CourseModule[];
  lessons: Lesson[];
  /** Comprehensive final examination configuration. */
  courseExam?: CourseExamConfig;
}

// ---------------------------------------------------------------------------
// Course catalog
// ---------------------------------------------------------------------------

/** Read-only unit plan shown in the preview of a coming-soon course. */
export interface PlannedUnitMeta {
  title: string;
  description: string;
  /** Planned lesson titles (descriptions arrive with the playable content). */
  lessons: string[];
}

export interface CatalogEntry {
  id: string;
  title: string;
  language: string;
  difficulty: CourseDifficulty;
  /** Optional 1..5 star difficulty (mirrors the course JSON; validated). */
  difficultyStars?: number;
  description: string;
  /** Whether the course can be studied right now. */
  available: boolean;
  accent: ModuleAccent;
  /** Ionicons name for the catalog card. */
  icon: string;
  /** Browse category used to group the Courses catalog (e.g. "Programming"). */
  category?: string;
  /**
   * Lightweight lesson-count metadata for the optimized catalog view. Lets
   * category tiles, course cards and progress summaries render accurate
   * totals WITHOUT instantiating the full course (lazy loader architecture).
   * Kept in sync with the bundled course JSON by tools/validate-courses.mjs.
   */
  lessonCount?: number;
  /** Short label for the planned release, e.g. "In development". */
  statusNote?: string;
  /** Planned unit outline for coming-soon previews (metadata only). */
  plannedUnits?: PlannedUnitMeta[];
}

// ---------------------------------------------------------------------------
// Lesson sessions
// ---------------------------------------------------------------------------

/** Outcome of one submitted question inside a lesson attempt. */
export interface AttemptOutcome {
  questionId: string;
  correct: boolean;
  /** Raw submission (answer id, typed text, arrangement...). */
  payload: SubmissionPayload;
}

/** Persisted payload of an in-flight lesson attempt (resume support). */
export interface LessonSessionState {
  seed: number;
  courseId: string;
  lessonId: string;
  /** Stored question order for attempt consistency. */
  questionIds: string[];
  /** Stored choice order per question (shuffled answer ids). */
  choiceOrder: Record<string, string[]>;
  startedAt: string;
  index: number;
  xpEarned: number;
  /** First-attempt results per submitted question. */
  outcomes: Record<string, { correct: boolean; payload: SubmissionPayload }>;
  /**
   * ADDITIVE (teach-one-test-one): position in the interleaved card/exercise
   * plan (see lessonPlan.ts). Legacy sessions without it derive the position
   * from `index` on resume.
   */
  planPos?: number;
  /**
   * ADDITIVE: consecutive correct first-tries in this attempt (visual combo
   * only - it never affects rewards). Legacy sessions without it start at 0.
   */
  combo?: number;
}

/** Persisted payload of an in-flight mistake-correction session. */
export interface FixSessionState {
  seed: number;
  courseId: string;
  lessonId: string;
  /** Only the questions answered incorrectly in the original attempt. */
  questionIds: string[];
  choiceOrder: Record<string, string[]>;
  index: number;
  /** questionId -> corrected successfully? */
  results: Record<string, boolean>;
  /**
   * Optional questionId -> final submission recorded during fix passes
   * (used for answer summaries in the results review). Older saved sessions
   * may not carry it; resume stays backward compatible.
   */
  payloads?: Record<string, SubmissionPayload>;
  startedAt: string;
}

// ---------------------------------------------------------------------------
// Examinations
// ---------------------------------------------------------------------------

export type ExamKind = 'module' | 'course' | 'diagnostic';

/** A freshly generated, randomized exam form. */
export interface ExamForm {
  seed: number;
  examId: string;
  kind: ExamKind;
  courseId: string;
  moduleId?: string;
  /** Question ids in the stored attempt order. */
  questionIds: string[];
  /** Stored choice order per question. */
  choiceOrder: Record<string, string[]>;
  /** Coverage warnings when the bank could not fully satisfy the blueprint. */
  coverageGaps: string[];
}

export interface ExamAnswerRecord {
  answerId?: string;
  selectedLine?: number;
  arranged?: number[];
  typed?: string;
  correct: boolean;
}

/** Persisted payload of an in-flight exam attempt (resume support). */
export interface ExamSessionState {
  attemptId: number;
  form: ExamForm;
  index: number;
  answers: Record<string, ExamAnswerRecord>;
  flagged: string[];
  startedAt: string;
  durationSec: number;
}

export interface ExamTopicBreakdown {
  topicId: TopicId;
  label: string;
  total: number;
  correct: number;
}

export interface ExamResult {
  attemptId: number;
  examId: string;
  kind: ExamKind;
  courseId: string;
  moduleId?: string;
  score: number;
  passed: boolean;
  passScore: number;
  correctCount: number;
  total: number;
  durationSec: number;
  breakdown: ExamTopicBreakdown[];
  xpBonus: number;
  /** Wrongly answered question ids, for review / fix mistakes. */
  wrongQuestionIds: string[];
}

// ---------------------------------------------------------------------------
// Progress state
// ---------------------------------------------------------------------------

export type LessonStatus =
  | 'locked'
  | 'available'
  | 'in_progress'
  | 'completed'
  | 'tested_out'
  | 'mastered';

export interface CourseProgressState {
  courseId: string;
  /** XP earned inside this course only. */
  xp: number;
  completedLessonIds: string[];
  completedQuestionIds: string[];
  /** Scopes passed via Jump Ahead diagnostics (not ordinary completions). */
  testedOut: { scopeType: 'lesson' | 'module'; scopeId: string }[];
  /** examId -> best score + attempt count. */
  exams: Record<string, { best: number; latest: number; attempts: number; passed: boolean }>;
  /** Accumulated active learning seconds inside this course. */
  timeSpentSec: number;
  lastActivityAt: string | null;
}

export interface DailyXpPoint {
  date: string;
  xp: number;
}

export interface RecentActivityItem {
  kind: 'lesson' | 'module_exam' | 'course_exam' | 'diagnostic';
  refId: string;
  title: string;
  score: number | null;
  at: string;
}

/** Snapshot of persisted progress exposed to all screens. */
export interface AppState {
  totalXp: number;
  streak: number;
  /** Local device date (YYYY-MM-DD) of the last XP-earning session. */
  lastLearnDate: string | null;
  todayXp: number;
  dailyGoalXp: number;
  selectedCompanion: CompanionId;
  /** Last course/lesson the learner was active in (continue-first Home). */
  lastCourseId: string | null;
  lastLessonId: string | null;
  achievements: UnlockedAchievement[];
  /** XP earned per day for the last 7 days (oldest first). */
  week: DailyXpPoint[];
  courses: Record<string, CourseProgressState>;
  /** Whether the first-launch landing tutorial has been completed. */
  tutorialDone: boolean;
}

export interface LessonFinishSummary {
  /** XP earned from first-attempt correct answers (already committed). */
  questionXp: number;
  /** First-completion bonus for this lesson. */
  lessonBonus: number;
  /** First-completion bonus for finishing a whole module. */
  moduleBonus: number;
  totalAwarded: number;
  newAchievements: AchievementDef[];
  newCompanions: CompanionInfo[];
  courseCompleted: boolean;
}

// ---------------------------------------------------------------------------
// Companions
// ---------------------------------------------------------------------------

export type CompanionId = 'nimbus' | 'mochi' | 'ember' | 'moss' | 'orbit';

export type SpriteState = 'idle' | 'happy' | 'confused' | 'celebrate';

export type CompanionAccent = 'blue' | 'lavender' | 'mint' | 'yellow' | 'coral';

export interface CompanionInfo {
  id: CompanionId;
  name: string;
  role: string;
  personality: string;
  /** Human readable unlock requirement (used when locked). */
  unlockHint: string;
  accent: CompanionAccent;
}

// ---------------------------------------------------------------------------
// Gamification
// ---------------------------------------------------------------------------

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  /** Short human readable requirement. */
  requirement: string;
  /** Ionicons name used for the medal icon. */
  icon: string;
  accent: 'blue' | 'lavender' | 'mint' | 'yellow' | 'coral';
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: string;
}

// ---------------------------------------------------------------------------
// Audio preferences
// ---------------------------------------------------------------------------

export interface AudioPrefs {
  bgmEnabled: boolean;
  bgmVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
  masterMuted: boolean;
  /** Companion species voices (synthesized cries/purrs), additive since phase 6a. */
  companionVoiceEnabled: boolean;
  /**
   * ADDITIVE: short vibration feedback on answers/celebrations (expo-haptics).
   * Default ON; independent of the audio mute switch.
   */
  hapticsEnabled: boolean;
  /**
   * ADDITIVE: tone down celebrations (no particle bursts, no shake, no XP
   * pop animation). Default OFF. System reduced motion always applies too.
   */
  celebrationsReduced: boolean;
}

export const AUDIO_DEFAULTS: AudioPrefs = {
  bgmEnabled: true,
  bgmVolume: 0.15,
  sfxEnabled: true,
  sfxVolume: 0.6,
  masterMuted: false,
  companionVoiceEnabled: true,
  hapticsEnabled: true,
  celebrationsReduced: false,
};
