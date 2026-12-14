import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SKYBOUND_RULES } from '../constants';
import type {
  GradeOutcome,
  SkyboundMatchResult,
  SkyboundMode,
  SkyboundPlayerResult,
  SkyboundQuestion,
  SkyboundRoundResult,
} from '../types';
import {
  buildPlayerResult,
  createRoundEngine,
  restoreRoundEngine,
  submitAnswer,
  type RoundEngineState,
} from '../engine/roundEngine';
import {
  dailyChallengeId,
  selectDailyQuestions,
  selectDuelQuestions,
  selectPracticeQuestions,
} from '../engine/dailySelection';
import { calculateAltitude, altitudeDelta } from '../engine/scoreCalculator';
import { landmarksBetween, getEnvironmentForScore } from '../data/environments';
import {
  loadDailyState,
  saveDailyState,
  loadStats,
  saveStats,
  loadUnknownAnswers,
  saveUnknownAnswers,
} from '../persistence/skyboundStore';
import { recordUnknownAnswer } from '../engine/answerGrader';
import { addDays, localDateStr } from '@/utils/date';

/**
 * The SKYBOUND match controller.
 *
 * Owns the phase machine (question -> reveal -> [handoff] -> results), the
 * per-prompt timer wiring, landmark callouts (announced once per match), the
 * daily challenge persistence/recovery and the honest stats update.
 * Screens stay presentational; all rules live in the engine.
 */

export interface SkyboundGameConfig {
  mode: SkyboundMode;
  /** 1..N participant display names (duel pass-and-play order). */
  playerNames: string[];
}

export type SkyboundPhase = 'loading' | 'question' | 'reveal' | 'handoff' | 'results';

export interface RevealInfo {
  outcome: GradeOutcome;
  round: SkyboundRoundResult;
  previousScore: number;
  newScore: number;
  altitudeGained: number;
  /** The single highest new landmark crossed by this ascent (if any). */
  landmarkCallout: string | null;
  /** True when the galaxy threshold (630) was genuinely reached this round. */
  galaxyReached: boolean;
}

export interface DuelTurnState {
  players: string[];
  activeIndex: number;
  activeName: string;
  results: SkyboundPlayerResult[];
}

export interface SkyboundGameApi {
  ready: boolean;
  phase: SkyboundPhase;
  /** 1-based round number. */
  roundNumber: number;
  totalRounds: number;
  question: SkyboundQuestion | null;
  /** Current player's total score. */
  totalScore: number;
  /** Current player's altitude in meters. */
  altitude: number;
  /** 1-based environment section for the current score. */
  section: number;
  sectionName: string;
  remaining: number;
  reveal: RevealInfo | null;
  callout: string | null;
  /** Dismisses the current landmark callout. */
  dismissCallout: () => void;
  setText: (value: string) => void;
  submit: () => void;
  /** Called by the UI after the ascent animation to move to the next round. */
  advance: () => void;
  /** From the handoff card: starts the next duel participant's flight. */
  beginNextPlayer: () => void;
  /** Handoff info for pass-and-play duels (null outside duels). */
  duel: DuelTurnState | null;
  /** Final match results (phase === 'results'). */
  matchResult: SkyboundMatchResult | null;
  activePlayerName: string;
}

