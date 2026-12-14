import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
  withSpring,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type {
  AnswerCheckResult,
  ChatReplyQuestion,
  FixSessionState,
  LessonIntroCard,
  LessonSessionState,
  MatchPairsQuestion,
  Question,
  SortBucketsQuestion,
  SpotTheIssueQuestion,
  SubmissionPayload,
  SwipeCardsQuestion,
  WordBankQuestion,
} from '@/types';

import { CompanionMascot, type MascotState } from '@/components/characters/CompanionMascot';
import { ExerciseRenderer } from '@/components/exercises';
import { CardVisual } from '@/components/visuals';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FeedbackFooter, answerIsMonospace } from '@/components/ui/FeedbackFooter';
import { NeoButton } from '@/components/ui/NeoButton';
import { Chip, LoadingView, NeoCard, ProgressBar } from '@/components/ui/primitives';
import { SegmentedProgressBar } from '@/components/ui/SegmentedProgressBar';
import { StatusBarScrim } from '@/components/ui/StatusBarScrim';
import { FONT, RADIUS, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import { hapticError, hapticSuccess, hapticTap } from '@/features/feedback/haptics';
import { useToast } from '@/components/ui/Toast';
import {
  arrangeOrderFor,
  choiceOrderFor,
  createFixSession,
  createLessonSession,
  fixAsSessionState,
  fixSessionKey,
  isLessonComplete,
  lessonLoopKey,
  lessonSessionKey,
  orderedQuestions,
  sessionStats,
  stepOrderFor,
  submitLessonAnswer,
} from '@/features/learning/lessonEngine';
import {
  buildLessonPlan,
  comboAfter,
  comboChipLabel,
  planPosAfterCard,
  resolvePlanPos,
  type LessonPlanStep,
} from '@/features/learning/lessonPlan';
import { ActiveTimer, formatActiveDuration } from '@/features/learning/activeTimer';
import { checkAnswer, correctAnswerText } from '@/features/learning/answerValidation';
import { calculateLessonReward } from '@/features/market/economy/rewards';
import { useMarketStore } from '@/features/market/marketStore';
import { useAuth } from '@/state/AuthProvider';
import { recordLessonMisses } from '@/features/learning/reviewQueue';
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
  /** Inkbits earned by THIS completion (0 for replays). Additive. */
  inkEarned: number;
  /** Daily streak right after completion (additive). */
  streakDays: number;
  newAchievements: { id: string; title: string; requirement: string; icon: string }[];
  newCompanions: string[];
  courseCompleted: boolean;
}

/** Learn-phase stats the completion sequence needs once the retry queue clears. */
interface LoopLearnStats {
  submitted: number;
  firstCorrect: number;
  wrongQuestionIds: string[];
  xpEarned: number;
}

/**
 * Persisted while the mistake-fix loop is running (resume support). It exists
 * only between the end of the learn phase and the first fully-correct fix
 * pass, so a resumed session can never land on results with mistakes left.
 *
 * NOTHING is committed while this payload exists: completion (XP, bonuses,
 * Inkbits, unlocks) happens only when the loop fully clears.
 */
interface LessonLoopPayload {
  /** 1 = first fix pass after the learn phase, 2 = second round, ... */
  round: number;
  /** Question ids the pending pass must fix (pass not started yet). */
  pendingIds: string[];
  /** Outcome of the previous pass (null right after the learn phase). */
  lastPass: { correct: number; total: number } | null;
  /**
   * Completion summary. Null until the loop fully clears. Legacy payloads
   * from before the phase-4 completion rules carry a summary because the old
   * flow committed at the end of the learn phase - those stay valid
   * (forward-only: their completion was already granted and re-running the
   * idempotent completion sequence is a no-op for them).
   */
  finished: LessonFinishData | null;
  /** Additive: the lesson attempt row covering the whole lesson incl. fix rounds. */
  attemptId?: number | null;
  /** Additive: learn-phase stats used to finalize the attempt at completion. */
  learn?: LoopLearnStats | null;
  /**
   * Additive: fix results accumulated across ALL rounds (questionId -> fixed?).
   * Each pass's own session only holds its round's results, so the completion
   * gate needs this cumulative map to see every question as correct.
   */
  fixedResults?: Record<string, boolean> | null;
}

const FIX_INTRO_COPY = {
  first: "Let's fix your mistakes!",
  repeat: "So close — let's try those tricky ones again.",
};

/**
 * One friendly companion line per milestone (C5): shown only on the
 * corresponding completion screen - never between activities. Plain text,
 * so reduced-motion users get the identical experience.
 */
const MILESTONE_ENCOURAGEMENT = {
  module: [
    'A whole unit behind you - your companion is doing a happy dance!',
    'Unit cleared! One more step toward the summit.',
  ],
  course: [
    'You finished the whole course! Your companion could not be prouder.',
    'Course complete! Every lesson, every quest - done!',
  ],
};

/**
 * Structured correct pairs for the feedback footer (match_pairs). Rows of
 * "situation → response" replace the numbered text dump for wrong answers.
 */
function matchingPairRows(question: Question): { left: string; right: string }[] | null {
  if (question.type !== 'match_pairs') return null;
  const left = new Map(question.left.map((l) => [l.id, l.text]));
  const right = new Map(question.right.map((r) => [r.id, r.text]));
  return question.correctPairs.map((p) => ({
    left: left.get(p.leftId) ?? p.leftId,
    right: right.get(p.rightId) ?? p.rightId,
  }));
}

/**
 * Structured correct buckets for the feedback footer (sort_buckets). Rows of
 * "label: items" replace the joined text dump for wrong answers.
 */
function bucketRows(question: Question): { label: string; items: string[] }[] | null {
  if (question.type !== 'sort_buckets') return null;
  const labels = new Map(question.buckets.map((b) => [b.id, b.label]));
  const byBucket = new Map<string, string[]>();
  for (const item of question.items) {
    const list = byBucket.get(item.bucketId) ?? [];
    list.push(item.text);
    byBucket.set(item.bucketId, list);
  }
  return [...byBucket.entries()].map(([id, items]) => ({ label: labels.get(id) ?? id, items }));
}

/** Completion-screen XP hero styles (module-level: XpHero owns its theme). */
const xpHeroStyles = (C: Palette) =>
  StyleSheet.create({
    hero: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    value: {
      fontFamily: FONT.extrabold,
      fontSize: 34,
      color: C.success,
      textShadowColor: 'rgba(255,255,255,0.9)',
      textShadowRadius: 6,
    },
  });

/**
 * Big completion-screen XP number that counts up once (~0.6s). Plain state
 * stepping: no layout jump, and reduced-motion users (or replays with
 * celebrations off) see the final value immediately.
 */
function XpHero({ total, skipAnimation }: { total: number; skipAnimation: boolean }) {
  const C = useThemeColors();
  const heroStyles = useMemo(() => xpHeroStyles(C), [C]);
  // Final value immediately for reduced motion / zero-XP replays; otherwise
  // the interval below steps the number up (all setStates are async there).
  const [displayed, setDisplayed] = useState(() => (skipAnimation || total === 0 ? total : 0));
  useEffect(() => {
    if (skipAnimation || total === 0) return;
    const steps = 14;
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      setDisplayed(Math.round((total * step) / steps));
      if (step >= steps) clearInterval(timer);
    }, 45);
    return () => clearInterval(timer);
  }, [total, skipAnimation]);
  return (
    <View style={heroStyles.hero} accessibilityLabel={`Earned ${total} experience points`}>
      <Ionicons name="flash" size={24} color={C.gold} />
      <Text style={heroStyles.value}>+{displayed} XP</Text>
    </View>
  );
}

/**
 * One-shot spring pop-in wrapper (reduced-motion safe): children start at
 * 0.6 scale and spring to 1 exactly once. Used by the fix-round interstitial
 * so the mascot reacts without any looping animation.
 */
