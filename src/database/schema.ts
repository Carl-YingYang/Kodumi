/** SQLite table definitions and first-run seeds for CodeQuest. */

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

/** Statements executed once on a fresh database. */
export const SEED_STATEMENTS = [`
  INSERT OR IGNORE INTO profile (id) VALUES (1)
`];
