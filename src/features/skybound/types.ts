/**
 * SKYBOUND - A Pixel-Art Hot Air Balloon Trivia Challenge.
 *
 * Type model for the whole game. The engine (see ./engine) is pure and
 * testable without React Native: every type here is plain data.
 */

/** Original rarity tiers based on wind and flight. Never use other labels. */
export type RarityTier = 'feather' | 'kite' | 'gust' | 'jetstream' | 'starbound';

/** A graded round where the balloon gained no altitude (wrong/empty/timeout). */
export type NoLiftReason = 'wrong' | 'empty' | 'timeout';

/** One accepted answer inside a prompt's answer bank. */
export interface AnswerEntry {
  /** The canonical answer as displayed in the reveal. */
  canonical: string;
  /** Explicit harmless spelling/format variations that grade the same. */
  aliases: string[];
  /** Points earned: 10 | 30 | 60 | 85 | 100. */
  points: 10 | 30 | 60 | 85 | 100;
  /** Rarity tier matching the points. */
  tier: RarityTier;
  /** Optional short note shown in the reveal ("Gusto mo 'yan!"). */
  explanation?: string;
}

/** One trivia prompt with its structured accepted-answer bank. */
export interface SkyboundQuestion {
  id: string;
  category: string;
  /** Prompt text (English, understandable phrasing for students). */
  prompt: string;
  /** Optional one-line nudge under the prompt ("Isang sagot lang, 1 word or phrase."). */
  hint?: string;
  acceptedAnswers: AnswerEntry[];
}

/** The result of one graded round. */
export interface SkyboundRoundResult {
  /** 1-based round index. */
  round: number;
  questionId: string;
  /** Raw, untouched answer text the player submitted ('' when timeout/empty). */
  rawAnswer: string;
  /** 'timeout' when the timer expired; otherwise 'submit'. */
  source: 'submit' | 'timeout';
  points: number;
  tier: RarityTier | null;
  /** Null tier => No Lift; this explains why. */
  noLiftReason?: NoLiftReason;
  /** Canonical answer shown on the reveal (null for unknown answers). */
  matchedCanonical: string | null;
  /** True when the answer was non-empty but not in the bank (still 0 points). */
  unrecognized: boolean;
}

/** Per-player result used by both solo and multiplayer records. */
export interface SkyboundPlayerResult {
  playerId: string;
  playerName: string;
  totalScore: number;
  altitude: number;
  highestSection: number;
  highestLandmarkId: string;
  rounds: SkyboundRoundResult[];
  completedAt: string;
}

/** How this match was entered. */
export type SkyboundMode = 'daily' | 'practice' | 'duel';

/** A completed match (one or more players). */
export interface SkyboundMatchResult {
  mode: SkyboundMode;
  /** Daily challenge id when mode === 'daily' (skybound-YYYY-MM-DD). */
  dailyId?: string;
  players: SkyboundPlayerResult[];
  completedAt: string;
}

/** Persistent daily challenge state (survives app restarts). */
export interface SkyboundDailyState {
  date: string;
  /** True when today's official attempt is finished (cannot be replayed). */
  completed: boolean;
  /** In-progress recovery: number of already-graded rounds. */
  roundsDone: number;
  /** Stored round results for the in-progress or finished attempt. */
  rounds: SkyboundRoundResult[];
  /** The finished official result (present when completed). */
  result?: SkyboundPlayerResult;
}

/** Honest personal statistics (no fabricated ranks or player counts). */
export interface SkyboundStats {
  gamesPlayed: number;
  personalBestScore: number;
  personalBestAltitude: number;
  personalBestDate: string | null;
  /** Consecutive-day daily challenge streak (updates only on completed dailies). */
  dailyStreak: number;
  lastDailyCompletedDate: string | null;
}

/** Grading outcome handed from the engine to the UI. */
export interface GradeOutcome {
  points: number;
  tier: RarityTier | null;
  noLiftReason?: NoLiftReason;
  matchedCanonical: string | null;
  unrecognized: boolean;
  /** Altitude gained this round (points * 10, 0 for No Lift). */
  altitudeGained: number;
}
