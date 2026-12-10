/**
 * Care store — per-account React context around the pure care engine, keyed
 * and persisted EXACTLY like the market store (scope = 'guest' or 'user:<id>',
 * debounced SQLite writes via migration v6 `care_state`, flush on scope
 * switch / background / unmount, corrupted data falls back to defaults).
 *
 * The store coordinates with the market store for money: foods spend Inkbits
 * through the market store's atomic `spend` (never negative) and routine
 * rewards credit through `earn`. A feed only mutates care state AFTER the
 * spend succeeded, so a failed spend leaves the companion untouched.
 *
 * Needs decay on timestamps: ticks run when the app opens/foregrounds and on
 * a light interval while the Companion tab is focused — no background timers.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as RNAppState } from 'react-native';

import { useAuth } from '@/state/AuthProvider';
import { useMarketStore } from '@/features/market/marketStore';

import {
  applyEvolve,
  applyFeed,
  applyPet,
  applyPlay,
  claimRoutine,
  defaultCareData,
  ensureCompanionEntry,
  resolveFeed,
  resolvePet,
  resolvePlay,
  tickCareData,
  toggleSleep,
} from './careEngine';
import type {
  CareData,
  ClaimResult,
  EvolveResult,
  FeedId,
  FeedResult,
  PetResult,
  PlayResult,
  SleepResult,
} from './careTypes';
import {
  cancelPendingCareSave,
  deleteCareData,
  flushPendingCareSave,
  loadCareData,
  saveCareDataDebounced,
  scopeForUser,
} from './persistence';

export interface CareActions {
  /** Needs tick (day rollover + decay for the equipped companion). */
  tick(now?: number): void;
  /** Feed the equipped companion. Spends Inkbits atomically when effective. */
  feed(foodId: FeedId): FeedResult;
  /** Complete one play session (the toy UI calls this per session). */
  play(): PlayResult;
  /** Toggle sleep; waking counts the nap when long enough. */
  toggleSleep(): SleepResult;
  /** Pet (touch) — a little Happiness with a per-minute cap, no GP. */
  pet(): PetResult;
  /** Claim the daily routine (idempotent). Credits Inkbits on success. */
  claimRoutine(): ClaimResult;
  /** Player-triggered evolution when canEvolve passes. */
  evolve(): EvolveResult;
  // --- Dev-only care debug tools (__DEV__) -------------------------------
  debugSetNeeds?(needs: { hunger: number; happiness: number; energy: number }): void;
  debugAddGrowthPoints?(amount: number): void;
  debugAddCareDays?(days: number): void;
  debugFastForward?(ms: number): void;
  debugFillRoutine?(): void;
  debugSetStreak?(current: number, best: number): void;
  debugResetCare?(): void;
  /** Runs the care-engine test suite (dev only); returns the failures. */
  runTests?(): string[];
}

interface CareContextValue {
  ready: boolean;
  data: CareData;
  /** Account scope backing this state ('guest' or user:<id>). */
  scope: string;
  actions: CareActions;
}

const CareContext = createContext<CareContextValue | null>(null);

