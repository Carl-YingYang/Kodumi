import type { SkyboundRoundResult } from '../types';
import { SKYBOUND_RULES } from '../constants';

/**
 * Score + altitude math. All clamps live here so no caller can produce an
 * impossible total. The balloon never loses altitude - altitude only grows.
 */

/** Round points for one graded result (0..100). */
export function calculateRoundScore(round: SkyboundRoundResult): number {
  const points = Number.isFinite(round.points) ? round.points : 0;
  return Math.max(0, Math.min(SKYBOUND_RULES.maxPointsPerPrompt, Math.floor(points)));
}

/** Total score for a list of round results (0..700). */
export function calculateTotalScore(rounds: SkyboundRoundResult[]): number {
  const total = rounds.reduce((sum, round) => sum + calculateRoundScore(round), 0);
  return Math.max(0, Math.min(SKYBOUND_RULES.maxTotalScore, total));
}

/** Altitude in meters for a score (0..7000). Monotonic in score. */
export function calculateAltitude(score: number): number {
  const safe = Number.isFinite(score) ? Math.max(0, score) : 0;
  return Math.min(SKYBOUND_RULES.maxAltitude, safe * SKYBOUND_RULES.metersPerPoint);
}

/** Altitude gained between two scores (never negative). */
export function altitudeDelta(previousScore: number, currentScore: number): number {
  return Math.max(0, calculateAltitude(currentScore) - calculateAltitude(previousScore));
}
