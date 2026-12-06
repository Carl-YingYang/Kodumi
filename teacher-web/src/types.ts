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
