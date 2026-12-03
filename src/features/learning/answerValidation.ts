import {
  AnswerCheckResult,
  CompleteCodeQuestion,
  DebugCodeQuestion,
  MiniChallengeQuestion,
  Question,
  SubmissionPayload,
  WriteCodeQuestion,
} from '@/types';

/**
 * Central answer validation. Pure functions only - no UI, no storage.
 *
 * Every check is deterministic and uses stable answer ids (never indexes), so
 * shuffled choices cannot break correctness detection.
 */

function normalizeTyped(text: string): string {
  // Collapse outer whitespace and inner runs of spaces; case-insensitive.
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Evaluates a submission payload against any question type. */
export function checkAnswer(question: Question, payload: SubmissionPayload): AnswerCheckResult {
  switch (question.type) {
    case 'multiple_choice':
    case 'predict_output':
    case 'missing_code':
    case 'correct_syntax':
    case 'find_error': {
      const chosen = question.answers.find((a) => a.id === payload.answerId);
      const correct = Boolean(chosen) && payload.answerId === question.correctAnswerId;
      const correctText = question.answers.find((a) => a.id === question.correctAnswerId)?.text ?? '';
      return { correct, correctAnswerText: correctText };
    }
    case 'debug_code': {
      const q = question as DebugCodeQuestion;
      const lineOk = payload.selectedLine === q.buggyLine;
      const fixOk = payload.answerId === q.correctFixId;
      const correct = lineOk && fixOk;
      const correctText = `Line ${q.buggyLine}: ${q.fixes.find((f) => f.id === q.correctFixId)?.text ?? ''}`;
      return { correct, correctAnswerText: correctText };
    }
    case 'complete_code': {
      const q = question as CompleteCodeQuestion;
      const typed = normalizeTyped(payload.typed ?? '');
      const correct = q.acceptedAnswers.some((a) => normalizeTyped(a) === typed);
      const correctText = q.acceptedAnswers[0] ?? '';
      return { correct, correctAnswerText: correctText };
    }
    case 'arrange_code': {
      const arranged = payload.arranged ?? [];
      const correct =
        arranged.length === question.blocks.length &&
        arranged.every((blockIdx, position) => blockIdx === position);
      return { correct, correctAnswerText: question.blocks.join('\n') };
    }
    case 'understand_code': {
      // Guided exploration: correct once every token note has been inspected
      // and the learner confirms understanding.
      const correct = payload.typed === '__understood__';
      return { correct, correctAnswerText: 'Explored the annotated code' };
    }
    case 'trace_code': {
      // Guided walkthrough: correct once all steps have been replayed.
      const correct = payload.typed === '__traced__';
      return { correct, correctAnswerText: 'Traced the full execution' };
    }
    case 'write_code':
    case 'mini_challenge': {
      const q = question as WriteCodeQuestion | MiniChallengeQuestion;
      const typed = payload.typed ?? '';
      const failed = runCodeChecks(q, typed);
      const correct = failed.length === 0 && typed.trim().length > 0;
      return { correct, correctAnswerText: q.sampleSolution };
    }
    default:
      return { correct: false, correctAnswerText: '' };
  }
}

/**
 * Static checklist evaluation for write_code / mini_challenge.
 * Returns the labels of failed checks. Submissions are analyzed with
 * substring/regex patterns only - user code is never executed.
 */
export function runCodeChecks(
  question: WriteCodeQuestion | MiniChallengeQuestion,
  code: string
): string[] {
  const failed: string[] = [];
  const codeWithoutComments = code
    .split('\n')
    .map((line) => line.replace(/#.*$/, ''))
    .join('\n');
  for (const check of question.checks) {
    let pass = false;
    try {
      if (check.regex) {
        const re = new RegExp(check.pattern, check.multiline ? 'm' : '');
        pass = re.test(codeWithoutComments);
      } else {
        pass = codeWithoutComments.includes(check.pattern);
      }
    } catch {
      pass = false;
    }
    if (!pass) failed.push(check.label);
  }
  return failed;
}

/** Shuffled-safe correct answer text used by the exam review. */
export function correctAnswerText(question: Question): string {
  switch (question.type) {
    case 'multiple_choice':
    case 'predict_output':
    case 'missing_code':
    case 'correct_syntax':
    case 'find_error':
      return question.answers.find((a) => a.id === question.correctAnswerId)?.text ?? '';
    case 'debug_code':
      return (
        question.fixes.find((f) => f.id === question.correctFixId)?.text ?? ''
      );
    case 'complete_code':
      return question.acceptedAnswers[0] ?? '';
    case 'arrange_code':
      return question.blocks.join('  ->  ');
    case 'understand_code':
      return 'All code parts explored';
    case 'trace_code':
      return 'Full execution traced';
    case 'write_code':
    case 'mini_challenge':
      return question.sampleSolution;
    default:
      return '';
  }
}
