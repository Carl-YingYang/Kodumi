import type { SQLiteDatabase } from "expo-sqlite";

import type { ThemeMode } from "@/constants/theme";
import {
    AppState,
    AUDIO_DEFAULTS,
    AudioPrefs,
    CompanionId,
    CourseProgressState,
    ExamKind,
    RecentActivityItem,
} from "@/types";
import { addDays, lastNDays, localDateStr } from "@/utils/date";
import { getDb } from "./database";

const PERMANENT_PYTHON_COURSE = "python-foundations";

interface ProfileRow {
  total_xp: number;
  streak: number;
  last_learn_date: string | null;
  selected_companion: string;
  daily_goal_xp: number;
  last_course_id: string | null;
  last_lesson_id: string | null;
}

interface ExamAttemptRow {
  id: number;
  course_id: string;
  exam_id: string;
  kind: string;
  score: number;
  passed: number;
  submitted: number;
  started_at: string;
}

/** Loads the full progress snapshot exposed to all screens. */
export async function loadState(): Promise<AppState> {
  const db = getDb();
  const profile = await db.getFirstAsync<ProfileRow>(
    `SELECT total_xp, streak, last_learn_date, selected_companion, daily_goal_xp,
            last_course_id, last_lesson_id
     FROM profile WHERE id = 1`,
  );
  if (!profile) throw new Error("Profile row missing");

  const today = localDateStr();
  const week = await db.getAllAsync<{ date: string; xp: number }>(
    "SELECT date, xp FROM daily_progress WHERE date >= ? ORDER BY date ASC",
    [addDays(today, -6)],
  );
  const achievements = await db.getAllAsync<{
    achievement_id: string;
    unlocked_at: string;
  }>("SELECT achievement_id, unlocked_at FROM achievements");

  const tutorialDone = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'tutorial_done'",
  );

  // Course-scoped progress
  const courseRows = await db.getAllAsync<{
    course_id: string;
    xp: number;
    time_spent_sec: number;
    last_activity_at: string | null;
  }>(
    "SELECT course_id, xp, time_spent_sec, last_activity_at FROM course_progress",
  );
  const lessons = await db.getAllAsync<{
    course_id: string;
    lesson_id: string;
  }>("SELECT course_id, lesson_id FROM completed_lessons");
  const questions = await db.getAllAsync<{
    course_id: string;
    question_id: string;
  }>("SELECT course_id, question_id FROM completed_questions");
  const testOut = await db.getAllAsync<{
    course_id: string;
    scope_type: string;
    scope_id: string;
  }>("SELECT course_id, scope_type, scope_id FROM test_out_records");
  const examRows = await db.getAllAsync<ExamAttemptRow>(
    "SELECT id, course_id, exam_id, kind, score, passed, submitted, started_at FROM exam_attempts WHERE submitted = 1",
  );
  const timeRows = await db.getAllAsync<{ course_id: string; sec: number }>(
    `SELECT course_id, SUM(duration_sec) as sec FROM lesson_attempts GROUP BY course_id`,
  );
  const examTimeRows = await db.getAllAsync<{ course_id: string; sec: number }>(
    `SELECT course_id, SUM(duration_sec) as sec FROM exam_attempts WHERE submitted = 1 GROUP BY course_id`,
  );

  const weekMap = new Map(week.map((w) => [w.date, w.xp]));
  const streakAlive =
    profile.last_learn_date === today ||
    profile.last_learn_date === addDays(today, -1);
  const knownCompanions: CompanionId[] = [
    "nimbus",
    "mochi",
    "ember",
    "moss",
    "orbit",
  ];
  const selected = knownCompanions.includes(
    profile.selected_companion as CompanionId,
  )
    ? (profile.selected_companion as CompanionId)
    : "nimbus";

  // Assemble per-course progress, seeded with the permanent Python course so a
  // fresh install still shows the course library correctly.
  const courses: Record<string, CourseProgressState> = {};
  const ensureCourse = (courseId: string): CourseProgressState => {
    if (!courses[courseId]) {
      courses[courseId] = {
        courseId,
        xp: 0,
        completedLessonIds: [],
        completedQuestionIds: [],
        testedOut: [],
        exams: {},
        timeSpentSec: 0,
        lastActivityAt: null,
      };
    }
    return courses[courseId];
  };
  ensureCourse(PERMANENT_PYTHON_COURSE);

  for (const row of courseRows) {
    const c = ensureCourse(row.course_id);
    c.xp = row.xp;
    c.timeSpentSec = row.time_spent_sec ?? 0;
    c.lastActivityAt = row.last_activity_at;
  }
  for (const row of lessons)
    ensureCourse(row.course_id).completedLessonIds.push(row.lesson_id);
  for (const row of questions)
    ensureCourse(row.course_id).completedQuestionIds.push(row.question_id);
  for (const row of testOut) {
    ensureCourse(row.course_id).testedOut.push({
      scopeType: row.scope_type === "module" ? "module" : "lesson",
      scopeId: row.scope_id,
    });
  }
  for (const row of timeRows) {
    ensureCourse(row.course_id).timeSpentSec += row.sec ?? 0;
  }
  for (const row of examTimeRows) {
    ensureCourse(row.course_id).timeSpentSec += row.sec ?? 0;
  }
  for (const row of examRows) {
    const c = ensureCourse(row.course_id);
    const existing = c.exams[row.exam_id];
    if (!existing) {
      c.exams[row.exam_id] = {
        best: row.score,
        latest: row.score,
        attempts: 1,
        passed: row.passed === 1,
      };
    } else {
      existing.attempts += 1;
      existing.latest = row.score;
      existing.best = Math.max(existing.best, row.score);
      existing.passed = existing.passed || row.passed === 1;
    }
  }

  return {
    totalXp: profile.total_xp,
    streak: streakAlive ? profile.streak : 0,
    lastLearnDate: profile.last_learn_date,
    todayXp: weekMap.get(today) ?? 0,
    dailyGoalXp: profile.daily_goal_xp,
    selectedCompanion: selected,
    lastCourseId: profile.last_course_id ?? null,
    lastLessonId: profile.last_lesson_id ?? null,
    achievements: achievements.map((r) => ({
      id: r.achievement_id,
      unlockedAt: r.unlocked_at,
    })),
    week: lastNDays(7).map((d) => ({ date: d, xp: weekMap.get(d) ?? 0 })),
    courses,
    tutorialDone: tutorialDone?.value === "1",
  };
}

