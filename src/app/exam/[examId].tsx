import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as RNAppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { CompanionMascot, type MascotState } from '@/components/characters/CompanionMascot';
import { ExerciseRenderer } from '@/components/exercises';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FeedbackFooter, answerIsMonospace } from '@/components/ui/FeedbackFooter';
import { NeoButton } from '@/components/ui/NeoButton';
import { Chip, LoadingView, NeoCard, ProgressBar } from '@/components/ui/primitives';
import { StatusBarScrim } from '@/components/ui/StatusBarScrim';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from "@/constants/theme";
import { TERMS, TERMS_COPY } from "@/constants/terms";
import { useThemeColors } from '@/state/ThemeProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import { checkAnswer } from '@/features/learning/answerValidation';
import { ActiveTimer, formatActiveDuration } from '@/features/learning/activeTimer';
import {
  arrangeOrderFor,
  choiceOrderFor,
  createFixSession,
  fixAsSessionState,
} from '@/features/learning/lessonEngine';
import {
  DIAGNOSTIC_PASS_SCORE,
  examDurationSec,
  generateExamForm,
  getExamBlueprint,
  parseExamId,
} from '@/features/learning/examEngine';
import {
  getModule,
} from '@/features/learning/courseRegistry';
import { useResolvedCourse } from '@/features/learning/customCourses';
import { diagnosticEligibility, recommendedLessons } from '@/features/learning/jumpAhead';
import {
  TOPIC_LABELS,
  type AnswerCheckResult,
  type Question,
  type SubmissionPayload,
} from '@/types';
import {
  clearActiveSession,
  createExamAttempt,
  getActiveSession,
  saveActiveSession,
} from '@/database/repository';
import { useAppState } from '@/state/AppStateProvider';

type Phase = 'intro' | 'running' | 'results' | 'review' | 'fix' | 'fixResults';

interface StoredExamAnswer {
  payload: SubmissionPayload;
  /**
   * Legacy field kept so old persisted sessions still resume. Correctness is
   * recomputed from the payload at submit/review time and never trusted here.
   */
  correct?: boolean;
}

interface ExamSessionPayload {
  attemptId: number;
  examId: string;
  seed: number;
  questionIds: string[];
  choiceOrder: Record<string, string[]>;
  index: number;
  answers: Record<string, StoredExamAnswer>;
  flagged: string[];
  startedAt: string;
  /** Active seconds already spent when this payload was last persisted. */
  elapsedSecSaved: number;
}

const sessionKey = (examId: string) => `exam:${examId}`;

