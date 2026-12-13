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
import { clampStoredDurationSec } from "@/features/learning/activeTimer";
import { getDb } from "./database";
import { makeEventId } from "@/utils/eventId";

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
    // Per-attempt read clamp: rows above 24h are legacy garbage from the old
    // timer bug and are ignored for stats (never truncated to 24h).
    `SELECT course_id, SUM(CASE WHEN duration_sec BETWEEN 0 AND 86400 THEN duration_sec ELSE 0 END) as sec
     FROM lesson_attempts GROUP BY course_id`,
  );
  const examTimeRows = await db.getAllAsync<{ course_id: string; sec: number }>(
    `SELECT course_id, SUM(CASE WHEN duration_sec BETWEEN 0 AND 86400 THEN duration_sec ELSE 0 END) as sec
     FROM exam_attempts WHERE submitted = 1 GROUP BY course_id`,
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

/** One correctly-answered question of a session, bulk-recorded at completion. */
export interface CompletedQuestionEntry {
  questionId: string;
  lessonId: string;
  /** XP this question would award (granted only when its row is newly inserted). */
  xp: number;
}

/** Session-level stats stored on the completed_lessons row. */
export interface CompletedLessonStats {
  /** Session total question XP (stored informationally on completed_lessons). */
  xpEarned: number;
  correctCount: number;
  totalQuestions: number;
}

export interface CompleteLessonRecordsResult {
  /** True when THIS call performed the first completion of the lesson. */
  isNewLesson: boolean;
  /** XP of the completed_questions rows actually inserted (0 on replay). */
  xpAwarded: number;
}

/**
 * THE completion-time write. Runs ONCE when a lesson reaches the completion
 * rule (lessonEngine.isLessonComplete): inside ONE transaction it
 *   1. bulk-inserts every correctly-answered question (INSERT OR IGNORE -
 *      rows from earlier completions are skipped, so replayed sessions can
 *      never re-award their XP), crediting course-scoped XP per new row,
 *   2. marks the lesson complete with an atomic INSERT ... ON CONFLICT DO
 *      NOTHING (`changes > 0` identifies the first completion - no
 *      check-then-insert window), and
 *   3. bumps daily_progress.lessons_done only on that first completion.
 * The caller (finishLesson) banks the returned xpAwarded via addXp once.
 */
export async function completeLessonRecords(
  courseId: string,
  lessonId: string,
  moduleId: string,
  entries: CompletedQuestionEntry[],
  stats: CompletedLessonStats,
): Promise<CompleteLessonRecordsResult> {
  const db = getDb();
  let isNewLesson = false;
  let xpAwarded = 0;
  await db.withTransactionAsync(async () => {
    for (const entry of entries) {
      const inserted = await db.runAsync(
        "INSERT OR IGNORE INTO completed_questions (question_id, lesson_id, course_id) VALUES (?, ?, ?)",
        [entry.questionId, entry.lessonId, courseId],
      );
      if (inserted.changes > 0) {
        xpAwarded += entry.xp;
        await addCourseXpInner(db, courseId, entry.xp);
      }
    }
    // Course-scoped: custom courses from different Game Masters can reuse
    // ids like "lesson-1" - completion is tracked per course.
    const lessonRow = await db.runAsync(
      `INSERT INTO completed_lessons
         (lesson_id, module_id, course_id, xp_earned, correct_count, total_questions)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(course_id, lesson_id) DO NOTHING`,
      [lessonId, moduleId, courseId, stats.xpEarned, stats.correctCount, stats.totalQuestions],
    );
    isNewLesson = lessonRow.changes > 0;
    if (isNewLesson) {
      // Upsert so the very first completion of a day counts even when the
      // daily_progress row does not exist yet (XP is banked right after).
      await db.runAsync(
        `INSERT INTO daily_progress (date, xp, lessons_done) VALUES (?, 0, 1)
         ON CONFLICT(date) DO UPDATE SET lessons_done = lessons_done + 1`,
        [localDateStr()],
      );
    }
  });
  return { isNewLesson, xpAwarded };
}

/**
 * Grants a one-time bonus (lesson/module/exam completion). Returns true if
 * newly granted. Single atomic statement: the granted_bonuses primary key
 * makes INSERT OR IGNORE + `changes` race-free (a concurrent/double call can
 * never double-grant).
 */
export async function grantBonusOnce(bonusId: string): Promise<boolean> {
  const db = getDb();
  const result = await db.runAsync(
    "INSERT OR IGNORE INTO granted_bonuses (bonus_id) VALUES (?)",
    [bonusId],
  );
  return result.changes > 0;
}

// ---------------------------------------------------------------------------
// Lessons
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Generic settings KV (additive): tiny typed helpers for feature flags that
// do not need their own table (coach marks, onboarding setup answers use
// their own scoped keys; this is for simple booleans/strings).
// ---------------------------------------------------------------------------

export async function getSetting(key: string): Promise<string | null> {
  const db = getDb();
  try {
    const row = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM settings WHERE key = ?",
      [key],
    );
    return row?.value ?? null;
  } catch {
    return null;
  }
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = getDb();
  await db.runAsync(
    "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
    [key, value],
  );
}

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
    companionVoiceEnabled: flag(
      "audio_companion_voice",
      AUDIO_DEFAULTS.companionVoiceEnabled,
    ),
    hapticsEnabled: flag("audio_haptics_enabled", AUDIO_DEFAULTS.hapticsEnabled),
    celebrationsReduced: flag(
      "celebrations_reduced",
      AUDIO_DEFAULTS.celebrationsReduced,
    ),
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
    ["audio_companion_voice", prefs.companionVoiceEnabled ? "1" : "0"],
    ["audio_haptics_enabled", prefs.hapticsEnabled ? "1" : "0"],
    ["celebrations_reduced", prefs.celebrationsReduced ? "1" : "0"],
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

  // Submitted runs enter the cloud sync outbox with one permanent event id.
  // Cloud sync is never blocking and never affects the local result.
  if (data.submitted > 0) {
    await ensureAttemptEventId("lesson_attempt", attemptId);
    await enqueueSyncEvent("lesson_attempt", attemptId);
    notifySyncHook();
  }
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
    durationSec: clampStoredDurationSec(row.duration_sec),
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

  // Every finished exam run is queued for cloud sync with a stable event id.
  await ensureAttemptEventId("exam_attempt", attemptId);
  await enqueueSyncEvent("exam_attempt", attemptId);
  notifySyncHook();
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
    await db.runAsync("DELETE FROM sync_outbox");
    await db.runAsync(
      "UPDATE profile SET total_xp = 0, streak = 0, last_learn_date = NULL, daily_goal_xp = 30, last_course_id = NULL, last_lesson_id = NULL WHERE id = 1",
    );
    await db.runAsync(
      "UPDATE course_progress SET xp = 0, time_spent_sec = 0, last_activity_at = NULL",
    );
  });
}