// ---------------------------------------------------------------------------
// XP
// ---------------------------------------------------------------------------

/** Public one-shot XP award (bonuses). */
export async function addXp(xp: number): Promise<void> {
  if (xp <= 0) return;
  const db = getDb();
  await db.withTransactionAsync(async () => {
    await addXpInner(db, xp);
  });
}

/** Core XP write: totals, daily progress and streak rules in one transaction. */
async function addXpInner(db: SQLiteDatabase, xp: number): Promise<void> {
  if (xp <= 0) return;
  const today = localDateStr();
  const row = await db.getFirstAsync<{
    streak: number;
    last_learn_date: string | null;
  }>("SELECT streak, last_learn_date FROM profile WHERE id = 1");
  if (row && row.last_learn_date !== today) {
    const streak =
      row.last_learn_date === addDays(today, -1) ? row.streak + 1 : 1;
    await db.runAsync(
      "UPDATE profile SET streak = ?, last_learn_date = ? WHERE id = 1",
      [streak, today],
    );
  }
  await db.runAsync("UPDATE profile SET total_xp = total_xp + ? WHERE id = 1", [
    xp,
  ]);
  await db.runAsync(
    "INSERT INTO daily_progress (date, xp) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET xp = xp + excluded.xp",
    [today, xp],
  );
}

/**
 * Records a correctly answered question for a course. XP of 0 is allowed
 * (replays of already-mastered questions) - the question is still marked but
 * never farmed for extra XP.
 */
