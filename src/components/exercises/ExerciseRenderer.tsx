/**
 * ExerciseRenderer: central dispatcher for all twelve exercise types.
 *
 * Narrows the Question union by its `type` discriminant and renders the
 * matching exercise component, forwarding the session shuffle orders where
 * they apply (answer ids for choice types, block indices for arrange_code).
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

export function ExerciseRenderer(props: {
  question: Question;
  onSubmit: (payload: SubmissionPayload) => void;
  result: AnswerCheckResult | null;
  answerOrder?: string[];
  arrangeOrder?: number[];
}) {
  const { question, onSubmit, result, answerOrder, arrangeOrder } = props;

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
          answerOrder={answerOrder}
        />
      );
    case 'understand_code':
      return <UnderstandCodeExercise question={question} onSubmit={onSubmit} result={result} />;
    case 'trace_code':
      return <TraceCodeExercise question={question} onSubmit={onSubmit} result={result} />;
    case 'arrange_code':
      return (
        <ArrangeCodeExercise
          question={question}
          onSubmit={onSubmit}
          result={result}
          arrangeOrder={arrangeOrder}
        />
      );
    case 'complete_code':
      return <CompleteCodeExercise question={question} onSubmit={onSubmit} result={result} />;
    case 'debug_code':
      return <DebugCodeExercise question={question} onSubmit={onSubmit} result={result} />;
    case 'write_code':
      return <WriteCodeExercise question={question} onSubmit={onSubmit} result={result} />;
    case 'mini_challenge':
      return <MiniChallengeExercise question={question} onSubmit={onSubmit} result={result} />;
    default:
      return null;
  }
}