export function useSkyboundGame(config: SkyboundGameConfig): SkyboundGameApi {
  const { mode, playerNames } = config;

  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<SkyboundPhase>('loading');
  const [reveal, setReveal] = useState<RevealInfo | null>(null);
  const [callout, setCallout] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<SkyboundMatchResult | null>(null);
  const [duelResults, setDuelResults] = useState<SkyboundPlayerResult[]>([]);
  const [duelIndex, setDuelIndex] = useState(0);

  const engineRef = useRef<RoundEngineState | null>(null);
  const announcedRef = useRef<Set<string>>(new Set());
  const lastScoreRef = useRef(0);
  const modeRef = useRef<SkyboundMode>(mode);
  modeRef.current = mode;

  const questions = useMemo<SkyboundQuestion[]>(() => {
    if (mode === 'daily') return selectDailyQuestions(new Date());
    // Duel and practice rotate the pool; the seed is fixed once per mount so
    // every duel participant answers the identical set.
    return selectPracticeQuestions(Math.floor(Date.now() / 1000));
    // Selection is fixed once per match mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Boot: build or restore the engine ---------------------------------
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      if (mode === 'daily') {
        const daily = await loadDailyState();
        const today = localDateStr();
        const sameDay = daily?.date === today;
        if (sameDay && daily?.completed && daily.result) {
          if (!cancelled) {
            setMatchResult({
              mode: 'daily',
              dailyId: dailyChallengeId(),
              players: [daily.result],
              completedAt: daily.result.completedAt,
            });
            setPhase('results');
            setReady(true);
          }
          return;
        }
        if (sameDay && (daily?.rounds?.length ?? 0) > 0) {
          // Recover the in-progress attempt (timer restarts fresh per round).
          engineRef.current = restoreRoundEngine(questions, daily.rounds);
          // Callouts already crossed stay announced after a resume.
          const restoredScore = engineRef.current.rounds.reduce((sum, r) => sum + r.points, 0);
          lastScoreRef.current = restoredScore;
          for (const landmark of landmarksBetween(0, restoredScore)) {
            announcedRef.current.add(landmark.id);
          }
        } else {
          engineRef.current = createRoundEngine(questions);
          if (!cancelled) {
            await saveDailyState({
              date: today,
              completed: false,
              roundsDone: 0,
              rounds: [],
            });
          }
        }
      } else {
        engineRef.current = createRoundEngine(questions);
      }
      if (!cancelled) {
        setPhase('question');
        setReady(true);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
    // Boot exactly once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Timer (25s, never negative, single fire, cleanup on unmount) ------
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const textRef = useRef('');
  const firedRef = useRef(false);
  const [remaining, setRemaining] = useState<number>(SKYBOUND_RULES.secondsPerPrompt);
  const onTimeoutRef = useRef<(lastText: string) => void>(() => {});

  const stopTimer = useCallback(() => {
    firedRef.current = true;
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    firedRef.current = false;
    textRef.current = '';
    setRemaining(SKYBOUND_RULES.secondsPerPrompt);
    intervalRef.current = setInterval(() => {
      setRemaining((previous) => {
        const next = previous - 1;
        if (next <= 0) {
          if (!firedRef.current) {
            firedRef.current = true;
            if (intervalRef.current) {
              clearInterval(intervalRef.current);
              intervalRef.current = null;
            }
            onTimeoutRef.current(textRef.current);
          }
          return 0;
        }
        return next;
      });
    }, 1000);
  }, []);

  const setText = useCallback((value: string) => {
    textRef.current = value;
  }, []);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  // Start each round's timer exactly when the question phase begins.
  useEffect(() => {
    if (phase === 'question' && ready) startTimer();
  }, [phase, ready, startTimer]);

  // --- Reveal + callouts -------------------------------------------------
  const showReveal = useCallback((outcome: GradeOutcome, round: SkyboundRoundResult) => {
    const state = engineRef.current;
    if (!state) return;
    const previousScore = lastScoreRef.current;
    const newScore = state.rounds.reduce((sum, r) => sum + r.points, 0);
    lastScoreRef.current = newScore;
    const crossed = landmarksBetween(previousScore, newScore).filter(
      (landmark) => !announcedRef.current.has(landmark.id),
    );
    const highest = crossed[crossed.length - 1] ?? null;
    if (highest) {
      announcedRef.current.add(highest.id);
      setCallout(highest.callout);
    }
    setReveal({
      outcome,
      round,
      previousScore,
      newScore,
      altitudeGained: altitudeDelta(previousScore, newScore),
      landmarkCallout: highest?.callout ?? null,
      galaxyReached: newScore >= 630 && previousScore < 630,
    });
    setPhase('reveal');

    // Persist the in-progress daily attempt immediately (crash-safe).
    if (modeRef.current === 'daily') {
      const today = localDateStr();
      void saveDailyState({
        date: today,
        completed: false,
        roundsDone: state.rounds.length,
        rounds: state.rounds,
      });
    }
  }, []);

  const handleTimeout = useCallback(
    (lastText: string) => {
      const state = engineRef.current;
      if (!state || state.finished) return;
      const submitted = submitAnswer(state, lastText, 'timeout');
      if (!submitted) return;
      engineRef.current = submitted.state;
      showReveal(submitted.outcome, submitted.round);
    },
    [showReveal],
  );
  onTimeoutRef.current = handleTimeout;

  // --- Submit ------------------------------------------------------------
  const submit = useCallback(() => {
    if (firedRef.current) return; // already timed out or submitted
    const state = engineRef.current;
    if (!state || state.finished) return;
    if (state.rounds.length !== state.currentRound) return; // double submit guard
    stopTimer();
    const raw = textRef.current;
    const submitted = submitAnswer(state, raw, 'submit');
    if (!submitted) return;
    engineRef.current = submitted.state;
    // Log unknown answers for dataset review (never crash, capped).
    if (submitted.outcome.unrecognized) {
      void loadUnknownAnswers().then((existing) =>
        saveUnknownAnswers(recordUnknownAnswer(existing, raw)),
      );
    }
    showReveal(submitted.outcome, submitted.round);
  }, [showReveal, stopTimer]);

  // --- Advance / finish --------------------------------------------------
  const finishCurrentPlayer = useCallback(
    async (playerIndex: number, playerName: string): Promise<SkyboundPlayerResult> => {
      const state = engineRef.current;
      if (!state) throw new Error('SKYBOUND engine missing');
      const result = buildPlayerResult(state, `player-${playerIndex + 1}`, playerName);
      const full: SkyboundPlayerResult = {
        ...result,
        playerId: `${modeRef.current}-p${playerIndex + 1}-${Date.now()}`,
        playerName,
        completedAt: new Date().toISOString(),
      };

      if (modeRef.current === 'daily') {
        const today = localDateStr();
        const stats = await loadStats();
        const yesterday = addDays(today, -1);
        const nextStreak =
          stats.lastDailyCompletedDate === today
            ? stats.dailyStreak
            : stats.lastDailyCompletedDate === yesterday
              ? stats.dailyStreak + 1
              : 1;
        const better = full.totalScore > stats.personalBestScore;
        await saveStats({
          gamesPlayed: stats.gamesPlayed + 1,
          personalBestScore: better ? full.totalScore : stats.personalBestScore,
          personalBestAltitude: better ? full.altitude : stats.personalBestAltitude,
          personalBestDate: better ? today : stats.personalBestDate,
          dailyStreak: nextStreak,
          lastDailyCompletedDate: today,
        });
        await saveDailyState({
          date: today,
          completed: true,
          roundsDone: state.rounds.length,
          rounds: state.rounds,
          result: full,
        });
      } else {
        const stats = await loadStats();
        await saveStats({ ...stats, gamesPlayed: stats.gamesPlayed + 1 });
      }
      return full;
    },
    [],
  );

  const advance = useCallback(() => {
    const state = engineRef.current;
    if (!state || !reveal) return;
    if (state.finished) {
      // The last round's reveal was dismissed: finalize this player's run.
      void (async () => {
        const result = await finishCurrentPlayer(duelIndex, playerNames[Math.min(duelIndex, playerNames.length - 1)] ?? 'Player');
        const players = [...duelResults, result];
        const nextIndex = duelIndex + 1;
        if (modeRef.current === 'duel' && nextIndex < playerNames.length) {
          // More participants: reset for the next player and hand off.
          engineRef.current = createRoundEngine(questions);
          announcedRef.current = new Set();
          lastScoreRef.current = 0;
          setDuelResults(players);
          setDuelIndex(nextIndex);
          setReveal(null);
          setPhase('handoff');
        } else {
          const match: SkyboundMatchResult = {
            mode: modeRef.current,
            dailyId: modeRef.current === 'daily' ? dailyChallengeId() : undefined,
            players,
            completedAt: new Date().toISOString(),
          };
          setMatchResult(match);
          setReveal(null);
          setPhase('results');
        }
      })();
      return;
    }
    // Mid-match: continue to the next question.
    setReveal(null);
    setPhase('question');
  }, [reveal, duelResults, duelIndex, finishCurrentPlayer, playerNames, questions]);

  /** Handoff card confirms the next participant picked up the device. */
  const beginNextPlayer = useCallback(() => {
    setPhase((current) => (current === 'handoff' ? 'question' : current));
  }, []);

  const engine = engineRef.current;
  const currentQuestion =
    engine && !engine.finished ? engine.questions[engine.currentRound] ?? null : null;
  const score = engine ? engine.rounds.reduce((sum, r) => sum + r.points, 0) : 0;
  const altitude = calculateAltitude(score);
  const section = getEnvironmentForScore(score);
  const activeName = playerNames[Math.min(duelIndex, playerNames.length - 1)] ?? 'Player';

  return {
    ready,
    phase,
    // During a reveal the HUD must still show the round that just finished.
    roundNumber:
      phase === 'reveal'
        ? Math.max(1, engine?.rounds.length ?? 1)
        : Math.min(SKYBOUND_RULES.promptsPerMatch, (engine?.currentRound ?? 0) + 1),
    totalRounds: SKYBOUND_RULES.promptsPerMatch,
    question: currentQuestion,
    totalScore: score,
    altitude,
    section: section.index,
    sectionName: section.name,
    remaining,
    reveal,
    callout,
    dismissCallout: useCallback(() => setCallout(null), []),
    setText,
    submit,
    advance,
    beginNextPlayer,
    duel:
      mode === 'duel'
        ? { players: playerNames, activeIndex: duelIndex, activeName, results: duelResults }
        : null,
    matchResult,
    activePlayerName: activeName,
  };
}