function PopIn({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const pop = useSharedValue(reduced ? 1 : 0.6);
  useEffect(() => {
    if (!reduced) pop.value = withSpring(1, { damping: 12, stiffness: 200 });
  }, [pop, reduced]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return <Animated.View style={anim}>{children}</Animated.View>;
}

/**
 * One learn-card body: icon, big idea text, optional teaching illustration
 * (CardVisual), optional concrete example. Shared by the intro gateway and
 * the interleaved card steps so both always render identically.
 */
function LearnCardBody({ card }: { card: LessonIntroCard }) {
  const C = useThemeColors();
  return (
    <>
      {card.icon ? (
        <View style={[lessonCardStyles.cardIconWrap, { borderColor: C.outline, backgroundColor: C.secondaryBlue }]}>
          <Ionicons name={card.icon as keyof typeof Ionicons.glyphMap} size={30} color={C.primary} />
        </View>
      ) : null}
      <Text style={lessonCardStyles.cardText}>{card.text}</Text>
      {card.visual ? <CardVisual visual={card.visual} /> : null}
      {card.example ? (
        <View style={[lessonCardStyles.exampleChip, { backgroundColor: C.mint, borderColor: C.outline }]}>
          <Ionicons name="bulb" size={13} color={C.navy} />
          <Text style={lessonCardStyles.exampleText}>{card.example}</Text>
        </View>
      ) : null}
    </>
  );
}

/**
 * Styles for LearnCardBody (kept outside the component so the card body
 * re-renders cheaply; the palette is applied inline per usage site).
 */
const lessonCardStyles = StyleSheet.create({
  cardIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {
    fontFamily: FONT.bold,
    fontSize: 20,
    lineHeight: 30,
  },
  exampleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 2,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    maxWidth: '100%',
  },
  exampleText: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    lineHeight: 18,
    flexShrink: 1,
  },
});

/**
 * Short summary of the learner's final submission for the results review
 * rows. Code answers and guided-exercise markers have no compact summary;
 * those rows show the verdict chip only.
 */
function learnerAnswerSummary(question: Question, payload: SubmissionPayload): string | null {
  switch (question.type) {
    case 'multiple_choice':
    case 'predict_output':
    case 'scenario_choice':
      return question.answers.find((a) => a.id === payload.answerId)?.text ?? null;
    case 'visual_compare':
      return question.options.find((o) => o.id === payload.answerId)?.label ?? null;
    case 'complete_code':
      return payload.typed && payload.typed.trim().length > 0 ? payload.typed.trim() : null;
    case 'order_steps': {
      const orderedIds = payload.orderedIds ?? [];
      if (orderedIds.length === 0) return null;
      const textById = new Map(question.steps.map((s) => [s.id, s.text]));
      return orderedIds
        .map((id, index) => `${index + 1}. ${textById.get(id) ?? id}`)
        .join(' · ');
    }
    case 'allocate_budget': {
      const allocation = payload.allocation ?? {};
      if (Object.keys(allocation).length === 0) return null;
      const currency = question.currencyLabel ?? '$';
      return question.categories
        .map((c) => `${c.label}: ${currency}${allocation[c.id] ?? 0}`)
        .join(' · ');
    }
    case 'true_false':
      return payload.booleanAnswer === true
        ? 'True'
        : payload.booleanAnswer === false
          ? 'False'
          : null;
    case 'word_bank': {
      const wb = question as WordBankQuestion;
      const ids = payload.wordIds ?? [];
      if (ids.length === 0) return null;
      const byId = new Map(wb.bank.map((b) => [b.id, b.text]));
      return wb.sentence.replace('___', ids.map((id) => byId.get(id) ?? id).join(' '));
    }
    case 'sort_buckets': {
      const sb = question as SortBucketsQuestion;
      const placement = payload.placement ?? {};
      if (Object.keys(placement).length === 0) return null;
      const itemById = new Map(sb.items.map((i) => [i.id, i.text]));
      const bucketById = new Map(sb.buckets.map((b) => [b.id, b.label]));
      return sb.items
        .filter((i) => placement[i.id] !== undefined)
        .map((i) => `${itemById.get(i.id)} -> ${bucketById.get(placement[i.id]) ?? placement[i.id]}`)
        .join(' · ');
    }
    case 'match_pairs': {
      const mp = question as MatchPairsQuestion;
      const pairs = payload.pairs ?? [];
      if (pairs.length === 0) return null;
      const leftById = new Map(mp.left.map((l) => [l.id, l.text]));
      const rightById = new Map(mp.right.map((r) => [r.id, r.text]));
      return pairs
        .map((p) => `${leftById.get(p.leftId) ?? p.leftId} -> ${rightById.get(p.rightId) ?? p.rightId}`)
        .join(' · ');
    }
    case 'chat_reply': {
      const cr = question as ChatReplyQuestion;
      const turnOne = cr.options.find((a) => a.id === payload.answerId)?.text;
      const turnTwo = cr.followUp && payload.followUpAnswerId
        ? cr.followUp.options.find((a) => a.id === payload.followUpAnswerId)?.text
        : null;
      if (!turnOne && !turnTwo) return null;
      return turnTwo ? `1. ${turnOne ?? '?'} 2. ${turnTwo}` : turnOne ?? null;
    }
    case 'swipe_cards': {
      const sc = question as SwipeCardsQuestion;
      const verdicts = payload.cardVerdicts ?? [];
      if (verdicts.length === 0) return null;
      return verdicts
        .map((entry) => {
          const card = sc.cards.find((c) => c.id === entry.cardId);
          if (!card) return null;
          const label = entry.verdict ? sc.rightLabel : sc.leftLabel;
          return `${card.text} -> ${label}`;
        })
        .filter(Boolean)
        .join(' · ');
    }
    case 'spot_the_issue': {
      const si = question as SpotTheIssueQuestion;
      const ids = payload.chunkIds ?? [];
      if (ids.length === 0) return null;
      return ids
        .map((id) => {
          const chunk = si.chunks.find((c) => c.id === id);
          return chunk ? `"${chunk.text}"` : null;
        })
        .filter(Boolean)
        .join(' + ');
    }
    default:
      return null;
  }
}

/** Learn-phase stats derived from a restored session (fallback at completion). */
function learnStatsOf(s: LessonSessionState, qs: Question[]): LoopLearnStats {
  const stats = sessionStats(s, qs);
  return {
    submitted: stats.submitted,
    firstCorrect: stats.firstCorrect,
    wrongQuestionIds: stats.wrongQuestionIds,
    xpEarned: s.xpEarned,
  };
}

