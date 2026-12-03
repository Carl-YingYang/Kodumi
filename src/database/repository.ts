import type { SQLiteDatabase } from 'expo-sqlite';

import { AppState, CompanionId } from '@/types';
import { addDays, localDateStr, lastNDays } from '@/utils/date';
import { getDb } from './database';

interface ProfileRow {
  total_xp: number;
  streak: number;
  last_learn_date: string | null;
  selected_companion: string;
  daily_goal_xp: number;
}

/** Loads the full progress snapshot exposed to all screens. */
export async function loadState(): Promise<AppState> {
  const db = getDb();
  const profile = await db.getFirstAsync<ProfileRow>(
    'SELECT total_xp, streak, last_learn_date, selected_companion, daily_goal_xp FROM profile WHERE id = 1'
  );
  if (!profile) throw new Error('Profile row missing');

  const today = localDateStr();
  const questions = await db.getAllAsync<{ question_id: string }>('SELECT question_id FROM completed_questions');
  const lessons = await db.getAllAsync<{ lesson_id: string }>('SELECT lesson_id FROM completed_lessons');
  const achievements = await db.getAllAsync<{ achievement_id: string; unlocked_at: string }>(
    'SELECT achievement_id, unlocked_at FROM achievements'
  );
  const week = await db.getAllAsync<{ date: string; xp: number }>(
    'SELECT date, xp FROM daily_progress WHERE date >= ? ORDER BY date ASC',
    [addDays(today, -6)]
  );

  const weekMap = new Map(week.map((w) => [w.date, w.xp]));
  const streakAlive =
    profile.last_learn_date === today || profile.last_learn_date === addDays(today, -1);
  const knownCompanions: CompanionId[] = ['nimbus', 'mochi', 'ember', 'moss', 'orbit'];
  const selected = knownCompanions.includes(profile.selected_companion as CompanionId)
    ? (profile.selected_companion as CompanionId)
    : 'nimbus';

  return {
    totalXp: profile.total_xp,
    streak: streakAlive ? profile.streak : 0,
    lastLearnDate: profile.last_learn_date,
    todayXp: weekMap.get(today) ?? 0,
    dailyGoalXp: profile.daily_goal_xp,
    selectedCompanion: selected,
    completedLessonIds: lessons.map((r) => r.lesson_id),
    completedQuestionIds: questions.map((r) => r.question_id),
    achievements: achievements.map((r) => ({ id: r.achievement_id, unlockedAt: r.unlocked_at })),
    week: lastNDays(7).map((d) => ({ date: d, xp: weekMap.get(d) ?? 0 })),
  };
}

/** Public one-shot XP award (lesson and module completion bonuses). */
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
  const row = await db.getFirstAsync<{ streak: number; last_learn_date: string | null }>(
    'SELECT streak, last_learn_date FROM profile WHERE id = 1'
  );
  if (row && row.last_learn_date !== today) {
    const streak = row.last_learn_date === addDays(today, -1) ? row.streak + 1 : 1;
    await db.runAsync('UPDATE profile SET streak = ?, last_learn_date = ? WHERE id = 1', [streak, today]);
  }
  await db.runAsync('UPDATE profile SET total_xp = total_xp + ? WHERE id = 1', [xp]);
  await db.runAsync(
    'INSERT INTO daily_progress (date, xp) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET xp = xp + excluded.xp',
    [today, xp]
  );
}

/**
 * Records a correctly answered question. XP of 0 is allowed (replays of
 * already-mastered questions) - the question is still marked but never
 * farmed for extra XP.
 */
export async function recordAnswerResult(questionId: string, lessonId: string, xp: number): Promise<void> {
  const db = getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT OR IGNORE INTO completed_questions (question_id, lesson_id) VALUES (?, ?)',
      [questionId, lessonId]
    );
    if (xp > 0) await addXpInner(db, xp);
  });
}

/** Marks a lesson complete. Returns true on the first completion only. */
export async function markLessonCompleted(
  lessonId: string,
  moduleId: string,
  xpEarned: number,
  correctCount: number,
  totalQuestions: number
): Promise<boolean> {
  const db = getDb();
  let isNew = false;
  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ lesson_id: string }>(
      'SELECT lesson_id FROM completed_lessons WHERE lesson_id = ?',
      [lessonId]
    );
    if (existing) return;
    isNew = true;
    await db.runAsync(
      'INSERT INTO completed_lessons (lesson_id, module_id, xp_earned, correct_count, total_questions) VALUES (?, ?, ?, ?, ?)',
      [lessonId, moduleId, xpEarned, correctCount, totalQuestions]
    );
    await db.runAsync(
      'UPDATE daily_progress SET lessons_done = lessons_done + 1 WHERE date = ?',
      [localDateStr()]
    );
  });
  return isNew;
}

/** Grants a one-time bonus (lesson or module completion). Returns true if newly granted. */
export async function grantBonusOnce(bonusId: string): Promise<boolean> {
  const db = getDb();
  const existing = await db.getFirstAsync<{ bonus_id: string }>(
    'SELECT bonus_id FROM granted_bonuses WHERE bonus_id = ?',
    [bonusId]
  );
  if (existing) return false;
  await db.runAsync('INSERT OR IGNORE INTO granted_bonuses (bonus_id) VALUES (?)', [bonusId]);
  return true;
}

export async function unlockAchievements(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = getDb();
  await db.withTransactionAsync(async () => {
    for (const id of ids) {
      await db.runAsync('INSERT OR IGNORE INTO achievements (achievement_id) VALUES (?)', [id]);
    }
  });
}

export async function setSelectedCompanion(id: CompanionId): Promise<void> {
  const db = getDb();
  await db.runAsync('UPDATE profile SET selected_companion = ? WHERE id = 1', [id]);
}

export async function setDailyGoalXp(value: number): Promise<void> {
  const clamped = Math.max(10, Math.min(200, Math.round(value)));
  const db = getDb();
  await db.runAsync('UPDATE profile SET daily_goal_xp = ? WHERE id = 1', [clamped]);
}
