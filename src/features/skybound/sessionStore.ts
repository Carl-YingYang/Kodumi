import type { SkyboundMatchResult } from './types';

/**
 * In-memory handoff between the play screen and the results screen.
 * Expo Router params stay small (ids + names only); the full round data
 * travels through this module-scoped store instead. Cleared after reading.
 */

let lastMatch: SkyboundMatchResult | null = null;

export function setLastMatch(match: SkyboundMatchResult): void {
  lastMatch = match;
}

export function consumeLastMatch(): SkyboundMatchResult | null {
  const match = lastMatch;
  lastMatch = null;
  return match;
}