// ---------------------------------------------------------------------------
// Cloud sync: durable outbox + stable client event ids
// ---------------------------------------------------------------------------
// Submitted lesson/exam attempts get one permanent client_event_id and an
// outbox row. The sync service (src/service/syncService.ts) drains the
// queue; the cloud deduplicates on (student_id, client_event_id) so retries
// can never duplicate attempts, XP or assignment submissions.

/** Hook set by the sync service so attempts can trigger a non-blocking flush. */
let syncHook: (() => void) | null = null;

export function setSyncHook(fn: (() => void) | null): void {
  syncHook = fn;
}

function notifySyncHook(): void {
  try {
    syncHook?.();
  } catch {
    // Sync must never break the learning flow.
  }
}

interface OutboxRow {
  id: number;
  event_type: string;
  payload: string;
  status: string;
  attempts: number;
  last_error: string | null;
}

/** Assigns a stable client_event_id once and returns it. */
async function ensureAttemptEventId(
  kind: 'lesson_attempt' | 'exam_attempt',
  attemptId: number,
): Promise<string | null> {
  const db = getDb();
  const table = kind === 'lesson_attempt' ? 'lesson_attempts' : 'exam_attempts';
  const row = await db.getFirstAsync<{ client_event_id: string | null }>(
    `SELECT client_event_id FROM ${table} WHERE id = ?`,
    [attemptId],
  );
  if (!row) return null; // row vanished (reset) - nothing to sync
  if (row.client_event_id) return row.client_event_id;

  const eventId = makeEventId();
  await db.runAsync(
    `UPDATE ${table} SET client_event_id = ? WHERE id = ? AND client_event_id IS NULL`,
    [eventId, attemptId],
  );
  const stored = await db.getFirstAsync<{ client_event_id: string | null }>(
    `SELECT client_event_id FROM ${table} WHERE id = ?`,
    [attemptId],
  );
  return stored?.client_event_id ?? eventId;
}

async function enqueueSyncEvent(eventType: 'lesson_attempt' | 'exam_attempt', attemptId: number): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `INSERT INTO sync_outbox (event_type, payload) VALUES (?, ?)`,
    [eventType, JSON.stringify({ attemptId })],
  );
}