export function CareProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const scope = scopeForUser(user?.id);
  // Money lives in the market store; care only moves it via spend/earn.
  const market = useMarketStore();

  const [data, setData] = useState<CareData>(() => defaultCareData());
  /** Scope whose data is currently loaded (null until the first load lands). */
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const ready = loadedScope === scope;

  // Synchronous mirror of the latest committed data for atomic mutations.
  const dataRef = useRef<CareData>(defaultCareData());
  const scopeRef = useRef<string>(scope);
  // Latest market context for action callbacks (spend/earn/balance/equipped).
  // Synced in an effect, never during render; spend() re-validates the balance
  // atomically inside the market store, so a one-frame-old mirror is safe.
  const marketRef = useRef(market);
  useEffect(() => {
    marketRef.current = market;
  }, [market]);
  // Re-entrancy guard so rapid taps can never double-apply in one tick.
  const mutatingRef = useRef(false);

  // (Re)load this scope's state whenever the account scope changes, flushing
  // any pending write first so a concurrent switch can never cross scopes.
  useEffect(() => {
    let cancelled = false;
    scopeRef.current = scope;
    void (async () => {
      await flushPendingCareSave();
      if (cancelled) return;
      try {
        const loaded = await loadCareData(scope);
        if (cancelled) return;
        dataRef.current = loaded;
        setData(loaded);
        setLoadedScope(scope);
      } catch {
        if (cancelled) return;
        const fallback = defaultCareData();
        dataRef.current = fallback;
        setData(fallback);
        setLoadedScope(scope);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scope]);

  const commit = useCallback((next: CareData) => {
    dataRef.current = next;
    setData(next);
    saveCareDataDebounced(scopeRef.current, next);
  }, []);

  const tick = useCallback(
    (now: number = Date.now()) => {
      if (mutatingRef.current) return;
      const result = tickCareData(dataRef.current, marketRef.current.data.equipped, now);
      if (result.changed) commit(result.data);
    },
    [commit],
  );

  // Durability + decay net: tick and flush when the app returns to the
  // foreground; flush pending writes when it leaves.
  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
      if (state === 'background' || state === 'inactive') void flushPendingCareSave();
    });
    return () => {
      sub.remove();
      void flushPendingCareSave();
    };
  }, [tick]);

  const withGuard = useCallback(
    <T,>(fn: () => T): T | null => {
      if (mutatingRef.current) return null;
      mutatingRef.current = true;
      try {
        return fn();
      } finally {
        mutatingRef.current = false;
      }
    },
    [],
  );

  const feed = useCallback<CareActions['feed']>(
    (foodId) => {
      return (
        withGuard(() => {
          const now = Date.now();
          const current = dataRef.current;
          const equipped = marketRef.current.data.equipped;
          const outcome = resolveFeed(current, equipped, foodId, marketRef.current.data.balance);
          if (!outcome.effective) return outcome;
          if (outcome.cost > 0) {
            // Atomic spend FIRST; when it fails nothing else changes.
            const spent = marketRef.current.actions.spend(outcome.cost);
            if (!spent) return { ...outcome, effective: false, reason: 'insufficient_inkbits' } as FeedResult;
          }
          commit(applyFeed(current, equipped as string, foodId, now));
          return outcome;
        }) ?? { effective: false, cost: 0, effects: {}, gpGranted: 0 }
      );
    },
    [commit, withGuard],
  );

  const play = useCallback<CareActions['play']>(() => {
    return (
      withGuard(() => {
        const now = Date.now();
        const current = dataRef.current;
        const equipped = marketRef.current.data.equipped;
        const outcome = resolvePlay(current, equipped);
        if (!outcome.effective) return outcome;
        commit(applyPlay(current, equipped as string, now));
        return outcome;
      }) ?? { effective: false, gpGranted: 0 }
    );
  }, [commit, withGuard]);

  const toggleSleepAction = useCallback<CareActions['toggleSleep']>(() => {
    return (
      withGuard(() => {
        const now = Date.now();
        const result = toggleSleep(dataRef.current, marketRef.current.data.equipped, now);
        commit(result.data);
        return result.result;
      }) ?? { sleeping: false, napCounted: false, napMs: 0, gpGranted: 0 }
    );
  }, [commit, withGuard]);

  const pet = useCallback<CareActions['pet']>(() => {
    return (
      withGuard(() => {
        const now = Date.now();
        const current = dataRef.current;
        const equipped = marketRef.current.data.equipped;
        const outcome = resolvePet(current, equipped, now);
        if (!outcome.effective) return outcome;
        commit(applyPet(current, equipped as string, now));
        return outcome;
      }) ?? { effective: false, reason: 'pet_limit' }
    );
  }, [commit, withGuard]);

  const claim = useCallback<CareActions['claimRoutine']>(() => {
    return (
      withGuard(() => {
        const now = Date.now();
        const result = claimRoutine(dataRef.current, marketRef.current.data.equipped, now);
        if (!result.result.effective) return result.result;
        // Reward first, then commit: an earn cannot fail, so this order keeps
        // the payout and the claimed flag consistent.
        marketRef.current.actions.earn(result.result.reward);
        commit(result.data);
        return result.result;
      }) ?? { effective: false, reward: 0, streakMilestoneBonus: 0, streak: 0, gpGranted: 0 }
    );
  }, [commit, withGuard]);

  const evolve = useCallback<CareActions['evolve']>(() => {
    return (
      withGuard(() => {
        const now = Date.now();
        const result = applyEvolve(dataRef.current, marketRef.current.data.equipped, now);
        if (result.effective) commit(result.data);
        return result;
      }) ?? { effective: false, reason: 'not_ready', stage: 'baby' as const }
    );
  }, [commit, withGuard]);

  // --- Dev-only care debug tools -------------------------------------------
  const debugSetNeeds = useCallback<NonNullable<CareActions['debugSetNeeds']>>(
    (needs) => {
      if (!__DEV__) return;
      withGuard(() => {
        const now = Date.now();
        const equipped = marketRef.current.data.equipped;
        if (!equipped) return;
        const { data: ensured, care } = ensureCompanionEntry(dataRef.current, equipped, now);
        const next = {
          ...care,
          needs: {
            hunger: Math.min(100, Math.max(0, needs.hunger)),
            happiness: Math.min(100, Math.max(0, needs.happiness)),
            energy: Math.min(100, Math.max(0, needs.energy)),
          },
          lastTickAt: now, // re-anchor decay so the set values stick
        };
        commit({ ...ensured, companions: { ...ensured.companions, [equipped]: next } });
      });
    },
    [commit, withGuard],
  );

  const debugAddGrowthPoints = useCallback<NonNullable<CareActions['debugAddGrowthPoints']>>(
    (amount) => {
      if (!__DEV__) return;
      withGuard(() => {
        const now = Date.now();
        const equipped = marketRef.current.data.equipped;
        if (!equipped) return;
        const { data: ensured, care } = ensureCompanionEntry(dataRef.current, equipped, now);
        const next = { ...care, growthPoints: Math.max(0, care.growthPoints + Math.round(amount)) };
        commit({ ...ensured, companions: { ...ensured.companions, [equipped]: next } });
      });
    },
    [commit, withGuard],
  );

  const debugAddCareDays = useCallback<NonNullable<CareActions['debugAddCareDays']>>(
    (days) => {
      if (!__DEV__) return;
      withGuard(() => {
        const now = Date.now();
        const equipped = marketRef.current.data.equipped;
        if (!equipped) return;
        const { data: ensured, care } = ensureCompanionEntry(dataRef.current, equipped, now);
        const next = {
          ...care,
          careDays: Math.max(0, care.careDays + Math.round(days)),
          lastCareDate: care.lastCareDate ?? new Date(now).toISOString().slice(0, 10),
        };
        commit({ ...ensured, companions: { ...ensured.companions, [equipped]: next } });
      });
    },
    [commit, withGuard],
  );

  const debugFastForward = useCallback<NonNullable<CareActions['debugFastForward']>>(
    (ms) => {
      if (!__DEV__) return;
      withGuard(() => {
        tick(Date.now() + Math.max(0, ms));
      });
    },
    [tick, withGuard],
  );

  const debugFillRoutine = useCallback<NonNullable<CareActions['debugFillRoutine']>>(() => {
    if (!__DEV__) return;
    withGuard(() => {
      const current = dataRef.current;
      commit({
        ...current,
        routine: { ...current.routine, done: { feed: true, play: true, sleep: true } },
      });
    });
  }, [commit, withGuard]);

  const debugSetStreak = useCallback<NonNullable<CareActions['debugSetStreak']>>(
    (current, best) => {
      if (!__DEV__) return;
      withGuard(() => {
        commit({
          ...dataRef.current,
          careStreak: {
            current: Math.max(0, current),
            best: Math.max(current, best),
            lastCompletedDate: dataRef.current.careStreak.lastCompletedDate,
          },
        });
      });
    },
    [commit, withGuard],
  );

  const debugResetCare = useCallback<NonNullable<CareActions['debugResetCare']>>(() => {
    if (!__DEV__) return;
    // A pending debounced write would resurrect the deleted row.
    cancelPendingCareSave(scopeRef.current);
    void deleteCareData(scopeRef.current);
    const fresh = defaultCareData();
    dataRef.current = fresh;
    setData(fresh);
  }, []);

  const runTests = useCallback<NonNullable<CareActions['runTests']>>(() => {
    if (!__DEV__) return [];
    // Lazy dev-only require: the test modules are never loaded in production.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const engine = require('./careEngine.test') as { runCareEngineTests(): string[] };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const persistence = require('./carePersistence.test') as { runCarePersistenceTests(): string[] };
    return [...engine.runCareEngineTests(), ...persistence.runCarePersistenceTests()];
  }, []);

  const actions = useMemo<CareActions>(
    () => ({
      tick,
      feed,
      play,
      toggleSleep: toggleSleepAction,
      pet,
      claimRoutine: claim,
      evolve,
      debugSetNeeds: __DEV__ ? debugSetNeeds : undefined,
      debugAddGrowthPoints: __DEV__ ? debugAddGrowthPoints : undefined,
      debugAddCareDays: __DEV__ ? debugAddCareDays : undefined,
      debugFastForward: __DEV__ ? debugFastForward : undefined,
      debugFillRoutine: __DEV__ ? debugFillRoutine : undefined,
      debugSetStreak: __DEV__ ? debugSetStreak : undefined,
      debugResetCare: __DEV__ ? debugResetCare : undefined,
      runTests: __DEV__ ? runTests : undefined,
    }),
    [tick, feed, play, toggleSleepAction, pet, claim, evolve, debugSetNeeds, debugAddGrowthPoints, debugAddCareDays, debugFastForward, debugFillRoutine, debugSetStreak, debugResetCare, runTests],
  );

  const value = useMemo<CareContextValue>(() => ({ ready, data, scope, actions }), [ready, data, scope, actions]);

  return <CareContext.Provider value={value}>{children}</CareContext.Provider>;
}

export function useCareStore(): CareContextValue {
  const ctx = useContext(CareContext);
  if (!ctx) throw new Error('useCareStore must be used inside CareProvider');
  return ctx;
}
