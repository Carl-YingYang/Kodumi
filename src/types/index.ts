/**
 * Shared application types: learning content, companions and gamification state.
 */

// ---------------------------------------------------------------------------
// Learning content (mirrors data/python-lessons.json)
// ---------------------------------------------------------------------------

export type ExerciseType =
  | 'multiple_choice'
  | 'predict_output'
  | 'missing_code'
  | 'correct_syntax'
  | 'find_error';

export interface Question {
  /** Globally unique question id, e.g. "l02-q3". */
  id: string;
  /** Id of the lesson this question belongs to. */
  lessonId: string;
  type: ExerciseType;
  prompt: string;
  /** Optional Python snippet shown in a code block. */
  code?: string;
  /** 3-5 answer choices. */
  choices: string[];
  /** Zero-based index of the correct choice. */
  correctIndex: number;
  /** Shown after answering; explains why the correct answer is right. */
  explanation: string;
  /** XP awarded for answering correctly for the first time (5-20). */
  xp: number;
}

export interface LessonIntro {
  /** Short, friendly explanation of the concept (2-4 sentences). */
  body: string;
  /** Optional tiny example snippet shown before the exercises. */
  code?: string;
  /** Optional expected output of the example snippet. */
  output?: string;
}

export interface Lesson {
  id: string;
  moduleId: string;
  title: string;
  subtitle: string;
  intro: LessonIntro;
  questions: Question[];
}

export type ModuleAccent = 'blue' | 'lavender' | 'mint';

export interface CourseModule {
  id: string;
  title: string;
  description: string;
  accent: ModuleAccent;
  /** Ordered lesson ids belonging to this module. */
  lessons: string[];
}

export interface Course {
  id: string;
  title: string;
  language: string;
  description: string;
  modules: CourseModule[];
  lessons: Lesson[];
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
// Gamification state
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

export interface DailyXpPoint {
  date: string;
  xp: number;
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
  completedLessonIds: string[];
  completedQuestionIds: string[];
  achievements: UnlockedAchievement[];
  /** XP earned per day for the last 7 days (oldest first). */
  week: DailyXpPoint[];
}

export interface FinishLessonResult {
  /** XP earned from questions during this session (already committed). */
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