export async function recordQuestionResult(
  courseId: string,
  questionId: string,
  lessonId: string,
  xp: number,
): Promise<void> {
  const db = getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "INSERT OR IGNORE INTO completed_questions (question_id, lesson_id, course_id) VALUES (?, ?, ?)",
      [questionId, lessonId, courseId],
    );
    if (xp > 0) {
      await addXpInner(db, xp);
      await addCourseXpInner(db, courseId, xp);
    }
  });
}

/** Grants a one-time bonus (lesson/module/exam completion). Returns true if newly granted. */
export async function grantBonusOnce(bonusId: string): Promise<boolean> {
  const db = getDb();
  const existing = await db.getFirstAsync<{ bonus_id: string }>(
    "SELECT bonus_id FROM granted_bonuses WHERE bonus_id = ?",
    [bonusId],
  );
  if (existing) return false;
  await db.runAsync(
    "INSERT OR IGNORE INTO granted_bonuses (bonus_id) VALUES (?)",
    [bonusId],
  );
  return true;
}

// ---------------------------------------------------------------------------
// Lessons
// ---------------------------------------------------------------------------

/** Marks a lesson complete. Returns true on the first completion only. */
export async function markLessonCompleted(
  courseId: string,
  lessonId: string,
  moduleId: string,
  xpEarned: number,
  correctCount: number,
  totalQuestions: number,
): Promise<boolean> {
  const db = getDb();
  let isNew = false;
  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ lesson_id: string }>(
      "SELECT lesson_id FROM completed_lessons WHERE lesson_id = ?",
      [lessonId],
    );
    if (existing) return;
    isNew = true;
    await db.runAsync(
      `INSERT INTO completed_lessons
         (lesson_id, module_id, course_id, xp_earned, correct_count, total_questions)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [lessonId, moduleId, courseId, xpEarned, correctCount, totalQuestions],
    );
    await db.runAsync(
      "UPDATE daily_progress SET lessons_done = lessons_done + 1 WHERE date = ?",
      [localDateStr()],
    );
  });
  return isNew;
}

async function addCourseXpInner(
  db: SQLiteDatabase,
  courseId: string,
  xp: number,
): Promise<void> {
  if (xp <= 0) return;
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO course_progress (course_id, xp, last_activity_at)
     VALUES (?, ?, ?)
     ON CONFLICT(course_id) DO UPDATE SET
       xp = xp + excluded.xp,
       last_activity_at = excluded.last_activity_at`,
    [courseId, xp, now],
  );
}

/** Adds active learning seconds to a course (real elapsed time only). */
export async function addCourseTime(
  courseId: string,
  seconds: number,
): Promise<void> {
  if (seconds <= 0) return;
  const db = getDb();
  await db.runAsync(
    `INSERT INTO course_progress (course_id, time_spent_sec)
     VALUES (?, ?)
     ON CONFLICT(course_id) DO UPDATE SET time_spent_sec = time_spent_sec + excluded.time_spent_sec`,
    [courseId, Math.round(seconds)],
  );
}

export async function setLastActive(
  courseId: string,
  lessonId: string | null,
): Promise<void> {
  const db = getDb();
  await db.runAsync(
    "UPDATE profile SET last_course_id = ?, last_lesson_id = ? WHERE id = 1",
    [courseId, lessonId],
  );
}

// ---------------------------------------------------------------------------
// Settings, companions, achievements
// ---------------------------------------------------------------------------

export async function setSelectedCompanion(id: CompanionId): Promise<void> {
  const db = getDb();
  await db.runAsync("UPDATE profile SET selected_companion = ? WHERE id = 1", [
    id,
  ]);
}

export async function setDailyGoalXp(value: number): Promise<void> {
  const clamped = Math.max(10, Math.min(200, Math.round(value)));
  const db = getDb();
  await db.runAsync("UPDATE profile SET daily_goal_xp = ? WHERE id = 1", [
    clamped,
  ]);
}

export async function unlockAchievements(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = getDb();
  await db.withTransactionAsync(async () => {
    for (const id of ids) {
      await db.runAsync(
        "INSERT OR IGNORE INTO achievements (achievement_id) VALUES (?)",
        [id],
      );
    }
  });
}

