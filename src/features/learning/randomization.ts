import { Answer, Question } from '@/types';

/**
 * Seeded randomization utilities.
 *
 * Every attempt (lesson session, correction session, exam form) is generated
 * from a numeric seed. The seed is persisted with the attempt so a resumed
 * session reproduces exactly the same arrangement instead of silently
 * generating a different one mid-attempt. A fresh attempt always receives a
 * fresh seed.
 *
 * Note: this is client-side randomization for an offline app. It reduces easy
 * copying and rote memorization; it cannot make cheating impossible.
 */

/** Deterministic PRNG (mulberry32). Returns floats in [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newSeed(): number {
  return Math.floor(Math.random() * 2147483647) + 1;
}

/** Fisher-Yates shuffle driven by the given rng (does not mutate the input). */
export function shuffleWithSeed<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Shuffled answer-id order for a choice question (stable ids, not indexes). */
export function shuffledChoiceOrder(question: { answers: Answer[] }, rng: () => number): string[] {
  return shuffleWithSeed(
    question.answers.map((a) => a.id),
    rng
  );
}

/** Shuffled display order (indices 0..count-1) used for arrange + order_steps. */
export function shuffledIndexOrder(count: number, rng: () => number): number[] {
  return shuffleWithSeed(
    Array.from({ length: count }, (_, i) => i),
    rng
  );
}

/** Shuffled display order (block indices) for an arrange question. */
export function shuffledArrangeOrder(question: { blocks: string[] }, rng: () => number): number[] {
  return shuffledIndexOrder(question.blocks.length, rng);
}

/**
 * Builds the persisted choice-order map for a list of questions.
 * Non-choice questions are omitted.
 */
export function buildChoiceOrderMap(questions: Question[], rng: () => number): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const q of questions) {
    // Visual comparison options shuffle like choice answers (ids in `options`).
    if (q.type === 'visual_compare') {
      map[q.id] = shuffledChoiceOrder({ answers: q.options.map((o) => ({ id: o.id, text: o.label })) }, rng);
      continue;
    }
    if (
      q.type === 'multiple_choice' ||
      q.type === 'predict_output' ||
      q.type === 'missing_code' ||
      q.type === 'correct_syntax' ||
      q.type === 'find_error' ||
      // Scenario decisions shuffle like ordinary choice questions (stable ids
      // make any order safe).
      q.type === 'scenario_choice' ||
      // Picture flashcards shuffle their 3-4 word choices the same way.
      q.type === 'picture_flashcard'
    ) {
      map[q.id] = shuffledChoiceOrder(q, rng);
    }
  }
  return map;
}

/**
 * Topic-spread ordering: keeps blueprint coverage groups apart so questions
 * about the same narrow topic do not sit next to each other more than
 * necessary. Greedy: repeatedly pick the most frequent topic that differs
 * from the previous pick.
 */
export function topicSpreadOrder<T extends { topicId: string }>(items: T[], rng: () => number): T[] {
  if (items.length <= 2) return shuffleWithSeed(items, rng);
  const pools = new Map<string, T[]>();
  for (const item of shuffleWithSeed(items, rng)) {
    const pool = pools.get(item.topicId) ?? [];
    pool.push(item);
    pools.set(item.topicId, pool);
  }
  const out: T[] = [];
  let lastTopic: string | null = null;
  while (out.length < items.length) {
    // Pick the largest pool that differs from the last topic when possible.
    let bestTopic: string | null = null;
    let bestSize = -1;
    for (const [topic, pool] of pools) {
      if (pool.length === 0) continue;
      if (topic === lastTopic) continue;
      if (pool.length > bestSize) {
        bestSize = pool.length;
        bestTopic = topic;
      }
    }
    if (bestTopic === null) {
      // Only one topic left; take from it even if it matches the last pick.
      for (const [topic, pool] of pools) {
        if (pool.length > 0) {
          bestTopic = topic;
          break;
        }
      }
    }
    const pool = pools.get(bestTopic!);
    out.push(pool!.shift()!);
    lastTopic = bestTopic;
  }
  return out;
}
