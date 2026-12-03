import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

import { CharacterStage } from '@/components/characters/CharacterStage';
import { ChoiceOption, type ChoiceStatus } from '@/components/ui/ChoiceOption';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { NeoButton } from '@/components/ui/NeoButton';
import { Chip, LoadingView, NeoCard, ProgressBar } from '@/components/ui/primitives';
import { COLORS, FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';
import { getLesson, getNextLesson, getModule } from '@/features/learning/course';
import { useAppState } from '@/state/AppStateProvider';
import { FinishLessonResult, Question } from '@/types';

const TYPE_LABELS: Record<Question['type'], string> = {
  multiple_choice: 'Multiple choice',
  predict_output: 'Predict the output',
  missing_code: 'Fill the blank',
  correct_syntax: 'Pick the valid code',
  find_error: 'Find the bug',
};

const CODE_TYPES: Question['type'][] = ['predict_output', 'missing_code', 'correct_syntax', 'find_error'];

type Phase = 'intro' | 'quiz' | 'results';

export default function LessonScreen() {
  const params = useLocalSearchParams<{ lessonId: string }>();
  const lessonId = Array.isArray(params.lessonId) ? params.lessonId[0] : params.lessonId;
  const lesson = useMemo(() => getLesson(lessonId), [lessonId]);
  const { state, actions } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState<Phase>('intro');
  const [qIndex, setQIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState<null | 'correct' | 'wrong'>(null);
  const [lastAward, setLastAward] = useState<number | null>(null);
  const [sessionXp, setSessionXp] = useState(0);
  const [result, setResult] = useState<FinishLessonResult | null>(null);
  const [burst, setBurst] = useState(0);

  const sheetY = useSharedValue(320);

  // Slide the feedback sheet in whenever a check happens.
  useEffect(() => {
    if (checked) {
      sheetY.value = withSpring(0, { damping: 18, stiffness: 210 });
    } else {
      sheetY.value = 320;
    }
  }, [checked, sheetY]);

  const finishing = useSharedValue(0);
  useEffect(() => {
    if (phase === 'results') {
      finishing.value = 0;
      finishing.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.quad) });
    }
  }, [phase, finishing]);

  const resultsStyle = useAnimatedStyle(() => ({
    opacity: finishing.value,
    transform: [{ translateY: (1 - finishing.value) * 24 }],
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetY.value }],
  }));

  const question = lesson?.questions[qIndex];
  const module = lesson ? getModule(lesson.moduleId) : undefined;
  const companion = state?.selectedCompanion ?? 'nimbus';
  const correctCount = useMemo(() => {
    if (!lesson || !state) return 0;
    return state.completedQuestionIds.filter((id) => lesson.questions.some((q) => q.id === id)).length;
  }, [lesson, state]);

  const choiceStatus = useCallback(
    (choiceIdx: number): ChoiceStatus => {
      if (!checked) return selected === choiceIdx ? 'selected' : 'idle';
      if (checked === 'correct' || checked === 'wrong') {
        if (choiceIdx === question?.correctIndex) return 'correct';
        if (choiceIdx === selected && checked === 'wrong') return 'wrong';
        return 'muted';
      }
      return 'idle';
    },
    [checked, selected, question]
  );

  if (!lesson || !state) {
    return (
      <View style={[styles.root, styles.center]}>
        <NeoCard>
          <Text style={styles.errorTitle}>Lesson not found</Text>
          <Text style={styles.errorBody}>This quest does not exist. Head back to the path.</Text>
          <NeoButton label="Back to path" icon="arrow-back" onPress={() => router.back()} style={{ marginTop: 12 }} />
        </NeoCard>
      </View>
    );
  }

  const totalXpOfLesson = lesson.questions.reduce((sum, q) => sum + q.xp, 0);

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
          </View>
          <Text style={styles.lessonTitle}>{lesson.title}</Text>
          <Text style={styles.lessonSubtitle}>{lesson.subtitle}</Text>

          <NeoCard style={{ gap: SPACING.lg }}>
            <Text style={styles.introBody}>{lesson.intro.body}</Text>
            {lesson.intro.code ? (
              <View>
                <CodeBlock code={lesson.intro.code} />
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
                  Answer correctly on your first try for full XP. Replays never award XP twice.
                </Text>
              </View>
            </View>
          </NeoCard>

          <NeoButton
            label="Let's learn"
            icon="book"
            size="lg"
            fullWidth
            onPress={() => setPhase('quiz')}
          />
        </ScrollView>
      </View>
    );
  }

  // ---------------------------------------------------------------- results
  if (phase === 'results' && result) {
    const next = getNextLesson(state.completedLessonIds);
    const mod = getModule(lesson.moduleId);
    const modLessons = mod ? mod.lessons.length : 1;
    const modDone = mod
      ? state.completedLessonIds.filter((id) => mod.lessons.includes(id)).length
      : 0;
    const accuracy = Math.round((correctCount / lesson.questions.length) * 100);
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.xl }]}>
          <Animated.View style={[resultsStyle, { gap: SPACING.lg, alignItems: 'center' }]}>
            <Text style={styles.resultsTitle}>Lesson complete!</Text>
            <CharacterStage companion={companion} state="celebrate" size="hero" burstKey={burst} />

            <View style={styles.resultChips}>
              <Chip
                label={`+${result.totalAwarded} XP`}
                icon="flash"
                bg={COLORS.yellow}
                textStyle={{ fontSize: 14 }}
              />
              <Chip
                label={`${correctCount}/${lesson.questions.length} correct`}
                icon="checkmark-circle"
                bg={COLORS.mint}
                textStyle={{ fontSize: 14 }}
              />
              <Chip label={`${accuracy}% accuracy`} icon="stats-chart" bg={COLORS.secondaryBlue} textStyle={{ fontSize: 14 }} />
            </View>

            <NeoCard style={styles.resultCard}>
              <View style={styles.resultRow}>
                <Ionicons name="flash" size={16} color={COLORS.gold} />
                <Text style={styles.resultRowText}>Questions: +{result.questionXp} XP</Text>
              </View>
              <View style={styles.resultRow}>
                <Ionicons name="ribbon" size={16} color={COLORS.success} />
                <Text style={styles.resultRowText}>
                  Lesson bonus: +{result.lessonBonus} XP {result.lessonBonus === 0 ? '(already earned)' : ''}
                </Text>
              </View>
              <View style={styles.resultRow}>
                <Ionicons name="cube" size={16} color={COLORS.primary} />
                <Text style={styles.resultRowText}>
                  Module bonus: +{result.moduleBonus} XP {result.moduleBonus === 0 ? '' : '(module cleared!)'}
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

            {result.newAchievements.length > 0 ? (
              <NeoCard bg={COLORS.yellow} style={styles.resultCard}>
                <Text style={styles.newBadgeTitle}>New achievements</Text>
                {result.newAchievements.map((a) => (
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

            {result.newCompanions.length > 0 ? (
              <NeoCard bg={COLORS.lavender} style={styles.resultCard}>
                <Text style={styles.newBadgeTitle}>New companion unlocked</Text>
                {result.newCompanions.map((c) => (
                  <Text key={c.id} style={styles.newBadgeText}>
                    {c.name} - {c.role}
                  </Text>
                ))}
                <Text style={styles.newBadgeHint}>Say hello on the Companions tab.</Text>
              </NeoCard>
            ) : null}

            {result.courseCompleted || !next ? (
              <NeoButton
                label="Back to dashboard"
                icon="home"
                size="lg"
                fullWidth
                onPress={() => router.replace('/(tabs)/home')}
              />
            ) : (
              <NeoButton
                label={`Next lesson: ${next.title}`}
                icon="arrow-forward"
                size="lg"
                fullWidth
                onPress={() => router.replace({ pathname: '/lesson/[lessonId]', params: { lessonId: next.id } })}
              />
            )}
            <NeoButton
              label="Dashboard"
              variant="secondary"
              icon="home"
              fullWidth
              onPress={() => router.replace('/(tabs)/home')}
            />
          </Animated.View>
        </ScrollView>
      </View>
    );
  }

  // ------------------------------------------------------------------- quiz
  if (!question) {
    return <LoadingView />;
  }

  const onCheck = async () => {
    if (selected === null || checked) return;
    const isCorrect = selected === question.correctIndex;
    setChecked(isCorrect ? 'correct' : 'wrong');
    if (isCorrect) {
      const awarded = await actions.answerQuestion(question, true);
      setLastAward(awarded);
      setSessionXp((x) => x + awarded);
      setBurst((b) => b + 1);
    }
  };

  const onContinue = async () => {
    setChecked(null);
    setSelected(null);
    setLastAward(null);
    if (qIndex + 1 < lesson.questions.length) {
      setQIndex((i) => i + 1);
      return;
    }
    const res = await actions.finishLesson(lesson, sessionXp);
    setResult(res);
    setPhase('results');
    setBurst((b) => b + 1);
  };

  const sheetState = checked;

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
          <ProgressBar value={qIndex + (sheetState ? 1 : 0)} max={lesson.questions.length} height={10} color={COLORS.success} />
        </View>
        <Chip label={`+${sessionXp} XP`} icon="flash" bg={COLORS.yellow} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, styles.quizContent]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.questionMetaRow}>
          <Text style={styles.questionCount}>
            Question {qIndex + 1} of {lesson.questions.length}
          </Text>
          <Chip label={TYPE_LABELS[question.type]} icon="pencil" bg={COLORS.lavender} />
        </View>

        <Text style={styles.prompt}>{question.prompt}</Text>

        {question.code ? (
          <CodeBlock code={question.code} tag={question.type === 'find_error' ? 'buggy code' : 'code'} />
        ) : null}

        <View style={styles.choices}>
          {question.choices.map((choice, i) => (
            <ChoiceOption
              key={`${question.id}-${i}`}
              label={choice}
              index={i}
              status={choiceStatus(i)}
              multiline={CODE_TYPES.includes(question.type) && choice.includes('\n')}
              disabled={Boolean(sheetState)}
              onPress={() => setSelected(i)}
            />
          ))}
        </View>

        {!sheetState ? (
          <NeoButton
            label="Check answer"
            icon="checkmark"
            size="lg"
            fullWidth
            disabled={selected === null}
            onPress={onCheck}
          />
        ) : (
          <View style={{ height: 120 }} />
        )}
      </ScrollView>

      {/* Feedback sheet */}
      {sheetState ? (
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
              state={sheetState === 'correct' ? 'happy' : 'confused'}
              size="md"
              burstKey={sheetState === 'correct' ? burst : 0}
              style={styles.sheetSprite}
            />
            <View style={{ flex: 1, gap: 6 }}>
              <Text
                style={[
                  styles.sheetTitle,
                  { color: sheetState === 'correct' ? COLORS.success : COLORS.danger },
                ]}
              >
                {sheetState === 'correct' ? 'Nice work!' : 'Not quite!'}
              </Text>
              {sheetState === 'correct' ? (
                <Chip
                  label={lastAward && lastAward > 0 ? `+${lastAward} XP` : 'Already mastered - +0 XP'}
                  icon="flash"
                  bg={lastAward && lastAward > 0 ? COLORS.yellow : COLORS.secondaryBlue}
                />
              ) : (
                <Text style={styles.correctAnswerText} numberOfLines={2}>
                  Correct answer: {question.choices[question.correctIndex]}
                </Text>
              )}
            </View>
          </View>
          <Text style={styles.explanation}>{question.explanation}</Text>
          {sheetState === 'correct' ? (
            <NeoButton label="Continue" icon="arrow-forward" size="lg" fullWidth onPress={onContinue} />
          ) : (
            <View style={styles.wrongButtons}>
              <NeoButton
                label="Try again"
                variant="secondary"
                icon="refresh"
                style={{ flex: 1 }}
                onPress={() => {
                  setChecked(null);
                  setSelected(null);
                }}
              />
              <NeoButton label="Continue" icon="arrow-forward" style={{ flex: 1 }} onPress={onContinue} />
            </View>
          )}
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
    gap: SPACING.md,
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
  choices: {
    gap: SPACING.md,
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
  correctAnswerText: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    color: COLORS.navy,
  },
  explanation: {
    fontFamily: FONT.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.navy,
    opacity: 0.85,
  },
  wrongButtons: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  resultsTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 32,
    color: COLORS.navy,
    textAlign: 'center',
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