// ---------------------------------------------------------------------------
// Appearance preference (stored in the settings table, survives restarts)
// ---------------------------------------------------------------------------

/** Light/dark/system appearance preference. 'system' follows the OS setting. */
export async function getAppearanceMode(): Promise<ThemeMode> {
  const db = getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'appearance_mode'",
  );
  return row?.value === "dark" || row?.value === "light" ? row.value : "system";
}

export async function saveAppearanceMode(mode: ThemeMode): Promise<void> {
  const db = getDb();
  await db.runAsync(
    "INSERT INTO settings (key, value) VALUES ('appearance_mode', ?) " +
      "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [mode],
  );
}

// ---------------------------------------------------------------------------
// First-launch tutorial flag (stored in the settings table, survives restarts)
// ---------------------------------------------------------------------------

/** Whether the landing tutorial has already been completed on this device. */
export async function getTutorialDone(): Promise<boolean> {
  const db = getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'tutorial_done'",
  );
  return row?.value === "1";
}

export async function saveTutorialDone(done: boolean): Promise<void> {
  const db = getDb();
  await db.runAsync(
    "INSERT INTO settings (key, value) VALUES ('tutorial_done', ?) " +
      "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [done ? "1" : "0"],
  );
}

// ---------------------------------------------------------------------------
// Audio preferences (stored in the settings table, survive restarts)
// ---------------------------------------------------------------------------

export async function getAudioPrefs(): Promise<AudioPrefs> {
  const db = getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    "SELECT key, value FROM settings WHERE key LIKE 'audio_%'",
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = (key: string, fallback: number) => {
    const raw = map.get(key);
    const parsed = raw === undefined ? NaN : Number(raw);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const flag = (key: string, fallback: boolean) => {
    const raw = map.get(key);
    return raw === undefined ? fallback : raw === "1";
  };
  return {
    bgmEnabled: flag("audio_bgm_enabled", AUDIO_DEFAULTS.bgmEnabled),
    bgmVolume: Math.max(
      0,
      Math.min(1, num("audio_bgm_volume", AUDIO_DEFAULTS.bgmVolume)),
    ),
    sfxEnabled: flag("audio_sfx_enabled", AUDIO_DEFAULTS.sfxEnabled),
    sfxVolume: Math.max(
      0,
      Math.min(1, num("audio_sfx_volume", AUDIO_DEFAULTS.sfxVolume)),
    ),
    masterMuted: flag("audio_master_muted", AUDIO_DEFAULTS.masterMuted),
  };
}

export async function saveAudioPrefs(prefs: AudioPrefs): Promise<void> {
  const db = getDb();
  const entries: [string, string][] = [
    ["audio_bgm_enabled", prefs.bgmEnabled ? "1" : "0"],
    ["audio_bgm_volume", String(prefs.bgmVolume)],
    ["audio_sfx_enabled", prefs.sfxEnabled ? "1" : "0"],
    ["audio_sfx_volume", String(prefs.sfxVolume)],
    ["audio_master_muted", prefs.masterMuted ? "1" : "0"],
  ];
  await db.withTransactionAsync(async () => {
    for (const [key, value] of entries) {
      await db.runAsync(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [key, value],
      );
    }
  });
}

// ---------------------------------------------------------------------------
// Active session persistence (lesson attempts, corrections, exams)
// ---------------------------------------------------------------------------

export async function getActiveSession<T>(key: string): Promise<T | null> {
  const db = getDb();
  const row = await db.getFirstAsync<{ payload: string }>(
    "SELECT payload FROM active_sessions WHERE key = ?",
    [key],
  );
  if (!row) return null;
  try {
    return JSON.parse(row.payload) as T;
  } catch {
    return null;
  }
}

export async function saveActiveSession(
  key: string,
  payload: unknown,
): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `INSERT INTO active_sessions (key, payload, updated_at)
     VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, updated_at = CURRENT_TIMESTAMP`,
    [key, JSON.stringify(payload)],
  );
}

export async function clearActiveSession(key: string): Promise<void> {
  const db = getDb();
  await db.runAsync("DELETE FROM active_sessions WHERE key = ?", [key]);
}

