/**
 * ExerciseRenderer: central dispatcher for all sixteen exercise types.
 *
 * Narrows the Question union by its `type` discriminant and renders the
 * matching exercise component, forwarding the session shuffle orders where
 * they apply (answer ids for choice types, block indices for arrange_code,
 * step indices for order_steps), plus the practice/exam mode and the
 * previously saved submission payload.
 */

import { StyleSheet, Text, View } from 'react-native';

import type { AnswerCheckResult, Question, SubmissionPayload } from '@/types';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { AllocateBudgetExercise } from './AllocateBudgetExercise';
import { ChatReplyExercise } from './ChatReplyExercise';
import { MatchPairsExercise } from './MatchPairsExercise';
import { SortBucketsExercise } from './SortBucketsExercise';
import { SpotTheIssueExercise } from './SpotTheIssueExercise';
import { SwipeCardsExercise } from './SwipeCardsExercise';
import { TrueFalseExercise } from './TrueFalseExercise';
import { WordBankExercise } from './WordBankExercise';
import { ArrangeCodeExercise } from './ArrangeCodeExercise';
import { CompleteCodeExercise } from './CompleteCodeExercise';
import { DebugCodeExercise } from './DebugCodeExercise';
import { MiniChallengeExercise } from './MiniChallengeExercise';
import { MultipleChoiceExercise } from './MultipleChoiceExercise';
import { OrderStepsExercise } from './OrderStepsExercise';
import { PictureFlashcardExercise } from './PictureFlashcardExercise';
import { ScenarioDecisionExercise } from './ScenarioDecisionExercise';
import { TraceCodeExercise } from './TraceCodeExercise';
import { UnderstandCodeExercise } from './UnderstandCodeExercise';
import { VisualCompareExercise } from './VisualCompareExercise';
import { WriteCodeExercise } from './WriteCodeExercise';
import type { ExerciseMode } from './shared';

/**
 * Fallback for UNKNOWN exercise types (custom/GM courses can carry question
 * types this build does not render). Rendering null here soft-locked the
 * lesson: no exercise, no submit, no Continue. The fallback explains, and
 * its Skip action submits a payload that grades incorrect (never awards XP)
 * so the lesson flow always has a way forward.
 */
function UnsupportedExercise({ type, onSkip }: { type: string; onSkip: () => void }) {
  const C = useThemeColors();
  return (
    <View style={[fallbackStyles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
      <Text style={[fallbackStyles.title, { color: C.navy }]}>Unsupported exercise</Text>
      <Text style={[fallbackStyles.body, { color: C.textMuted }]}>
        This exercise type (&quot;{type}&quot;) is not supported by this version of the app. Skip it
        to keep going — it will not award XP.
      </Text>
      <NeoButton label="Skip this exercise" icon="play-forward" variant="secondary" onPress={onSkip} />
    </View>
  );
}

const fallbackStyles = StyleSheet.create({
  card: {
    borderWidth: 2,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  title: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
  },
  body: {
    fontFamily: FONT.regular,
    fontSize: 13,
    lineHeight: 19,
  },
});

export function ExerciseRenderer(props: {
  question: Question;
  onSubmit: (payload: SubmissionPayload) => void;
  /** null while unanswered; null is also passed for the whole exam. */
  result: AnswerCheckResult | null;
  /** 'practice' (default) or 'exam'; exam exercises stay neutral + unlocked. */
  mode?: ExerciseMode;
  /** Saved submission for this question (exam Previous/Next restore). */
  savedPayload?: SubmissionPayload;
  answerOrder?: string[];
  arrangeOrder?: number[];
}) {
  const { question, onSubmit, result, mode = 'practice', savedPayload, answerOrder, arrangeOrder } = props;

  switch (question.type) {
    case 'multiple_choice':
    case 'predict_output':
    case 'missing_code':
    case 'correct_syntax':
    case 'find_error':
      return (
        <MultipleChoiceExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
          answerOrder={answerOrder}
        />
      );
    case 'understand_code':
      return (
        <UnderstandCodeExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'trace_code':
      return (
        <TraceCodeExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'arrange_code':
      return (
        <ArrangeCodeExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
          arrangeOrder={arrangeOrder}
        />
      );
    case 'scenario_choice':
      return (
        <ScenarioDecisionExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
          answerOrder={answerOrder}
        />
      );
    case 'order_steps':
      return (
        <OrderStepsExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
          arrangeOrder={arrangeOrder}
        />
      );
    case 'picture_flashcard':
      return (
        <PictureFlashcardExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
          answerOrder={answerOrder}
        />
      );
    case 'allocate_budget':
      return (
        <AllocateBudgetExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'visual_compare':
      return (
        <VisualCompareExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'complete_code':
      return (
        <CompleteCodeExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'debug_code':
      return (
        <DebugCodeExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'write_code':
      return (
        <WriteCodeExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'match_pairs':
      return (
        <MatchPairsExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'sort_buckets':
      return (
        <SortBucketsExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'true_false':
      return (
        <TrueFalseExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'word_bank':
      return (
        <WordBankExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'chat_reply':
      return (
        <ChatReplyExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'swipe_cards':
      return (
        <SwipeCardsExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'spot_the_issue':
      return (
        <SpotTheIssueExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    case 'mini_challenge':
      return (
        <MiniChallengeExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          mode={mode}
          savedPayload={savedPayload}
        />
      );
    default:
      return (
        <UnsupportedExercise
          type={String((question as { type?: unknown }).type ?? 'unknown')}
          onSkip={() => onSubmit({})}
        />
      );
  }
}
