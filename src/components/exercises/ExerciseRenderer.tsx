/**
 * ExerciseRenderer: central dispatcher for all twelve exercise types.
 *
 * Narrows the Question union by its `type` discriminant and renders the
 * matching exercise component, forwarding the session shuffle orders where
 * they apply (answer ids for choice types, block indices for arrange_code),
 * plus the practice/exam mode and the previously saved submission payload.
 */

import type { AnswerCheckResult, Question, SubmissionPayload } from '@/types';

import { ArrangeCodeExercise } from './ArrangeCodeExercise';
import { CompleteCodeExercise } from './CompleteCodeExercise';
import { DebugCodeExercise } from './DebugCodeExercise';
import { MiniChallengeExercise } from './MiniChallengeExercise';
import { MultipleChoiceExercise } from './MultipleChoiceExercise';
import { TraceCodeExercise } from './TraceCodeExercise';
import { UnderstandCodeExercise } from './UnderstandCodeExercise';
import { WriteCodeExercise } from './WriteCodeExercise';
import type { ExerciseMode } from './shared';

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
      return null;
  }
}