// ---------------------------------------------------------------------------
// Lesson attempts (performance history)
// ---------------------------------------------------------------------------

export interface LessonAttemptRecord {
  id: number;
  courseId: string;
  lessonId: string;
  startedAt: string;
  finishedAt: string | null;
  durationSec: number;
  submitted: number;
  firstCorrect: number;
  total: number;
  accuracy: number;
  xpEarned: number;
  mistakes: { questionId: string }[];
  corrected: number;
}

export async function startLessonAttempt(
  courseId: string,
  lessonId: string,
): Promise<number> {
  const db = getDb();
  const result = await db.runAsync(
    `INSERT INTO lesson_attempts (course_id, lesson_id, started_at) VALUES (?, ?, ?)`,
    [courseId, lessonId, new Date().toISOString()],
  );
  return result.lastInsertRowId;
}

export async function finishLessonAttempt(
  attemptId: number,
  data: {
    durationSec: number;
    submitted: number;
    firstCorrect: number;
    total: number;
    accuracy: number;
    xpEarned: number;
    mistakes: { questionId: string }[];
  },
): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `UPDATE lesson_attempts
     SET finished_at = ?, duration_sec = ?, submitted = ?, first_correct = ?,
         total = ?, accuracy = ?, xp_earned = ?, mistakes_json = ?
     WHERE id = ?`,
    [
      new Date().toISOString(),
      Math.round(data.durationSec),
      data.submitted,
      data.firstCorrect,
      data.total,
      data.accuracy,
      data.xpEarned,
      JSON.stringify(data.mistakes),
      attemptId,
    ],
  );
}

/** Records how many of the lesson's mistakes were later fixed (no XP impact). */
export async function recordCorrectionOutcome(
  attemptId: number,
  corrected: number,
): Promise<void> {
  const db = getDb();
  await db.runAsync("UPDATE lesson_attempts SET corrected = ? WHERE id = ?", [
    corrected,
    attemptId,
  ]);
}

export async function latestLessonAttempt(
  courseId: string,
  lessonId: string,
): Promise<LessonAttemptRecord | null> {
  const db = getDb();
  const row = await db.getFirstAsync<{
    id: number;
    course_id: string;
    lesson_id: string;
    started_at: string;
    finished_at: string | null;
    duration_sec: number;
    submitted: number;
    first_correct: number;
    total: number;
    accuracy: number;
    xp_earned: number;
    mistakes_json: string;
    corrected: number;
  }>(
    "SELECT * FROM lesson_attempts WHERE course_id = ? AND lesson_id = ? AND finished_at IS NOT NULL ORDER BY id DESC LIMIT 1",
    [courseId, lessonId],
  );
  if (!row) return null;
  let mistakes: { questionId: string }[] = [];
  try {
    mistakes = JSON.parse(row.mistakes_json);
  } catch {
    mistakes = [];
  }
  return {
    id: row.id,
    courseId: row.course_id,
    lessonId: row.lesson_id,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    durationSec: row.duration_sec,
    submitted: row.submitted,
    firstCorrect: row.first_correct,
    total: row.total,
    accuracy: row.accuracy,
    xpEarned: row.xp_earned,
    mistakes,
    corrected: row.corrected,
  };
}

// ---------------------------------------------------------------------------
// Exam attempts
// ---------------------------------------------------------------------------

