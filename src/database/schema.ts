/** SQLite table definitions and first-run seeds for Kodumi. */

export const TABLES = {
  profile: `
    CREATE TABLE IF NOT EXISTS profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      total_xp INTEGER NOT NULL DEFAULT 0,
      streak INTEGER NOT NULL DEFAULT 0,
      last_learn_date TEXT,
      selected_companion TEXT NOT NULL DEFAULT 'nimbus',
      daily_goal_xp INTEGER NOT NULL DEFAULT 30,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `,
  daily_progress: `
    CREATE TABLE IF NOT EXISTS daily_progress (
      date TEXT PRIMARY KEY,
      xp INTEGER NOT NULL DEFAULT 0,
      lessons_done INTEGER NOT NULL DEFAULT 0
    )
  `,
  completed_questions: `
    CREATE TABLE IF NOT EXISTS completed_questions (
      question_id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL,
      completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `,
  completed_lessons: `
    CREATE TABLE IF NOT EXISTS completed_lessons (
      lesson_id TEXT PRIMARY KEY,
      module_id TEXT NOT NULL,
      xp_earned INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      total_questions INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `,
  granted_bonuses: `
    CREATE TABLE IF NOT EXISTS granted_bonuses (
      bonus_id TEXT PRIMARY KEY,
      granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `,
  achievements: `
    CREATE TABLE IF NOT EXISTS achievements (
      achievement_id TEXT PRIMARY KEY,
      unlocked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `,
  settings: `
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `,
};

/** Statements executed once on a fresh database (version 1). */
export const SEED_STATEMENTS = [`
  INSERT OR IGNORE INTO profile (id) VALUES (1)
`];

// ---------------------------------------------------------------------------
// Version 2: multi-course progress, attempts, exams, test-out and sessions.
// New columns are added with ALTER TABLE so every existing row is preserved.
// ---------------------------------------------------------------------------
export const V2_STATEMENTS = [
  `ALTER TABLE profile ADD COLUMN last_course_id TEXT`,
  `ALTER TABLE profile ADD COLUMN last_lesson_id TEXT`,
  `ALTER TABLE completed_lessons ADD COLUMN course_id TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE completed_questions ADD COLUMN course_id TEXT NOT NULL DEFAULT ''`,

  `CREATE TABLE IF NOT EXISTS course_progress (
      course_id TEXT PRIMARY KEY,
      xp INTEGER NOT NULL DEFAULT 0,
      time_spent_sec INTEGER NOT NULL DEFAULT 0,
      last_activity_at TEXT
    )`,

  `CREATE TABLE IF NOT EXISTS lesson_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      submitted INTEGER NOT NULL DEFAULT 0,
      first_correct INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL DEFAULT 0,
      accuracy REAL NOT NULL DEFAULT 0,
      xp_earned INTEGER NOT NULL DEFAULT 0,
      mistakes_json TEXT NOT NULL DEFAULT '[]',
      corrected INTEGER NOT NULL DEFAULT 0
    )`,

  `CREATE TABLE IF NOT EXISTS exam_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      exam_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      seed TEXT NOT NULL,
      question_ids TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      answers TEXT NOT NULL DEFAULT '{}',
      score REAL NOT NULL DEFAULT 0,
      passed INTEGER NOT NULL DEFAULT 0,
      submitted INTEGER NOT NULL DEFAULT 0
    )`,

  `CREATE TABLE IF NOT EXISTS test_out_records (
      course_id TEXT NOT NULL,
      scope_type TEXT NOT NULL,
      scope_id TEXT NOT NULL,
      score REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (course_id, scope_type, scope_id)
    )`,

  `CREATE TABLE IF NOT EXISTS active_sessions (
      key TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,

  // ---- backfills: migrate existing Python progress to the permanent course id
  `UPDATE completed_lessons SET course_id = 'python-foundations' WHERE course_id = ''`,
  `UPDATE completed_questions SET course_id = 'python-foundations' WHERE course_id = ''`,

  `INSERT INTO course_progress (course_id, xp, last_activity_at)
     SELECT 'python-foundations', COALESCE(SUM(xp_earned), 0), MAX(completed_at)
     FROM completed_lessons`,

  // Re-scope legacy one-time bonus ids to the composite course-scoped format.
  `UPDATE granted_bonuses
     SET bonus_id = 'lesson:python-foundations:' || substr(bonus_id, 8)
     WHERE bonus_id LIKE 'lesson:%'`,
  `UPDATE granted_bonuses
     SET bonus_id = 'module:python-foundations:' || substr(bonus_id, 8)
     WHERE bonus_id LIKE 'module:%'`,

  // Point "continue learning" at the most recent completed lesson (if any).
  `UPDATE profile
     SET last_course_id = 'python-foundations',
         last_lesson_id = (SELECT lesson_id FROM completed_lessons ORDER BY completed_at DESC LIMIT 1)
     WHERE id = 1`,

  // Audio preference defaults (user changes are stored in the same table).
  `INSERT OR IGNORE INTO settings (key, value) VALUES ('audio_bgm_enabled', '1')`,
  `INSERT OR IGNORE INTO settings (key, value) VALUES ('audio_bgm_volume', '0.15')`,
  `INSERT OR IGNORE INTO settings (key, value) VALUES ('audio_sfx_enabled', '1')`,
  `INSERT OR IGNORE INTO settings (key, value) VALUES ('audio_sfx_volume', '0.6')`,
  `INSERT OR IGNORE INTO settings (key, value) VALUES ('audio_master_muted', '0')`,
];

// ---------------------------------------------------------------------------
// Version 3: cloud sync groundwork. Stable client event ids on submitted
// attempts (idempotency keys that survive retries) plus a durable outbox
// queue. Existing rows are preserved; the new columns stay NULL until the
// attempt is submitted, then receive one permanent id.
// ---------------------------------------------------------------------------
export const V3_STATEMENTS = [
  `ALTER TABLE lesson_attempts ADD COLUMN client_event_id TEXT`,
  `ALTER TABLE exam_attempts ADD COLUMN client_event_id TEXT`,

  `CREATE UNIQUE INDEX IF NOT EXISTS lesson_attempts_client_event_idx
     ON lesson_attempts (client_event_id) WHERE client_event_id IS NOT NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS exam_attempts_client_event_idx
     ON exam_attempts (client_event_id) WHERE client_event_id IS NOT NULL`,

  `CREATE TABLE IF NOT EXISTS sync_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL CHECK (event_type IN ('lesson_attempt', 'exam_attempt')),
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'synced', 'error')),
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,

  `CREATE INDEX IF NOT EXISTS sync_outbox_status_idx ON sync_outbox (status, id)`,

  // Cloud sync bookkeeping (user-visible timestamps live in settings too).
  `INSERT OR IGNORE INTO settings (key, value) VALUES ('last_sync_at', '')`,
];