export default function LessonScreen() {
  const params = useLocalSearchParams<{ courseId: string; lessonId: string }>();
  const courseId = Array.isArray(params.courseId) ? params.courseId[0] : params.courseId;
  const lessonId = Array.isArray(params.lessonId) ? params.lessonId[0] : params.lessonId;

  const { state, actions } = useAppState();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { playSfx } = useAudio();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  // Bundled catalog courses load on demand; custom Game Master courses
  // hydrate from the offline cache and refresh from Supabase.
  const { course: resolvedCourse, loading: courseLoading, error: courseError, retry: retryCourse } = useResolvedCourse(courseId);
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
  /** Learn-phase stats kept while the fix loop runs (needed at completion). */
  const [loopLearn, setLoopLearn] = useState<LoopLearnStats | null>(null);
  /** Fix results accumulated across ALL loop rounds (drives the completion gate). */
  const [fixedResults, setFixedResults] = useState<Record<string, boolean>>({});
  const [resuming, setResuming] = useState(false);
  /** Which "Your answers" row is expanded (results screen). */
  const [expandedReviewId, setExpandedReviewId] = useState<string | null>(null);
  /** Whether the results "See details" section is expanded. */
  const [detailsOpen, setDetailsOpen] = useState(false);
  /** Old-format intro only: whether the "What you'll learn" list is expanded. */
  const [introObjectivesOpen, setIntroObjectivesOpen] = useState(false);

  // Inkbits wallet (global MarketProvider): lesson completion earns Ink per
  // the economy spec in features/market/economy/README.md.
  const { data: marketData, actions: marketActions } = useMarketStore();
  // Juice preferences (haptics toggle, reduced celebrations). System reduced
  // motion applies on top via useReducedMotion.
  const { prefs: feedbackPrefs } = useAudio();
  const reducedMotion = useReducedMotion();
  const celebrateOff = feedbackPrefs.celebrationsReduced || reducedMotion;

  // Double-tap guards: continue/fix-continue trigger async persistence and
  // phase transitions; a second tap while one is in flight must be ignored.
  const busyRef = useRef(false);
  /** Render mirror of busyRef so the footer CTA can disable itself. */
  const [continueBusy, setContinueBusy] = useState(false);

  // Persistence failures surface as a toast instead of a silent dead CTA.
  const toast = useToast();

  // Celebration copy is picked ONCE per results tier (pure pickMessage calls
  // in render would re-randomize on every re-render of the results screen).
  const resultsAccuracy =
    finished && finished.submitted > 0
      ? Math.round((finished.firstCorrect / finished.submitted) * 100)
      : 0;
  const celebrationText = useMemo(
    () =>
      pickMessage(
        resultsAccuracy === 100
          ? CELEBRATION_MESSAGES.perfect
          : resultsAccuracy >= 90
            ? CELEBRATION_MESSAGES.great
            : resultsAccuracy >= 70
              ? CELEBRATION_MESSAGES.good
              : CELEBRATION_MESSAGES.needsWork,
      ),
    [resultsAccuracy],
  );
  const unitMessage = useMemo(() => pickMessage(MILESTONE_ENCOURAGEMENT.module), []);
  const courseMessage = useMemo(() => pickMessage(MILESTONE_ENCOURAGEMENT.course), []);

  // The learn/fix ScrollView. When the feedback footer appears, the screen
  // scrolls so the answered exercise area stays visible above the footer.
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  useEffect(() => {
    if (result || fixResult) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [result, fixResult]);

  // Gentle shake on a wrong answer (skipped for reduced motion / reduced
  // celebrations - the feedback footer still shows the verdict + fix).
  // Hooks live at the TOP of the component: phase guards below may return
  // early, and hook order must stay constant across renders.
  const shakeX = useSharedValue(0);
  useEffect(() => {
    if (result && !result.correct && !celebrateOff) {
      shakeX.value = withSequence(
        withTiming(-9, { duration: 55 }),
        withTiming(9, { duration: 55 }),
        withTiming(-6, { duration: 55 }),
        withTiming(6, { duration: 55 }),
        withTiming(0, { duration: 55 }),
      );
    } else {
      shakeX.value = 0;
    }
  }, [result, celebrateOff, shakeX]);
  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  // Leaving mid-lesson (learn or fix) asks for confirmation (header back +
  // hardware back). XP is completion-banked now, so a silent leave would
  // forfeit every answer of the attempt - the dialog makes that explicit.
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

  // Active-learning timer (ActiveTimer): counts ONLY foreground time while
  // the learn/fix phases are actually running, so no `Date.now() - 0` bug can
  // ever produce absurd durations again. The timer starts when the quiz
  // begins (beginLearn / resume), pauses on AppState background AND while the
  // leave dialog is open, and resumes on foreground / dialog cancel.
  const activeTimerRef = useRef<ActiveTimer>(new ActiveTimer());

  useEffect(() => {
    const timer = activeTimerRef.current;
    const sub = RNAppState.addEventListener('change', (appState) => {
      if (appState === 'background' || appState === 'inactive') {
        timer.pause(Date.now());
      } else if (appState === 'active') {
        timer.resume(Date.now());
      }
    });
    return () => sub.remove();
  }, []);

  // The leave dialog is also a pause: time spent staring at the dialog must
  // not count toward the attempt duration.
  useEffect(() => {
    if (leaveDialog) {
      activeTimerRef.current.pause(Date.now());
    } else {
      activeTimerRef.current.resume(Date.now());
    }
  }, [leaveDialog]);

  /** Clamped active seconds at THIS moment (event handlers only, never render). */
  const activeSeconds = useCallback(() => {
    return activeTimerRef.current.elapsedSec(Date.now());
  }, []);

  // --------------------------------------------------------------- lesson plan
  // "Teach one, test one": cards interleave with their exercises. The plan is
  // a pure function of the (session-ordered) questions + the card count, so a
  // resumed session always rebuilds the same sequence.
  const introCards = lesson?.intro.cards ?? null;
  const cardCount = introCards?.length ?? 0;
  const plan = useMemo<LessonPlanStep[]>(
    () => buildLessonPlan(cardCount, questions),
    [cardCount, questions]
  );
  /** Live plan position (session.planPos when stored, derived for legacy). */
  const planPos = useMemo(() => {
    if (!session) return 0;
    return resolvePlanPos(plan, session);
  }, [plan, session]);
  const currentStep = plan[Math.min(planPos, plan.length - 1)];

  /** Segmented session progress: every card and every exercise is one segment. */
  const segments = useMemo(
    () =>
      plan.map((step) => ({
        isCard: step.kind === 'card',
        filled:
          step.kind === 'card'
            ? planPos > step.cardIndex
            : Boolean(session?.outcomes[questions[step.questionIndex]?.id ?? '']),
      })),
    [plan, planPos, session, questions]
  );

  // ---------------------------------------------------------------- session bootstrap
  const beginLearn = useCallback(async () => {
    if (!course || !lesson || !state) return;
    setResuming(true);
    try {
      const key = lessonSessionKey(course.id, lesson.id);
      const loopKey = lessonLoopKey(course.id, lesson.id);

      // Mid-loop resume: the loop payload exists only while mistakes remain,
      // so a resumed session can never land directly on results. The attempt
      // row is restored from the payload (additive field) so ONE attempt row
      // covers the whole lesson incl. fix rounds; legacy payloads without it
      // fall back to starting a fresh attempt row.
      const loop = await getActiveSession<LessonLoopPayload>(loopKey);
      if (
        loop &&
        Array.isArray(loop.pendingIds) &&
        loop.pendingIds.length > 0 &&
        (loop.learn || loop.finished)
      ) {
        const stored = await getActiveSession<LessonSessionState>(key);
        if (stored) {
          setSession(stored);
          setQuestions(orderedQuestions(lesson, stored));
        }
        const id = loop.attemptId ?? (await actions.startLessonAttempt(course.id, lesson.id));
        setAttemptId(id);
        // Resumed fix-loop attempts restart the active timer here: the
        // duration recorded at completion stays sane and never inherits a
        // stale (or absurd) segment.
        activeTimerRef.current.restart(Date.now());
        setFinished(loop.finished ?? null);
        setLoopLearn(loop.learn ?? null);
        setFixedResults(loop.fixedResults ?? {});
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
        activeTimerRef.current.restart(Date.now());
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
      const freshQuestions = orderedQuestions(lesson, fresh);
      // Card 1 was just seen on the intro gateway: start on its exercises.
      // The plan is built from the LESSON's questions here (the state array
      // is still empty at bootstrap time).
      const freshPlan = buildLessonPlan(cardCount, freshQuestions);
      const freshWithPlan: LessonSessionState = {
        ...fresh,
        planPos: planPosAfterCard(freshPlan, 0),
        combo: 0,
      };
      setSession(freshWithPlan);
      setQuestions(freshQuestions);
      await saveActiveSession(key, freshWithPlan);
      const id = await actions.startLessonAttempt(course.id, lesson.id);
      setAttemptId(id);
      activeTimerRef.current.restart(Date.now());
      setFixRound(1);
      setLastFixPass(null);
      setLoopLearn(null);
      setFixedResults({});
      setFinished(null);
      setPhase('learn');
    } catch {
      toast.show('Could not start the lesson. Please try again.', 'alert-circle');
    } finally {
      setResuming(false);
    }
  }, [course, lesson, state, actions, toast, cardCount]);

  // Auto-resume: a stored session (mid-learn) or loop payload (mid-fix) puts
  // the learner straight back to work - the intro gateway is only for fresh
  // attempts. Runs once per resolved lesson.
  const autoResumedRef = useRef(false);
  useEffect(() => {
    if (!course || !lesson || autoResumedRef.current) return;
    autoResumedRef.current = true;
    let cancelled = false;
    void (async () => {
      try {
        const [stored, loop] = await Promise.all([
          getActiveSession<LessonSessionState>(lessonSessionKey(course.id, lesson.id)),
          getActiveSession<{ pendingIds: string[] }>(lessonLoopKey(course.id, lesson.id)),
        ]);
        if (cancelled) return;
        const hasLiveSession =
          Boolean(stored) &&
          (stored?.questionIds.length ?? 0) > 0 &&
          Object.keys(stored?.outcomes ?? {}).length > 0;
        const hasLiveLoop = Boolean(loop) && (loop?.pendingIds.length ?? 0) > 0;
        if (hasLiveSession || hasLiveLoop) {
          await beginLearn();
        }
      } catch {
        // Resume probing is best-effort; the intro gateway always works.
      }
    })();
    return () => {
      cancelled = true;
    };
    // One-shot per lesson; beginLearn identity changes are harmless here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course, lesson]);

  const currentQuestion: Question | undefined = useMemo(() => {
    if (!session) return undefined;
    // Plan-driven: the live step decides which exercise is on screen. Card
    // steps keep the legacy index lookup (unused while a card is showing).
    if (currentStep && currentStep.kind === 'exercise') {
      return questions[currentStep.questionIndex];
    }
    return questions[session.index];
  }, [session, questions, currentStep]);

  const courseProgress = state && course ? state.courses[course.id] : undefined;
  const isMastered = useCallback(
    (questionId: string) => courseProgress?.completedQuestionIds.includes(questionId) ?? false,
    [courseProgress]
  );

  // ------------------------------------------------------------------ submit
  const handleSubmit = useCallback(
    async (payload: SubmissionPayload) => {
      if (!session || !currentQuestion || !course || !lesson || result) return;
      try {
        const check = submitLessonAnswer(session, currentQuestion, payload, isMastered(currentQuestion.id));
        const awarded = await actions.answerQuestion(course.id, currentQuestion, check.result.correct);
        // The engine's session-scoped first-attempt guard wins for DISPLAY too:
        // a resumed session can re-present an already-recorded question, and its
        // outcome is never rewritten - so the footer must not advertise an award
        // the completion sequence will not pay (cross-session anti-farm stays
        // handled by the read-only answerQuestion check).
        const effectiveAward = check.result.correct && check.xpAwarded > 0 ? awarded : 0;
        setLastAward(effectiveAward);
        setResult(check.result);
        // Visual combo (never affects rewards): consecutive correct answers.
        const nextCombo = comboAfter(session.combo ?? 0, check.result.correct);
        if (check.result.correct) {
          setBurst((b) => b + 1);
          playSfx(effectiveAward > 0 ? 'correct' : 'xp');
          hapticSuccess();
        } else {
          playSfx('wrong');
          hapticError();
        }
        const nextSession: LessonSessionState = {
          ...check.nextSession,
          combo: nextCombo,
          planPos,
        };
        await saveActiveSession(lessonSessionKey(course.id, lesson.id), nextSession);
        setSession(nextSession);
      } catch {
        toast.show('Could not save your answer. Please try again.', 'alert-circle');
      }
    },
    [session, currentQuestion, course, lesson, result, isMastered, actions, playSfx, toast, planPos]
  );

  /**
   * THE completion sequence. Runs ONCE, only when the completion rule
   * (lessonEngine.isLessonComplete) is satisfied: the learn pass had zero
   * wrong answers, or the fix loop just fully cleared. Idempotent end-to-end:
   * completeLessonRecords is INSERT OR IGNORE / ON CONFLICT DO NOTHING, the
   * bonuses are ledger-guarded, and the callers' busyRef keeps double-taps
   * out. Quitting before this point commits NOTHING.
   */
  const runCompletionSequence = useCallback(
    async (args: { learn: LoopLearnStats; attempt: number | null; sfx: 'lesson_complete' | 'celebrate' }) => {
      if (!course || !lesson) return;
      const durationSec = activeSeconds();
      const learn = args.learn;

      // 1. Attempt finalize: ONE row covers the whole lesson incl. fix rounds.
      const attempt = args.attempt ?? (await actions.startLessonAttempt(course.id, lesson.id));
      await actions.completeLessonAttempt(attempt, {
        durationSec,
        submitted: learn.submitted,
        firstCorrect: learn.firstCorrect,
        total: questions.length,
        accuracy: learn.submitted === 0 ? 0 : Math.round((learn.firstCorrect / learn.submitted) * 100),
        xpEarned: learn.xpEarned,
        mistakes: learn.wrongQuestionIds.map((id) => ({ questionId: id })),
      });

      // 2. Completion: bulk-record the session's correctly-answered questions
      //    + mark the lesson (one transaction), bank question XP once, apply
      //    the one-time bonuses, achievements and companion unlocks.
      //    Rows are recorded for EVERY question that is correct at completion
      //    (learn first-attempts AND fix-pass corrections), so replays can
      //    never re-award anything; only learn-phase first attempts carry XP
      //    ("Second chance - no XP"), so xpAwarded == session.xpEarned.
      const entries = questions
        .filter((q) => session?.outcomes[q.id]?.correct === true || fixedResults[q.id] === true)
        .map((q) => ({
          questionId: q.id,
          lessonId: q.lessonId,
          xp: session?.outcomes[q.id]?.correct === true ? q.xp : 0,
        }));
      const summary = await actions.finishLesson(course, lesson, {
        xpFromQuestions: learn.xpEarned,
        entries,
        durationSec,
        submitted: learn.submitted,
        firstCorrect: learn.firstCorrect,
        mistakes: learn.wrongQuestionIds.map((id) => ({ questionId: id })),
      });

      // Review queue (additive): wrong first answers feed the Leitner Practice
      // pile. Fire-and-forget; a queue hiccup must never break completion.
      void recordLessonMisses(userId, course.id, learn.wrongQuestionIds);

      // 3. Inkbits earn (economy/README.md wiring): first completion only.
      //    Replays award no XP by the anti-farm rule, so they earn no Ink.
      let inkEarned = 0;
      if (summary.isNewLesson) {
        const reward = calculateLessonReward({
          lessonXp: summary.questionXp,
          streakDays: summary.streakDays,
          firstTryPerfect: learn.submitted > 0 && learn.firstCorrect === learn.submitted,
          // The perk system reads CATALOG ids: the equipped companion from the
          // market store (not the legacy selectedCompanion enum, which always
          // resolved to "no perk").
          equippedCompanionId: marketData?.equipped ?? null,
          unitJustCompleted: summary.moduleJustCompleted,
          courseJustCompleted: summary.courseCompleted,
        });
        inkEarned = reward.total;
        marketActions.earn(reward.total);
      }

      // 4. Course time banked once, at completion.
      await actions.addTime(course.id, durationSec);

      // 5. The lesson is done: clear every resume key.
      await clearActiveSession(lessonSessionKey(course.id, lesson.id));
      await clearActiveSession(fixSessionKey(course.id, lesson.id));
      await clearActiveSession(lessonLoopKey(course.id, lesson.id));

      // 6. Results screen (short, Duolingo-style).
      const finishData: LessonFinishData = {
        xpFromQuestions: learn.xpEarned,
        durationSec,
        submitted: learn.submitted,
        firstCorrect: learn.firstCorrect,
        wrongQuestionIds: learn.wrongQuestionIds,
        questionXp: summary.questionXp,
        lessonBonus: summary.lessonBonus,
        moduleBonus: summary.moduleBonus,
        totalAwarded: summary.totalAwarded,
        inkEarned,
        streakDays: summary.streakDays,
        newAchievements: summary.newAchievements.map((a) => ({
          id: a.id,
          title: a.title,
          requirement: a.requirement,
          icon: a.icon,
        })),
        newCompanions: summary.newCompanions,
        courseCompleted: summary.courseCompleted,
      };
      setFinished(finishData);
      playSfx(args.sfx);
      setPhase('results');
      setBurst((b) => b + 1);
    },
    [course, lesson, questions, session, fixedResults, actions, activeSeconds, playSfx, marketActions, marketData?.equipped, userId]
  );

  /**
   * End of the learn phase (plan exhausted). THE completion rule: the learn
   * pass with zero wrong answers IS the completion; with mistakes nothing is
   * committed and the fix intro begins. Shared by the exercise Continue and
   * the (rare) trailing-card Continue.
   */
  const finishLearnPhase = useCallback(async () => {
    if (!session || !course || !lesson) return;
    const stats = sessionStats(session, questions);
    const learn: LoopLearnStats = {
      submitted: stats.submitted,
      firstCorrect: stats.firstCorrect,
      wrongQuestionIds: stats.wrongQuestionIds,
      xpEarned: session.xpEarned,
    };
    if (!isLessonComplete(questions, session.outcomes)) {
      // Mistakes remain: NO completion, NO XP, NO bonuses, NO Inkbits, NO
      // unlocks - the attempt row also stays open. Save the fix session +
      // loop payload (stats ride along for the completion later) and enter
      // the fix intro exactly as before.
      const fix = createFixSession(course, lesson, stats.wrongQuestionIds);
      await saveActiveSession(fixSessionKey(course.id, lesson.id), fix);
      await saveActiveSession(lessonLoopKey(course.id, lesson.id), {
        round: 1,
        pendingIds: stats.wrongQuestionIds,
        lastPass: null,
        finished: null,
        attemptId: attemptId ?? null,
        learn,
        fixedResults: {},
      });
      setLoopLearn(learn);
      setFixedResults({});
      setFixSession(fix);
      setFixRound(1);
      setLastFixPass(null);
      playSfx('tap');
      setPhase('fixIntro');
      return;
    }
    // Zero wrongs: this IS completion.
    await runCompletionSequence({ learn, attempt: attemptId, sfx: 'lesson_complete' });
  }, [session, course, lesson, questions, attemptId, playSfx, runCompletionSequence]);

  /** Advances past a learn-card step (Continue under the card). */
  const handleCardContinue = useCallback(async () => {
    if (!session || !course || !lesson) return;
    if (busyRef.current) return;
    busyRef.current = true;
    setContinueBusy(true);
    try {
      playSfx('tap');
      hapticTap();
      // A trailing card (a card with zero exercises) ends the learn phase.
      if (planPos + 1 >= plan.length) {
        await finishLearnPhase();
        return;
      }
      const nextSession: LessonSessionState = {
        ...session,
        planPos: planPos + 1,
      };
      setSession(nextSession);
      await saveActiveSession(lessonSessionKey(course.id, lesson.id), nextSession);
    } catch {
      toast.show('Could not continue. Please try again.', 'alert-circle');
    } finally {
      busyRef.current = false;
      setContinueBusy(false);
    }
  }, [session, course, lesson, planPos, plan.length, playSfx, toast, finishLearnPhase]);

  const handleContinue = useCallback(async () => {
    if (!session || !course || !lesson) return;
    if (busyRef.current) return;
    busyRef.current = true;
    setContinueBusy(true);
    try {
      setResult(null);
      setLastAward(null);
      // Plan-based advance: the next step may be another exercise or the next
      // card. Session.index stays in sync (next question position) for legacy
      // resume derivation.
      const step = currentStep;
      const nextPos = planPos + 1;
      if (nextPos < plan.length) {
        const nextSession: LessonSessionState = {
          ...session,
          planPos: nextPos,
          index: step && step.kind === 'exercise' ? step.questionIndex + 1 : session.index,
        };
        setSession(nextSession);
        await saveActiveSession(lessonSessionKey(course.id, lesson.id), nextSession);
        return;
      }
      await finishLearnPhase();
    } catch {
      toast.show('Could not continue. Please try again.', 'alert-circle');
    } finally {
      busyRef.current = false;
      setContinueBusy(false);
    }
  }, [session, course, lesson, planPos, plan.length, currentStep, toast, finishLearnPhase]);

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
      if (check.correct) hapticSuccess();
      else hapticError();
      await saveActiveSession(fixSessionKey(course.id, lesson.id), nextFix);
    },
    [fixSession, course, lesson, playSfx]
  );

  const handleFixContinue = useCallback(async () => {
    if (!fixSession || !course || !lesson) return;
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
      // The pass is complete. Accumulate this pass's fix results across ALL
      // rounds, merge them into the learn outcomes and apply THE completion
      // rule: the loop ends only when EVERY question of the lesson (learn
      // pass + full retry queue) is correct.
      const corrected = Object.values(fixSession.results).filter(Boolean).length;
      const cumulative: Record<string, boolean> = { ...fixedResults, ...fixSession.results };
      const mergedOutcomes: LessonSessionState['outcomes'] = { ...(session?.outcomes ?? {}) };
      for (const q of questions) {
        if (cumulative[q.id] === true) {
          mergedOutcomes[q.id] = {
            correct: true,
            payload: fixSession.payloads?.[q.id] ?? mergedOutcomes[q.id]?.payload ?? {},
          };
        }
      }
      if (!isLessonComplete(questions, mergedOutcomes)) {
        // Still-wrong (or unsubmitted) ids remain: re-queue exactly those,
        // still without committing anything.
        const stillWrongIds = questions
          .filter((q) => mergedOutcomes[q.id]?.correct !== true)
          .map((q) => q.id);
        if (stillWrongIds.length === 0) return; // defensive: nothing to fix, nothing to commit
        // Payloads carry over so the results review can show every fixed
        // question's final answer, not just the last round's.
        const nextFix: FixSessionState = {
          ...createFixSession(course, lesson, stillWrongIds),
          payloads: { ...fixSession.payloads },
        };
        await saveActiveSession(fixSessionKey(course.id, lesson.id), nextFix);
        await saveActiveSession(lessonLoopKey(course.id, lesson.id), {
          round: fixRound + 1,
          pendingIds: stillWrongIds,
          lastPass: { correct: corrected, total: fixSession.questionIds.length },
          finished,
          attemptId: attemptId ?? null,
          learn: loopLearn,
          fixedResults: cumulative,
        });
        setFixedResults(cumulative);
        setFixSession(nextFix);
        setFixRound((r) => r + 1);
        setLastFixPass({ correct: corrected, total: fixSession.questionIds.length });
        playSfx('tap');
        setPhase('fixIntro');
        return;
      }
      // Loop complete: every mistake has been fixed - completion time at last.
      // Legacy payloads (committed under the old rules) and lost learn stats
      // fall back to the persisted summary / restored session; the idempotent
      // completion sequence makes any of these safe.
      const learn =
        loopLearn ??
        (finished
          ? {
              submitted: finished.submitted,
              firstCorrect: finished.firstCorrect,
              wrongQuestionIds: finished.wrongQuestionIds,
              xpEarned: finished.xpFromQuestions,
            }
          : session
            ? learnStatsOf(session, questions)
            : { submitted: 0, firstCorrect: 0, wrongQuestionIds: [], xpEarned: 0 });
      if (attemptId) {
        await actions.recordCorrection(attemptId, learn.wrongQuestionIds.length);
      }
      await runCompletionSequence({ learn, attempt: attemptId, sfx: 'celebrate' });
    } finally {
      busyRef.current = false;
      setContinueBusy(false);
    }
  }, [fixSession, course, lesson, questions, session, finished, loopLearn, fixedResults, fixRound, attemptId, actions, playSfx, runCompletionSequence]);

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
          {courseError ? (
            <NeoButton label="Try again" icon="refresh" onPress={retryCourse} style={{ marginTop: 12 }} />
          ) : null}
          <NeoButton label="Back" icon="arrow-back" onPress={() => router.back()} style={{ marginTop: 12 }} />
        </NeoCard>
      </View>
    );
  }

  // Empty lesson (custom/GM course with zero exercises): a clear error card
  // with a way out instead of a forever "Loading..." soft-lock behind the
  // leave-confirmation back handler.
  if (lesson.questions.length === 0) {
    return (
      <View style={[styles.root, styles.center]}>
        <NeoCard>
          <Text style={styles.errorTitle}>No exercises yet</Text>
          <Text style={styles.errorBody}>
            This quest does not have any exercises yet. Pick another quest on the path.
          </Text>
          <NeoButton label="Back" icon="arrow-back" onPress={() => router.back()} style={{ marginTop: 12 }} />
        </NeoCard>
      </View>
    );
  }

  const module = getModule(course, lesson.moduleId);
  const totalXpOfLesson = lesson.questions.reduce((sum, q) => sum + q.xp, 0);
  const alreadyCompleted = isLessonCompleted(course, lesson.id, state.courses[course.id] ?? {
    completedLessonIds: [],
    testedOut: [],
  });

  // ------------------------------------------------------------------ intro
  if (phase === 'intro') {
    // ------------------------------------------------ card gateway (new format)
    // Lessons WITH learn cards skip the old "In this lesson" + "Your quest"
    // walls entirely: card 1 IS the intro, under the same session-shaped top
    // bar used while playing (close X + segmented cards/exercises progress).
    // One compact meta line under the title replaces the objective pill wall.
    // Pressing Start begins the interleaved flow (card 1's exercises next).
    // Resumed sessions never see this screen (auto-resume jumps to work).
    if (introCards && introCards.length > 0) {
      const card = introCards[0];
      return (
        <View style={styles.root}>
          {/* Session-shaped top bar: close + FULL session segmented progress */}
          <View style={[styles.cardsTopBar, { paddingTop: insets.top + SPACING.md }]}>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Close lesson"
              hitSlop={12}
            >
              <Ionicons name="close" size={26} color={C.navy} />
            </Pressable>
            <View style={{ flex: 1, paddingHorizontal: SPACING.md }}>
              <Text style={styles.quizTitle} numberOfLines={1}>
                {lesson.title}
              </Text>
              <SegmentedProgressBar segments={segments} height={9} color={C.success} />
            </View>
            <Chip label={`up to ${totalXpOfLesson + 20} XP`} icon="flash" bg={C.yellow} />
          </View>

          <ScrollView
            contentContainerStyle={styles.cardsContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Compact header: title + ONE meta line (replaces the two long
                intro cards and the objective pill wall). XP lives in the top
                bar chip only - no duplicated metadata. */}
            <View style={styles.compactHeader}>
              <Text style={styles.lessonTitle}>{lesson.title}</Text>
              <Text style={styles.compactMeta}>
                {lesson.questions.length} quick exercises
              </Text>
            </View>

            {/* THE big card: one idea, ~20px text, optional icon + visual */}
            <View style={[styles.learnCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <LearnCardBody card={card} />
            </View>

            {/* Equipped companion, idle, decorative corner */}
            <CompanionMascot size={88} state="idle" animate={false} style={styles.cardMascot} />
          </ScrollView>

          {/* Sticky bottom: straight into card 1's exercises */}
          <View style={[styles.cardsFooter, { paddingBottom: insets.bottom + SPACING.md }]}>
            <NeoButton
              label={resuming ? 'Preparing...' : alreadyCompleted ? 'Practice again' : 'Start'}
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
          </View>
          <StatusBarScrim />
        </View>
      );
    }

    // ------------------------------------------------ classic intro (old format)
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
            <View>
              {/* Progressive disclosure: the goal list is ONE compact row;
                  expanding reveals the objectives only if wanted. */}
              <Pressable
                onPress={() => setIntroObjectivesOpen((open) => !open)}
                accessibilityRole="button"
                accessibilityLabel="What you'll learn in this lesson"
                accessibilityState={{ expanded: introObjectivesOpen }}
                style={({ pressed }) => [styles.objectivesToggle, pressed && styles.detailsTogglePressed]}
              >
                <Ionicons name="sparkles" size={15} color={C.gold} />
                <Text style={styles.objectivesToggleText}>
                  What you&apos;ll learn ({lesson.objectives.length})
                </Text>
                <Ionicons
                  name={introObjectivesOpen ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={C.textMuted}
                />
              </Pressable>
              {introObjectivesOpen ? (
                <NeoCard>
                  {lesson.objectives.map((o) => (
                    <View key={o} style={styles.objectiveRow}>
                      <Ionicons name="sparkles" size={13} color={C.gold} />
                      <Text style={styles.objectiveText}>{o}</Text>
                    </View>
                  ))}
                </NeoCard>
              ) : null}
            </View>
          ) : null}

          <NeoCard bg={C.secondaryBlue}>
            <View style={styles.questMetaRow}>
              {/* Decorative: static idle frame of the equipped companion. */}
              <CompanionMascot size={56} state="idle" animate={false} style={styles.questSprite} />
              <View style={{ flex: 1, gap: 8 }}>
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
                  First-try answers earn full XP - mistakes can be fixed at the end.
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
        {/* Scrim above scrolling content: nothing glides under the status bar. */}
        <StatusBarScrim />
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
    const mascotState: MascotState =
      accuracy === 100 ? 'celebrate' : accuracy >= 70 ? 'happy' : 'sad';
    // First-attempt accuracy vs corrections are different numbers: the lesson
    // completes ONLY after every mistake is cleared, so the fix tile always
    // reads as a win when the learner reaches this screen.
    const wrongCount = finished.wrongQuestionIds.length;
    const correctedCount = finished.wrongQuestionIds.filter((id) => fixedResults[id] === true).length;
    // Daily-goal snapshot AFTER completion (state refreshed by finishLesson).
    const todayXp = state.todayXp ?? 0;
    const goalXp = Math.max(1, state.dailyGoalXp ?? 30);
    const goalReached = todayXp >= goalXp;

    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.xl }]}>
          <Text style={styles.resultsTitle}>Lesson complete!</Text>
          <CompanionMascot
            size={160}
            state={mascotState}
            burstKey={celebrateOff ? 0 : burst}
            animate={!celebrateOff}
            style={{ alignSelf: 'center' }}
          />
          <Text style={styles.companionMessage}>{celebrationText}</Text>

          {/* XP hero: the reward counts up (reduced motion shows it directly) */}
          <XpHero total={finished.totalAwarded} skipAnimation={celebrateOff} />

          {/* Stat tiles: first-attempt accuracy and corrected mistakes are
              two different numbers and both get a tile - a low first-try
              score with all mistakes cleared still reads as a WIN. */}
          <View style={styles.statTiles}>
            <View style={[styles.statTile, { backgroundColor: C.mint, borderColor: C.outline }]}>
              <Ionicons name="checkmark-circle" size={17} color={C.success} />
              <Text style={[styles.statTileValue, { color: C.navy }]}>
                {finished.firstCorrect}/{finished.submitted}
              </Text>
              <Text style={[styles.statTileLabel, { color: C.navy }]}>on first try</Text>
            </View>
            <View style={[styles.statTile, { backgroundColor: C.lavender, borderColor: C.outline }]}>
              <Ionicons name="build" size={17} color={C.navy} />
              <Text style={[styles.statTileValue, { color: C.navy }]}>
                {wrongCount === 0 ? 'None!' : `${correctedCount}/${wrongCount}`}
              </Text>
              <Text style={[styles.statTileLabel, { color: C.navy }]}>mistakes fixed</Text>
            </View>
            <View style={[styles.statTile, { backgroundColor: C.yellow, borderColor: C.outline }]}>
              <Ionicons name="cash" size={17} color={C.gold} />
              <Text style={[styles.statTileValue, { color: C.navy }]}>+{finished.inkEarned}</Text>
              <Text style={[styles.statTileLabel, { color: C.navy }]}>Inkbits</Text>
            </View>
            <View style={[styles.statTile, { backgroundColor: C.coral, borderColor: C.outline }]}>
              <Ionicons name="flame" size={17} color={C.danger} />
              <Text style={[styles.statTileValue, { color: C.navy }]}>{finished.streakDays}</Text>
              <Text style={[styles.statTileLabel, { color: C.navy }]}>day streak</Text>
            </View>
          </View>

          {wrongCount > 0 && correctedCount === wrongCount ? (
            <Text style={styles.completedNote}>
              All {wrongCount} mistake{wrongCount === 1 ? '' : 's'} cleared - the lesson counts as complete.
            </Text>
          ) : null}

          {/* Daily-goal progress line; flame celebration when it is done */}
          <NeoCard bg={goalReached ? C.mint : C.surface} style={styles.goalCard}>
            <View style={styles.goalRow}>
              <Ionicons name={goalReached ? 'flame' : 'flag'} size={16} color={goalReached ? C.danger : C.success} />
              <View style={styles.goalTrack}>
                <ProgressBar value={todayXp} max={goalXp} color={C.success} height={10} />
              </View>
              <Text style={styles.goalCount}>
                {todayXp} / {goalXp} XP today
              </Text>
            </View>
            {goalReached ? (
              <Text style={styles.goalReachedText}>Daily goal reached - streak safe!</Text>
            ) : null}
          </NeoCard>

          {/* One primary action */}
          <NeoButton
            label="Continue"
            icon="arrow-forward"
            size="lg"
            fullWidth
            onPress={() => router.replace({ pathname: '/course/[courseId]', params: { courseId: course.id } })}
          />

          {/* Everything else lives behind one collapsed row */}
          <Pressable
            onPress={() => setDetailsOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityLabel="See details: bonuses, progress and your answers"
            accessibilityState={{ expanded: detailsOpen }}
            style={({ pressed }) => [styles.detailsToggle, pressed && styles.detailsTogglePressed]}
          >
            <Text style={styles.detailsToggleText}>See details</Text>
            <Ionicons name={detailsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={C.textMuted} />
          </Pressable>

          {detailsOpen ? (
            <View style={styles.detailsBody}>
              <NeoCard style={styles.resultCard}>
                <View style={styles.resultRow}>
                  <Ionicons name="flash" size={16} color={C.gold} />
                  <Text style={styles.resultRowText}>First-attempt XP: +{finished.questionXp}</Text>
                </View>
                <View style={styles.resultRow}>
                  <Ionicons name="time" size={16} color={C.textMuted} />
                  <Text style={styles.resultRowText}>Time: {formatActiveDuration(finished.durationSec)}</Text>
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
                    Unit bonus: +{finished.moduleBonus} {finished.moduleBonus > 0 ? '(unit cleared!)' : ''}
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

              {/* Milestone celebration: whole unit cleared (unit bonus granted) */}
              {finished.moduleBonus > 0 ? (
                <NeoCard bg={C.mint} style={styles.resultCard}>
                  <View style={styles.milestoneHeader}>
                    <View style={styles.milestoneDiamond}>
                      <Ionicons name="medal" size={15} color={C.navy} />
                    </View>
                    <Text style={styles.milestoneTitle}>Unit cleared!</Text>
                  </View>
                  <Text style={styles.milestoneBonus}>Unit bonus: +{finished.moduleBonus} XP</Text>
                  <Text style={styles.milestoneMessage}>{unitMessage}</Text>
                </NeoCard>
              ) : null}

              {/* Milestone celebration: the WHOLE course is finished */}
              {finished.courseCompleted ? (
                <NeoCard bg={C.yellow} style={styles.resultCard}>
                  <View style={styles.milestoneHeader}>
                    <View style={styles.milestoneDiamond}>
                      <Ionicons name="trophy" size={15} color={C.navy} />
                    </View>
                    <Text style={styles.milestoneTitle}>Course complete!</Text>
                  </View>
                  <Text style={styles.milestoneMessage}>{courseMessage}</Text>
                </NeoCard>
              ) : null}

              <NeoCard style={[styles.resultCard, styles.reviewPanel]}>
                <Text style={styles.reviewHeading}>Your answers</Text>
                {/* Page-flow rows (no nested ScrollView): every row expands to the
                    full prompt, the learner's answer, the correct answer and the
                    explanation. Rows wrap freely so nothing clips at 360dp or
                    130% font scale. */}
                <View style={styles.reviewList}>
                  {questions.map((q, index) => {
                    const outcome = session?.outcomes[q.id];
                    if (!outcome) return null;
                    const payload = outcome.correct
                      ? outcome.payload
                      : (fixSession?.payloads?.[q.id] ?? outcome.payload);
                    const summary = learnerAnswerSummary(q, payload);
                    const expanded = expandedReviewId === q.id;
                    const correctText = outcome.correct ? null : correctAnswerText(q);
                    return (
                      <Pressable
                        key={q.id}
                        onPress={() => setExpandedReviewId(expanded ? null : q.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Question ${index + 1}: ${q.prompt}`}
                        accessibilityHint={expanded ? 'Double-tap to collapse' : 'Double-tap to expand for the correct answer'}
                        accessibilityState={{ expanded }}
                        style={({ pressed }) => [styles.reviewRow, pressed && styles.reviewRowPressed]}
                      >
                        <View style={styles.reviewIndexBadge}>
                          <Text style={styles.reviewIndex}>{index + 1}</Text>
                        </View>
                        <View style={styles.reviewBody}>
                          <Text style={styles.reviewPrompt} numberOfLines={expanded ? undefined : 3}>
                            {q.prompt}
                          </Text>
                          {expanded ? (
                            <View style={styles.reviewDetail}>
                              {summary ? (
                                <Text style={styles.reviewAnswer} numberOfLines={undefined}>
                                  Your answer: {summary}
                                </Text>
                              ) : null}
                              {correctText ? (
                                <Text style={styles.reviewCorrect} numberOfLines={undefined}>
                                  Correct answer: {correctText}
                                </Text>
                              ) : null}
                              {q.explanation ? (
                                <Text style={styles.reviewExplanation} numberOfLines={undefined}>
                                  {q.explanation}
                                </Text>
                              ) : null}
                            </View>
                          ) : summary ? (
                            <Text style={styles.reviewAnswer} numberOfLines={2}>
                              {summary}
                            </Text>
                          ) : null}
                          <View style={styles.reviewChipRow}>
                            <Chip
                              label={outcome.correct ? 'First try' : 'Fixed'}
                              icon={outcome.correct ? 'checkmark-circle' : 'build'}
                              bg={outcome.correct ? C.mint : C.lavender}
                            />
                            <Ionicons
                              name={expanded ? 'chevron-up' : 'chevron-down'}
                              size={14}
                              color={C.textMuted}
                            />
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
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
            </View>
          ) : null}
        </ScrollView>
        <StatusBarScrim />
      </View>
    );
  }

  // ------------------------------------------------------------------ fix loop interstitial
  if (phase === 'fixIntro' && fixSession) {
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
          <PopIn style={{ alignSelf: 'center' }}>
            {/* Encouraging, ALIVE reaction: the happy loop plays instead of a
                static surprised frame 0 (frame 0 reads as "no reaction"). */}
            <CompanionMascot size={160} state="happy" animate />
          </PopIn>
          <Text style={styles.companionMessage}>
            {repeat ? FIX_INTRO_COPY.repeat : FIX_INTRO_COPY.first}
          </Text>

          {/* Correction progress at a glance: cleared slots fill in mint,
              remaining slots stay coral - the round's goal is readable in
              one glance instead of a wall of text. */}
          {(() => {
            const clearedSoFar = Object.values(fixedResults).filter(Boolean).length;
            const totalWrong = clearedSoFar + fixSession.questionIds.length;
            return totalWrong > 0 ? (
              <NeoCard style={styles.fixProgressCard}>
                <View style={styles.fixProgressRow}>
                  <Ionicons name="checkmark-done-circle" size={16} color={C.success} />
                  <Text style={styles.fixProgressText}>
                    {clearedSoFar} of {totalWrong} mistake{totalWrong === 1 ? '' : 's'} cleared
                  </Text>
                  <Chip label={`${fixSession.questionIds.length} left`} icon="build" bg={C.coral} />
                </View>
                <ProgressBar value={clearedSoFar} max={totalWrong} height={10} color={C.success} style={{ marginTop: 8 }} />
                <View style={styles.fixSlots}>
                  {Array.from({ length: Math.min(totalWrong, 10) }).map((_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.fixSlot,
                        { backgroundColor: i < clearedSoFar ? C.mint : C.coral, borderColor: C.outline },
                      ]}
                    />
                  ))}
                </View>
              </NeoCard>
            ) : null;
          })()}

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
          keyboardDismissMode="on-drag"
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
              fixQuestion.type === 'arrange_code' || fixQuestion.type === 'order_steps'
                ? (fixQuestion.type === 'arrange_code'
                    ? arrangeOrderFor(fixAsSessionState(fixSession), fixQuestion)
                    : stepOrderFor(fixAsSessionState(fixSession), fixQuestion)) ?? undefined
                : undefined
            }
            onSubmit={handleFixSubmit}
          />
        </ScrollView>

        {fixResult ? (
          <FeedbackFooter
            correct={fixResult.correct}
            correctAnswerText={fixResult.correct ? null : fixResult.correctAnswerText}
            correctPairs={matchingPairRows(fixQuestion)}
            correctBuckets={bucketRows(fixQuestion)}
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
  if (phase !== 'learn' || !session || !currentStep) {
    return <LoadingView />;
  }

  const combo = session.combo ?? 0;
  const comboChip = comboChipLabel(combo);
  const isCardStep = currentStep.kind === 'card';
  const lastStep = planPos >= plan.length - 1;

  // Exercise steps: shuffle orders for the current question.
  const answerOrder =
    isCardStep || !currentQuestion
      ? undefined
      : choiceOrderFor(session, currentQuestion) ?? undefined;
  const arrangeOrder =
    !isCardStep && currentQuestion && currentQuestion.type === 'arrange_code'
      ? arrangeOrderFor(session, currentQuestion) ?? undefined
      : !isCardStep && currentQuestion && currentQuestion.type === 'order_steps'
        ? stepOrderFor(session, currentQuestion) ?? undefined
        : undefined;

  // Session-shaped top bar: close X + segmented cards/exercises progress +
  // combo flame when active (the XP chip takes the slot otherwise).
  const sessionTopBar = (
    <View style={[styles.quizHeader, { paddingTop: insets.top + SPACING.md }]}>
      <Pressable
        onPress={() => setLeaveDialog(true)}
        accessibilityRole="button"
        accessibilityLabel="Leave lesson"
        hitSlop={12}
      >
        <Ionicons name="close" size={26} color={C.navy} />
      </Pressable>
      <View style={{ flex: 1, paddingHorizontal: SPACING.md }}>
        <Text style={styles.quizTitle} numberOfLines={1}>
          {lesson.title}
        </Text>
        <SegmentedProgressBar segments={segments} height={9} color={C.success} />
      </View>
      {comboChip ? (
        <View
          style={[styles.comboChip, { backgroundColor: C.coral, borderColor: C.outline }]}
          accessibilityRole="text"
          accessibilityLabel={`${combo} correct answers in a row`}
        >
          <Ionicons name="flame" size={14} color={C.navy} />
          <Text style={styles.comboChipText}>{combo}</Text>
        </View>
      ) : (
        /* XP is banked at completion now, so the header shows the lesson's
            static potential instead of a ticking mid-lesson counter. */
        <Chip label={`up to ${totalXpOfLesson} XP`} icon="flash" bg={C.yellow} />
      )}
    </View>
  );

  // ------------------------------------------------ card step (teach one)
  if (isCardStep) {
    const card = introCards?.[currentStep.cardIndex];
    return (
      <View style={styles.root}>
        {sessionTopBar}
        <ScrollView
          contentContainerStyle={styles.cardsContent}
          showsVerticalScrollIndicator={false}
        >
          {card ? (
            <View style={[styles.learnCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <LearnCardBody card={card} />
            </View>
          ) : null}

          {/* Equipped companion, idle, decorative corner */}
          <CompanionMascot size={88} state="idle" animate={false} style={styles.cardMascot} />
        </ScrollView>

        <View style={[styles.cardsFooter, { paddingBottom: insets.bottom + SPACING.md }]}>
          <NeoButton
            label="Continue"
            icon="arrow-forward"
            size="lg"
            fullWidth
            disabled={continueBusy}
            onPress={handleCardContinue}
          />
        </View>
        <ConfirmDialog
          visible={leaveDialog}
          title="Leave this lesson?"
          message="Your answers in this lesson won't count yet. Nothing is committed until you finish - your session is saved and you can resume anytime."
          confirmLabel="Leave lesson"
          cancelLabel="Keep learning"
          onConfirm={() => {
            setLeaveDialog(false);
            router.back();
          }}
          onCancel={() => setLeaveDialog(false)}
        />
        <StatusBarScrim />
      </View>
    );
  }

  // ------------------------------------------------ exercise step (test one)
  if (!currentQuestion) {
    return <LoadingView />;
  }

  return (
    <View style={styles.root}>
      {sessionTopBar}

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, styles.quizContent]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.questionMetaRow}>
          <Text style={styles.questionCount}>
            Question {currentStep.questionIndex + 1} of {questions.length}
          </Text>
          <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
            {isMastered(currentQuestion.id) ? (
              <Chip label="Mastered - 0 XP" icon="star" bg={C.lavender} />
            ) : (
              <Chip label={`${currentQuestion.xp} XP`} icon="flash" bg={C.secondaryBlue} />
            )}
          </View>
        </View>

        {/* Shake on wrong (reduced-motion aware): verdict + fix stay in the footer. */}
        <Animated.View style={shakeStyle}>
          <ExerciseRenderer
            key={currentQuestion.id}
            question={currentQuestion}
            result={result}
            answerOrder={answerOrder}
            arrangeOrder={arrangeOrder}
            onSubmit={handleSubmit}
          />
        </Animated.View>
      </ScrollView>

      {/* Feedback footer (normal flex child - never covers the exercise) */}
      {result ? (
        <FeedbackFooter
          correct={result.correct}
          xpLabel={
            result.correct
              ? lastAward && lastAward > 0
                ? `+${lastAward} XP`
                : 'Already mastered - +0 XP'
              : null
          }
          correctAnswerText={result.correct ? null : result.correctAnswerText}
          correctPairs={matchingPairRows(currentQuestion)}
          correctBuckets={bucketRows(currentQuestion)}
          monospaceAnswer={answerIsMonospace(currentQuestion)}
          explanation={currentQuestion.explanation}
          primaryLabel={lastStep ? 'Finish lesson' : 'Continue'}
          onPrimary={handleContinue}
          disabled={continueBusy}
          celebrate={!celebrateOff}
          burstKey={burst}
          style={{ paddingBottom: insets.bottom + SPACING.md }}
        />
      ) : null}

      {/* Leaving mid-learn now confirms: quitting banks NOTHING (XP is
          completion-time), matching the fix-phase leave dialog. */}
      <ConfirmDialog
        visible={leaveDialog}
        title="Leave this lesson?"
        message="Your answers in this lesson won't count yet. Nothing is committed until you finish - your session is saved and you can resume anytime."
        confirmLabel="Leave lesson"
        cancelLabel="Keep learning"
        onConfirm={() => {
          setLeaveDialog(false);
          router.back();
        }}
        onCancel={() => setLeaveDialog(false)}
      />
      <StatusBarScrim />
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
    marginTop: 2,
  },
  introBody: {
    fontFamily: FONT.regular,
    fontSize: 15,
    lineHeight: 23,
    color: C.navy,
  },
  objectivesToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 2,
    borderColor: C.outline,
    borderRadius: RADIUS.md,
    backgroundColor: C.surface,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
    minHeight: 44,
  },
  objectivesToggleText: {
    flex: 1,
    fontFamily: FONT.bold,
    fontSize: 13.5,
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
    transform: [{ translateX: -10 }],
  },
  questMetaList: {
    flexDirection: 'row',
    gap: SPACING.lg,
    flexWrap: 'wrap',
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
  // --- learn cards (Duolingo-style intro + interleaved card steps) ---
  cardsTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  cardsContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: 40,
    gap: SPACING.lg,
    flexGrow: 1,
  },
  compactHeader: {
    gap: 8,
  },
  compactMeta: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: C.textMuted,
  },
  learnCard: {
    borderWidth: 2.5,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.lg,
    alignItems: 'flex-start',
  },
  cardMascot: {
    alignSelf: 'flex-end',
  },
  cardsFooter: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.xs,
    backgroundColor: C.background,
  },
  comboChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 2,
    borderRadius: 999,
    paddingHorizontal: 10,
    minHeight: 32,
  },
  comboChipText: {
    fontFamily: FONT.extrabold,
    fontSize: 13,
    color: C.navy,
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
    // Chip + count wrap instead of clipping at 360dp / 130% font scale.
    flexWrap: 'wrap',
  },
  questionCount: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
    flexShrink: 1,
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
  statTiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    justifyContent: 'center',
    alignSelf: 'stretch',
  },
  statTile: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 150,
    maxWidth: 180,
    borderWidth: 2,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    gap: 2,
  },
  statTileValue: {
    fontFamily: FONT.extrabold,
    fontSize: 19,
    color: C.navy,
  },
  statTileLabel: {
    fontFamily: FONT.bold,
    fontSize: 11.5,
    color: C.navy,
    opacity: 0.75,
  },
  completedNote: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: C.success,
    textAlign: 'center',
  },
  fixProgressCard: {
    alignSelf: 'stretch',
    gap: 6,
  },
  fixProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fixProgressText: {
    flex: 1,
    fontFamily: FONT.bold,
    fontSize: 13.5,
    color: C.navy,
  },
  fixSlots: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  fixSlot: {
    width: 18,
    height: 18,
    borderRadius: 999,
    borderWidth: 2,
  },
  resultCard: {
    alignSelf: 'stretch',
    gap: SPACING.sm,
  },
  goalCard: {
    alignSelf: 'stretch',
    gap: 6,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  goalTrack: {
    flex: 1,
    minWidth: 0,
  },
  goalCount: {
    fontFamily: FONT.bold,
    fontSize: 12.5,
    color: C.navy,
  },
  goalReachedText: {
    fontFamily: FONT.extrabold,
    fontSize: 13,
    color: C.navy,
    textAlign: 'center',
  },
  detailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingVertical: SPACING.sm,
  },
  detailsTogglePressed: {
    opacity: 0.7,
  },
  detailsToggleText: {
    fontFamily: FONT.bold,
    fontSize: 14,
    color: C.textMuted,
    textDecorationLine: 'underline',
  },
  detailsBody: {
    gap: SPACING.lg,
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
  milestoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  milestoneDiamond: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 2,
    transform: [{ rotate: '45deg' }],
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.surface,
    borderColor: C.outline,
    marginLeft: 3,
  },
  milestoneTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 16,
    color: C.navy,
  },
  milestoneBonus: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: C.navy,
  },
  milestoneMessage: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: C.navy,
    opacity: 0.85,
  },
  reviewPanel: {
    gap: SPACING.sm,
  },
  reviewList: {
    gap: 12,
  },
  reviewHeading: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: C.navy,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    borderWidth: 2,
    borderColor: C.outline,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    backgroundColor: C.surface,
  },
  reviewRowPressed: {
    opacity: 0.88,
  },
  reviewIndexBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: C.outline,
    backgroundColor: C.secondaryBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewIndex: {
    fontFamily: FONT.monoBold,
    fontSize: 13,
    color: C.navy,
    textAlign: 'center',
  },
  reviewBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  reviewChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  reviewDetail: {
    gap: 4,
    marginTop: 2,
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
  reviewCorrect: {
    fontFamily: FONT.mono,
    fontSize: 12.5,
    lineHeight: 17,
    color: C.success,
  },
  reviewExplanation: {
    fontFamily: FONT.regular,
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
