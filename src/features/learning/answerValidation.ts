import {
  AllocateBudgetQuestion,
  AnswerCheckResult,
  ChatReplyQuestion,
  MatchPairsQuestion,
  SortBucketsQuestion,
  CompleteCodeQuestion,
  DebugCodeQuestion,
  MiniChallengeQuestion,
  OrderStepsQuestion,
  Question,
  SpotTheIssueQuestion,
  SubmissionPayload,
  SwipeCardsQuestion,
  TrueFalseQuestion,
  WordBankQuestion,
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
    case 'find_error':
    // Scenario decisions follow the exact multiple-choice semantics: stable
    // answer ids compared against correctAnswerId.
    case 'scenario_choice':
    // Picture flashcards also pick one answer by stable id (the picture is
    // decoration; grading is identical to multiple_choice).
    case 'picture_flashcard': {
      const chosen = question.answers.find((a) => a.id === payload.answerId);
      const correct = Boolean(chosen) && payload.answerId === question.correctAnswerId;
      const correctText = question.answers.find((a) => a.id === question.correctAnswerId)?.text ?? '';
      return { correct, correctAnswerText: correctText };
    }
    // Visual comparison: identical semantics to multiple_choice, but the
    // option labels live in `options` ({ id, label, spec }).
    case 'visual_compare': {
      const chosen = question.options.find((o) => o.id === payload.answerId);
      const correct = Boolean(chosen) && payload.answerId === question.correctAnswerId;
      const correctText = question.options.find((o) => o.id === question.correctAnswerId)?.label ?? '';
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
    case 'order_steps': {
      const q = question as OrderStepsQuestion;
      const ordered = payload.orderedIds ?? [];
      // Deep equality with the authored order: same length AND same sequence
      // (a correct set in the wrong order is still wrong).
      const correct =
        ordered.length === q.correctOrder.length &&
        ordered.every((stepId, position) => stepId === q.correctOrder[position]);
      return { correct, correctAnswerText: correctOrderText(q) };
    }
    case 'allocate_budget': {
      const q = question as AllocateBudgetQuestion;
      return { correct: allocationIsCorrect(q, payload.allocation ?? {}), correctAnswerText: targetRangeText(q) };
    }
    case 'match_pairs': {
      const q = question as MatchPairsQuestion;
      return { correct: pairsAreCorrect(q, payload.pairs ?? []), correctAnswerText: correctPairsText(q) };
    }
    case 'sort_buckets': {
      const q = question as SortBucketsQuestion;
      return { correct: placementIsCorrect(q, payload.placement ?? {}), correctAnswerText: correctBucketsText(q) };
    }
    // True/False: the submission must carry an explicit boolean verdict that
    // equals the authored one. Missing/undefined verdicts fail (never pass by
    // default), so an unanswered tap-through can never be graded correct.
    case 'true_false': {
      const q = question as TrueFalseQuestion;
      const chosen = payload.booleanAnswer;
      const correct = typeof chosen === 'boolean' && chosen === q.correctAnswer;
      return { correct, correctAnswerText: q.correctAnswer ? 'True' : 'False' };
    }
    // Word bank: the tapped chip ids must equal the correct sequence exactly
    // (same length, same order). Unknown ids fail; duplicates fail (a chip
    // can only be used once).
    case 'word_bank': {
      const q = question as WordBankQuestion;
      const chosen = payload.wordIds ?? [];
      const correct =
        chosen.length === q.correctWordIds.length &&
        q.correctWordIds.every((id, position) => chosen[position] === id) &&
        new Set(chosen).size === chosen.length;
      return { correct, correctAnswerText: correctWordsText(q) };
    }
    // Chat reply: EVERY turn of the conversation must carry the correct
    // reply. Turn 1 re-picks are guided inside the exercise, so the
    // submission's answerId is the working reply; the graded requirements
    // are: turn 1 correct AND (when a follow-up exists) turn 2 correct and
    // present. A missing follow-up answer fails - the conversation is not
    // finished, and an unfinished chat can never grade correct.
    case 'chat_reply': {
      const q = question as ChatReplyQuestion;
      const turnOneOk = payload.answerId === q.correctAnswerId;
      const turnTwoOk = q.followUp
        ? Boolean(payload.followUpAnswerId) &&
          payload.followUpAnswerId === q.followUp.correctAnswerId
        : true;
      return { correct: turnOneOk && turnTwoOk, correctAnswerText: chatReplyCorrectText(q) };
    }
    // Swipe cards: exactly one verdict per statement card, each matching its
    // authored side. Duplicate or unknown card ids fail; missing verdicts
    // fail (an unclassified card is never silently read as correct).
    case 'swipe_cards': {
      const q = question as SwipeCardsQuestion;
      const verdicts = payload.cardVerdicts ?? [];
      const byCard = new Map<string, boolean>();
      let duplicates = false;
      for (const entry of verdicts) {
        if (byCard.has(entry.cardId)) duplicates = true;
        byCard.set(entry.cardId, entry.verdict);
      }
      const correct =
        !duplicates &&
        verdicts.length === q.cards.length &&
        q.cards.every((card) => byCard.get(card.id) === card.correct);
      return { correct, correctAnswerText: swipeCardsCorrectText(q) };
    }
    // Spot the issue: the tapped chunk set must EXACTLY equal the issue set
    // (every problem found, no false accusations). Order is irrelevant.
    case 'spot_the_issue': {
      const q = question as SpotTheIssueQuestion;
      const chosen = payload.chunkIds ?? [];
      const issueIds = q.chunks.filter((c) => c.isIssue).map((c) => c.id);
      const chosenSet = new Set(chosen);
      const correct =
        chosenSet.size === chosen.length &&
        chosenSet.size === issueIds.length &&
        issueIds.every((id) => chosenSet.has(id));
      return { correct, correctAnswerText: spotTheIssueCorrectText(q) };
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
 * Budget validation contract: every category needs an explicitly submitted,
 * finite value inside its inclusive target range AND the whole allocation
 * must sum to `total` within `tolerance` (default 0 - exact). MISSING category
 * values are treated as INVALID (they fail): an unallocated category is never
 * silently read as 0, so learners cannot pass by leaving slots untouched.
 */
export function allocationIsCorrect(
  question: AllocateBudgetQuestion,
  allocation: Record<string, number>
): boolean {
  const tolerance = question.tolerance ?? 0;
  let sum = 0;
  for (const category of question.categories) {
    const value = allocation[category.id];
    // Missing / non-finite values fail (documented decision: no 0 fallback).
    if (typeof value !== 'number' || !Number.isFinite(value)) return false;
    const [low, high] = question.target[category.id] ?? [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
    if (value < low || value > high) return false;
    sum += value;
  }
  return Math.abs(sum - question.total) <= tolerance;
}

/** Numbered correct-order text for the feedback sheet. */
function correctOrderText(question: OrderStepsQuestion): string {
  const byId = new Map(question.steps.map((s) => [s.id, s.text]));
  return question.correctOrder
    .map((id, index) => `${index + 1}. ${byId.get(id) ?? id}`)
    .join('\n');
}

/** "label: low-high" per category for the allocate_budget feedback sheet. */
function targetRangeText(question: AllocateBudgetQuestion): string {
  return question.categories
    .map((c) => {
      const [low, high] = question.target[c.id] ?? [0, question.total];
      return `${c.label}: ${low}-${high}`;
    })
    .join('\n');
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
    case 'scenario_choice':
    case 'picture_flashcard':
      return question.answers.find((a) => a.id === question.correctAnswerId)?.text ?? '';
    case 'visual_compare':
      return question.options.find((o) => o.id === question.correctAnswerId)?.label ?? '';
    case 'debug_code':
      return (
        question.fixes.find((f) => f.id === question.correctFixId)?.text ?? ''
      );
    case 'complete_code':
      return question.acceptedAnswers[0] ?? '';
    case 'arrange_code':
      return question.blocks.join('  ->  ');
    case 'order_steps':
      return correctOrderText(question);
    case 'allocate_budget':
      return targetRangeText(question);
    case 'understand_code':
      return 'All code parts explored';
    case 'trace_code':
      return 'Full execution traced';
    case 'write_code':
    case 'mini_challenge':
      return question.sampleSolution;
    case 'true_false':
      return (question as TrueFalseQuestion).correctAnswer ? 'True' : 'False';
    case 'word_bank':
      return correctWordsText(question as WordBankQuestion);
    case 'chat_reply':
      return chatReplyCorrectText(question as ChatReplyQuestion);
    case 'swipe_cards':
      return swipeCardsCorrectText(question as SwipeCardsQuestion);
    case 'spot_the_issue':
      return spotTheIssueCorrectText(question as SpotTheIssueQuestion);
    default:
      return '';
  }
}

/**
 * Match-pairs validation contract: the submission must contain exactly one
 * entry per LEFT id (a bijection onto the right cards), and every entry must
 * equal its correct pair. Duplicate left ids or unknown ids fail.
 */
export function pairsAreCorrect(question: MatchPairsQuestion, pairs: { leftId: string; rightId: string }[]): boolean {
  if (pairs.length !== question.left.length) return false;
  const seenLeft = new Set<string>();
  const correct = new Map(question.correctPairs.map((p) => [p.leftId, p.rightId]));
  for (const pair of pairs) {
    if (seenLeft.has(pair.leftId)) return false;
    seenLeft.add(pair.leftId);
    if (!correct.has(pair.leftId)) return false;
    if (correct.get(pair.leftId) !== pair.rightId) return false;
  }
  return seenLeft.size === question.left.length;
}

/** Sort-buckets validation contract: EVERY item must be placed, in its own correct bucket. */
export function placementIsCorrect(question: SortBucketsQuestion, placement: Record<string, string>): boolean {
  for (const item of question.items) {
    if (placement[item.id] !== item.bucketId) return false;
  }
  return true;
}

/** Numbered correct pairings for the feedback sheet. */
function correctPairsText(question: MatchPairsQuestion): string {
  const left = new Map(question.left.map((l) => [l.id, l.text]));
  const right = new Map(question.right.map((r) => [r.id, r.text]));
  return question.correctPairs
    .map((p, i) => `${i + 1}. ${left.get(p.leftId) ?? p.leftId} -> ${right.get(p.rightId) ?? p.rightId}`)
    .join('\n');
}

/** Bucket contents for the feedback sheet. */
function correctBucketsText(question: SortBucketsQuestion): string {
  const labels = new Map(question.buckets.map((b) => [b.id, b.label]));
  const byBucket = new Map<string, string[]>();
  for (const item of question.items) {
    const list = byBucket.get(item.bucketId) ?? [];
    list.push(item.text);
    byBucket.set(item.bucketId, list);
  }
  return [...byBucket.entries()].map(([id, texts]) => `${labels.get(id) ?? id}: ${texts.join('; ')}`).join('\n');
}

/** The filled-in sentence for the word_bank feedback sheet. */
function correctWordsText(question: WordBankQuestion): string {
  const byId = new Map(question.bank.map((b) => [b.id, b.text]));
  const words = question.correctWordIds.map((id) => byId.get(id) ?? id);
  return question.sentence.replace('___', words.join(' '));
}

/** The model conversation (both turns) for the chat_reply feedback sheet. */
export function chatReplyCorrectText(question: ChatReplyQuestion): string {
  const turnOne = question.options.find((a) => a.id === question.correctAnswerId)?.text ?? '';
  const turnTwo = question.followUp
    ? question.followUp.options.find((a) => a.id === question.followUp!.correctAnswerId)?.text ?? ''
    : null;
  return turnTwo ? `1. ${turnOne}\n2. ${turnTwo}` : turnOne;
}

/** The correct side per card for the swipe_cards feedback sheet. */
export function swipeCardsCorrectText(question: SwipeCardsQuestion): string {
  return question.cards
    .map((card) => `${card.correct ? question.rightLabel : question.leftLabel}: ${card.text}`)
    .join('\n');
}

/** The problem chunks (quoted) for the spot_the_issue feedback sheet. */
export function spotTheIssueCorrectText(question: SpotTheIssueQuestion): string {
  const issues = question.chunks.filter((c) => c.isIssue);
  if (issues.length === 0) return 'No problems in this message';
  return issues.map((c) => `"${c.text}"`).join(' + ');
}
