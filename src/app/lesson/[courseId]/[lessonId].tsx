import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState as RNAppState,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { CharacterStage } from '@/components/characters/CharacterStage';
import { ExerciseRenderer } from '@/components/exercises';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FeedbackFooter, answerIsMonospace } from '@/components/ui/FeedbackFooter';
import { Button, Card, IconButton, ProgressBar, Badge, makeText, Skeleton } from '@/components/ui/core';
import { LoadingView } from '@/components/ui/primitives';
import { FONT, RADIUS, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import {
  arrangeOrderFor,
  choiceOrderFor,
  createFixSession,
  createLessonSession,
  fixAsSessionState,
  fixSessionKey,
  lessonLoopKey,
  lessonSessionKey,
  orderedQuestions,
  sessionStats,
  submitLessonAnswer,
} from '@/features/learning/lessonEngine';
import { checkAnswer } from '@/features/learning/answerValidation';
import {
  getModule,
  getModuleLessons,
  isLessonCompleted,
} from '@/features/learning/courseRegistry';
import { useResolvedCourse } from '@/features/learning/customCourses';
import {
  clearActiveSession,
  getActiveSession,
  saveActiveSession,
} from '@/database/repository';
import { useAppState } from '@/state/AppStateProvider';
import {
  AnswerCheckResult,
  FixSessionState,
  LessonSessionState,
  SubmissionPayload,
  type Question,
} from '@/types';

type Phase = 'intro' | 'learn' | 'results' | 'fixIntro' | 'fix';

const CELEBRATION_MESSAGES = {
  perfect: [
    'Perfect! Every single one right!',
    'Flawless! Your companion is amazed!',
    'A perfect run - you truly mastered this!',
  ],
  great: [
    'You did it! Great progress!',
    'Great work! Your companion is proud!',
    'Wonderful progress - keep the streak alive!',
  ],
  good: [
    'Nice work! You are getting better!',
    'Good job! It is all sticking!',
    'Solid effort - onward to the next lesson!',
  ],
  needsWork: [
    'A few tricky ones, but mistakes are how we learn!',
    'Those tricky parts are getting easier every time!',
    'Review your mistakes below to level up.',
  ],
};

function pickMessage(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}

/** Shape of the lesson completion summary used by the results screen. */
interface LessonFinishData {
  xpFromQuestions: number;
  durationSec: number;
  submitted: number;
  firstCorrect: number;
  wrongQuestionIds: string[];
  questionXp: number;
  lessonBonus: number;
  moduleBonus: number;
  totalAwarded: number;
  newAchievements: { id: string; title: string; requirement: string; icon: string }[];
  newCompanions: string[];
  courseCompleted: boolean;
}

/**
 * Persisted while the mistake-fix loop is running (resume support). It exists
 * only between the end of the learn phase and the first fully-correct fix
 * pass, so a resumed session can never land on results with mistakes left.
 */
interface LessonLoopPayload {
  /** 1 = first fix pass after the learn phase, 2 = second round, ... */
  round: number;
  /** Question ids the pending pass must fix (pass not started yet). */
  pendingIds: string[];
  /** Outcome of the previous pass (null right after the learn phase). */
  lastPass: { correct: number; total: number } | null;
  finished: LessonFinishData;
}

const FIX_INTRO_COPY = {
  first: "Let's review your mistakes!",
  repeat: "So close - let's try those tricky ones again.",
};

/**
 * Short summary of the learner's final submission for the results review
 * rows. Code answers and guided-exercise markers have no compact summary;
 * those rows show the verdict chip only.
 */
function learnerAnswerSummary(question: Question, payload: SubmissionPayload): string | null {
  switch (question.type) {
    case 'multiple_choice':
    case 'predict_output':
      return question.answers.find((a) => a.id === payload.answerId)?.text ?? null;
    case 'complete_code':
      return payload.typed && payload.typed.trim().length > 0 ? payload.typed.trim() : null;
    default:
      return null;
  }
}

export default function LessonScreen() {
  const params = useLocalSearchParams<{ courseId: string; lessonId: string }>();
  const courseId = Array.isArray(params.courseId) ? params.courseId[0] : params.courseId;
  const lessonId = Array.isArray(params.lessonId) ? params.lessonId[0] : params.lessonId;

  const { state, actions } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { playSfx } = useAudio();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  // Bundled catalog courses resolve synchronously; custom Game Master courses
  // hydrate from the offline cache and refresh from Supabase.
  const { course: resolvedCourse, loading: courseLoading, error: courseError } = useResolvedCourse(courseId);
  const course = resolvedCourse;
  const lesson = useMemo(
    () => (course ? course.lessons.find((l) => l.id === lessonId) : undefined),
    [course, lessonId]
  );

  const [phase, setPhase] = useState<Phase>('intro');
  const [session, setSession] = useState<LessonSessionState | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [result, setResult] = useState<AnswerCheckResult | null>(null);
  const [lastAward, setLastAward] = useState<number | null>(null);
  const [burst, setBurst] = useState(0);
  const [finished, setFinished] = useState<LessonFinishData | null>(null);
  const [fixSession, setFixSession] = useState<FixSessionState | null>(null);
  const [fixResult, setFixResult] = useState<AnswerCheckResult | null>(null);
  /** Loop round: 1 = first fix pass after the learn phase. */
  const [fixRound, setFixRound] = useState(1);
  /** Outcome of the previous fix pass (drives the loop interstitial copy). */
  const [lastFixPass, setLastFixPass] = useState<{ correct: number; total: number } | null>(null);
  const [leaveDialog, setLeaveDialog] = useState(false);
  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [resuming, setResuming] = useState(false);
  const [introExpanded, setIntroExpanded] = useState(false);
  const [xpDetailsExpanded, setXpDetailsExpanded] = useState(false);
  const [reviewExpanded, setReviewExpanded] = useState(false);
  const [achievementsDismissed, setAchievementsDismissed] = useState(false);
  const [companionDismissed, setCompanionDismissed] = useState(false);

  // The learn/fix ScrollView. When the feedback footer appears, the screen
  // scrolls so the answered exercise area stays visible above the footer.
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  useEffect(() => {
    if (result || fixResult) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [result, fixResult]);

  // Leaving mid-lesson asks for confirmation (header close + hardware back).
  // While the dialog itself is open the listener is released so the modal's
  // own back handling (cancel) works.
  useEffect(() => {
    if ((phase !== 'learn' && phase !== 'fix' && phase !== 'fixIntro') || leaveDialog) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setLeaveDialog(true);
      return true;
    });
    return () => sub.remove();
  }, [phase, leaveDialog]);

  // Count-up active-learning timer, paused while the app is backgrounded.
  // All Date.now() calls live inside event handlers/effects, never in render.
  const startedAtRef = useRef<number>(0);
  const activeSecRef = useRef<number>(0);
  const bgAtRef = useRef<number | null>(null);

  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (appState) => {
      if (appState === 'background' || appState === 'inactive') {
        if (bgAtRef.current === null) {
          bgAtRef.current = Date.now();
          activeSecRef.current += Math.floor((Date.now() - startedAtRef.current) / 1000);
        }
      } else if (appState === 'active') {
        if (bgAtRef.current !== null) {
          startedAtRef.current = Date.now();
          bgAtRef.current = null;
        }
      }
    });
    return () => sub.remove();
  }, []);

  const activeSeconds = useCallback(() => {
    const live = bgAtRef.current === null ? Math.floor((Date.now() - startedAtRef.current) / 1000) : 0;
    return activeSecRef.current + live;
  }, []);

  // ---------------------------------------------------------------- session bootstrap
  const beginLearn = useCallback(async () => {
    if (!course || !lesson || !state) return;
    setResuming(true);
    try {
      const key = lessonSessionKey(course.id, lesson.id);
      const loopKey = lessonLoopKey(course.id, lesson.id);

      // Mid-loop resume: the loop payload exists only while mistakes remain,
      // so a resumed session can never land directly on results.
      const loop = await getActiveSession<LessonLoopPayload>(loopKey);
      if (loop && Array.isArray(loop.pendingIds) && loop.pendingIds.length > 0 && loop.finished) {
        const stored = await getActiveSession<LessonSessionState>(key);
        if (stored) {
          setSession(stored);
          setQuestions(orderedQuestions(lesson, stored));
        }
        const id = await actions.startLessonAttempt(course.id, lesson.id);
        setAttemptId(id);
        setFinished(loop.finished);
        setFixRound(loop.round);
        setLastFixPass(loop.lastPass ?? null);
        const fixKey = fixSessionKey(course.id, lesson.id);
        const existingFix = await getActiveSession<FixSessionState>(fixKey);
        if (existingFix && existingFix.questionIds.length > 0) {
          // A pass is already running: restore it directly.
          setFixSession(existingFix);
          setFixResult(null);
          setPhase('fix');
        } else {
          const fix = createFixSession(course, lesson, loop.pendingIds);
          await saveActiveSession(fixKey, fix);
          setFixSession(fix);
          setFixResult(null);
          setPhase('fixIntro');
        }
        return;
      }

      const existing = await getActiveSession<LessonSessionState>(key);
      if (existing && existing.questionIds.length > 0 && Object.keys(existing.outcomes).length > 0) {
        // Resume the stored attempt (same seed, same order). The active-time
        // timer restarts so the recorded duration stays sane.
        setSession(existing);
        setQuestions(orderedQuestions(lesson, existing));
        const id = await actions.startLessonAttempt(course.id, lesson.id);
        setAttemptId(id);
        startedAtRef.current = Date.now();
        activeSecRef.current = 0;
        setPhase('learn');
        return;
      }
      if (existing) {
        await clearActiveSession(key);
      }
      // Stale fix-loop leftovers from an abandoned run never resume.
      await clearActiveSession(fixSessionKey(course.id, lesson.id));
      await clearActiveSession(loopKey);
      const fresh = createLessonSession(course, lesson);
      setSession(fresh);
      setQuestions(orderedQuestions(lesson, fresh));
      await saveActiveSession(key, fresh);
      const id = await actions.startLessonAttempt(course.id, lesson.id);
      setAttemptId(id);
      startedAtRef.current = Date.now();
      activeSecRef.current = 0;
      setFixRound(1);
      setLastFixPass(null);
      setPhase('learn');
    } finally {
      setResuming(false);
    }
  }, [course, lesson, state, actions]);

  const currentQuestion: Question | undefined = useMemo(() => {
    if (!session) return undefined;
    return questions[session.index];
  }, [session, questions]);

  const courseProgress = state && course ? state.courses[course.id] : undefined;
  const isMastered = useCallback(
    (questionId: string) => courseProgress?.completedQuestionIds.includes(questionId) ?? false,
    [courseProgress]
  );

  // ------------------------------------------------------------------ submit
  const handleSubmit = useCallback(
    async (payload: SubmissionPayload) => {
      if (!session || !currentQuestion || !course || !lesson || result) return;
      const check = submitLessonAnswer(session, currentQuestion, payload, isMastered(currentQuestion.id));
      const awarded = await actions.answerQuestion(course.id, currentQuestion, check.result.correct);
      const effectiveAward = check.result.correct ? awarded : 0;
      setLastAward(effectiveAward);
      setResult(check.result);
      if (check.result.correct) {
        setBurst((b) => b + 1);
        playSfx(effectiveAward > 0 ? 'correct' : 'xp');
      } else {
        playSfx('wrong');
      }
      await saveActiveSession(lessonSessionKey(course.id, lesson.id), check.nextSession);
      setSession(check.nextSession);
    },
    [session, currentQuestion, course, lesson, result, isMastered, actions, playSfx]
  );

  const handleContinue = useCallback(async () => {
    if (!session || !course || !lesson) return;
    setResult(null);
    setLastAward(null);
    const nextIndex = session.index + 1;
    if (nextIndex < questions.length) {
      const nextSession: LessonSessionState = { ...session, index: nextIndex };
      setSession(nextSession);
      await saveActiveSession(lessonSessionKey(course.id, lesson.id), nextSession);
      return;
    }
    // Finish the learn phase.
    const stats = sessionStats(session, questions);
    const durationSec = activeSeconds();
    const attempt = attemptId ?? (await actions.startLessonAttempt(course.id, lesson.id));
    await actions.completeLessonAttempt(attempt, {
      durationSec,
      submitted: stats.submitted,
      firstCorrect: stats.firstCorrect,
      total: questions.length,
      accuracy: stats.accuracy,
      xpEarned: session.xpEarned,
      mistakes: stats.wrongQuestionIds.map((id) => ({ questionId: id })),
    });
    await actions.addTime(course.id, durationSec);
    const summary = await actions.finishLesson(course, lesson, {
      xpFromQuestions: session.xpEarned,
      durationSec,
      submitted: stats.submitted,
      firstCorrect: stats.firstCorrect,
      mistakes: stats.wrongQuestionIds.map((id) => ({ questionId: id })),
    });
    const finishData: LessonFinishData = {
      xpFromQuestions: session.xpEarned,
      durationSec,
      submitted: stats.submitted,
      firstCorrect: stats.firstCorrect,
      wrongQuestionIds: stats.wrongQuestionIds,
      questionXp: summary.questionXp,
      lessonBonus: summary.lessonBonus,
      moduleBonus: summary.moduleBonus,
      totalAwarded: summary.totalAwarded,
      newAchievements: summary.newAchievements.map((a) => ({
        id: a.id,
        title: a.title,
        requirement: a.requirement,
        icon: a.icon,
      })),
      newCompanions: summary.newCompanions,
      courseCompleted: summary.courseCompleted,
    };
    if (stats.wrongQuestionIds.length > 0) {
      // Mistakes remain: enter the fix loop instead of the results screen.
      // The lesson completion summary rides along (persisted) so the results
      // screen can be rendered once every pass is fully correct.
      const fix = createFixSession(course, lesson, stats.wrongQuestionIds);
      await saveActiveSession(fixSessionKey(course.id, lesson.id), fix);
      await saveActiveSession(lessonLoopKey(course.id, lesson.id), {
        round: 1,
        pendingIds: stats.wrongQuestionIds,
        lastPass: null,
        finished: finishData,
      });
      setFinished(finishData);
      setFixSession(fix);
      setFixRound(1);
      setLastFixPass(null);
      playSfx('tap');
      setPhase('fixIntro');
      return;
    }
    await clearActiveSession(lessonSessionKey(course.id, lesson.id));
    await clearActiveSession(fixSessionKey(course.id, lesson.id));
    await clearActiveSession(lessonLoopKey(course.id, lesson.id));
    setFinished(finishData);
    playSfx('lesson_complete');
    setPhase('results');
    setBurst((b) => b + 1);
  }, [session, course, lesson, questions, attemptId, actions, activeSeconds, playSfx]);

  // ------------------------------------------------------------------ fix loop
  /** Continue from the loop interstitial into the pending fix pass. */
  const beginFixPass = useCallback(() => {
    if (!fixSession) return;
    setFixResult(null);
    setPhase('fix');
    playSfx('tap');
  }, [fixSession, playSfx]);

  const handleFixSubmit = useCallback(
    async (payload: SubmissionPayload) => {
      if (!fixSession || !course || !lesson) return;
      const question = lesson.questions.find((q) => q.id === fixSession.questionIds[fixSession.index]);
      if (!question) return;
      const check = checkAnswer(question, payload);
      const nextFix: FixSessionState = {
        ...fixSession,
        results: { ...fixSession.results, [question.id]: check.correct },
        payloads: { ...fixSession.payloads, [question.id]: payload },
      };
      setFixResult(check);
      setFixSession(nextFix);
      playSfx(check.correct ? 'correct' : 'wrong');
      await saveActiveSession(fixSessionKey(course.id, lesson.id), nextFix);
    },
    [fixSession, course, lesson, playSfx]
  );

  const handleFixContinue = useCallback(async () => {
    if (!fixSession || !course || !lesson || !finished) return;
    setFixResult(null);
    const nextIndex = fixSession.index + 1;
    if (nextIndex < fixSession.questionIds.length) {
      const nextFix: FixSessionState = { ...fixSession, index: nextIndex };
      setFixSession(nextFix);
      await saveActiveSession(fixSessionKey(course.id, lesson.id), nextFix);
      return;
    }
    // The pass is complete. All correct ends the loop; otherwise loop again
    // with a new fix session holding exactly the still-wrong questions.
    const corrected = Object.values(fixSession.results).filter(Boolean).length;
    const passWrongIds = fixSession.questionIds.filter((id) => !fixSession.results[id]);
    if (passWrongIds.length > 0) {
      // Payloads carry over so the results review can show every fixed
      // question's final answer, not just the last round's.
      const nextFix: FixSessionState = {
        ...createFixSession(course, lesson, passWrongIds),
        payloads: { ...fixSession.payloads },
      };
      await saveActiveSession(fixSessionKey(course.id, lesson.id), nextFix);
      await saveActiveSession(lessonLoopKey(course.id, lesson.id), {
        round: fixRound + 1,
        pendingIds: passWrongIds,
        lastPass: { correct: corrected, total: fixSession.questionIds.length },
        finished,
      });
      setFixSession(nextFix);
      setFixRound((r) => r + 1);
      setLastFixPass({ correct: corrected, total: fixSession.questionIds.length });
      playSfx('tap');
      setPhase('fixIntro');
      return;
    }
    // Loop complete: every mistake has been fixed. Record the total once
    // (matching the previous single-pass behavior) and show the results.
    if (attemptId) {
      await actions.recordCorrection(attemptId, finished.wrongQuestionIds.length);
    }
    await clearActiveSession(fixSessionKey(course.id, lesson.id));
    await clearActiveSession(lessonLoopKey(course.id, lesson.id));
    await clearActiveSession(lessonSessionKey(course.id, lesson.id));
    playSfx('celebrate');
    setPhase('results');
    setBurst((b) => b + 1);
  }, [fixSession, course, lesson, finished, fixRound, attemptId, actions, playSfx]);

  /**
   * "Skip for now": leaves the mistake review without recording corrections.
   * Lesson completion and XP were already recorded when the learn phase
   * finished, so skipping changes nothing about progress - it only ends the
   * loop early and shows the results.
   */
  const skipFixLoop = useCallback(async () => {
    if (!course || !lesson || !finished) return;
    await clearActiveSession(fixSessionKey(course.id, lesson.id));
    await clearActiveSession(lessonLoopKey(course.id, lesson.id));
    await clearActiveSession(lessonSessionKey(course.id, lesson.id));
    setFixSession(null);
    playSfx('tap');
    setPhase('results');
    setBurst((b) => b + 1);
  }, [course, lesson, finished, playSfx]);

  // ------------------------------------------------------------------ guards
  if (!state) return null;
  if (!course && courseLoading) {
    return <LoadingView label="Loading your lesson..." />;
  }
  if (!course || !lesson) {
    return (
      <View style={[styles.root, styles.center]}>
        <Card>
          <Text style={styles.errorTitle}>Lesson not found</Text>
          <Text style={styles.errorBody}>
            {courseError ?? 'This lesson does not exist. Head back to the path.'}
          </Text>
          <Button label="Back" icon="arrow-back" onPress={() => router.back()} style={{ marginTop: 12 }} />
        </Card>
      </View>
    );
  }

  const companion = state.selectedCompanion;
  const module = getModule(course, lesson.moduleId);
  const totalXpOfLesson = lesson.questions.reduce((sum, q) => sum + q.xp, 0);
  const alreadyCompleted = isLessonCompleted(course, lesson.id, state.courses[course.id] ?? {
    completedLessonIds: [],
    testedOut: [],
  });

  // ------------------------------------------------------------------ intro
  if (phase === 'intro') {
    const readMinutes = Math.max(
      1,
      Math.ceil((lesson.questions.length * 30 + (lesson.intro.body?.length ?? 0) / 40) / 60),
    );
    const introText = lesson.intro.body ?? '';
    const introLong = introText.length > 280;
    return (
      <View style={styles.root}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.md, paddingBottom: 120 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerRow}>
            <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
          </View>
          <Text style={styles.lessonTitle}>{lesson.title}</Text>
          <Text style={styles.lessonSubtitle}>{lesson.subtitle}</Text>

          <Card>
            <Text
              style={styles.introBody}
              numberOfLines={introExpanded ? undefined : 6}
              accessibilityLabel={introExpanded ? introText : `Intro hidden. ${introText}`}
            >
              {introText}
            </Text>
            {introLong ? (
              <Pressable
                onPress={() => setIntroExpanded((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={introExpanded ? 'Show less' : 'Read more'}
                accessibilityState={{ expanded: introExpanded }}
                hitSlop={8}
                style={styles.readMoreToggle}
              >
                <Ionicons
                  name={introExpanded ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={C.primary}
                />
                <Text style={[styles.readMoreText, { color: C.primary }]}>
                  {introExpanded ? 'Show less' : 'Read more'}
                </Text>
              </Pressable>
            ) : null}
            {lesson.intro.code ? (
              <View style={{ marginTop: SPACING.md }}>
                <CodeBlock code={lesson.intro.code} lineNumbers />
                {lesson.intro.output ? (
                  <View style={{ marginTop: SPACING.md }}>
                    <CodeBlock code={lesson.intro.output} tag="output" />
                  </View>
                ) : null}
              </View>
            ) : null}
          </Card>

          {lesson.objectives && lesson.objectives.length > 0 ? (
            <Card>
              <Text style={styles.objectivesTitle}>In this lesson</Text>
              {lesson.objectives.map((o) => (
                <View key={o} style={styles.objectiveRow}>
                  <Ionicons name="checkmark-circle" size={14} color={C.success} />
                  <Text style={styles.objectiveText}>{o}</Text>
                </View>
              ))}
            </Card>
          ) : null}

          <Text style={styles.lessonMeta}>
            {lesson.questions.length} question{lesson.questions.length === 1 ? '' : 's'} · about {readMinutes} min
          </Text>
        </ScrollView>
        {/* Start button pinned at the bottom, always visible */}
        <View style={[styles.introFooter, { backgroundColor: C.surface, borderTopColor: C.border, paddingBottom: insets.bottom + SPACING.md }]}>
          <Button
            label={resuming ? 'Preparing...' : alreadyCompleted ? 'Practice again' : 'Start'}
            size="lg"
            fullWidth
            disabled={resuming}
            loading={resuming}
            onPress={beginLearn}
          />
        </View>
      </View>
    );
  }

  // ------------------------------------------------------------------ results
  if (phase === 'results' && finished) {
    const accuracy =
      finished.submitted === 0 ? 0 : Math.round((finished.firstCorrect / finished.submitted) * 100);
    const messageList =
      accuracy === 100
        ? CELEBRATION_MESSAGES.perfect
        : accuracy >= 90
          ? CELEBRATION_MESSAGES.great
          : accuracy >= 70
            ? CELEBRATION_MESSAGES.good
            : CELEBRATION_MESSAGES.needsWork;
    const companionState = accuracy === 100 ? 'celebrate' : accuracy >= 70 ? 'happy' : 'confused';
    const minutes = Math.max(1, Math.round(finished.durationSec / 60));
    const streakAlive = state.streak > 0;

    return (
      <View style={styles.root}>
        <ScrollView
          contentContainerStyle={[styles.content, styles.quizContent]}
          showsVerticalScrollIndicator={false}
        >
          <CharacterStage companion={companion} state={companionState} size="hero" burstKey={burst} />
          <Text style={styles.resultsTitle}>Lesson complete!</Text>
          <Text style={styles.companionMessage}>{pickMessage(messageList)}</Text>

          {/* +N XP - the one number that matters */}
          <Text style={styles.resultsXp}>+{finished.totalAwarded} XP</Text>
          {streakAlive ? (
            <View style={styles.streakInline}>
              <Ionicons name="flame" size={14} color={C.warning} />
              <Text style={styles.streakInlineText}>
                {state.streak} day{state.streak === 1 ? '' : 's'} streak
              </Text>
            </View>
          ) : null}

          {/* Two inline stats */}
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{accuracy}%</Text>
              <Text style={styles.statLabel}>Accuracy</Text>
            </View>
            <View style={[styles.statBox, { borderColor: C.border }]}>
              <Text style={styles.statValue}>{minutes} min</Text>
              <Text style={styles.statLabel}>Time</Text>
            </View>
          </View>

          {/* Collapsed: XP details */}
          {finished.totalAwarded > 0 ? (
            <Card style={styles.collapseCard}>
              <Pressable
                onPress={() => setXpDetailsExpanded((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={xpDetailsExpanded ? 'Hide XP details' : 'Show XP details'}
                accessibilityState={{ expanded: xpDetailsExpanded }}
                style={styles.collapseHeader}
              >
                <Text style={styles.collapseTitle}>XP details</Text>
                <Ionicons
                  name={xpDetailsExpanded ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={C.textMuted}
                />
              </Pressable>
              {xpDetailsExpanded ? (
                <View style={styles.collapseBody}>
                  <Text style={styles.xpDetailRow}>Questions: +{finished.questionXp}</Text>
                  <Text style={styles.xpDetailRow}>
                    Lesson bonus: +{finished.lessonBonus}
                    {finished.lessonBonus === 0 ? ' (already earned)' : ''}
                  </Text>
                  <Text style={styles.xpDetailRow}>
                    Unit bonus: +{finished.moduleBonus}
                    {finished.moduleBonus > 0 ? ' (unit cleared!)' : ''}
                  </Text>
                </View>
              ) : null}
            </Card>
          ) : null}

          {/* Collapsed: review answers */}
          <Card style={styles.collapseCard}>
            <Pressable
              onPress={() => setReviewExpanded((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={reviewExpanded ? 'Hide answers' : 'Review answers'}
              accessibilityState={{ expanded: reviewExpanded }}
              style={styles.collapseHeader}
            >
              <Text style={styles.collapseTitle}>Review answers</Text>
              <Ionicons
                name={reviewExpanded ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={C.textMuted}
              />
            </Pressable>
            {reviewExpanded ? (
              <ScrollView
                style={styles.reviewScroll}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
              >
                {questions.map((q, index) => {
                  const outcome = session?.outcomes[q.id];
                  if (!outcome) return null;
                  const payload = outcome.correct
                    ? outcome.payload
                    : (fixSession?.payloads?.[q.id] ?? outcome.payload);
                  const summary = learnerAnswerSummary(q, payload);
                  return (
                    <View key={q.id} style={styles.reviewRow}>
                      <Text style={styles.reviewIndex}>{index + 1}</Text>
                      <View style={styles.reviewBody}>
                        <Text style={styles.reviewPrompt} numberOfLines={2}>
                          {q.prompt}
                        </Text>
                        {summary ? (
                          <Text style={styles.reviewAnswer} numberOfLines={2}>
                            {summary}
                          </Text>
                        ) : null}
                      </View>
                      <Badge
                        label={outcome.correct ? 'First try' : 'Fixed'}
                        tone={outcome.correct ? 'success' : 'primary'}
                        icon={outcome.correct ? 'checkmark-circle' : 'build'}
                      />
                    </View>
                  );
                })}
              </ScrollView>
            ) : null}
          </Card>

          {/* Earned rewards appear only when earned, dismissible */}
          {finished.newAchievements.length > 0 && !achievementsDismissed ? (
            <Card bg={C.successSoft} style={styles.rewardCard}>
              <View style={styles.rewardHeader}>
                <Text style={styles.rewardTitle}>New achievement</Text>
                <Pressable
                  onPress={() => setAchievementsDismissed(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss"
                  hitSlop={12}
                >
                  <Ionicons name="close" size={18} color={C.textMuted} />
                </Pressable>
              </View>
              {finished.newAchievements.map((a) => (
                <View key={a.id} style={styles.rewardRow}>
                  <Ionicons name={a.icon as keyof typeof Ionicons.glyphMap} size={18} color={C.success} />
                  <Text style={styles.rewardText}>{a.title}</Text>
                </View>
              ))}
            </Card>
          ) : null}

          {finished.newCompanions.length > 0 && !companionDismissed ? (
            <Card bg={C.primarySoft} style={styles.rewardCard}>
              <View style={styles.rewardHeader}>
                <Text style={styles.rewardTitle}>New companion</Text>
                <Pressable
                  onPress={() => setCompanionDismissed(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss"
                  hitSlop={12}
                >
                  <Ionicons name="close" size={18} color={C.textMuted} />
                </Pressable>
              </View>
              {finished.newCompanions.map((id) => (
                <Text key={id} style={styles.rewardText}>
                  {id.charAt(0).toUpperCase() + id.slice(1)} joined you!
                </Text>
              ))}
            </Card>
          ) : null}

          <Button
            label="Continue"
            size="lg"
            fullWidth
            onPress={() => router.replace({ pathname: '/course/[courseId]', params: { courseId: course.id } })}
          />
        </ScrollView>
      </View>
    );
  }

  // ------------------------------------------------------------------ fix loop interstitial
  if (phase === 'fixIntro' && fixSession && finished) {
    const repeat = fixRound > 1;
    return (
      <View style={styles.root}>
        <View style={[styles.quizHeader, { paddingTop: insets.top + SPACING.md }]}>
          <IconButton
            icon="close"
            label="Leave lesson"
            onPress={() => setLeaveDialog(true)}
          />
          <View style={styles.quizProgressWrap}>
            <Text style={styles.quizTitle}>Review mistakes</Text>
          </View>
          <Badge
            label={`${fixSession.questionIds.length} to review`}
            tone="danger"
          />
        </View>
        <ScrollView
          contentContainerStyle={[styles.content, styles.quizContent]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.resultsTitle}>{repeat ? `Round ${fixRound}` : 'Review mistakes'}</Text>
          <CharacterStage companion={companion} state="confused" size="hero" />
          <Text style={styles.companionMessage}>
            {repeat ? FIX_INTRO_COPY.repeat : FIX_INTRO_COPY.first}
          </Text>
          {repeat && lastFixPass ? (
            <Text style={styles.fixLoopHint}>
              You fixed {lastFixPass.correct} of {lastFixPass.total} in the last round. Keep going!
            </Text>
          ) : null}
          <Button
            label="Continue"
            size="lg"
            fullWidth
            onPress={beginFixPass}
            style={{ marginTop: SPACING.md }}
          />
          {repeat ? (
            <Button
              label="Skip for now"
              variant="ghost"
              fullWidth
              onPress={() => {
                void skipFixLoop();
              }}
            />
          ) : null}
        </ScrollView>
        <ConfirmDialog
          visible={leaveDialog}
          title="Leave this lesson?"
          message="Your progress is saved. Resume the fix loop from this lesson anytime."
          confirmLabel="Leave lesson"
          cancelLabel="Keep fixing"
          onConfirm={() => {
            setLeaveDialog(false);
            router.back();
          }}
          onCancel={() => setLeaveDialog(false)}
        />
      </View>
    );
  }

  // ------------------------------------------------------------------ fix phase
  if (phase === 'fix' && fixSession) {
    const fixQuestion = lesson.questions.find((q) => q.id === fixSession.questionIds[fixSession.index]);
    if (!fixQuestion) {
      return <LoadingView />;
    }
    const fixOrder = choiceOrderFor(fixAsSessionState(fixSession), fixQuestion);
    const correctedSoFar = Object.values(fixSession.results).filter(Boolean).length;
    return (
      <View style={styles.root}>
        <View style={[styles.quizHeader, { paddingTop: insets.top + SPACING.md }]}>
          <IconButton
            icon="close"
            label={`Review mistakes, ${correctedSoFar} of ${fixSession.questionIds.length} fixed`}
            onPress={() => setLeaveDialog(true)}
          />
          <View style={styles.quizProgressWrap}>
            <Text style={styles.quizTitle}>Review mistakes</Text>
            <ProgressBar value={fixSession.index} max={fixSession.questionIds.length} height={8} color={C.primary} />
          </View>
          <Badge
            label={`${correctedSoFar}/${fixSession.questionIds.length}`}
            tone={correctedSoFar > 0 ? 'success' : 'neutral'}
          />
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[styles.content, styles.quizContent]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >

          <ExerciseRenderer
            key={fixQuestion.id}
            question={fixQuestion}
            result={fixResult}
            answerOrder={fixOrder ?? undefined}
            arrangeOrder={
              fixQuestion.type === 'arrange_code'
                ? (arrangeOrderFor(fixAsSessionState(fixSession), fixQuestion) ?? undefined)
                : undefined
            }
            onSubmit={handleFixSubmit}
          />
        </ScrollView>

        {fixResult ? (
          <FeedbackFooter
            companion={companion}
            correct={fixResult.correct}
            correctAnswerText={fixResult.correct ? null : fixResult.correctAnswerText}
            monospaceAnswer={answerIsMonospace(fixQuestion)}
            explanation={fixQuestion.explanation}
            primaryLabel={
              fixSession.index + 1 < fixSession.questionIds.length ? 'Next mistake' : 'Finish correction'
            }
            onPrimary={handleFixContinue}
            style={{ paddingBottom: insets.bottom + SPACING.md }}
          />
        ) : null}

        <ConfirmDialog
          visible={leaveDialog}
          title="Leave this lesson?"
          message="Your progress is saved. Resume the fix loop from this lesson anytime."
          confirmLabel="Leave lesson"
          cancelLabel="Keep fixing"
          onConfirm={() => {
            setLeaveDialog(false);
            router.back();
          }}
          onCancel={() => setLeaveDialog(false)}
        />
      </View>
    );
  }

  // ------------------------------------------------------------------ learn phase
  if (phase !== 'learn' || !session || !currentQuestion) {
    return <LoadingView />;
  }

  const answerOrder = choiceOrderFor(session, currentQuestion) ?? undefined;
  const arrangeOrder =
    currentQuestion.type === 'arrange_code' ? arrangeOrderFor(session, currentQuestion) ?? undefined : undefined;

  return (
    <View style={styles.root}>
      {/* Quiz header: close + progress bar only. Position is announced to
          screen readers via accessibilityLabel, not on-screen text. */}
      <View style={[styles.quizHeader, { paddingTop: insets.top + SPACING.md }]}>
        <IconButton
          icon="close"
          label={`Leave lesson, question ${session.index + 1} of ${questions.length}`}
          onPress={() => setLeaveDialog(true)}
        />
        <View style={styles.quizProgressWrap}>
          <ProgressBar
            value={session.index + (result ? 1 : 0)}
            max={questions.length}
            height={8}
            color={C.primary}
          />
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, styles.quizContent]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >

        <ExerciseRenderer
          key={currentQuestion.id}
          question={currentQuestion}
          result={result}
          answerOrder={answerOrder}
          arrangeOrder={arrangeOrder}
          onSubmit={handleSubmit}
        />
      </ScrollView>

      {/* Feedback footer (normal flex child - never covers the exercise) */}
      {result ? (
        <FeedbackFooter
          companion={companion}
          correct={result.correct}
          xpLabel={
            result.correct && lastAward && lastAward > 0
              ? `+${lastAward} XP`
              : null
          }
          correctAnswerText={result.correct ? null : result.correctAnswerText}
          monospaceAnswer={answerIsMonospace(currentQuestion)}
          explanation={currentQuestion.explanation}
          primaryLabel={session.index + 1 < questions.length ? 'Continue' : 'Finish lesson'}
          onPrimary={handleContinue}
          style={{ paddingBottom: insets.bottom + SPACING.md }}
        />
      ) : null}

      <ConfirmDialog
        visible={leaveDialog}
        title="Quit lesson?"
        message="Your progress is saved. You can pick up where you left off anytime."
        confirmLabel="Quit"
        cancelLabel="Keep going"
        onConfirm={() => {
          setLeaveDialog(false);
          router.back();
        }}
        onCancel={() => setLeaveDialog(false)}
      />
    </View>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.bg,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  errorTitle: {
    fontFamily: FONT.bold,
    fontSize: 18,
    lineHeight: 24,
    color: C.text,
    marginBottom: 8,
  },
  errorBody: {
    fontFamily: FONT.regular,
    fontSize: 14,
    lineHeight: 20,
    color: C.textMuted,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  quizContent: {
    paddingBottom: 60,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
  lessonTitle: {
    fontFamily: FONT.bold,
    fontSize: 24,
    lineHeight: 30,
    color: C.text,
  },
  lessonSubtitle: {
    fontFamily: FONT.regular,
    fontSize: 14,
    lineHeight: 20,
    color: C.textMuted,
  },
  introBody: {
    fontFamily: FONT.regular,
    fontSize: 15,
    lineHeight: 22,
    color: C.text,
  },
  readMoreToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: SPACING.sm,
    minHeight: 32,
  },
  readMoreText: {
    fontFamily: FONT.semibold,
    fontSize: 13,
  },
  objectivesTitle: {
    fontFamily: FONT.bold,
    fontSize: 15,
    lineHeight: 20,
    color: C.text,
    marginBottom: SPACING.sm,
  },
  objectiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 6,
  },
  objectiveText: {
    flex: 1,
    fontFamily: FONT.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: C.textMuted,
  },
  lessonMeta: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: C.textFaint,
    textAlign: 'center',
  },
  introFooter: {
    borderTopWidth: 0.5,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  quizHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
  },
  quizProgressWrap: {
    flex: 1,
    paddingHorizontal: SPACING.sm,
    gap: 6,
  },
  quizTitle: {
    fontFamily: FONT.bold,
    fontSize: 15,
    lineHeight: 20,
    color: C.text,
  },
  resultsTitle: {
    fontFamily: FONT.bold,
    fontSize: 24,
    lineHeight: 30,
    color: C.text,
    textAlign: 'center',
  },
  resultsXp: {
    fontFamily: FONT.bold,
    fontSize: 40,
    color: C.success,
    textAlign: 'center',
  },
  streakInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  streakInlineText: {
    fontFamily: FONT.semibold,
    fontSize: 14,
    color: C.textMuted,
  },
  companionMessage: {
    fontFamily: FONT.regular,
    fontSize: 15,
    lineHeight: 22,
    color: C.textMuted,
    textAlign: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  statBox: {
    flex: 1,
    backgroundColor: C.surface,
    borderRadius: 14,
    borderWidth: 0.5,
    borderColor: C.border,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    fontFamily: FONT.bold,
    fontSize: 20,
    color: C.text,
  },
  statLabel: {
    fontFamily: FONT.regular,
    fontSize: 13,
    color: C.textMuted,
  },
  collapseCard: {
    padding: SPACING.md,
  },
  collapseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
  },
  collapseTitle: {
    fontFamily: FONT.semibold,
    fontSize: 15,
    color: C.text,
  },
  collapseBody: {
    gap: 6,
    marginTop: SPACING.sm,
  },
  xpDetailRow: {
    fontFamily: FONT.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: C.textMuted,
  },
  reviewScroll: {
    maxHeight: 300,
    marginTop: SPACING.sm,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  reviewIndex: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: C.textFaint,
    width: 20,
  },
  reviewBody: {
    flex: 1,
    gap: 2,
  },
  reviewPrompt: {
    fontFamily: FONT.semibold,
    fontSize: 13.5,
    lineHeight: 19,
    color: C.text,
  },
  reviewAnswer: {
    fontFamily: FONT.regular,
    fontSize: 13,
    lineHeight: 18,
    color: C.textMuted,
  },
  rewardCard: {
    gap: SPACING.sm,
  },
  rewardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rewardTitle: {
    fontFamily: FONT.bold,
    fontSize: 15,
    color: C.text,
  },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  rewardText: {
    fontFamily: FONT.semibold,
    fontSize: 14,
    lineHeight: 20,
    color: C.text,
    flex: 1,
  },
  fixLoopHint: {
    fontFamily: FONT.regular,
    fontSize: 14,
    lineHeight: 20,
    color: C.textMuted,
    textAlign: 'center',
  },
});