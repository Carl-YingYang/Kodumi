import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  addCourseTime,
  addXp,
  clearActiveSession,
  finishExamAttempt,
  finishLessonAttempt,
  grantBonusOnce,
  loadState,
  markLessonCompleted,
  recordCorrectionOutcome,
  recordQuestionResult,
  recordTestOut,
  resetAllProgress,
  saveTutorialDone,
  setDailyGoalXp,
  setLastActive,
  setSelectedCompanion,
  startLessonAttempt,
  unlockAchievements,
} from '@/database/repository';
import { ensureDbAsync, resetDb } from '@/database/database';
import { checkAchievements } from '@/features/gamification/achievements';
import {
  examPassBonusId,
  lessonBonusId,
  moduleBonusId,
  LESSON_BONUS_XP,
  MODULE_BONUS_XP,
} from '@/features/gamification/xp';
import { COMPANIONS, isCompanionUnlocked } from '@/features/companions/companions';
import {
  isCourseCompleted,
  isModuleCompleted,
  isScopeTestedOut,
  type CourseProgressStateLike,
} from '@/features/learning/courseRegistry';
import { examIdForCourse, examIdForModule } from '@/features/learning/examEngine';
import {
  AppState,
  CompanionId,
  Course,
  ExamKind,
  ExamResult,
  ExamTopicBreakdown,
  Lesson,
  Question,
} from '@/types';

interface AppActions {
  /** Records one first-attempt answer. Returns the XP actually awarded (0 for replays/wrong). */
  answerQuestion(courseId: string, question: Question, correct: boolean): Promise<number>;
  /** Commits lesson completion, bonuses, achievements and companion unlocks. */
  finishLesson(
    course: Course,
    lesson: Lesson,
    data: {
      xpFromQuestions: number;
      durationSec: number;
      submitted: number;
      firstCorrect: number;
      mistakes: { questionId: string }[];
    }
  ): Promise<LessonFinishSummary>;
  /** Thin wrappers around the repository for session history. */
  startLessonAttempt(courseId: string, lessonId: string): Promise<number>;
  completeLessonAttempt(
    attemptId: number,
    data: {
      durationSec: number;
      submitted: number;
      firstCorrect: number;
      total: number;
      accuracy: number;
      xpEarned: number;
      mistakes: { questionId: string }[];
    }
  ): Promise<void>;
  recordCorrection(attemptId: number, corrected: number): Promise<void>;
  /** Finishes an exam attempt, awards one-time pass bonuses and returns the result. */
  submitExam(
    course: Course,
    examId: string,
    kind: ExamKind,
    moduleId: string | undefined,
    attemptId: number,
    questions: Question[],
    answers: Record<string, { correct: boolean; answerId?: string; typed?: string; selectedLine?: number; arranged?: number[] }>,
    durationSec: number
  ): Promise<ExamResult>;
  /** Marks a module as tested out after a passed diagnostic. */
  passDiagnostic(courseId: string, moduleId: string, score: number): Promise<void>;
  addTime(courseId: string, seconds: number): Promise<void>;
  selectCompanion(id: CompanionId): Promise<void>;
  changeDailyGoal(value: number): Promise<void>;
  /** Persists that the landing tutorial has been seen. */
  completeTutorial(): Promise<void>;
  resetProgress(): Promise<void>;
  refresh(): Promise<void>;
  /** Safe retry: re-opens the database without deleting anything. */
  retryOpen(): Promise<void>;
  /** Last resort behind a confirmation: wipe + reopen (explicit reset only). */
  retryInit(): Promise<void>;
}

export interface LessonFinishSummary {
  questionXp: number;
  lessonBonus: number;
  moduleBonus: number;
  totalAwarded: number;
  newAchievements: { id: string; title: string; description: string; requirement: string; icon: string; accent: string }[];
  newCompanions: CompanionId[];
  courseCompleted: boolean;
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

  /**
   * Latest committed state, readable synchronously by the stable actions
   * below (they never depend on `state`, so the actions object keeps a
   * stable identity across renders and consumers stop re-rendering on every
   * progress change).
   */
  const stateRef = useRef<AppState | null>(null);

