/**
 * MiniChallengeExercise: the mini_challenge type.
 *
 * Same static-checklist code writing interaction as write_code, framed as a
 * challenge: a yellow "MINI CHALLENGE" header chip and a "The challenge:"
 * requirements label. Implemented by sharing the CodeWritingBody from
 * WriteCodeExercise; this file keeps its own public export.
 */

import type { MiniChallengeQuestion } from '@/types';

import type { ExerciseProps } from './shared';
import { CodeWritingBody } from './WriteCodeExercise';

export function MiniChallengeExercise({
  question,
  onSubmit,
  result,
  mode,
  savedPayload,
}: ExerciseProps<MiniChallengeQuestion>) {
  return (
    <CodeWritingBody
      question={question}
      onSubmit={onSubmit}
      result={result}
      mode={mode}
      savedPayload={savedPayload}
      headerChipLabel="MINI CHALLENGE"
      headerChipIcon="flag"
      requirementsLabel="The challenge:"
    />
  );
}