export default function ExamScreen() {
  const params = useLocalSearchParams<{ examId: string }>();
  const examIdRaw = Array.isArray(params.examId) ? params.examId[0] : params.examId;
  const parsed = useMemo(() => (examIdRaw ? parseExamId(examIdRaw) : null), [examIdRaw]);

  const { state, actions } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { playSfx } = useAudio();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  // Bundled catalog courses load on demand; custom Game Master courses
  // hydrate from the offline cache and refresh from Supabase.
  const { course: resolvedCourse, loading: courseLoading, error: courseError, retry: retryCourse } = useResolvedCourse(parsed?.courseId);
  const course = parsed ? resolvedCourse : undefined;
  const moduleId = parsed?.moduleId;
  const kind = parsed?.kind ?? 'module';

  const [phase, setPhase] = useState<Phase>('intro');
  const [session, setSession] = useState<ExamSessionPayload | null>(null);
  const [formQuestions, setFormQuestions] = useState<Question[]>([]);
  const [result, setResult] = useState<{
    score: number;
    passed: boolean;
    passScore: number;
    correctCount: number;
    total: number;
    durationSec: number;
    wrongQuestionIds: string[];
    attemptId: number;
    /** questionId -> correctness, recomputed at submit; used by the review. */
    correctByQid: Record<string, boolean>;
  } | null>(null);
  const [fixSession, setFixSession] = useState<ReturnType<typeof createFixSession> | null>(null);
  const [fixResult, setFixResult] = useState<AnswerCheckResult | null>(null);
  const [fixDone, setFixDone] = useState<{ corrected: number; total: number } | null>(null);
  const [submitDialog, setSubmitDialog] = useState(false);
  const [starting, setStarting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Timer (timed exams count down; untimed exams record elapsed active time).
  // ONE 1s interval drives the whole running phase: each tick updates the
  // single elapsed-seconds state (one re-render per second) and auto-submits
  // a timed exam that has expired. ActiveTimer counts ONLY foreground time
  // while running (the old ref math double-counted every backgrounded span
  // after resume, expiring timed exams early).
  const durationSec = course ? examDurationSec(course, kind, moduleId) : 0;
  const activeTimerRef = useRef<ActiveTimer>(new ActiveTimer());

  useEffect(() => {
    const timer = activeTimerRef.current;
    const sub = RNAppState.addEventListener('change', (appState) => {
      if (phase !== 'running') return;
      if (appState === 'background' || appState === 'inactive') {
        timer.pause(Date.now());
      } else if (appState === 'active') {
        timer.resume(Date.now());
      }
    });
    return () => sub.remove();
  }, [phase]);

  const elapsedActiveSec = useCallback(() => {
    return activeTimerRef.current.elapsedSec(Date.now());
  }, []);

  // Elapsed active time lives in state so renders stay pure; the single 1s
  // interval is the only place that reads the refs.
  const [elapsedSec, setElapsedSec] = useState(0);
  const doSubmitRef = useRef<(auto?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    if (phase !== 'running') return;
    const timer = setInterval(() => {
      const active = elapsedActiveSec();
      setElapsedSec(active);
      if (durationSec > 0 && active >= durationSec) {
        // Timed exam expired: safe automatic submission.
        void doSubmitRef.current(true);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, durationSec, elapsedActiveSec]);

  const remainingSec = durationSec > 0 ? Math.max(0, durationSec - elapsedSec) : 0;

  const questionById = useMemo(() => {
    const map = new Map<string, Question>();
    for (const q of course?.lessons.flatMap((l) => l.questions) ?? []) map.set(q.id, q);
    return map;
  }, [course]);

  // Re-entrancy guard: the confirm button, the timer's auto-submit and rapid
  // double taps must never run two submissions concurrently.
  const submitBusyRef = useRef(false);

  const doSubmit = useCallback(
    async (auto = false) => {
      if (!session || !course || !parsed || !examIdRaw) return;
      if (submitBusyRef.current) return;
      submitBusyRef.current = true;
      try {
        setSubmitDialog(false);
        const duration = elapsedActiveSec();
        // Correctness is computed here (and in the review), never while the
        // learner is still answering - no feedback leaks during the exam.
        const correctByQid: Record<string, boolean> = {};
        for (const q of formQuestions) {
          const saved = session.answers[q.id];
          correctByQid[q.id] = saved ? checkAnswer(q, saved.payload).correct : false;
        }
        const answers = Object.fromEntries(
          formQuestions.map((q) => [q.id, { correct: correctByQid[q.id] }])
        );
        const examResult = await actions.submitExam(
          course,
          examIdRaw,
          kind,
          moduleId,
          session.attemptId,
          formQuestions,
          answers,
          duration
        );
        await clearActiveSession(sessionKey(examIdRaw));
        setResult({
          score: examResult.score,
          passed: examResult.passed,
          passScore: examResult.passScore,
          correctCount: examResult.correctCount,
          total: examResult.total,
          durationSec: examResult.durationSec,
          wrongQuestionIds: examResult.wrongQuestionIds,
          attemptId: session.attemptId,
          correctByQid,
        });
        playSfx('exam_result');
        if (examResult.passed) playSfx('achievement');
        setPhase('results');
        if (auto) playSfx('exam_submit');
      } finally {
        submitBusyRef.current = false;
      }
    },
    [
      session,
      course,
      parsed,
      examIdRaw,
      kind,
      moduleId,
      formQuestions,
      actions,
      elapsedActiveSec,
      playSfx,
      setSubmitDialog,
      setResult,
      setPhase,
    ]
  );

  useEffect(() => {
    doSubmitRef.current = doSubmit;
  }, [doSubmit]);

  const startExam = useCallback(async () => {
    if (!course || !parsed || !examIdRaw) return;
    setStarting(true);
    try {
      // Resume an in-flight attempt when present (attempt consistency).
      const key = sessionKey(examIdRaw);
      const existing = await getActiveSession<ExamSessionPayload>(key);
      if (existing && existing.questionIds.length > 0) {
        setFormQuestions(
          existing.questionIds.map((id) => questionById.get(id)).filter((q): q is Question => Boolean(q))
        );
        setSession(existing);
        activeTimerRef.current.restart(Date.now(), existing.elapsedSecSaved ?? 0);
        setElapsedSec(existing.elapsedSecSaved ?? 0);
        setPhase('running');
        playSfx('tap');
        return;
      }
      const form = generateExamForm(examIdRaw, undefined, course);
      const attemptId = await createExamAttempt(
        course.id,
        form.examId,
        form.kind,
        String(form.seed),
        form.questionIds
      );
      const payload: ExamSessionPayload = {
        attemptId,
        examId: form.examId,
        seed: form.seed,
        questionIds: form.questionIds,
        choiceOrder: form.choiceOrder,
        index: 0,
        answers: {},
        flagged: [],
        startedAt: new Date().toISOString(),
        elapsedSecSaved: 0,
      };
      await saveActiveSession(key, payload);
      setFormQuestions(
        payload.questionIds.map((id) => questionById.get(id)).filter((q): q is Question => Boolean(q))
      );
      setSession(payload);
      activeTimerRef.current.restart(Date.now(), 0);
      setPhase('running');
      playSfx('tap');
    } catch (err) {
      // Never leave the Player on a frozen screen: surface the reason and
      // let them retry or leave. Exam generation can legitimately fail for
      // custom courses whose blueprint no longer matches their questions.
      const message = err instanceof Error ? err.message : 'Could not start the exam';
      setFormError(message);
    } finally {
      setStarting(false);
    }
  }, [course, parsed, examIdRaw, questionById, playSfx, setSession, setFormQuestions, setPhase, setStarting]);

  const persistSession = useCallback(
    async (next: ExamSessionPayload) => {
      if (!examIdRaw) return;
      const withElapsed: ExamSessionPayload = { ...next, elapsedSecSaved: elapsedActiveSec() };
      setSession(withElapsed);
      await saveActiveSession(sessionKey(examIdRaw), withElapsed);
    },
    [examIdRaw, elapsedActiveSec, setSession]
  );

  const currentQuestion = session ? questionById.get(session.questionIds[session.index]) : undefined;

  // The exam-fix ScrollView. When its feedback footer appears, the screen
  // scrolls so the answered exercise area stays visible above the footer.
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  useEffect(() => {
    if (fixResult) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [fixResult]);

  const handleSubmitAnswer = useCallback(
    (payload: SubmissionPayload) => {
      // Exam mode: answers stay editable until submission - every save simply
      // overwrites the stored payload. Correctness is recomputed at submit.
      if (!session || !currentQuestion) return;
      void persistSession({
        ...session,
        answers: {
          ...session.answers,
          [currentQuestion.id]: { payload },
        },
      });
      playSfx('tap');
    },
    [session, currentQuestion, persistSession, playSfx]
  );

  const startExamFix = useCallback(async () => {
    if (!course || !result || !examIdRaw) return;
    const key = `examfix:${examIdRaw}`;
    const existing = await getActiveSession<ReturnType<typeof createFixSession>>(key);
    let fix = existing;
    if (!fix || fix.questionIds.length === 0) {
      fix = createFixSession(
        course,
        { id: examIdRaw, questions: formQuestions, intro: { body: '' } } as never,
        result.wrongQuestionIds
      );
      await saveActiveSession(key, fix);
    }
    setFixSession(fix);
    setFixResult(null);
    setPhase('fix');
    playSfx('tap');
  }, [course, result, examIdRaw, formQuestions, playSfx, setFixSession, setFixResult, setPhase]);

  if (!state) return null;
  if (!course && courseLoading && parsed) {
    return <LoadingView label="Loading your exam..." />;
  }
  if (!course || !parsed) {
    return (
      <View style={[styles.root, styles.center]}>
        <NeoCard>
          <Text style={styles.errorTitle}>{courseError ?? 'Exam not found'}</Text>
          {courseError ? (
            <NeoButton label="Try again" icon="refresh" onPress={retryCourse} style={{ marginTop: SPACING.md }} />
          ) : null}
          <NeoButton label="Back" icon="arrow-back" onPress={() => router.back()} style={{ marginTop: SPACING.md }} />
        </NeoCard>
      </View>
    );
  }

  const blueprint = getExamBlueprint(course, kind, moduleId);
  const mod = moduleId ? getModule(course, moduleId) : undefined;

  const examTitle =
    kind === 'module'
      ? `${mod?.title ?? TERMS.unit} - ${TERMS.unitTest}`
      : kind === 'course'
        ? `${course.title} - ${TERMS.finalTest}`
        : `${TERMS.testOut}: ${mod?.title ?? ''}`;

  // ------------------------------------------------------------------ intro
  if (phase === 'intro') {
    const eligibility = kind === 'diagnostic' && moduleId ? diagnosticEligibility(course, moduleId) : null;
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.md }]}>
          <View style={styles.headerRow}>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={12}
            >
              <Ionicons name="chevron-back" size={26} color={C.navy} />
            </Pressable>
            <Chip
              label={kind === 'diagnostic' ? TERMS.testOut : 'Test'}
              icon={kind === 'diagnostic' ? 'rocket' : 'library'}
              bg={kind === 'diagnostic' ? C.mint : C.lavender}
            />
          </View>

          <Text style={styles.examTitle}>{examTitle}</Text>
          <Text style={styles.examDesc}>
            {kind === 'diagnostic'
              ? eligibility?.reason ??
                'Answer a short randomized assessment. Pass it to skip ahead without losing review access.'
              : 'A randomized assessment covering every topic of this content. Answers stay hidden until you submit.'}
          </Text>

          {kind === 'diagnostic' ? (
            <NeoCard bg={C.mint}>
              <View style={styles.introRow}>
                <Ionicons name="information-circle" size={18} color={C.navy} />
                <Text style={styles.introRowText}>
                  Pass mark {DIAGNOSTIC_PASS_SCORE}%. Passing marks the unit as tested out - you
                  keep review access and the {TERMS_COPY.unitTestLower} stays available. No XP is awarded.
                </Text>
              </View>
              <View style={styles.introRow}>
                <Ionicons name="close-circle" size={18} color={C.navy} />
                <Text style={styles.introRowText}>
                  Not passing changes nothing: Kodumi simply recommends the lessons to study.
                </Text>
              </View>
            </NeoCard>
          ) : (
            <NeoCard bg={C.secondaryBlue}>
              <View style={styles.introGrid}>
                <View style={styles.introStat}>
                  <Text style={styles.introStatValue}>{blueprint?.questionCount ?? '?'}</Text>
                  <Text style={styles.introStatLabel}>questions</Text>
                </View>
                <View style={styles.introStat}>
                  <Text style={styles.introStatValue}>
                    {blueprint && blueprint.durationMinutes > 0 ? `${blueprint.durationMinutes} min` : 'Free'}
                  </Text>
                  <Text style={styles.introStatLabel}>time limit</Text>
                </View>
                <View style={styles.introStat}>
                  <Text style={styles.introStatValue}>{blueprint?.passScore ?? 70}%</Text>
                  <Text style={styles.introStatLabel}>to pass</Text>
                </View>
              </View>
              <View style={[styles.introRow, { marginTop: SPACING.md }]}>
                <Ionicons name="information-circle" size={18} color={C.navy} />
                <Text style={styles.introRowText}>
                  No feedback during the exam: answer, flag questions for review, and submit when
                  ready. Correct answers and explanations unlock after submission.
                </Text>
              </View>
            </NeoCard>
          )}

          {kind !== 'diagnostic' && blueprint ? (
            <NeoCard>
              <Text style={styles.coverageTitle}>Coverage blueprint</Text>
              <View style={styles.coverageList}>
                {blueprint.blueprint.map((item) => (
                  <View key={item.topicId} style={styles.coverageRow}>
                    <Text style={styles.coverageTopic}>{TOPIC_LABELS[item.topicId] ?? item.topicId}</Text>
                    <Chip label={`${item.count}`} icon="help-circle" bg={C.surface} />
                  </View>
                ))}
              </View>
            </NeoCard>
          ) : null}

          {formError ? (
            <NeoCard bg={C.coral}>
              <View style={styles.introRow}>
                <Ionicons name="warning" size={18} color={C.navy} />
                <Text style={styles.introRowText}>{formError}</Text>
              </View>
            </NeoCard>
          ) : null}

          <NeoButton
            label={starting ? 'Preparing...' : 'Start assessment'}
            icon="play"
            size="lg"
            fullWidth
            disabled={starting}
            onPress={startExam}
          />
          <Text style={styles.examNote}>
            Every attempt generates a fresh randomized form: question order, choice order and code
            blocks are re-shuffled.
          </Text>
        </ScrollView>
        <StatusBarScrim />
      </View>
    );
  }

  // ------------------------------------------------------------------ results
  if (phase === 'results' && result) {
    const mascotState: MascotState = result.passed ? 'celebrate' : 'sad';
    const message = result.passed
      ? kind === 'diagnostic'
        ? 'Proven! The module is now marked as tested out.'
        : result.score >= 90
          ? 'Outstanding result! Your companion is thrilled!'
          : 'Passed! Your knowledge is growing strong.'
      : kind === 'diagnostic'
        ? 'Not this time - study the recommended lessons and try again.'
        : 'Needs review - go through the answers, fix mistakes, and retake anytime.';

    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.xl }]}>
          <Text style={styles.resultsTitle}>{result.passed ? 'Exam passed!' : 'Exam submitted'}</Text>
          <CompanionMascot size={192} state={mascotState} burstKey={1} style={{ alignSelf: 'center' }} />
          <Text style={styles.companionMessage}>{message}</Text>

          <View style={styles.scoreRow}>
            <View style={[styles.scoreBox, { backgroundColor: result.passed ? C.mint : C.coral }]}>
              <Text style={styles.scoreValue}>{result.score}%</Text>
              <Text style={styles.scoreLabel}>score</Text>
            </View>
            <View style={styles.scoreBox}>
              <Text style={styles.scoreValue}>
                {result.correctCount}/{result.total}
              </Text>
              <Text style={styles.scoreLabel}>correct</Text>
            </View>
            <View style={styles.scoreBox}>
              <Text style={styles.scoreValue}>{formatActiveDuration(result.durationSec)}</Text>
              <Text style={styles.scoreLabel}>time used</Text>
            </View>
          </View>
          <Text style={styles.passNote}>
            Pass mark: {result.passScore}% - {result.passed ? 'you made it!' : 'keep practicing!'}
          </Text>

          {result.wrongQuestionIds.length > 0 ? (
            <NeoCard bg={C.coral} style={styles.resultCard}>
              <Text style={styles.fixTitle}>
                {result.wrongQuestionIds.length} question
                {result.wrongQuestionIds.length === 1 ? '' : 's'} to review
              </Text>
              <Text style={styles.fixHint}>
                The official score of this attempt never changes. Review and fix mistakes below, or
                retake for a fresh randomized form.
              </Text>
              <View style={styles.resultButtons}>
                <NeoButton
                  label="Review answers"
                  icon="eye"
                  variant="secondary"
                  onPress={() => {
                    playSfx('tap');
                    setPhase('review');
                  }}
                  style={{ flex: 1 }}
                />
                <NeoButton label="Fix mistakes" icon="build" onPress={startExamFix} style={{ flex: 1 }} />
              </View>
            </NeoCard>
          ) : (
            <NeoCard bg={C.mint} style={styles.resultCard}>
              <Text style={styles.fixTitle}>Every answer correct!</Text>
              <NeoButton
                label="Review answers"
                icon="eye"
                variant="secondary"
                onPress={() => setPhase('review')}
                style={{ marginTop: SPACING.md }}
              />
            </NeoCard>
          )}

          {kind === 'diagnostic' && moduleId && !result.passed ? (
            <NeoCard>
              <Text style={styles.fixTitle}>Recommended lessons</Text>
              {recommendedLessons(
                course.id,
                moduleId,
                wrongTopicsByCount(formQuestions, result.wrongQuestionIds),
                course
              ).map((rec) => (
                <View key={rec.lessonId} style={styles.recommendRow}>
                  <Ionicons name="book" size={14} color={C.primary} />
                  <Text style={styles.recommendText} numberOfLines={2}>
                    {rec.title}
                  </Text>
                  <NeoButton
                    label="Study"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      router.replace({
                        pathname: '/lesson/[courseId]/[lessonId]',
                        params: { courseId: course.id, lessonId: rec.lessonId },
                      })
                    }
                  />
                </View>
              ))}
            </NeoCard>
          ) : null}

          <NeoButton
            label="Back to course path"
            icon="map"
            size="lg"
            fullWidth
            onPress={() => router.replace({ pathname: '/course/[courseId]', params: { courseId: course.id } })}
          />
        </ScrollView>
        <StatusBarScrim />
      </View>
    );
  }

  // ------------------------------------------------------------------ review
  if (phase === 'review' && session && result) {
    return (
      <View style={styles.root}>
        <View style={[styles.quizHeader, { paddingTop: insets.top + SPACING.md }]}>
          <Pressable
            onPress={() => setPhase('results')}
            accessibilityRole="button"
            accessibilityLabel="Back to results"
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={26} color={C.navy} />
          </Pressable>
          <View style={{ flex: 1, paddingHorizontal: SPACING.md }}>
            <Text style={styles.quizTitle}>Answer review</Text>
            <Text style={styles.reviewNote}>Official score: {result.score}% (unchanged by review)</Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={[styles.content, styles.quizContent]}>
          {session.questionIds.map((qid, idx) => {
            const q = questionById.get(qid);
            if (!q) return null;
            const isCorrect = result.correctByQid[qid] ?? false;
            const correctText = correctAnswerPreview(q);
            return (
              <NeoCard key={qid} style={styles.reviewCard}>
                <View style={styles.reviewHead}>
                  <Ionicons
                    name={isCorrect ? 'checkmark-circle' : 'close-circle'}
                    size={20}
                    color={isCorrect ? C.success : C.danger}
                  />
                  <Text style={styles.reviewCount}>Question {idx + 1}</Text>
                  <Chip
                    label={isCorrect ? 'Correct' : 'Incorrect'}
                    bg={isCorrect ? C.mint : C.coral}
                  />
                </View>
                <Text style={styles.reviewPrompt}>{q.prompt}</Text>
                {isCorrect ? null : (
                  <View style={styles.correctBox}>
                    <Text style={styles.correctBoxText}>Correct: {correctText}</Text>
                  </View>
                )}
                <Text style={styles.explanation}>{q.explanation}</Text>
              </NeoCard>
            );
          })}
          <NeoButton label="Back to results" icon="arrow-back" fullWidth onPress={() => setPhase('results')} />
        </ScrollView>
      </View>
    );
  }

  // ------------------------------------------------------------------ fix phase
  if (phase === 'fix' && fixSession) {
    const question = formQuestions.find((q) => q.id === fixSession.questionIds[fixSession.index]);
    if (!question) return <LoadingView />;
    const order = choiceOrderFor(fixAsSessionState(fixSession), question);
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
            <Ionicons name="chevron-back" size={26} color={C.navy} />
          </Pressable>
          <View style={{ flex: 1, paddingHorizontal: SPACING.md }}>
            <Text style={styles.quizTitle}>Fix exam mistakes</Text>
            <ProgressBar
              value={fixSession.index}
              max={fixSession.questionIds.length}
              height={10}
              color={C.primary}
            />
          </View>
          <Chip label={`${correctedSoFar}/${fixSession.questionIds.length}`} icon="build" bg={C.mint} />
        </View>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[styles.content, styles.quizContent]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.questionMetaRow}>
            <Text style={styles.questionCount}>
              Question {fixSession.index + 1} of {fixSession.questionIds.length}
            </Text>
            <Chip
              label="Corrections never change the official score"
              icon="shield-checkmark"
              bg={C.lavender}
            />
          </View>
          <ExerciseRenderer
            key={question.id}
            question={question}
            result={fixResult}
            answerOrder={order ?? undefined}
            arrangeOrder={
              question.type === 'arrange_code'
                ? (arrangeOrderFor(fixAsSessionState(fixSession), question) ?? undefined)
                : undefined
            }
            onSubmit={(payload) => {
              const check = checkAnswer(question, payload);
              const nextFix = {
                ...fixSession,
                results: { ...fixSession.results, [question.id]: check.correct },
              };
              setFixSession(nextFix);
              setFixResult(check);
              playSfx(check.correct ? 'correct' : 'wrong');
              saveActiveSession(`examfix:${examIdRaw ?? ''}`, nextFix);
            }}
          />
        </ScrollView>

        {fixResult ? (
          <FeedbackFooter
            correct={fixResult.correct}
            correctAnswerText={fixResult.correct ? null : fixResult.correctAnswerText}
            monospaceAnswer={answerIsMonospace(question)}
            explanation={question.explanation}
            primaryLabel={
              fixSession.index + 1 < fixSession.questionIds.length ? 'Next mistake' : 'Finish correction'
            }
            onPrimary={async () => {
              const nextIndex = fixSession.index + 1;
              if (nextIndex < fixSession.questionIds.length) {
                const nextFix = { ...fixSession, index: nextIndex };
                setFixSession(nextFix);
                setFixResult(null);
                await saveActiveSession(`examfix:${examIdRaw ?? ''}`, nextFix);
                return;
              }
              const corrected = Object.values(fixSession.results).filter(Boolean).length;
              await clearActiveSession(`examfix:${examIdRaw ?? ''}`);
              setFixDone({ corrected, total: fixSession.questionIds.length });
              setFixSession(null);
              setFixResult(null);
              playSfx('celebrate');
              setPhase('fixResults');
            }}
            style={{ paddingBottom: insets.bottom + SPACING.md }}
          />
        ) : null}
      </View>
    );
  }

  // ------------------------------------------------------------------ fix results
  if (phase === 'fixResults' && fixDone) {
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.xl }]}>
          <Text style={styles.resultsTitle}>Corrections reviewed!</Text>
          <CompanionMascot size={192} state="happy" burstKey={1} style={{ alignSelf: 'center' }} />
          <Text style={styles.companionMessage}>
            You corrected {fixDone.corrected} of {fixDone.total} questions. The official exam score
            stays exactly as it was - retake the exam anytime for a fresh score.
          </Text>
          <NeoButton
            label="Back to course path"
            icon="map"
            size="lg"
            fullWidth
            onPress={() => router.replace({ pathname: '/course/[courseId]', params: { courseId: course.id } })}
          />
        </ScrollView>
        <StatusBarScrim />
      </View>
    );
  }

  // ------------------------------------------------------------------ running
  // Empty exam (blueprint produced zero questions): an actionable error card
  // instead of a forever "Loading..." with no way out.
  if (formQuestions.length === 0) {
    return (
      <View style={[styles.root, styles.center]}>
        <NeoCard>
          <Text style={styles.errorTitle}>Exam unavailable</Text>
          <Text style={[styles.companionMessage, { marginTop: 6 }]}>
            This exam has no questions to run. Head back to the course and try again later.
          </Text>
          <NeoButton
            label="Back to course"
            icon="arrow-back"
            onPress={() => router.replace({ pathname: '/course/[courseId]', params: { courseId: course.id } })}
            style={{ marginTop: SPACING.md }}
          />
        </NeoCard>
      </View>
    );
  }
  if (phase !== 'running' || !session || !currentQuestion) {
    return <LoadingView />;
  }

  const answeredCount = Object.keys(session.answers).length;
  const order = choiceOrderFor(session, currentQuestion);
  const arrangeOrder =
    currentQuestion.type === 'arrange_code' ? arrangeOrderFor(session, currentQuestion) : undefined;
  const currentAnswer = session.answers[currentQuestion.id];
  const flagged = session.flagged.includes(currentQuestion.id);

  return (
    <View style={styles.root}>
      <View style={[styles.quizHeader, { paddingTop: insets.top + SPACING.md }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.quizTitle} numberOfLines={1}>
            {examTitle}
          </Text>
          <ProgressBar value={answeredCount} max={formQuestions.length} height={10} color={C.primary} />
        </View>
        {durationSec > 0 ? (
          <Chip
            label={formatRemaining(remainingSec)}
            icon="time"
            bg={remainingSec < 60 ? C.coral : C.yellow}
          />
        ) : (
          <Chip label={`+${Math.max(1, Math.floor(elapsedSec / 60))}m`} icon="time" bg={C.lavender} />
        )}
      </View>

      {/* Question dots */}
      <View style={styles.dotsRow}>
        {session.questionIds.map((qid, i) => {
          const answered = Boolean(session.answers[qid]);
          const isFlagged = session.flagged.includes(qid);
          const isCurrent = i === session.index;
          return (
            <Pressable
              key={qid}
              hitSlop={15}
              onPress={() => persistSession({ ...session, index: i })}
              accessibilityRole="button"
              accessibilityLabel={`Go to question ${i + 1}`}
              style={[
                styles.dot,
                answered && styles.dotAnswered,
                isCurrent && styles.dotCurrent,
                isFlagged && !answered && styles.dotFlagged,
              ]}
            />
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, styles.quizContent]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.questionMetaRow}>
          <Text style={styles.questionCount}>
            Question {session.index + 1} of {formQuestions.length}
          </Text>
          <Pressable
            onPress={() =>
              persistSession({
                ...session,
                flagged: flagged
                  ? session.flagged.filter((f) => f !== currentQuestion.id)
                  : [...session.flagged, currentQuestion.id],
              })
            }
            accessibilityRole="button"
            accessibilityLabel={flagged ? 'Remove review flag' : 'Flag for review'}
            style={[styles.flagButton, flagged && styles.flagButtonActive]}
          >
            <Ionicons name="flag" size={16} color={flagged ? C.onFill : C.navy} />
            <Text style={[styles.flagText, flagged && { color: C.onFill }]}>
              {flagged ? 'Flagged' : 'Flag'}
            </Text>
          </Pressable>
        </View>

        <ExerciseRenderer
          key={currentQuestion.id}
          question={currentQuestion}
          result={null}
          mode="exam"
          savedPayload={currentAnswer?.payload}
          answerOrder={order ?? undefined}
          arrangeOrder={arrangeOrder ?? undefined}
          onSubmit={handleSubmitAnswer}
        />
        <View style={{ height: 40 }} />

        <View style={styles.navRow}>
          <NeoButton
            label="Previous"
            icon="chevron-back"
            variant="secondary"
            disabled={session.index === 0}
            onPress={() => persistSession({ ...session, index: session.index - 1 })}
            style={{ flex: 1 }}
          />
          {session.index + 1 < formQuestions.length ? (
            <NeoButton
              label="Next"
              icon="chevron-forward"
              variant="secondary"
              onPress={() => persistSession({ ...session, index: session.index + 1 })}
              style={{ flex: 1 }}
            />
          ) : (
            <View style={{ flex: 1 }} />
          )}
        </View>
      </ScrollView>

      {/* Submit bar (normal flex child below the ScrollView) */}
      <View style={[styles.submitBar, { paddingBottom: insets.bottom + SPACING.md }]}>
        <NeoButton
          label={`Submit exam (${answeredCount}/${formQuestions.length} answered)`}
          icon="checkmark-done"
          size="lg"
          fullWidth
          labelLines={2}
          onPress={() => setSubmitDialog(true)}
        />
      </View>

      <ConfirmDialog
        visible={submitDialog}
        title="Submit this exam?"
        message={
          formQuestions.length - answeredCount > 0
            ? `You have ${formQuestions.length - answeredCount} unanswered question${
                formQuestions.length - answeredCount === 1 ? '' : 's'
              }. Unanswered questions count as incorrect. The score becomes official immediately.`
            : 'Your score becomes official immediately after submission.'
        }
        confirmLabel="Submit now"
        cancelLabel="Keep working"
        onConfirm={() => doSubmit(false)}
        onCancel={() => setSubmitDialog(false)}
      />
    </View>
  );
}

function formatRemaining(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function wrongTopicsByCount(questions: Question[], wrongIds: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const q of questions) {
    if (wrongIds.includes(q.id)) {
      counts[q.topicId] = (counts[q.topicId] ?? 0) + 1;
    }
  }
  return counts;
}

function correctAnswerPreview(q: Question): string {
  switch (q.type) {
    case 'multiple_choice':
    case 'predict_output':
    case 'missing_code':
    case 'correct_syntax':
    case 'find_error':
      return q.answers.find((a) => a.id === q.correctAnswerId)?.text ?? '';
    case 'debug_code':
      return `Line ${q.buggyLine}: ${q.fixes.find((f) => f.id === q.correctFixId)?.text ?? ''}`;
    case 'complete_code':
      return q.acceptedAnswers[0] ?? '';
    case 'arrange_code':
      return q.blocks.join(' -> ');
    case 'write_code':
    case 'mini_challenge':
      return q.sampleSolution;
    case 'understand_code':
      return 'Explored the annotated code';
    case 'trace_code':
      return 'Traced the full execution';
    case 'scenario_choice':
      return q.answers.find((a) => a.id === q.correctAnswerId)?.text ?? '';
    case 'order_steps':
      return q.steps
        .slice()
        .sort((a, b) => q.correctOrder.indexOf(a.id) - q.correctOrder.indexOf(b.id))
        .map((s) => s.text)
        .join(' -> ');
    case 'allocate_budget':
      return q.categories
        .map((c) => {
          const range = q.target[c.id];
          if (!range) return c.label;
          return range[0] === range[1] ? `${c.label}: ${range[0]}` : `${c.label}: ${range[0]}-${range[1]}`;
        })
        .join(', ');
    case 'visual_compare':
      return q.options.find((o) => o.id === q.correctAnswerId)?.label ?? '';
    default:
      return '';
  }
}

const makeStyles = (C: Palette) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  content: {
    paddingHorizontal: SPACING.xl,
    paddingBottom: 60,
    gap: SPACING.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  examTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 28,
    color: C.navy,
    marginTop: SPACING.md,
  },
  examDesc: {
    fontFamily: FONT.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: C.navy,
    opacity: 0.8,
  },
  introRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  introRowText: {
    fontFamily: FONT.regular,
    fontSize: 13,
    lineHeight: 18,
    color: C.navy,
    flex: 1,
    opacity: 0.85,
  },
  introGrid: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  introStat: {
    flex: 1,
    backgroundColor: C.surface,
    borderWidth: 2,
    borderColor: C.outline,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    alignItems: 'center',
  },
  introStatValue: {
    fontFamily: FONT.extrabold,
    fontSize: 16,
    color: C.navy,
  },
  introStatLabel: {
    fontFamily: FONT.semibold,
    fontSize: 11,
    color: C.textMuted,
    marginTop: 2,
  },
  coverageTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
  },
  coverageList: {
    gap: SPACING.md,
    marginTop: SPACING.md,
  },
  coverageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  coverageTopic: {
    fontFamily: FONT.semibold,
    fontSize: 13.5,
    color: C.navy,
    flex: 1,
  },
  examNote: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    lineHeight: 17,
    color: C.textMuted,
    textAlign: 'center',
    paddingHorizontal: SPACING.md,
  },
  quizHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.sm,
    gap: SPACING.md,
  },
  quizTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 16,
    color: C.navy,
    marginBottom: 6,
  },
  reviewNote: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    color: C.textMuted,
  },
  dotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.sm,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: C.outline,
    backgroundColor: C.surface,
  },
  dotAnswered: {
    backgroundColor: C.success,
  },
  dotCurrent: {
    backgroundColor: C.yellow,
    borderWidth: 2.5,
  },
  dotFlagged: {
    backgroundColor: C.lavender,
  },
  quizContent: {
    gap: SPACING.lg,
  },
  questionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    flexWrap: 'wrap',
  },
  questionCount: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
    flexShrink: 1,
  },
  flagButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 2,
    borderColor: C.outline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    backgroundColor: C.surface,
    minHeight: 34,
  },
  flagButtonActive: {
    backgroundColor: C.primary,
  },
  flagText: {
    fontFamily: FONT.bold,
    fontSize: 12,
    color: C.navy,
  },
  navRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  submitBar: {
    backgroundColor: C.surface,
    borderTopWidth: 2.5,
    borderTopColor: C.outline,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
  },
  explanation: {
    fontFamily: FONT.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: C.navy,
    opacity: 0.85,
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
  scoreRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    justifyContent: 'center',
  },
  scoreBox: {
    minWidth: 92,
    backgroundColor: C.surface,
    borderWidth: 2.5,
    borderColor: C.outline,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    alignItems: 'center',
    ...neoShadow(3, C.shadow),
  },
  scoreValue: {
    fontFamily: FONT.extrabold,
    fontSize: 20,
    color: C.navy,
  },
  scoreLabel: {
    fontFamily: FONT.semibold,
    fontSize: 11,
    color: C.textMuted,
  },
  passNote: {
    fontFamily: FONT.semibold,
    fontSize: 12.5,
    color: C.textMuted,
    textAlign: 'center',
  },
  resultCard: {
    alignSelf: 'stretch',
    gap: SPACING.sm,
  },
  resultButtons: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
  fixTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
  },
  fixHint: {
    fontFamily: FONT.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: C.navy,
    opacity: 0.75,
  },
  recommendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  recommendText: {
    fontFamily: FONT.bold,
    fontSize: 13.5,
    color: C.navy,
    flex: 1,
  },
  reviewCard: {
    gap: SPACING.md,
  },
  reviewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  reviewCount: {
    fontFamily: FONT.extrabold,
    fontSize: 14,
    color: C.navy,
    flex: 1,
  },
  reviewPrompt: {
    fontFamily: FONT.bold,
    fontSize: 15,
    lineHeight: 22,
    color: C.navy,
  },
  correctBox: {
    backgroundColor: C.mint,
    borderWidth: 2,
    borderColor: C.outline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  correctBoxText: {
    fontFamily: FONT.monoBold,
    fontSize: 12.5,
    color: C.navy,
  },
  errorTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 20,
    color: C.navy,
  },
});
