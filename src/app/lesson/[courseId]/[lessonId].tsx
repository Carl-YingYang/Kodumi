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
import { NeoButton } from '@/components/ui/NeoButton';
import { Chip, LoadingView, NeoCard, ProgressBar } from '@/components/ui/primitives';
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
    'Flawless quest! Your companion is amazed!',
    'A perfect run - you truly mastered this!',
  ],
  great: [
    'You did it! Another skill unlocked!',
    'Great quest! Your companion is proud!',
    'Wonderful progress - keep the streak alive!',
  ],
  good: [
    'Nice work! You are getting better!',
    'Good quest! Those concepts are sticking!',
    'Solid effort - onward to the next lesson!',
  ],
  needsWork: [
    'A few tricky ones, but mistakes are how we learn!',
    'Those tricky parts are getting easier every time!',
    'Good quest! Fix your mistakes below to level up.',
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
  first: "Let's fix your mistakes!",
  repeat: "So close — let's try those tricky ones again.",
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

  // Double-tap guards: continue/fix-continue trigger async persistence and
  // phase transitions; a second tap while one is in flight must be ignored.
  const busyRef = useRef(false);
  /** Render mirror of busyRef so the footer CTA can disable itself. */
  const [continueBusy, setContinueBusy] = useState(false);

  // The learn/fix ScrollView. When the feedback footer appears, the screen
  // scrolls so the answered exercise area stays visible above the footer.
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  useEffect(() => {
    if (result || fixResult) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [result, fixResult]);

  // Leaving mid-loop asks for confirmation (header back + hardware back).
  // While the dialog itself is open the listener is released so the modal's
  // own back handling (cancel) works.
  useEffect(() => {
    if ((phase !== 'fix' && phase !== 'fixIntro') || leaveDialog) return;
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
    if (busyRef.current) return;
    busyRef.current = true;
    setContinueBusy(true);
    try {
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
    } finally {
      busyRef.current = false;
      setContinueBusy(false);
    }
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
    if (busyRef.current) return;
    busyRef.current = true;
    setContinueBusy(true);
    try {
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
    } finally {
      busyRef.current = false;
      setContinueBusy(false);
    }
  }, [fixSession, course, lesson, finished, fixRound, attemptId, actions, playSfx]);

  // ------------------------------------------------------------------ guards
  if (!state) return null;
  if (!course && courseLoading) {
    return <LoadingView label="Loading your lesson..." />;
  }
  if (!course || !lesson) {
    return (
      <View style={[styles.root, styles.center]}>
        <NeoCard>
          <Text style={styles.errorTitle}>Lesson not found</Text>
          <Text style={styles.errorBody}>
            {courseError ?? 'This quest does not exist. Head back to the path.'}
          </Text>
          <NeoButton label="Back" icon="arrow-back" onPress={() => router.back()} style={{ marginTop: 12 }} />
        </NeoCard>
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
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.md }]}>
          <View style={styles.headerRow}>
            <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={12}>
              <Ionicons name="chevron-back" size={26} color={C.navy} />
            </Pressable>
            <Chip label={module?.title ?? ''} icon="map" bg={C.secondaryBlue} />
            <Chip label={course.title} icon="school" bg={C.surface} />
          </View>
          <Text style={styles.lessonTitle}>{lesson.title}</Text>
          <Text style={styles.lessonSubtitle}>{lesson.subtitle}</Text>

          <NeoCard style={{ gap: SPACING.lg }}>
            <Text style={styles.introBody}>{lesson.intro.body}</Text>
            {lesson.intro.code ? (
              <View>
                <CodeBlock code={lesson.intro.code} lineNumbers />
                {lesson.intro.output ? (
                  <View style={{ marginTop: SPACING.md }}>
                    <CodeBlock code={lesson.intro.output} tag="output" />
                  </View>
                ) : null}
              </View>
            ) : null}
            {lesson.intro.code && !lesson.intro.output ? (
              <Chip label="This snippet has a bug on purpose" icon="bug" bg={C.coral} />
            ) : null}
          </NeoCard>

          {lesson.objectives && lesson.objectives.length > 0 ? (
            <NeoCard>
              <Text style={styles.objectivesTitle}>In this lesson</Text>
              {lesson.objectives.map((o) => (
                <View key={o} style={styles.objectiveRow}>
                  <Ionicons name="sparkles" size={13} color={C.gold} />
                  <Text style={styles.objectiveText}>{o}</Text>
                </View>
              ))}
            </NeoCard>
          ) : null}

          <NeoCard bg={C.secondaryBlue}>
            <View style={styles.questMetaRow}>
              <CharacterStage companion={companion} size="md" style={styles.questSprite} />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={styles.questMetaTitle}>Your quest</Text>
                <View style={styles.questMetaList}>
                  <View style={styles.questMetaItem}>
                    <Ionicons name="help-circle" size={14} color={C.primary} />
                    <Text style={styles.questMetaText}>{lesson.questions.length} exercises</Text>
                  </View>
                  <View style={styles.questMetaItem}>
                    <Ionicons name="flash" size={14} color={C.gold} />
                    <Text style={styles.questMetaText}>up to {totalXpOfLesson + 20} XP</Text>
                  </View>
                </View>
                <Text style={styles.questMetaHint}>
                  Answer correctly on your first try for full XP. Mistakes can be fixed at the end
                  without changing your first-attempt accuracy.
                </Text>
              </View>
            </View>
          </NeoCard>

          <NeoButton
            label={resuming ? 'Preparing...' : alreadyCompleted ? 'Practice again' : "Let's learn"}
            icon="book"
            size="lg"
            fullWidth
            disabled={resuming}
            onPress={beginLearn}
          />
          {alreadyCompleted ? (
            <Text style={styles.replayHint}>
              You already completed this lesson. Replays never award XP twice.
            </Text>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  // ------------------------------------------------------------------ results
  if (phase === 'results' && finished) {
    const accuracy =
      finished.submitted === 0 ? 0 : Math.round((finished.firstCorrect / finished.submitted) * 100);
    const mod = module;
    const modLessons = mod ? getModuleLessons(course, mod.id).length : 1;
    const modDone = mod
      ? getModuleLessons(course, mod.id).filter((l) =>
          (state.courses[course.id]?.completedLessonIds ?? []).includes(l.id)
        ).length
      : 0;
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

    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.xl }]}>
          <Text style={styles.resultsTitle}>Lesson complete!</Text>
          <CharacterStage companion={companion} state={companionState} size="hero" burstKey={burst} />
          <Text style={styles.companionMessage}>{pickMessage(messageList)}</Text>

          <View style={styles.resultChips}>
            <Chip label={`+${finished.totalAwarded} XP`} icon="flash" bg={C.yellow} textStyle={{ fontSize: 14 }} />
            <Chip
              label={`${finished.firstCorrect}/${finished.submitted} correct`}
              icon="checkmark-circle"
              bg={C.mint}
              textStyle={{ fontSize: 14 }}
            />
            <Chip label={`${accuracy}% accuracy`} icon="stats-chart" bg={C.secondaryBlue} textStyle={{ fontSize: 14 }} />
            <Chip label={`${minutes} min`} icon="time" bg={C.lavender} textStyle={{ fontSize: 14 }} />
          </View>

          <NeoCard style={styles.resultCard}>
            <View style={styles.resultRow}>
              <Ionicons name="flash" size={16} color={C.gold} />
              <Text style={styles.resultRowText}>First-attempt XP: +{finished.questionXp}</Text>
            </View>
            <View style={styles.resultRow}>
              <Ionicons name="ribbon" size={16} color={C.success} />
              <Text style={styles.resultRowText}>
                Lesson bonus: +{finished.lessonBonus} {finished.lessonBonus === 0 ? '(already earned)' : ''}
              </Text>
            </View>
            <View style={styles.resultRow}>
              <Ionicons name="cube" size={16} color={C.primary} />
              <Text style={styles.resultRowText}>
                Module bonus: +{finished.moduleBonus} {finished.moduleBonus > 0 ? '(module cleared!)' : ''}
              </Text>
            </View>
          </NeoCard>

          {mod ? (
            <NeoCard bg={C.secondaryBlue} style={styles.resultCard}>
              <Text style={styles.moduleProgressTitle}>{mod.title}</Text>
              <ProgressBar value={modDone} max={modLessons} style={{ marginTop: 8 }} />
              <Text style={styles.moduleProgressCount}>
                {modDone}/{modLessons} lessons completed
              </Text>
            </NeoCard>
          ) : null}

          <NeoCard style={[styles.resultCard, styles.reviewPanel]}>
            <Text style={styles.reviewHeading}>Your answers</Text>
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
                    <Chip
                      label={outcome.correct ? 'First try' : 'Fixed'}
                      icon={outcome.correct ? 'checkmark-circle' : 'build'}
                      bg={outcome.correct ? C.mint : C.lavender}
                    />
                  </View>
                );
              })}
            </ScrollView>
          </NeoCard>

          {finished.newAchievements.length > 0 ? (
            <NeoCard bg={C.yellow} style={styles.resultCard}>
              <Text style={styles.newBadgeTitle}>New achievements</Text>
              {finished.newAchievements.map((a) => (
                <View key={a.id} style={styles.newBadgeRow}>
                  <Ionicons name={a.icon as keyof typeof Ionicons.glyphMap} size={16} color={C.navy} />
                  <Text style={styles.newBadgeText}>
                    {a.title} - {a.requirement}
                  </Text>
                </View>
              ))}
              <Text style={styles.newBadgeHint}>Mochi the cat is very impressed.</Text>
            </NeoCard>
          ) : null}

          {finished.newCompanions.length > 0 ? (
            <NeoCard bg={C.lavender} style={styles.resultCard}>
              <Text style={styles.newBadgeTitle}>New companion unlocked</Text>
              {finished.newCompanions.map((id) => (
                <Text key={id} style={styles.newBadgeText}>
                  {id.charAt(0).toUpperCase() + id.slice(1)} joined your journey!
                </Text>
              ))}
              <Text style={styles.newBadgeHint}>Say hello on the Companions tab.</Text>
            </NeoCard>
          ) : null}

          <NeoButton
            label="Back to course path"
            icon="map"
            size="lg"
            fullWidth
            onPress={() => router.replace({ pathname: '/course/[courseId]', params: { courseId: course.id } })}
          />
          <NeoButton
            label="Dashboard"
            variant="secondary"
            icon="home"
            fullWidth
            onPress={() => router.replace('/(tabs)/home')}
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
          <Pressable
            onPress={() => setLeaveDialog(true)}
            accessibilityRole="button"
            accessibilityLabel="Leave lesson"
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={26} color={C.navy} />
          </Pressable>
          <View style={{ flex: 1, paddingHorizontal: SPACING.md }}>
            <Text style={styles.quizTitle}>Fix mistakes</Text>
          </View>
          <Chip
            label={`${fixSession.questionIds.length} to fix`}
            icon="build"
            bg={C.coral}
          />
        </View>
        <ScrollView
          contentContainerStyle={[styles.content, styles.quizContent]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.resultsTitle}>{repeat ? `Round ${fixRound}` : 'Mistakes to fix'}</Text>
          <CharacterStage companion={companion} state="confused" size="hero" />
          <Text style={styles.companionMessage}>
            {repeat ? FIX_INTRO_COPY.repeat : FIX_INTRO_COPY.first}
          </Text>
          {repeat && lastFixPass ? (
            <Text style={styles.fixLoopHint}>
              You fixed {lastFixPass.correct} of {lastFixPass.total} in the last round. Keep going!
            </Text>
          ) : null}
          <NeoButton
            label="Continue"
            icon="arrow-forward"
            size="lg"
            fullWidth
            onPress={beginFixPass}
            style={{ marginTop: SPACING.md }}
          />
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
          <Pressable
            onPress={() => setLeaveDialog(true)}
            accessibilityRole="button"
            accessibilityLabel="Leave lesson"
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={26} color={C.navy} />
          </Pressable>
          <View style={{ flex: 1, paddingHorizontal: SPACING.md }}>
            <Text style={styles.quizTitle}>Fix mistakes</Text>
            <ProgressBar value={fixSession.index} max={fixSession.questionIds.length} height={10} color={C.primary} />
          </View>
          <Chip
            label={`${correctedSoFar}/${fixSession.questionIds.length}`}
            icon="build"
            bg={C.mint}
          />
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[styles.content, styles.quizContent]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.questionMetaRow}>
            <Text style={styles.questionCount}>
              Mistake {fixSession.index + 1} of {fixSession.questionIds.length}
            </Text>
            <Chip label="Second chance - no XP" icon="refresh" bg={C.lavender} />
          </View>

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
            disabled={continueBusy}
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
      {/* Quiz header */}
      <View style={[styles.quizHeader, { paddingTop: insets.top + SPACING.md }]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Leave lesson"
          hitSlop={12}
        >
          <Ionicons name="chevron-back" size={26} color={C.navy} />
        </Pressable>
        <View style={{ flex: 1, paddingHorizontal: SPACING.md }}>
          <Text style={styles.quizTitle} numberOfLines={1}>
            {lesson.title}
          </Text>
          <ProgressBar
            value={session.index + (result ? 1 : 0)}
            max={questions.length}
            height={10}
            color={C.success}
          />
        </View>
        <Chip label={`+${session.xpEarned} XP`} icon="flash" bg={C.yellow} />
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, styles.quizContent]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.questionMetaRow}>
          <Text style={styles.questionCount}>
            Question {session.index + 1} of {questions.length}
          </Text>
          <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
            {isMastered(currentQuestion.id) ? (
              <Chip label="Mastered - 0 XP" icon="star" bg={C.lavender} />
            ) : (
              <Chip label={`${currentQuestion.xp} XP`} icon="flash" bg={C.secondaryBlue} />
            )}
          </View>
        </View>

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
            result.correct
              ? lastAward && lastAward > 0
                ? `+${lastAward} XP`
                : 'Already mastered - +0 XP'
              : null
          }
          correctAnswerText={result.correct ? null : result.correctAnswerText}
          monospaceAnswer={answerIsMonospace(currentQuestion)}
          explanation={currentQuestion.explanation}
          primaryLabel={session.index + 1 < questions.length ? 'Continue' : 'Finish lesson'}
          onPrimary={handleContinue}
          disabled={continueBusy}
          style={{ paddingBottom: insets.bottom + SPACING.md }}
        />
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.background,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 60,
    gap: SPACING.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  lessonTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 30,
    color: C.navy,
    marginTop: SPACING.md,
  },
  lessonSubtitle: {
    fontFamily: FONT.semibold,
    fontSize: 14,
    color: C.primary,
    marginTop: -SPACING.md + 4,
  },
  introBody: {
    fontFamily: FONT.regular,
    fontSize: 15,
    lineHeight: 23,
    color: C.navy,
  },
  objectivesTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
    marginBottom: SPACING.sm,
  },
  objectiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  objectiveText: {
    fontFamily: FONT.semibold,
    fontSize: 13.5,
    color: C.navy,
    flex: 1,
  },
  questMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  questSprite: {
    marginLeft: -10,
  },
  questMetaTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
  },
  questMetaList: {
    flexDirection: 'row',
    gap: SPACING.lg,
  },
  questMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  questMetaText: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: C.navy,
  },
  questMetaHint: {
    fontFamily: FONT.regular,
    fontSize: 12,
    lineHeight: 17,
    color: C.textMuted,
  },
  replayHint: {
    fontFamily: FONT.semibold,
    fontSize: 12.5,
    color: C.textMuted,
    textAlign: 'center',
  },
  quizHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.xs,
  },
  quizTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 16,
    color: C.navy,
    marginBottom: 6,
  },
  quizContent: {
    gap: SPACING.lg,
  },
  questionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  questionCount: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
  },
  resultsTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 32,
    color: C.navy,
    textAlign: 'center',
  },
  companionMessage: {
    fontFamily: FONT.bold,
    fontSize: 15,
    lineHeight: 21,
    color: C.navy,
    textAlign: 'center',
    paddingHorizontal: SPACING.lg,
  },
  resultChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    justifyContent: 'center',
  },
  resultCard: {
    alignSelf: 'stretch',
    gap: SPACING.sm,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultRowText: {
    fontFamily: FONT.semibold,
    fontSize: 14,
    color: C.navy,
  },
  moduleProgressTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
  },
  moduleProgressCount: {
    fontFamily: FONT.bold,
    fontSize: 12,
    color: C.textMuted,
    marginTop: 6,
    textAlign: 'right',
  },
  reviewPanel: {
    maxHeight: 300,
    gap: SPACING.sm,
  },
  reviewHeading: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
  },
  reviewScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderWidth: 2,
    borderColor: C.outline,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    backgroundColor: C.surface,
  },
  reviewIndex: {
    fontFamily: FONT.monoBold,
    fontSize: 13.5,
    color: C.navy,
    minWidth: 20,
    textAlign: 'right',
  },
  reviewBody: {
    flex: 1,
    gap: 2,
  },
  reviewPrompt: {
    fontFamily: FONT.semibold,
    fontSize: 13.5,
    lineHeight: 18,
    color: C.navy,
  },
  reviewAnswer: {
    fontFamily: FONT.mono,
    fontSize: 12.5,
    lineHeight: 17,
    color: C.textMuted,
  },
  fixLoopHint: {
    fontFamily: FONT.semibold,
    fontSize: 13.5,
    lineHeight: 19,
    color: C.navy,
    opacity: 0.8,
    textAlign: 'center',
    paddingHorizontal: SPACING.lg,
  },
  newBadgeTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
  },
  newBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  newBadgeText: {
    fontFamily: FONT.bold,
    fontSize: 13.5,
    color: C.navy,
  },
  newBadgeHint: {
    fontFamily: FONT.regular,
    fontSize: 12,
    color: C.textMuted,
  },
  errorTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 20,
    color: C.navy,
  },
  errorBody: {
    fontFamily: FONT.regular,
    fontSize: 14,
    color: C.textMuted,
    marginTop: 6,
  },
});
