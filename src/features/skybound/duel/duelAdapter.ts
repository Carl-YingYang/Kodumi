import type { SkyboundMatchResult, SkyboundPlayerResult } from '../types';

/**
 * Local duel adapter - the isolated multiplayer boundary.
 *
 * HONEST LIMITATION: Kodumi has no real-time multiplayer service today. This
 * adapter implements a LOCAL pass-and-play duel on one device: participants
 * answer the same seven prompts one after another (answers are hidden between
 * players), then the leaderboard compares results. This is explicitly local
 * simulation - NOT online multiplayer. The interface below is the seam where
 * a real synchronization backend can be plugged in later without touching the
 * game engine or the screens.
 */

export interface DuelPlayerSlot {
  playerId: string;
  playerName: string;
  result: SkyboundPlayerResult | null;
}

export interface DuelSession {
  /** Stable per-match seed - every player answers the same question set. */
  matchSeed: number;
  players: DuelPlayerSlot[];
  /** Index of the player currently answering (pass-and-play turn order). */
  activeIndex: number;
}

/** Creates a local duel session. One player is valid (behaves as solo). */
export function createDuelSession(
  playerNames: string[],
  matchSeed: number,
): DuelSession {
  const players: DuelPlayerSlot[] = playerNames.map((name, index) => ({
    playerId: `duel-p${index + 1}-${matchSeed}`,
    playerName: name,
    result: null,
  }));
  return { matchSeed, players, activeIndex: 0 };
}

/** The player who answers next (null when the session is complete). */
export function activePlayer(session: DuelSession): DuelPlayerSlot | null {
  return session.players[session.activeIndex] ?? null;
}

/** True when every participant has completed the seven prompts. */
export function isSessionComplete(session: DuelSession): boolean {
  return session.players.every((player) => player.result !== null);
}

/** Records one player's finished result and advances the turn. */
export function recordPlayerResult(
  session: DuelSession,
  result: SkyboundPlayerResult,
): DuelSession {
  const players = session.players.map((player, index) =>
    index === session.activeIndex ? { ...player, result } : player,
  );
  const nextIndex = Math.min(session.activeIndex + 1, session.players.length);
  return { ...session, players, activeIndex: nextIndex };
}

export interface LeaderboardRow {
  rank: number;
  playerId: string;
  playerName: string;
  totalScore: number;
  altitude: number;
  highestLandmarkId: string;
  /** True when the score ties with another row (shared rank). */
  tie: boolean;
}

/**
 * Competition leaderboard: sorted by total score descending, ties share a
 * rank (altitude shown as a secondary display only).
 */
export function buildLeaderboard(players: SkyboundPlayerResult[]): LeaderboardRow[] {
  const sorted = [...players].sort(
    (a, b) => b.totalScore - a.totalScore || b.altitude - a.altitude,
  );
  const rows: LeaderboardRow[] = sorted.map((player, index) => ({
    rank: 1,
    playerId: player.playerId,
    playerName: player.playerName,
    totalScore: player.totalScore,
    altitude: player.altitude,
    highestLandmarkId: player.highestLandmarkId,
    tie: false,
  }));
  // Shared ranks for equal scores.
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].totalScore === rows[i - 1].totalScore) rows[i].rank = rows[i - 1].rank;
    else rows[i].rank = i + 1;
  }
  const rankCounts = new Map<number, number>();
  for (const row of rows) rankCounts.set(row.rank, (rankCounts.get(row.rank) ?? 0) + 1);
  for (const row of rows) row.tie = (rankCounts.get(row.rank) ?? 0) > 1;
  return rows;
}

/** Winner summary string (honest about ties). */
export function winnerSummary(rows: LeaderboardRow[]): string {
  if (rows.length === 0) return '';
  const top = rows[0];
  const tied = rows.filter((row) => row.totalScore === top.totalScore);
  if (tied.length > 1) {
    return `It's a tie between ${tied.map((row) => row.playerName).join(' and ')}!`;
  }
  return `${top.playerName} wins the duel!`;
}

/** Builds the final match result object for a completed session. */
export function buildMatchResult(
  session: DuelSession,
  mode: 'duel',
): SkyboundMatchResult {
  const players = session.players
    .map((player) => player.result)
    .filter((result): result is SkyboundPlayerResult => result !== null);
  return {
    mode,
    players,
    completedAt: new Date().toISOString(),
  };
}