export async function pendingSyncCount(): Promise<number> {
  const db = getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) as n FROM sync_outbox WHERE status = 'pending'`,
  );
  return row?.n ?? 0;
}

/** Oldest pending + errored events, bounded per flush cycle. */
export async function pendingSyncEvents(limit = 100): Promise<OutboxRow[]> {
  const db = getDb();
  return db.getAllAsync<OutboxRow>(
    `SELECT id, event_type, payload, status, attempts, last_error
     FROM sync_outbox
     WHERE status IN ('pending', 'error')
     ORDER BY id ASC
     LIMIT ?`,
    [limit],
  );
}

export async function markSyncEventsSynced(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = getDb();
  await db.withTransactionAsync(async () => {
    for (const id of ids) {
      await db.runAsync(
        `UPDATE sync_outbox SET status = 'synced', updated_at = CURRENT_TIMESTAMP, last_error = NULL WHERE id = ?`,
        [id],
      );
    }
  });
}

export async function markSyncEventsFailed(ids: number[], error: string): Promise<void> {
  if (ids.length === 0) return;
  const db = getDb();
  for (const id of ids) {
    await db.runAsync(
      `UPDATE sync_outbox
       SET attempts = attempts + 1, last_error = ?, updated_at = CURRENT_TIMESTAMP,
           status = CASE WHEN attempts + 1 >= 8 THEN 'error' ELSE 'pending' END
       WHERE id = ?`,
      [error.slice(0, 300), id],
    );
  }
}

/** Manual retry: returns errored events to the pending queue. */
export async function retryErroredSyncEvents(): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `UPDATE sync_outbox SET status = 'pending', updated_at = CURRENT_TIMESTAMP WHERE status = 'error'`,
  );
}

/** Housekeeping: drop acknowledged events (they live in the cloud now). */
export async function clearSyncedSyncEvents(): Promise<void> {
  const db = getDb();
  await db.runAsync(`DELETE FROM sync_outbox WHERE status = 'synced'`);
}

export async function getLastSyncAt(): Promise<string | null> {
  const db = getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM settings WHERE key = 'last_sync_at'`,
  );
  return row?.value ? row.value : null;
}

export async function setLastSyncAt(iso: string): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES ('last_sync_at', ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [iso],
  );
}

/** Full local lesson attempt row for building the cloud payload. */
export async function getLessonAttemptById(attemptId: number) {
  const db = getDb();
  return db.getFirstAsync<{
    id: number;
    client_event_id: string | null;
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
    `SELECT id, client_event_id, course_id, lesson_id, started_at, finished_at,
            duration_sec, submitted, first_correct, total, accuracy, xp_earned,
            mistakes_json, corrected
     FROM lesson_attempts WHERE id = ?`,
    [attemptId],
  );
}

/** Full local exam attempt row for building the cloud payload. */
export async function getExamAttemptById(attemptId: number) {
  const db = getDb();
  return db.getFirstAsync<{
    id: number;
    client_event_id: string | null;
    course_id: string;
    exam_id: string;
    kind: string;
    seed: string;
    question_ids: string;
    started_at: string;
    finished_at: string | null;
    duration_sec: number;
    answers: string;
    score: number;
    passed: number;
    submitted: number;
  }>(
    `SELECT id, client_event_id, course_id, exam_id, kind, seed, question_ids,
            started_at, finished_at, duration_sec, answers, score, passed, submitted
     FROM exam_attempts WHERE id = ?`,
    [attemptId],
  );
}

// ---------------------------------------------------------------------------
// Game Master custom course offline cache
// ---------------------------------------------------------------------------

export interface CachedCustomCourse {
  courseId: string;
  title: string;
  content: unknown;
  updatedAt: string;
}

/** Caches a fetched custom course so it stays playable offline. */
export async function cacheCustomCourse(
  courseId: string,
  title: string,
  content: unknown,
  updatedAt: string,
): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `INSERT INTO custom_courses_cache (course_id, title, content, updated_at, fetched_at)
     VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT (course_id) DO UPDATE SET
       title = excluded.title,
       content = excluded.content,
       updated_at = excluded.updated_at,
       fetched_at = CURRENT_TIMESTAMP`,
    [courseId, title, JSON.stringify(content), updatedAt],
  );
}

/** Reads a cached custom course (undefined when never fetched). */
export async function getCachedCustomCourse(courseId: string): Promise<CachedCustomCourse | undefined> {
  const db = getDb();
  const row = await db.getFirstAsync<{ course_id: string; title: string; content: string; updated_at: string }>(
    'SELECT course_id, title, content, updated_at FROM custom_courses_cache WHERE course_id = ?',
    [courseId],
  );
  if (!row) return undefined;
  let content: unknown = null;
  try {
    content = JSON.parse(row.content);
  } catch {
    return undefined;
  }
  return { courseId: row.course_id, title: row.title, content, updatedAt: row.updated_at };
}

/** Cached titles only (no content) for friendly course-name fallbacks. */
export async function getCachedCustomCourseTitles(): Promise<Map<string, string>> {
  const db = getDb();
  const rows = await db.getAllAsync<{ course_id: string; title: string }>(
    'SELECT course_id, title FROM custom_courses_cache',
  );
  return new Map(rows.map((row) => [row.course_id, row.title]));
}

