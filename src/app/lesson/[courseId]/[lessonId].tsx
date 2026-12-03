import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as RNAppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

import { CharacterStage } from '@/components/characters/CharacterStage';
import { ExerciseRenderer } from '@/components/exercises';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { NeoButton } from '@/components/ui/NeoButton';
import { Chip, LoadingView, NeoCard, ProgressBar } from '@/components/ui/primitives';
import { COLORS, FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';
import { useAudio } from '@/features/audio/AudioProvider';
import {
  arrangeOrderFor,
  choiceOrderFor,
  createFixSession,
  createLessonSession,
  fixAsSessionState,
  fixSessionKey,
  lessonSessionKey,
  orderedQuestions,
  sessionStats,
  submitLessonAnswer,
} from '@/features/learning/lessonEngine';
import { checkAnswer } from '@/features/learning/answerValidation';
import {
  getCourse,
  getModule,
  getModuleLessons,
  isLessonCompleted,
} from '@/features/learning/courseRegistry';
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

type Phase = 'intro' | 'learn' | 'results' | 'fix' | 'fixResults';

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

export default function LessonScreen() {
  const params = useLocalSearchParams<{ courseId: string; lessonId: string }>();
  const courseId = Array.isArray(params.courseId) ? params.courseId[0] : params.courseId;
  const lessonId = Array.isArray(params.lessonId) ? params.lessonId[0] : params.lessonId;

  const { state, actions } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { playSfx } = useAudio();

  const course = useMemo(() => (courseId ? getCourse(courseId) : undefined), [courseId]);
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
  const [finished, setFinished] = useState<{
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
  } | null>(null);
  const [fixSession, setFixSession] = useState<FixSessionState | null>(null);
  const [fixResult, setFixResult] = useState<AnswerCheckResult | null>(null);
  const [fixDone, setFixDone] = useState<{ corrected: number; total: number } | null>(null);
  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [resuming, setResuming] = useState(false);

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

  const sheetY = useSharedValue(320);
  useEffect(() => {
    if (result || fixResult) {
      sheetY.value = withSpring(0, { damping: 18, stiffness: 210 });
    } else {
      sheetY.value = 320;
    }
  }, [result, fixResult, sheetY]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetY.value }],
  }));

  // ---------------------------------------------------------------- session bootstrap
  const beginLearn = useCallback(async () => {
    if (!course || !lesson || !state) return;
    setResuming(true);
    const key = lessonSessionKey(course.id, lesson.id);
    const existing = await getActiveSession<LessonSessionState>(key);
    if (existing && existing.questionIds.length > 0 && Object.keys(existing.outcomes).length > 0) {
      // Resume the stored attempt (same seed, same order).
      setSession(existing);
      setQuestions(orderedQuestions(lesson, existing));
      const id = await actions.startLessonAttempt(course.id, lesson.id);
      setAttemptId(id);
      setPhase('learn');
      setResuming(false);
      return;
    }
    if (existing) {
      await clearActiveSession(key);
    }
    const fresh = createLessonSession(course, lesson);
    setSession(fresh);
    setQuestions(orderedQuestions(lesson, fresh));
    await saveActiveSession(key, fresh);
    const id = await actions.startLessonAttempt(course.id, lesson.id);
    setAttemptId(id);
    startedAtRef.current = Date.now();
    activeSecRef.current = 0;
    setPhase('learn');
    setResuming(false);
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
    // Finish the lesson.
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
    await clearActiveSession(lessonSessionKey(course.id, lesson.id));
    setFinished({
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
    });
    playSfx('lesson_complete');
    setPhase('results');
    setBurst((b) => b + 1);
  }, [session, course, lesson, questions, attemptId, actions, activeSeconds, playSfx]);

  // ------------------------------------------------------------------ fix mistakes
  const startFix = useCallback(async () => {
    if (!course || !lesson || !finished) return;
    const key = fixSessionKey(course.id, lesson.id);
    const existing = await getActiveSession<FixSessionState>(key);
    let fix: FixSessionState;
    if (existing && existing.questionIds.length > 0) {
      fix = existing;
    } else {
      fix = createFixSession(course, lesson, finished.wrongQuestionIds);
      await saveActiveSession(key, fix);
    }
    setFixSession(fix);
    setFixResult(null);
    setPhase('fix');
    playSfx('tap');
  }, [course, lesson, finished, playSfx]);

  const handleFixSubmit = useCallback(
    async (payload: SubmissionPayload) => {
      if (!fixSession || !course || !lesson) return;
      const question = lesson.questions.find((q) => q.id === fixSession.questionIds[fixSession.index]);
      if (!question) return;
      const check = checkAnswer(question, payload);
      const nextFix: FixSessionState = {
        ...fixSession,
        results: { ...fixSession.results, [question.id]: check.correct },
      };
      setFixResult(check);
      setFixSession(nextFix);
      playSfx(check.correct ? 'correct' : 'wrong');
      await saveActiveSession(fixSessionKey(course.id, lesson.id), nextFix);
    },
    [fixSession, course, lesson, playSfx]
  );

  const handleFixContinue = useCallback(async () => {
    if (!fixSession || !course || !lesson) return;
    setFixResult(null);
    const nextIndex = fixSession.index + 1;
    if (nextIndex < fixSession.questionIds.length) {
      const nextFix: FixSessionState = { ...fixSession, index: nextIndex };
      setFixSession(nextFix);
      await saveActiveSession(fixSessionKey(course.id, lesson.id), nextFix);
      return;
    }
    const corrected = Object.values(fixSession.results).filter(Boolean).length;
    if (attemptId) {
      await actions.recordCorrection(attemptId, corrected);
    }
    await clearActiveSession(fixSessionKey(course.id, lesson.id));
    setFixDone({ corrected, total: fixSession.questionIds.length });
    playSfx('celebrate');
    setPhase('fixResults');
    setBurst((b) => b + 1);
  }, [fixSession, course, lesson, attemptId, actions, playSfx]);

  // ------------------------------------------------------------------ guards
  if (!state || !course || !lesson) {
    return (
      <View style={[styles.root, styles.center]}>
        <NeoCard>
          <Text style={styles.errorTitle}>Lesson not found</Text>
          <Text style={styles.errorBody}>This quest does not exist. Head back to the path.</Text>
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
              <Ionicons name="chevron-back" size={26} color={COLORS.navy} />
            </Pressable>
            <Chip label={module?.title ?? ''} icon="map" bg={COLORS.secondaryBlue} />
            <Chip label={course.title} icon="school" bg={COLORS.surface} />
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
              <Chip label="This snippet has a bug on purpose" icon="bug" bg={COLORS.coral} />
            ) : null}
          </NeoCard>

          {lesson.objectives && lesson.objectives.length > 0 ? (
            <NeoCard>
              <Text style={styles.objectivesTitle}>In this lesson</Text>
              {lesson.objectives.map((o) => (
                <View key={o} style={styles.objectiveRow}>
                  <Ionicons name="sparkles" size={13} color={COLORS.gold} />
                  <Text style={styles.objectiveText}>{o}</Text>
                </View>
              ))}
            </NeoCard>
          ) : null}

          <NeoCard bg={COLORS.secondaryBlue}>
            <View style={styles.questMetaRow}>
              <CharacterStage companion={companion} size="md" style={styles.questSprite} />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={styles.questMetaTitle}>Your quest</Text>
                <View style={styles.questMetaList}>
                  <View style={styles.questMetaItem}>
                    <Ionicons name="help-circle" size={14} color={COLORS.primary} />
                    <Text style={styles.questMetaText}>{lesson.questions.length} exercises</Text>
                  </View>
                  <View style={styles.questMetaItem}>
                    <Ionicons name="flash" size={14} color={COLORS.gold} />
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
            <Chip label={`+${finished.totalAwarded} XP`} icon="flash" bg={COLORS.yellow} textStyle={{ fontSize: 14 }} />
            <Chip
              label={`${finished.firstCorrect}/${finished.submitted} correct`}
              icon="checkmark-circle"
              bg={COLORS.mint}
              textStyle={{ fontSize: 14 }}
            />
            <Chip label={`${accuracy}% accuracy`} icon="stats-chart" bg={COLORS.secondaryBlue} textStyle={{ fontSize: 14 }} />
            <Chip label={`${minutes} min`} icon="time" bg={COLORS.lavender} textStyle={{ fontSize: 14 }} />
          </View>

          <NeoCard style={styles.resultCard}>
            <View style={styles.resultRow}>
              <Ionicons name="flash" size={16} color={COLORS.gold} />
              <Text style={styles.resultRowText}>First-attempt XP: +{finished.questionXp}</Text>
            </View>
            <View style={styles.resultRow}>
              <Ionicons name="ribbon" size={16} color={COLORS.success} />
              <Text style={styles.resultRowText}>
                Lesson bonus: +{finished.lessonBonus} {finished.lessonBonus === 0 ? '(already earned)' : ''}
              </Text>
            </View>
            <View style={styles.resultRow}>
              <Ionicons name="cube" size={16} color={COLORS.primary} />
              <Text style={styles.resultRowText}>
                Module bonus: +{finished.moduleBonus} {finished.moduleBonus > 0 ? '(module cleared!)' : ''}
              </Text>
            </View>
          </NeoCard>

          {mod ? (
            <NeoCard bg={COLORS.secondaryBlue} style={styles.resultCard}>
              <Text style={styles.moduleProgressTitle}>{mod.title}</Text>
              <ProgressBar value={modDone} max={modLessons} style={{ marginTop: 8 }} />
              <Text style={styles.moduleProgressCount}>
                {modDone}/{modLessons} lessons completed
              </Text>
            </NeoCard>
          ) : null}

          {finished.wrongQuestionIds.length > 0 ? (
            <NeoCard bg={COLORS.coral} style={styles.resultCard}>
              <Text style={styles.fixTitle}>
                {finished.wrongQuestionIds.length} mistake{finished.wrongQuestionIds.length === 1 ? '' : 's'} to fix
              </Text>
              <Text style={styles.fixHint}>
                Your first-attempt accuracy stays as it is. Fixing mistakes shows real mastery.
              </Text>
              <NeoButton
                label="Fix mistakes"
                icon="build"
                size="lg"
                fullWidth
                onPress={startFix}
                style={{ marginTop: SPACING.md }}
              />
            </NeoCard>
          ) : (
            <NeoCard bg={COLORS.mint} style={styles.resultCard}>
              <Text style={styles.fixTitle}>No mistakes to fix!</Text>
              <Text style={styles.fixHint}>Every answer was right on the first try.</Text>
            </NeoCard>
          )}

          {finished.newAchievements.length > 0 ? (
            <NeoCard bg={COLORS.yellow} style={styles.resultCard}>
              <Text style={styles.newBadgeTitle}>New achievements</Text>
              {finished.newAchievements.map((a) => (
                <View key={a.id} style={styles.newBadgeRow}>
                  <Ionicons name={a.icon as keyof typeof Ionicons.glyphMap} size={16} color={COLORS.navy} />
                  <Text style={styles.newBadgeText}>
                    {a.title} - {a.requirement}
                  </Text>
                </View>
              ))}
              <Text style={styles.newBadgeHint}>Mochi the cat is very impressed.</Text>
            </NeoCard>
          ) : null}

          {finished.newCompanions.length > 0 ? (
            <NeoCard bg={COLORS.lavender} style={styles.resultCard}>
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
            onPress={() => {
              setPhase('results');
              setFixSession(null);
              setFixResult(null);
            }}
            accessibilityRole="button"
            accessibilityLabel="Back to results"
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={26} color={COLORS.navy} />
          </Pressable>
          <View style={{ flex: 1, paddingHorizontal: SPACING.md }}>
            <Text style={styles.quizTitle}>Fix mistakes</Text>
            <ProgressBar value={fixSession.index} max={fixSession.questionIds.length} height={10} color={COLORS.primary} />
          </View>
          <Chip
            label={`${correctedSoFar}/${fixSession.questionIds.length}`}
            icon="build"
            bg={COLORS.mint}
          />
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, styles.quizContent]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.questionMetaRow}>
            <Text style={styles.questionCount}>
              Mistake {fixSession.index + 1} of {fixSession.questionIds.length}
            </Text>
            <Chip label="Second chance - no XP" icon="refresh" bg={COLORS.lavender} />
          </View>

          <ExerciseRenderer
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
          <View style={{ height: 130 }} />
        </ScrollView>

        {fixResult ? (
          <Animated.View
            style={[
              styles.sheet,
              { paddingBottom: insets.bottom + SPACING.lg },
              sheetStyle,
              neoShadow(5, COLORS.shadow),
            ]}
          >
            <View style={styles.sheetDrag} />
            <View style={styles.sheetBody}>
              <CharacterStage
                companion={companion}
                state={fixResult.correct ? 'happy' : 'confused'}
                size="md"
                burstKey={fixResult.correct ? burst : 0}
                style={styles.sheetSprite}
              />
              <View style={{ flex: 1, gap: 6 }}>
                <Text
                  style={[
                    styles.sheetTitle,
                    { color: fixResult.correct ? COLORS.success : COLORS.danger },
                  ]}
                >
                  {fixResult.correct ? 'Fixed!' : 'Still tricky!'}
                </Text>
                <Text style={styles.fixSheetHint}>
                  {fixResult.correct
                    ? 'This mistake is corrected. Your original accuracy stays unchanged.'
                    : 'Read the explanation - mastery grows with every review.'}
                </Text>
              </View>
            </View>
            <Text style={styles.explanation}>{fixQuestion.explanation}</Text>
            <NeoButton
              label={
                fixSession.index + 1 < fixSession.questionIds.length ? 'Next mistake' : 'Finish correction'
              }
              icon="arrow-forward"
              size="lg"
              fullWidth
              onPress={handleFixContinue}
            />
          </Animated.View>
        ) : null}
      </View>
    );
  }

  // ------------------------------------------------------------------ fix results
  if (phase === 'fixResults' && fixDone) {
    const allFixed = fixDone.corrected === fixDone.total;
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.xl }]}>
          <Text style={styles.resultsTitle}>Mistakes reviewed!</Text>
          <CharacterStage
            companion={companion}
            state={allFixed ? 'celebrate' : 'happy'}
            size="hero"
            burstKey={burst}
          />
          <Text style={styles.companionMessage}>
            {allFixed
              ? 'Every mistake corrected! That is real mastery.'
              : 'You reviewed them all - revisit the lesson anytime to strengthen the tricky parts.'}
          </Text>
          <NeoCard bg={COLORS.secondaryBlue} style={styles.resultCard}>
            <View style={styles.resultRow}>
              <Ionicons name="build" size={16} color={COLORS.primary} />
              <Text style={styles.resultRowText}>
                Corrected: {fixDone.corrected}/{fixDone.total}
              </Text>
            </View>
            <View style={styles.resultRow}>
              <Ionicons name="shield-checkmark" size={16} color={COLORS.success} />
              <Text style={styles.resultRowText}>First-attempt accuracy: unchanged</Text>
            </View>
          </NeoCard>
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
          <Ionicons name="chevron-back" size={26} color={COLORS.navy} />
        </Pressable>
        <View style={{ flex: 1, paddingHorizontal: SPACING.md }}>
          <Text style={styles.quizTitle} numberOfLines={1}>
            {lesson.title}
          </Text>
          <ProgressBar
            value={session.index + (result ? 1 : 0)}
            max={questions.length}
            height={10}
            color={COLORS.success}
          />
        </View>
        <Chip label={`+${session.xpEarned} XP`} icon="flash" bg={COLORS.yellow} />
      </View>

      <ScrollView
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
              <Chip label="Mastered - 0 XP" icon="star" bg={COLORS.lavender} />
            ) : (
              <Chip label={`${currentQuestion.xp} XP`} icon="flash" bg={COLORS.secondaryBlue} />
            )}
          </View>
        </View>

        <Text style={styles.prompt}>{currentQuestion.prompt}</Text>

        <ExerciseRenderer
          question={currentQuestion}
          result={result}
          answerOrder={answerOrder}
          arrangeOrder={arrangeOrder}
          onSubmit={handleSubmit}
        />
        <View style={{ height: 130 }} />
      </ScrollView>

      {/* Feedback sheet */}
      {result ? (
        <Animated.View
          style={[
            styles.sheet,
            { paddingBottom: insets.bottom + SPACING.lg },
            sheetStyle,
            neoShadow(5, COLORS.shadow),
          ]}
        >
          <View style={styles.sheetDrag} />
          <View style={styles.sheetBody}>
            <CharacterStage
              companion={companion}
              state={result.correct ? 'happy' : 'confused'}
              size="md"
              burstKey={result.correct ? burst : 0}
              style={styles.sheetSprite}
            />
            <View style={{ flex: 1, gap: 6 }}>
              <Text
                style={[styles.sheetTitle, { color: result.correct ? COLORS.success : COLORS.danger }]}
              >
                {result.correct ? 'Nice work!' : 'Not quite!'}
              </Text>
              {result.correct ? (
                <Chip
                  label={lastAward && lastAward > 0 ? `+${lastAward} XP` : 'Already mastered - +0 XP'}
                  icon="flash"
                  bg={lastAward && lastAward > 0 ? COLORS.yellow : COLORS.secondaryBlue}
                />
              ) : (
                <Text style={styles.fixSheetHint} numberOfLines={3}>
                  Saved for the end: you can fix this in Fix Mistakes.
                </Text>
              )}
            </View>
          </View>
          {!result.correct ? (
            <Text style={styles.correctAnswerText} numberOfLines={4}>
              Correct answer: {result.correctAnswerText}
            </Text>
          ) : null}
          <Text style={styles.explanation}>{currentQuestion.explanation}</Text>
          <NeoButton
            label={session.index + 1 < questions.length ? 'Continue' : 'Finish lesson'}
            icon="arrow-forward"
            size="lg"
            fullWidth
            onPress={handleContinue}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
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
    color: COLORS.navy,
    marginTop: SPACING.md,
  },
  lessonSubtitle: {
    fontFamily: FONT.semibold,
    fontSize: 14,
    color: COLORS.primary,
    marginTop: -SPACING.md + 4,
  },
  introBody: {
    fontFamily: FONT.regular,
    fontSize: 15,
    lineHeight: 23,
    color: COLORS.navy,
  },
  objectivesTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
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
    color: COLORS.navy,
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
    color: COLORS.navy,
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
    color: COLORS.navy,
  },
  questMetaHint: {
    fontFamily: FONT.regular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  replayHint: {
    fontFamily: FONT.semibold,
    fontSize: 12.5,
    color: COLORS.textMuted,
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
    color: COLORS.navy,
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
    color: COLORS.navy,
  },
  prompt: {
    fontFamily: FONT.bold,
    fontSize: 18,
    lineHeight: 26,
    color: COLORS.navy,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.surface,
    borderTopWidth: 2.5,
    borderTopColor: COLORS.navy,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
    maxHeight: 420,
  },
  sheetDrag: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.shadow,
  },
  sheetBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  sheetSprite: {
    marginLeft: -14,
  },
  sheetTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 20,
  },
  fixSheetHint: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    color: COLORS.navy,
  },
  correctAnswerText: {
    fontFamily: FONT.monoBold,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.navy,
    backgroundColor: COLORS.mint,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    overflow: 'hidden',
  },
  explanation: {
    fontFamily: FONT.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.navy,
    opacity: 0.85,
  },
  resultsTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 32,
    color: COLORS.navy,
    textAlign: 'center',
  },
  companionMessage: {
    fontFamily: FONT.bold,
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.navy,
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
    color: COLORS.navy,
  },
  moduleProgressTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
  },
  moduleProgressCount: {
    fontFamily: FONT.bold,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 6,
    textAlign: 'right',
  },
  fixTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
  },
  fixHint: {
    fontFamily: FONT.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.navy,
    opacity: 0.75,
  },
  newBadgeTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
  },
  newBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  newBadgeText: {
    fontFamily: FONT.bold,
    fontSize: 13.5,
    color: COLORS.navy,
  },
  newBadgeHint: {
    fontFamily: FONT.regular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  errorTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 20,
    color: COLORS.navy,
  },
  errorBody: {
    fontFamily: FONT.regular,
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 6,
  },
});
