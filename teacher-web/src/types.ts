/** Shared row types mirroring the Supabase backend schema. */

export type Profile = {
  id: string;
  role: 'student' | 'teacher';
  display_name: string;
  created_at: string;
};

export type Course = {
  id: string;
  title: string;
  language: string;
  difficulty: string;
  description: string;
  is_available: boolean;
  lesson_count: number;
  created_at: string;
};

export type LessonAttempt = {
  id: string;
  student_id: string;
  course_id: string;
  lesson_id: string;
  started_at: string;
  finished_at: string | null;
  duration_sec: number;
  submitted: boolean;
  first_correct: number;
  total: number;
  accuracy: number;
  xp_earned: number;
  mistakes: string[];
  corrected: number;
  created_at: string;
};

export type ExamAttempt = {
  id: string;
  student_id: string;
  course_id: string;
  exam_id: string;
  kind: 'module' | 'course' | 'jump_ahead';
  seed: string;
  question_ids: string[];
  started_at: string;
  finished_at: string | null;
  duration_sec: number;
  answers: Record<string, unknown>;
  score: number;
  passed: boolean;
  submitted: boolean;
  created_at: string;
};

/**
 * PostgREST embedding shape: when querying attempt rows with
 * `student:profiles(display_name)` the foreign-key join resolves into this
 * nested object. Role checks and RLS stay untouched on the backend.
 */
export type LessonAttemptWithStudent = LessonAttempt & {
  student?: { display_name: string } | null;
};

export type ExamAttemptWithStudent = ExamAttempt & {
  student?: { display_name: string } | null;
};

// ---------------------------------------------------------------------------
// Games + assignments contract (supabase/migrations/00002). Column names and
// enum values mirror the backend exactly; join_code is deliberately absent
// because no client select can read it (codes come from RPCs only).
// ---------------------------------------------------------------------------

export type GameStatus = 'draft' | 'active' | 'paused' | 'archived';

/** public: listed in Player discovery while active. private: join code only. */
export type GameVisibility = 'public' | 'private';

export type Game = {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  status: GameStatus;
  visibility: GameVisibility;
  max_players: number | null;
  created_at: string;
  updated_at: string;
};

export type GameMemberRow = {
  id: string;
  game_id: string;
  player_id: string;
  status: 'active' | 'removed';
  joined_at: string;
  left_at: string | null;
};

export type TargetType = 'lesson' | 'module_exam' | 'course_exam';

export type AssignmentStatus = 'draft' | 'published' | 'archived';

export type GameAssignment = {
  id: string;
  game_id: string;
  course_id: string;
  target_type: TargetType;
  target_id: string;
  title: string;
  instructions: string;
  status: AssignmentStatus;
  start_at: string | null;
  due_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type AssignmentSubmission = {
  id: string;
  assignment_id: string;
  student_id: string;
  status: 'completed';
  source_type: 'lesson' | 'exam';
  source_attempt_id: string | null;
  completed_at: string;
};

export type GameMasterInvite = {
  id: string;
  code: string;
  created_by: string;
  email: string | null;
  max_uses: number;
  use_count: number;
  expires_at: string;
  used_by: string | null;
  used_at: string | null;
  created_at: string;
};

// ---------------------------------------------------------------------------
// PostgREST embedding shapes used by the new pages.
// ---------------------------------------------------------------------------

/** game_members embed: `player:profiles(display_name)`. */
export type GameMemberWithPlayer = GameMemberRow & {
  player?: { display_name: string } | null;
};

/** game_members embed for a Player profile: `game:games(id, name, status)`. */
export type PlayerGameMembership = GameMemberRow & {
  game?: { id: string; name: string; status: GameStatus } | null;
};

/** game_courses embed: `course:courses(id, title)`. */
export type GameCourseRow = {
  game_id: string;
  course_id: string;
  course?: { id: string; title: string } | null;
};

/** game_assignments embed: `game:games(id, name)`. */
export type AssignmentWithGame = GameAssignment & {
  game?: { id: string; name: string } | null;
};

/** assignment_submissions embed: `assignment:game_assignments(...)`. */
export type SubmissionWithAssignment = AssignmentSubmission & {
  assignment?: {
    title: string;
    course_id: string;
    target_type: TargetType;
    due_at: string | null;
  } | null;
};