  /** Single writer: keeps the ref mirror and the state in sync. */
  const applyState = useCallback((next: AppState | null) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const refresh = useCallback(async () => {
    applyState(await loadState());
  }, [applyState]);

  const init = useCallback(async () => {
    try {
      // Async open so the web SQLite worker race can never surface (native
      // resolves immediately). getDb() afterwards is always safe.
      await ensureDbAsync();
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
    async (courseId: string, question: Question, correct: boolean): Promise<number> => {
      if (!correct) return 0;
      // Re-check against fresh persisted data so replays never award XP twice.
      const fresh = await loadState();
      const already = fresh.courses[courseId]?.completedQuestionIds.includes(question.id) ?? false;
      const award = already ? 0 : question.xp;
      await recordQuestionResult(courseId, question.id, question.lessonId, award);
      await refresh();
      return award;
    },
    [refresh]
  );

  const finishLesson = useCallback<AppActions['finishLesson']>(
    async (course, lesson, data) => {
      // Read the latest state through the ref (never the render snapshot):
      // keeps this callback stable across renders.
      let before = stateRef.current;
      if (!before) {
        before = await loadState();
        stateRef.current = before;
      }
      const beforeProgress = before.courses[course.id];

      const isNewLesson = await markLessonCompleted(
        course.id,
        lesson.id,
        lesson.moduleId,
        data.xpFromQuestions,
        data.firstCorrect,
        data.submitted
      );

      let lessonBonus = 0;
      if (isNewLesson) {
        const granted = await grantBonusOnce(lessonBonusId(course.id, lesson.id));
        if (granted) {
          lessonBonus = LESSON_BONUS_XP;
          await addXp(lessonBonus);
          await addCourseTime(course.id, 0); // keep row present
        }
      }

      const progressAfterLesson: CourseProgressStateLike = {
        courseId: course.id,
        completedLessonIds: (beforeProgress?.completedLessonIds ?? []).concat(
          isNewLesson ? [lesson.id] : []
        ),
        testedOut: beforeProgress?.testedOut ?? [],
      };

      let moduleBonus = 0;
      if (isModuleCompleted(course, lesson.moduleId, progressAfterLesson)) {
        const granted = await grantBonusOnce(moduleBonusId(course.id, lesson.moduleId));
        if (granted) {
          moduleBonus = MODULE_BONUS_XP;
          await addXp(moduleBonus);
        }
      }

      const totalAwarded = data.xpFromQuestions + lessonBonus + moduleBonus;

      await setLastActive(course.id, lesson.id);

      // ONE fresh load after every write: feeds the achievements check, the
      // companion unlock diff and the final state commit below.
      const after = await loadState();
      const perfectLesson =
        data.submitted > 0 && data.firstCorrect === data.submitted && data.submitted >= 3;
      const newAchievements = checkAchievements(after, { perfectLesson });
      await unlockAchievements(newAchievements.map((a) => a.id));

      const beforeUnlocked = COMPANIONS.filter((c) => isCompanionUnlocked(c.id, before)).map((c) => c.id);
      const newCompanions = COMPANIONS.filter(
        (c) => isCompanionUnlocked(c.id, after) && !beforeUnlocked.includes(c.id)
      ).map((c) => c.id);

      applyState(after);
      return {
        questionXp: data.xpFromQuestions,
        lessonBonus,
        moduleBonus,
        totalAwarded,
        newAchievements: newAchievements.map((a) => ({
          id: a.id,
          title: a.title,
          description: a.description,
          requirement: a.requirement,
          icon: a.icon,
          accent: a.accent,
        })),
        newCompanions,
        courseCompleted: isCourseCompleted(course, after.courses[course.id] ?? progressAfterLesson),
      };
    },
    [applyState]
  );

  const submitExam = useCallback<AppActions['submitExam']>(
    async (course, examId, kind, moduleId, attemptId, questions, answers, durationSec) => {
      const total = questions.length;
      const correctCount = Object.values(answers).filter((a) => a.correct).length;
      const score = total === 0 ? 0 : Math.round((correctCount / total) * 100);

      const blueprint =
        kind === 'module'
          ? course.modules.find((m) => m.id === moduleId)?.exam
          : kind === 'course'
            ? course.courseExam
            : null;
      // Module exams use ExamBlueprint (passBonusXp is optional there via
      // course-specific config); course exams carry their own passBonusXp.
      const bonusXp =
        kind === 'course'
          ? (course.courseExam?.passBonusXp ?? 0)
          : (blueprint?.passBonusXp ?? 0);
      const passScore = blueprint?.passScore ?? 70;
      const passed = score >= passScore;

      await finishExamAttempt(attemptId, {
        answers: Object.fromEntries(
          Object.entries(answers).map(([qid, a]) => [qid, { correct: a.correct }])
        ),
        score,
        passed,
        durationSec,
      });

      // One-time pass bonus (never awarded by retakes or corrections).
      let xpBonus = 0;
      if (passed && (kind === 'module' || kind === 'course')) {
        const granted = await grantBonusOnce(examPassBonusId(course.id, examId));
        if (granted && bonusXp > 0) {
          xpBonus = bonusXp;
          await addXp(bonusXp);
          await addCourseTime(course.id, 0);
        }
      }

      // Topic breakdown for the results screen.
      const topicMap = new Map<string, ExamTopicBreakdown>();
      for (const q of questions) {
        const entry = topicMap.get(q.topicId) ?? {
          topicId: q.topicId,
          label: q.topicId.replace('t-', '').replace(/-/g, ' '),
          total: 0,
          correct: 0,
        };
        entry.total += 1;
        if (answers[q.id]?.correct) entry.correct += 1;
        topicMap.set(q.topicId, entry);
      }

      await setLastActive(course.id, null);
      const afterXp = await loadState();
      const newAchievements = checkAchievements(afterXp);
      if (newAchievements.length > 0) {
        await unlockAchievements(newAchievements.map((a) => a.id));
      }
      await refresh();

      const wrongQuestionIds = questions.filter((q) => !answers[q.id]?.correct).map((q) => q.id);

      return {
        attemptId,
        examId,
        kind,
        courseId: course.id,
        moduleId,
        score,
        passed,
        passScore,
        correctCount,
        total,
        durationSec: Math.round(durationSec),
        breakdown: [...topicMap.values()],
        xpBonus,
        wrongQuestionIds,
      };
    },
    [refresh]
  );

  const passDiagnostic = useCallback<AppActions['passDiagnostic']>(
    async (courseId, moduleId, score) => {
      await recordTestOut(courseId, 'module', moduleId, score);
      await refresh();
    },
    [refresh]
  );

  const startLessonAttemptAction = useCallback(
    (courseId: string, lessonId: string) => startLessonAttempt(courseId, lessonId),
    []
  );

  const selectCompanionAction = useCallback(
    async (id: CompanionId) => {
      await setSelectedCompanion(id);
      await refresh();
    },
    [refresh]
  );

  const changeDailyGoal = useCallback(
    async (value: number) => {
      await setDailyGoalXp(value);
      await refresh();
    },
    [refresh]
  );

  const completeTutorial = useCallback(async () => {
    await saveTutorialDone(true);
    await refresh();
  }, [refresh]);

  const resetProgress = useCallback(async () => {
    await resetAllProgress();
    resetDb();
    await init();
  }, [init]);

  const actions = useMemo<AppActions>(
    () => ({
      answerQuestion,
      finishLesson,
      startLessonAttempt: startLessonAttemptAction,
      completeLessonAttempt: finishLessonAttempt,
      recordCorrection: recordCorrectionOutcome,
      submitExam,
      passDiagnostic,
      addTime: addCourseTime,
      selectCompanion: selectCompanionAction,
      changeDailyGoal,
      completeTutorial,
      resetProgress,
      refresh,
      retryOpen: async () => {
        setReady(false);
        await init();
      },
      retryInit: async () => {
        setReady(false);
        resetDb();
        await init();
      },
    }),
    [
      answerQuestion,
      finishLesson,
      startLessonAttemptAction,
      submitExam,
      passDiagnostic,
      selectCompanionAction,
      changeDailyGoal,
      completeTutorial,
      resetProgress,
      refresh,
      init,
    ]
  );

  const value = useMemo<AppContextValue>(
    () => ({ ready, error, state, actions }),
    [ready, error, state, actions]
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

/** Exam id helpers re-exported for screens. */
export { examIdForModule, examIdForCourse, isScopeTestedOut, clearActiveSession };
