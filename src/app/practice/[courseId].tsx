/**
 * Practice screen (Phase 6): a short Leitner review session built from the
 * exercises the learner actually missed in lessons. Rules that keep it safe:
 *  - Content is NEVER fabricated: only due queue rows whose exercise still
 *    resolves in the course are offered; everything else is skipped.
 *  - Practice awards NO XP and moves NO streaks (reviewing is its own
 *    reward) - the economy constants stay untouched.
 *  - Every answer commits immediately, so closing mid-session keeps progress.
 *  - Wrong answers drop the item back to box 1 (due again today); correct
 *    answers promote it one box (1/2/4/8-day schedule).
 *
 * The screen reuses the lesson session's renderer + feedback footer so the
 * look and interaction model stay identical - only the framing differs.
 */
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseRenderer } from '@/components/exercises';
import { FeedbackFooter, answerIsMonospace } from '@/components/ui/FeedbackFooter';
import { NeoButton } from '@/components/ui/NeoButton';
import { Chip, LoadingView, NeoCard, ProgressBar } from '@/components/ui/primitives';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import { hapticError, hapticSuccess, hapticTap } from '@/features/feedback/haptics';
import { checkAnswer } from '@/features/learning/answerValidation';
import { arrangeOrderFor, choiceOrderFor, stepOrderFor, type OrderSource } from '@/features/learning/lessonEngine';
import { buildChoiceOrderMap, createRng, newSeed } from '@/features/learning/randomization';
import { PRACTICE_SESSION_LIMIT } from '@/features/learning/practiceEngine';
import {
  loadDuePractice,
  recordPracticeAnswer,
  type ResolvedPracticeItem,
} from '@/features/learning/reviewQueue';
import { useResolvedCourse } from '@/features/learning/customCourses';
import type { AnswerCheckResult, SubmissionPayload } from '@/types';

type PracticePhase = 'loading' | 'missing' | 'empty' | 'session' | 'done';

interface SessionTally {
  right: number;
  wrong: number;
}