export async function createExamAttempt(
  courseId: string,
  examId: string,
  kind: ExamKind,
  seed: string,
  questionIds: string[],
): Promise<number> {
  const db = getDb();
  const result = await db.runAsync(
    `INSERT INTO exam_attempts (course_id, exam_id, kind, seed, question_ids, started_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      courseId,
      examId,
      kind,
      seed,
      JSON.stringify(questionIds),
      new Date().toISOString(),
    ],
  );
  return result.lastInsertRowId;
}

export async function finishExamAttempt(
  attemptId: number,
  data: {
    answers: Record<string, { correct: boolean }>;
    score: number;
    passed: boolean;
    durationSec: number;
  },
): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `UPDATE exam_attempts
     SET finished_at = ?, duration_sec = ?, answers = ?, score = ?, passed = ?, submitted = 1
     WHERE id = ?`,
    [
      new Date().toISOString(),
      Math.round(data.durationSec),
      JSON.stringify(data.answers),
      data.score,
      data.passed ? 1 : 0,
      attemptId,
    ],
  );
}

/** All submitted attempts for one exam id (for review history). */
export async function examAttemptsFor(
  courseId: string,
  examId: string,
): Promise<ExamAttemptRow[]> {
  const db = getDb();
  return db.getAllAsync<ExamAttemptRow>(
    "SELECT id, course_id, exam_id, kind, score, passed, submitted, started_at FROM exam_attempts WHERE course_id = ? AND exam_id = ? AND submitted = 1 ORDER BY id DESC",
    [courseId, examId],
  );
}

// ---------------------------------------------------------------------------
// Test-out records (Jump Ahead)
// ---------------------------------------------------------------------------

export async function recordTestOut(
  courseId: string,
  scopeType: "lesson" | "module",
  scopeId: string,
  score: number,
): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `INSERT INTO test_out_records (course_id, scope_type, scope_id, score)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(course_id, scope_type, scope_id) DO NOTHING`,
    [courseId, scopeType, scopeId, score],
  );
}

// ---------------------------------------------------------------------------
// Recent activity (Progress screen)
// ---------------------------------------------------------------------------

export async function loadRecentActivity(
  courseTitle: (courseId: string) => string,
): Promise<RecentActivityItem[]> {
  const db = getDb();
  const lessonRows = await db.getAllAsync<{
    id: number;
    course_id: string;
    lesson_id: string;
    accuracy: number;
    started_at: string;
  }>(
    "SELECT id, course_id, lesson_id, accuracy, started_at FROM lesson_attempts WHERE finished_at IS NOT NULL ORDER BY id DESC LIMIT 12",
  );
  const examRows = await db.getAllAsync<{
    id: number;
    course_id: string;
    exam_id: string;
    kind: string;
    score: number;
    started_at: string;
  }>(
    "SELECT id, course_id, exam_id, kind, score, started_at FROM exam_attempts WHERE submitted = 1 ORDER BY id DESC LIMIT 12",
  );

  const items: (RecentActivityItem & { at: string })[] = [];
  for (const r of lessonRows) {
    items.push({
      kind: "lesson",
      refId: r.lesson_id,
      title: r.lesson_id,
      score: Math.round(r.accuracy),
      at: r.started_at,
    });
  }
  for (const r of examRows) {
    items.push({
      kind:
        r.kind === "module"
          ? "module_exam"
          : r.kind === "course"
            ? "course_exam"
            : "diagnostic",
      refId: r.exam_id,
      title: `${courseTitle(r.course_id)} ${r.exam_id}`,
      score: Math.round(r.score),
      at: r.started_at,
    });
  }
  items.sort((a, b) => (a.at < b.at ? 1 : -1));
  return items.slice(0, 8);
}

// ---------------------------------------------------------------------------
// Destructive reset (Settings screen, behind a confirmation dialog)
// ---------------------------------------------------------------------------

export async function resetAllProgress(): Promise<void> {
  const db = getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM daily_progress");
    await db.runAsync("DELETE FROM completed_questions");
    await db.runAsync("DELETE FROM completed_lessons");
    await db.runAsync("DELETE FROM granted_bonuses");
    await db.runAsync("DELETE FROM achievements");
    await db.runAsync("DELETE FROM lesson_attempts");
    await db.runAsync("DELETE FROM exam_attempts");
    await db.runAsync("DELETE FROM test_out_records");
    await db.runAsync("DELETE FROM active_sessions");
    await db.runAsync(
      "UPDATE profile SET total_xp = 0, streak = 0, last_learn_date = NULL, daily_goal_xp = 30, last_course_id = NULL, last_lesson_id = NULL WHERE id = 1",
    );
    await db.runAsync(
      "UPDATE course_progress SET xp = 0, time_spent_sec = 0, last_activity_at = NULL",
    );
  });
}