// ---------------------------------------------------------------------------
// Leitner review queue (Practice, additive). Rows live in the review_items
// table (schema v7), keyed by (scope, course, exercise). Box 1 = due now;
// every box up (2..5) multiplies the wait. Scheduling math lives in
// features/learning/practiceEngine (pure) - this layer stays dumb SQL.
// ---------------------------------------------------------------------------

export interface ReviewItemRow {
  courseId: string;
  exerciseId: string;
  /** Leitner box 1..5 (1 = weakest). */
  box: number;
  /** ISO timestamp; the item is due when dueAt <= now. */
  dueAt: string;
  /** 'wrong' | 'correct' - the most recent practice outcome. */
  lastResult: string;
  /** How many times this exercise has been missed (never reset). */
  misses: number;
  updatedAt: string;
}

/** All queued review items for one course in one scope (newest activity first). */
export async function loadReviewItems(scope: string, courseId: string): Promise<ReviewItemRow[]> {
  const db = getDb();
  try {
    const rows = await db.getAllAsync<{
      course_id: string;
      exercise_id: string;
      box: number;
      due_at: string;
      last_result: string;
      misses: number;
      updated_at: string;
    }>(
      `SELECT course_id, exercise_id, box, due_at, last_result, misses, updated_at
       FROM review_items WHERE scope = ? AND course_id = ? ORDER BY updated_at DESC`,
      [scope, courseId],
    );
    return rows.map((row) => ({
      courseId: row.course_id,
      exerciseId: row.exercise_id,
      box: row.box,
      dueAt: row.due_at,
      lastResult: row.last_result,
      misses: row.misses,
      updatedAt: row.updated_at,
    }));
  } catch {
    return [];
  }
}

/** Records wrong first answers: insert or drop back to box 1, due immediately. */
export async function recordReviewMisses(
  scope: string,
  courseId: string,
  exerciseIds: string[],
  nowIso: string,
): Promise<void> {
  if (exerciseIds.length === 0) return;
  const db = getDb();
  for (const exerciseId of exerciseIds) {
    await db.runAsync(
      `INSERT INTO review_items (scope, course_id, exercise_id, box, due_at, last_result, misses, updated_at)
       VALUES (?, ?, ?, 1, ?, 'wrong', 1, ?)
       ON CONFLICT (scope, course_id, exercise_id) DO UPDATE SET
         box = 1,
         due_at = excluded.due_at,
         last_result = 'wrong',
         misses = review_items.misses + 1,
         updated_at = excluded.updated_at`,
      [scope, courseId, exerciseId, nowIso, nowIso],
    );
  }
}

/** Records practice hits: apply the (pure-computed) new box + due date. */
export async function recordReviewHits(
  scope: string,
  courseId: string,
  updates: { exerciseId: string; box: number; dueAt: string }[],
  nowIso: string,
): Promise<void> {
  if (updates.length === 0) return;
  const db = getDb();
  for (const update of updates) {
    await db.runAsync(
      `UPDATE review_items
       SET box = ?, due_at = ?, last_result = 'correct', updated_at = ?
       WHERE scope = ? AND course_id = ? AND exercise_id = ?`,
      [update.box, update.dueAt, nowIso, scope, courseId, update.exerciseId],
    );
  }
}

/** Due review items (most overdue first, weakest box first), capped. */
export async function dueReviewItems(
  scope: string,
  courseId: string,
  nowIso: string,
  limit: number,
): Promise<ReviewItemRow[]> {
  const db = getDb();
  try {
    const rows = await db.getAllAsync<{
      course_id: string;
      exercise_id: string;
      box: number;
      due_at: string;
      last_result: string;
      misses: number;
      updated_at: string;
    }>(
      `SELECT course_id, exercise_id, box, due_at, last_result, misses, updated_at
       FROM review_items
       WHERE scope = ? AND course_id = ? AND due_at <= ?
       ORDER BY due_at ASC, box ASC
       LIMIT ?`,
      [scope, courseId, nowIso, Math.max(1, limit)],
    );
    return rows.map((row) => ({
      courseId: row.course_id,
      exerciseId: row.exercise_id,
      box: row.box,
      dueAt: row.due_at,
      lastResult: row.last_result,
      misses: row.misses,
      updatedAt: row.updated_at,
    }));
  } catch {
    return [];
  }
}

/** How many review items are due right now for this course (0 on any error). */
export async function countDueReviewItems(
  scope: string,
  courseId: string,
  nowIso: string,
): Promise<number> {
  const db = getDb();
  try {
    const row = await db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM review_items WHERE scope = ? AND course_id = ? AND due_at <= ?',
      [scope, courseId, nowIso],
    );
    return row?.n ?? 0;
  } catch {
    return 0;
  }
}
