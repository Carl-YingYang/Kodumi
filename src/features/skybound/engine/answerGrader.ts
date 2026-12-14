import type { AnswerEntry, GradeOutcome, SkyboundQuestion } from '../types';
import { SKYBOUND_RULES } from '../constants';
import { tierForPoints } from '../data/rarityTiers';
import { normalizedKeys, normalizeAnswer } from './answerNormalizer';

/**
 * Deterministic answer grading - the source of truth for SKYBOUND scoring.
 *
 * Rules enforced here (see the master design):
 * - Match against normalized canonical answers and explicit aliases ONLY.
 * - Never reward substring matches ("super secret tinikling" != "tinikling").
 * - Exactly one answer per submission: multi-answer spam gets zero.
 * - Empty or whitespace-only answers are "empty", never graded.
 * - Unknown answers get zero and are flagged for dataset review.
 * - No fuzzy matching: misspellings are handled via explicit aliases only.
 *
 * A per-question lookup index is built lazily and cached by question id so
 * grading stays O(1) per answer even with large banks.
 */

const indexCache = new Map<string, Map<string, AnswerEntry>>();

function indexFor(question: SkyboundQuestion): Map<string, AnswerEntry> {
  const cached = indexCache.get(question.id);
  if (cached) return cached;
  const index = new Map<string, AnswerEntry>();
  for (const entry of question.acceptedAnswers) {
    for (const key of normalizedKeys(entry.canonical, entry.aliases)) {
      // First author wins on collisions; banks are authored intentionally.
      if (!index.has(key)) index.set(key, entry);
    }
  }
  indexCache.set(question.id, index);
  return index;
}

/** True when the text is empty after trimming (counts as empty, not wrong). */
export function isEmptyAnswer(raw: string): boolean {
  return raw.trim().length === 0;
}

/**
 * Detects multi-answer spam: several separators that suggest the player typed
 * more than one answer ("palitaw, biko" or "adobo / sinigang"). A comma or
 * slash split into 2+ non-empty parts fails as one-answer-only.
 */
function looksLikeMultipleAnswers(raw: string): boolean {
  const parts = raw
    .split(/[,/&]| at | o | or | and /i)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  return parts.length > 1;
}

/**
 * Grades one answer against one question's bank.
 * Pure function - no randomness, no I/O, no LLM.
 */
export function gradeAnswer(
  question: SkyboundQuestion,
  rawAnswer: string,
  source: 'submit' | 'timeout' = 'submit',
): GradeOutcome {
  const noLift = (reason: 'wrong' | 'empty' | 'timeout', unrecognized: boolean): GradeOutcome => ({
    points: 0,
    tier: null,
    noLiftReason: reason,
    matchedCanonical: null,
    unrecognized,
    altitudeGained: 0,
  });

  if (isEmptyAnswer(rawAnswer)) return noLift(source === 'timeout' ? 'timeout' : 'empty', false);
  // Timeout with text left in the field still grades the text (never punished
  // for answering in time, but empty timeouts are a timeout, handled above).
  if (looksLikeMultipleAnswers(rawAnswer)) return noLift('wrong', false);

  const key = normalizeAnswer(rawAnswer);
  if (!key) return noLift('empty', false);

  const index = indexFor(question);
  const entry = index.get(key);
  if (!entry) return noLift('wrong', true);

  const tier = tierForPoints(entry.points);
  if (!tier) return noLift('wrong', false); // bank authoring error - never crash

  return {
    points: Math.min(entry.points, SKYBOUND_RULES.maxPointsPerPrompt),
    tier,
    matchedCanonical: entry.canonical,
    unrecognized: false,
    altitudeGained: Math.min(entry.points, SKYBOUND_RULES.maxPointsPerPrompt) * SKYBOUND_RULES.metersPerPoint,
  };
}

/** Records an unrecognized answer for dataset review (capped, deduplicated). */
export function recordUnknownAnswer(current: string[], rawAnswer: string, limit = 50): string[] {
  const value = rawAnswer.trim().slice(0, 120);
  if (!value || current.includes(value)) return current;
  const next = [...current, value];
  return next.length > limit ? next.slice(next.length - limit) : next;
}