// ---------------------------------------------------------------------------
// Version 4: Game Master custom courses.
//   1. completed_lessons / completed_questions get course-scoped primary keys
//      ((course_id, lesson_id) / (course_id, question_id)). Bundled catalog
//      courses already use unique lesson/question ids, but custom JSON
//      courses authored by different Game Masters legitimately reuse ids
//      like "lesson-1" - with the old single-column primary keys two custom
//      courses would overwrite each other's progress. The rebuild copies
//      every existing row verbatim (nothing is dropped or reset).
//   2. custom_courses_cache stores fetched Game Master custom course JSON so
//      previously synchronized content stays playable offline.
// ---------------------------------------------------------------------------
export const V4_STATEMENTS = [
  // -- completed_lessons: rebuild with composite primary key
  `CREATE TABLE completed_lessons_v4 (
      lesson_id TEXT NOT NULL,
      module_id TEXT NOT NULL,
      course_id TEXT NOT NULL DEFAULT '',
      xp_earned INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      total_questions INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (course_id, lesson_id)
    )`,
  `INSERT OR IGNORE INTO completed_lessons_v4
      (lesson_id, module_id, course_id, xp_earned, correct_count, total_questions, completed_at)
    SELECT lesson_id, module_id, COALESCE(NULLIF(course_id, ''), 'python-foundations'),
           xp_earned, correct_count, total_questions, completed_at
    FROM completed_lessons`,
  `DROP TABLE completed_lessons`,
  `ALTER TABLE completed_lessons_v4 RENAME TO completed_lessons`,
  `CREATE INDEX IF NOT EXISTS completed_lessons_course_idx ON completed_lessons (course_id)`,

  // -- completed_questions: rebuild with composite primary key
  `CREATE TABLE completed_questions_v4 (
      question_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      course_id TEXT NOT NULL DEFAULT '',
      completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (course_id, question_id)
    )`,
  `INSERT OR IGNORE INTO completed_questions_v4
      (question_id, lesson_id, course_id, completed_at)
    SELECT question_id, lesson_id, COALESCE(NULLIF(course_id, ''), 'python-foundations'), completed_at
    FROM completed_questions`,
  `DROP TABLE completed_questions`,
  `ALTER TABLE completed_questions_v4 RENAME TO completed_questions`,
  `CREATE INDEX IF NOT EXISTS completed_questions_course_idx ON completed_questions (course_id)`,

  // -- offline cache for Game Master custom course content
  `CREATE TABLE IF NOT EXISTS custom_courses_cache (
      course_id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT '',
      fetched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
];

// ---------------------------------------------------------------------------
// Version 5: Market prototype state. A separate key/value store for the
// Inkbits wallet, companion inventory, listings and unlocked courses, keyed
// by account scope (signed-in user id or 'guest') so accounts never leak
// into each other. Existing learning-progress tables are untouched; nothing
// from this table participates in cloud sync.
// ---------------------------------------------------------------------------
export const V5_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS market_state (
      scope TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
];

// ---------------------------------------------------------------------------
// Version 6: Companion care state (Pou-style care room). A separate additive
// key/value store for the equipped companion's needs/growth and the daily
// care routine, keyed by account scope (signed-in user id or 'guest') with
// the same never-leak pattern as market_state. Nothing here participates in
// cloud sync and no existing table is touched.
// ---------------------------------------------------------------------------
export const V6_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS care_state (
      scope TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
];

// ---------------------------------------------------------------------------
// Version 7: Leitner review queue (Practice). One row per (account scope,
// course, exercise) the learner has missed in a lesson. Wrong first answers
// land in box 1 (due immediately); a correct answer in a Practice session
// promotes the row one box up, with the box deciding the next due date.
// Additive only - no existing table is touched and nothing here syncs.
// ---------------------------------------------------------------------------
export const V7_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS review_items (
      scope TEXT NOT NULL,
      course_id TEXT NOT NULL,
      exercise_id TEXT NOT NULL,
      box INTEGER NOT NULL DEFAULT 1,
      due_at TEXT NOT NULL,
      last_result TEXT NOT NULL DEFAULT 'wrong',
      misses INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (scope, course_id, exercise_id)
    )`,
  `CREATE INDEX IF NOT EXISTS idx_review_items_due
      ON review_items (scope, course_id, due_at)`,
];
