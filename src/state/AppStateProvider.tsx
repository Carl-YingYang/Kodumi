import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  addXp,
  grantBonusOnce,
  loadState,
  markLessonCompleted,
  recordAnswerResult,
  setSelectedCompanion,
  unlockAchievements,
} from '@/database/repository';
import { getDb, resetDb } from '@/database/database';
import { checkAchievements } from '@/features/gamification/achievements';
import { LESSON_BONUS_XP, MODULE_BONUS_XP } from '@/features/gamification/xp';
import { COMPANIONS, isCompanionUnlocked } from '@/features/companions/companions';
import {
  getNextLesson,
  isModuleCompleted,
  totalLessonCount,
} from '@/features/learning/course';
import { AppState, CompanionId, FinishLessonResult, Lesson, Question } from '@/types';

interface AppActions {
  /** Records one answer. Returns the XP actually awarded (0 for replays). */
  answerQuestion(question: Question, correct: boolean): Promise<number>;
  /** Commits lesson completion, bonuses and achievements. */
  finishLesson(lesson: Lesson, sessionXp: number): Promise<FinishLessonResult>;
  selectCompanion(id: CompanionId): Promise<void>;
  retryInit(): Promise<void>;
}

interface AppContextValue {
  ready: boolean;
  error: string | null;
  state: AppState | null;
  actions: AppActions;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<AppState | null>(null);

  const refresh = useCallback(async () => {
    setState(await loadState());
  }, []);

  const init = useCallback(async () => {
    try {
      getDb();
      await refresh();
      setError(null);
      setReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [refresh]);

  useEffect(() => {
    // One-time initialization of the local database (an external system).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    init();
  }, [init]);

  const answerQuestion = useCallback(
    async (question: Question, correct: boolean): Promise<number> => {
      if (!correct) return 0;
      // Re-check against fresh persisted data so replays never award XP twice.
      const fresh = await loadState();
      const already = fresh.completedQuestionIds.includes(question.id);
      const award = already ? 0 : question.xp;
      await recordAnswerResult(question.id, question.lessonId, award);
      await refresh();
      return award;
    },
    [refresh]
  );

  const finishLesson = useCallback(
    async (lesson: Lesson, sessionXp: number): Promise<FinishLessonResult> => {
      const before = state ?? (await loadState());
      const correctCount = before.completedQuestionIds.filter((id) =>
        lesson.questions.some((q) => q.id === id)
      ).length;

      const isNewLesson = await markLessonCompleted(
        lesson.id,
        lesson.moduleId,
        sessionXp,
        correctCount,
        lesson.questions.length
      );
      let lessonBonus = 0;
      if (isNewLesson) {
        const granted = await grantBonusOnce(`lesson:${lesson.id}`);
        if (granted) {
          lessonBonus = LESSON_BONUS_XP;
          await addXp(LESSON_BONUS_XP);
        }
      }

      let moduleBonus = 0;
      if (isModuleCompleted(lesson.moduleId, before.completedLessonIds.concat(lesson.id))) {
        const granted = await grantBonusOnce(`module:${lesson.moduleId}`);
        if (granted) {
          moduleBonus = MODULE_BONUS_XP;
          await addXp(MODULE_BONUS_XP);
        }
      }

      const afterXp = await loadState();
      const newAchievements = checkAchievements(afterXp);
      await unlockAchievements(newAchievements.map((a) => a.id));

      const final = await loadState();
      const beforeUnlocked = COMPANIONS.filter((c) => isCompanionUnlocked(c.id, before)).map((c) => c.id);
      const newCompanions = COMPANIONS.filter(
        (c) => isCompanionUnlocked(c.id, final) && !beforeUnlocked.includes(c.id)
      );

      setState(final);
      return {
        questionXp: sessionXp,
        lessonBonus,
        moduleBonus,
        totalAwarded: sessionXp + lessonBonus + moduleBonus,
        newAchievements,
        newCompanions,
        courseCompleted: final.completedLessonIds.length >= totalLessonCount,
      };
    },
    [state]
  );

  const selectCompanion = useCallback(
    async (id: CompanionId) => {
      await setSelectedCompanion(id);
      await refresh();
    },
    [refresh]
  );

  const retryInit = useCallback(async () => {
    setReady(false);
    resetDb();
    await init();
  }, [init]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      error,
      state,
      actions: { answerQuestion, finishLesson, selectCompanion, retryInit },
    }),
    [ready, error, state, answerQuestion, finishLesson, selectCompanion, retryInit]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}

/** Convenience hook: guaranteed non-null state (use inside gated screens). */
export function useProgress(): { state: AppState; actions: AppActions } {
  const ctx = useContext(AppContext);
  if (!ctx || !ctx.state) throw new Error('Progress not ready yet');
  return { state: ctx.state, actions: ctx.actions };
}

/** The next lesson to continue with, given persisted progress. */
export function useNextLesson() {
  const { state } = useAppState();
  return useMemo(() => (state ? getNextLesson(state.completedLessonIds) : undefined), [state]);
}
