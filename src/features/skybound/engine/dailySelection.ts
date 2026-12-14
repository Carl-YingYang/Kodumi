import { SKYBOUND_QUESTIONS, questionById } from '../data/questions';
import { SKYBOUND_RULES } from '../constants';
import { localDateStr } from '@/utils/date';
import type { SkyboundQuestion } from '../types';

/**
 * Deterministic prompt selection.
 *
 * Daily challenge: same seven questions, same order, for every player on the
 * same local calendar day. Selection is a stable hash of the local date, so
 * reopening the app never reshuffles the set.
 *
 * Practice: a different deterministic seed per session start (rotates through
 * the pool) - never consumes or affects the daily attempt.
 */

/** FNV-1a style string hash (stable across sessions, no dependencies). */
function stableHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Deterministic shuffle using the seed (Fisher-Yates with a hash PRNG). */
function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let state = seed || 1;
  const nextRandom = (): number => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0xffffffff;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Stable daily challenge id for a local date. */
export function dailyChallengeId(date: Date = new Date()): string {
  return `skybound-${localDateStr(date)}`;
}

/**
 * The seven daily prompts for a local date. Same date -> same questions ->
 * same order for all participants. Always distinct questions.
 */
export function selectDailyQuestions(date: Date = new Date()): SkyboundQuestion[] {
  const dateKey = localDateStr(date);
  const seed = stableHash(`${dateKey}::skybound-daily`);
  const ordered = seededShuffle(SKYBOUND_QUESTIONS, seed);
  return ordered.slice(0, SKYBOUND_RULES.promptsPerMatch);
}

/**
 * Practice prompts: deterministic within one session (the seed comes from the
 * caller, e.g. Date.now() at match start) but different between sessions.
 * Always distinct questions.
 */
export function selectPracticeQuestions(seed: number): SkyboundQuestion[] {
  const ordered = seededShuffle(SKYBOUND_QUESTIONS, (seed >>> 0) || 1);
  return ordered.slice(0, SKYBOUND_RULES.promptsPerMatch);
}

/**
 * Duel prompts: same seven prompts for every participant of one match.
 * The match seed is fixed when the lobby is created and shared with all
 * players, so every player answers the identical set in the identical order.
 */
export function selectDuelQuestions(matchSeed: number): SkyboundQuestion[] {
  return selectPracticeQuestions(matchSeed);
}

/** Resolves prompt objects from stored ids (used by saved-state recovery). */
export function questionsFromIds(ids: string[]): SkyboundQuestion[] {
  return ids.map((id) => questionById(id)).filter((q): q is SkyboundQuestion => q !== null);
}

/** Stable question id order for persistence. */
export function questionIds(questions: SkyboundQuestion[]): string[] {
  return questions.map((question) => question.id);
}