export default function PracticeScreen() {
  const params = useLocalSearchParams<{ courseId: string }>();
  const courseId = params.courseId ?? '';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user } = useAuth();
  const { playSfx } = useAudio();

  const resolved = useResolvedCourse(courseId);
  const course = resolved.course;

  const [phase, setPhase] = useState<PracticePhase>('loading');
  const [items, setItems] = useState<ResolvedPracticeItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [result, setResult] = useState<AnswerCheckResult | null>(null);
  const [tally, setTally] = useState<SessionTally>({ right: 0, wrong: 0 });
  const [busy, setBusy] = useState(false);
  // One shuffle seed per session: choice/arrange orders stay stable for the
  // whole session (same contract as the lesson screen). Held in state so the
  // render path never reads a mutable ref.
  const [orderSource, setOrderSource] = useState<OrderSource>({ seed: 0, choiceOrder: {} });

  // Load the due queue once the course resolves. Failures collapse to the
  // empty state (never a dead screen). All setState calls happen in the
  // async continuation - never synchronously inside the effect.
  useEffect(() => {
    if (!course || resolved.loading) return;
    let alive = true;
    void (async () => {
      const due = await loadDuePractice(user?.id ?? null, course, PRACTICE_SESSION_LIMIT);
      if (!alive) return;
      if (due.length === 0) {
        setPhase('empty');
        return;
      }
      const rng = createRng(newSeed());
      setOrderSource({
        seed: 0,
        choiceOrder: buildChoiceOrderMap(
          due.map((entry) => entry.question),
          rng,
        ),
      });
      setItems(due);
      setIdx(0);
      setTally({ right: 0, wrong: 0 });
      setResult(null);
      setPhase('session');
    })();
    return () => {
      alive = false;
    };
  }, [course, resolved.loading, user?.id]);

  const current = phase === 'session' ? items[idx] : undefined;
  const question = current?.question;
  const lastStep = idx >= items.length - 1;

  const handleSubmit = useCallback(
    (payload: SubmissionPayload) => {
      if (!question || !current || result) return; // one submission per exercise
      const check = checkAnswer(question, payload);
      setResult(check);
      if (check.correct) {
        playSfx('correct');
        hapticSuccess();
        setTally((t) => ({ ...t, right: t.right + 1 }));
      } else {
        playSfx('wrong');
        hapticError();
        setTally((t) => ({ ...t, wrong: t.wrong + 1 }));
      }
      // Commit immediately: closing later keeps every answered outcome.
      void recordPracticeAnswer(
        user?.id ?? null,
        courseId,
        question.id,
        current.item.box,
        check.correct,
      );
    },
    [question, current, result, playSfx, user?.id, courseId],
  );

  const handleContinue = useCallback(() => {
    if (!result) return;
    setBusy(true);
    if (lastStep) {
      setPhase('done');
      setBusy(false);
      return;
    }
    setIdx((n) => n + 1);
    setResult(null);
    setBusy(false);
  }, [result, lastStep]);

  const close = useCallback(() => {
    hapticTap();
    router.back();
  }, [router]);

  // ---------------------------------------------------------------------------
  // Framing states
  // ---------------------------------------------------------------------------
  if (!course && !resolved.loading) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + SPACING.lg }]}>
        <NeoCard bg={C.surface} style={styles.framingCard}>
          <Ionicons name="alert-circle" size={26} color={C.textMuted} style={styles.framingIcon} />
          <Text style={[styles.framingTitle, { color: C.navy }]}>Practice unavailable</Text>
          <Text style={[styles.framingBody, { color: C.textMuted }]}>
            This course could not be loaded. Go back and pick it again.
          </Text>
          <NeoButton label="Back" icon="arrow-back" variant="secondary" onPress={close} />
        </NeoCard>
      </View>
    );
  }

  if (phase === 'loading' || resolved.loading) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <LoadingView label="Collecting your review pile..." />
      </View>
    );
  }

  if (phase === 'empty') {
    return (
      <View style={[styles.root, { paddingTop: insets.top + SPACING.lg }]}>
        <NeoCard bg={C.mint} style={styles.framingCard}>
          <Ionicons name="checkmark-circle" size={26} color={C.success} style={styles.framingIcon} />
          <Text style={[styles.framingTitle, { color: C.navy }]}>All caught up</Text>
          <Text style={[styles.framingBody, { color: C.navy }]}>
            Nothing to revisit right now. Come back after your next lesson.
          </Text>
          <NeoButton label="Back to path" icon="arrow-back" onPress={close} />
        </NeoCard>
      </View>
    );
  }

  if (phase === 'done') {
    const total = tally.right + tally.wrong;
    return (
      <View style={[styles.root, { paddingTop: insets.top + SPACING.lg }]}>
        <NeoCard bg={C.lavender} style={styles.framingCard}>
          <Ionicons
            name={tally.wrong === 0 ? 'trophy' : 'refresh'}
            size={26}
            color={C.navy}
            style={styles.framingIcon}
          />
          <Text style={[styles.framingTitle, { color: C.navy }]}>Practice done</Text>
          <Text style={[styles.framingBody, { color: C.navy }]}>
            {tally.wrong === 0
              ? `Clean run: all ${total} reviewed. They will come back later so they stick.`
              : `Reviewed ${total}. ${tally.wrong} ${tally.wrong === 1 ? 'one comes' : 'ones come'} back tomorrow - that is how memory sticks.`}
          </Text>
          <NeoButton label="Back to path" icon="arrow-back" onPress={close} />
        </NeoCard>
      </View>
    );
  }

  if (!question || !current) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <LoadingView label="Collecting your review pile..." />
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // Session: identical interaction model to the lesson screen
  // ---------------------------------------------------------------------------
  const answerOrder = choiceOrderFor(orderSource, question) ?? undefined;
  const arrangeOrder =
    question.type === 'arrange_code'
      ? arrangeOrderFor(orderSource, question) ?? undefined
      : question.type === 'order_steps'
        ? stepOrderFor(orderSource, question) ?? undefined
        : undefined;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Top bar: close + quiet progress (no combo, no XP - practice rewards nothing) */}
      <View style={styles.topBar}>
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close practice"
          hitSlop={10}
          style={({ pressed }) => [styles.closeButton, { backgroundColor: C.surface, borderColor: C.outline }, pressed && { opacity: 0.85 }]}
        >
          <Ionicons name="close" size={20} color={C.navy} />
        </Pressable>
        <View style={styles.track}>
          <ProgressBar value={idx} max={Math.max(1, items.length)} color={C.success} height={12} />
        </View>
        <Chip label={`${idx + 1} of ${items.length}`} icon="refresh" bg={C.lavender} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.practiceBadge}>
          <Ionicons name="refresh" size={13} color={C.navy} />
          <Text style={[styles.practiceBadgeText, { color: C.navy }]}>
            {current.item.misses > 1 ? `Missed ${current.item.misses} times` : 'From a past lesson'}
          </Text>
        </View>
        <ExerciseRenderer
          key={question.id}
          question={question}
          result={result}
          answerOrder={answerOrder}
          arrangeOrder={arrangeOrder}
          onSubmit={handleSubmit}
        />
      </ScrollView>

      {/* Feedback footer (normal flex child - never covers the exercise) */}
      {result ? (
        <FeedbackFooter
          correct={result.correct}
          xpLabel={null}
          correctAnswerText={result.correct ? null : result.correctAnswerText}
          monospaceAnswer={answerIsMonospace(question)}
          explanation={question.explanation}
          primaryLabel={result.correct ? (lastStep ? 'Done' : 'Continue') : 'Got it'}
          onPrimary={handleContinue}
          disabled={busy}
        />
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.sm,
    },
    closeButton: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.md,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    track: {
      flex: 1,
      minWidth: 0,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.md,
      paddingBottom: SPACING.xl,
      gap: SPACING.md,
    },
    practiceBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      alignSelf: 'flex-start',
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      borderColor: C.outline,
      backgroundColor: C.surface,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 4,
    },
    practiceBadgeText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
    framingCard: {
      gap: SPACING.sm,
      paddingVertical: SPACING.xl,
      marginHorizontal: SPACING.xl,
      alignItems: 'center',
    },
    framingIcon: {
      marginBottom: SPACING.xs,
    },
    framingTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      textAlign: 'center',
    },
    framingBody: {
      fontFamily: FONT.regular,
      fontSize: 14,
      lineHeight: 20,
      textAlign: 'center',
    },
  });
