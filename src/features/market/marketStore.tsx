import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState as RNAppState } from 'react-native';

import { useAuth } from '@/state/AuthProvider';

import { STARTER_COMPANION_ID, getCatalogCompanion } from '@/features/companions/catalog';
import { chestDiscountedPrice } from '@/features/companions/power';
import { PITY_RESET_RARITIES, getChest, rollChest } from './mock/chests';
import { duplicateRefund, quickSellPayout, validateListingPrice } from './economy/trade';
import type { ChestId } from './economy/constants';
import {
  GUEST_SCOPE,
  cancelPendingMarketSave,
  defaultMarketData,
  deleteMarketData,
  flushPendingMarketSave,
  loadMarketData,
  saveMarketDataDebounced,
  scopeForUser,
} from './persistence';
import type {
  ChestOpenResult,
  CompanionFilter,
  CompanionSort,
  MarketData,
} from './types';

export type OpenChestResult = ChestOpenResult & { chestPrice: number };

/**
 * __DEV__ invariant check (rule: exactly ONE equipped companion, always an
 * owned one, and the starter is always owned). Logs a descriptive error
 * instead of throwing so production paths are never affected by a dev probe.
 */
function assertEquipInvariantsDev(data: MarketData, action: string): void {
  if (!__DEV__) return;
  const problems: string[] = [];
  if (data.equipped === null) problems.push('equipped is null (slot must never be empty)');
  else if (!data.owned.includes(data.equipped)) problems.push(`equipped "${data.equipped}" is not owned`);
  if (!data.owned.includes(STARTER_COMPANION_ID)) {
    problems.push(`starter companion "${STARTER_COMPANION_ID}" is not owned`);
  }
  if (problems.length > 0) {
    console.error(
      `[market] equip invariant violated after ${action}: ${problems.join('; ')}`,
      { equipped: data.equipped, owned: data.owned },
    );
  }
}

interface MarketActions {
  /** Atomic spend. Returns false (without mutating) when funds are short. */
  spend(amount: number): boolean;
  /** Adds Inkbits (earnings, refunds). */
  earn(amount: number): void;
  /** Spends the chest price (AFTER the equipped companion's chest discount),
   *  rolls a companion and commits the result atomically. */
  openChest(chestId: ChestId): OpenChestResult | null;
  /** Buys a mock listing. Fails when short on funds, already owned or sold out. */
  buyListing(listingId: string, companionId: string, price: number): boolean;
  /** Instant, no-tax sale to the shop. Bound (Mythic) and EQUIPPED companions cannot be sold. */
  quickSell(companionId: string): number;
  /** Lists an owned companion at a price inside its floor/ceiling range. Bound companions cannot be listed. */
  listCompanion(companionId: string, price: number): boolean;
  /** Cancels an own listing; the companion returns to the inventory. */
  cancelListing(listingId: string): boolean;
  /** Equips a companion. Exactly ONE is equipped at all times: passing null
   *  (legacy "unequip") resolves to the starter companion instead, so the
   *  equipped slot is never empty. ONE perk applies at a time. */
  equip(companionId: string | null): void;
  /** Claims a reached milestone companion (atomic; idempotent when already owned). */
  claimMilestone(companionId: string): boolean;
  /** Persists the Companion tab sort/filter preference. */
  setCompanionPrefs(sort: CompanionSort, filter: CompanionFilter): void;
  /** Marks a paid course as unlocked (local, prototype). */
  unlockCourse(courseId: string): void;
  /** Dev-only (Sprite Lab): grants companions into the local inventory. */
  devGrant(companionIds: string[]): void;
  /** Dev-only: wipes this scope's market state back to demo defaults. */
  resetDemo(): void;
}

interface MarketContextValue {
  ready: boolean;
  data: MarketData;
  /** Account scope backing this state ('guest' or user:<id>). */
  scope: string;
  isGuest: boolean;
  actions: MarketActions;
}

const MarketContext = createContext<MarketContextValue | null>(null);

export function MarketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const scope = scopeForUser(user?.id);
  const [data, setData] = useState<MarketData>(defaultMarketData());
  /** Scope whose data is currently loaded (null until the first load lands). */
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  /** Ready only when the loaded data belongs to the CURRENT scope. */
  const ready = loadedScope === scope;

  // Synchronous mirror of the latest committed data for atomic mutations.
  const dataRef = useRef<MarketData>(defaultMarketData());
  const scopeRef = useRef<string>(scope);
  // Re-entrancy guard so rapid taps can never double-spend in one tick.
  const mutatingRef = useRef(false);

  // (Re)load this scope's state whenever the account scope changes. All state
  // updates happen inside the async callbacks, never synchronously. Any
  // pending debounced save is flushed BEFORE the reload so a concurrent
  // scope switch can never write scope A's pending data into scope B.
  useEffect(() => {
    let cancelled = false;
    scopeRef.current = scope;
    void (async () => {
      await flushPendingMarketSave();
      if (cancelled) return;
      try {
        const loaded = await loadMarketData(scope);
        if (cancelled) return;
        dataRef.current = loaded;
        setData(loaded);
        setLoadedScope(scope);
      } catch {
        if (cancelled) return;
        const fallback = defaultMarketData();
        dataRef.current = fallback;
        setData(fallback);
        setLoadedScope(scope);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scope]);

  // Durability net: flush debounced saves when the app leaves the foreground
  // (on web this maps to the tab being hidden) and when the provider unmounts.
  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (appState) => {
      if (appState === 'background' || appState === 'inactive') {
        void flushPendingMarketSave();
      }
    });
    return () => {
      sub.remove();
      void flushPendingMarketSave();
    };
  }, []);

  const commit = useCallback((next: MarketData) => {
    dataRef.current = next;
    setData(next);
    // Debounced: one trailing SQLite write per scope per 300ms window instead
    // of a full stringify + write on every tap.
    saveMarketDataDebounced(scopeRef.current, next);
  }, []);

  const spend = useCallback<MarketActions['spend']>(
    (amount) => {
      if (mutatingRef.current) return false;
      const safe = Math.round(amount);
      if (!Number.isFinite(safe) || safe <= 0) return false;
      const current = dataRef.current;
      if (current.balance < safe) return false;
      mutatingRef.current = true;
      try {
        commit({ ...current, balance: current.balance - safe });
        return true;
      } finally {
        mutatingRef.current = false;
      }
    },
    [commit],
  );

  const earn = useCallback<MarketActions['earn']>(
    (amount) => {
      const safe = Math.round(amount);
      if (!Number.isFinite(safe) || safe <= 0) return;
      const current = dataRef.current;
      commit({ ...current, balance: current.balance + safe });
    },
    [commit],
  );

  const openChest = useCallback<MarketActions['openChest']>(
    (chestId) => {
      if (mutatingRef.current) return null;
      const chest = getChest(chestId);
      if (!chest) return null;
      const current = dataRef.current;
      // The equipped companion's chest discount applies EVERYWHERE the chest
      // price is used: display, affordability check and the actual spend.
      const price = chestDiscountedPrice(chest.price, current.equipped);
      if (current.balance < price) return null;
      mutatingRef.current = true;
      try {
        const roll = rollChest(chest, current.pity, current.legendaryPity, current.owned);
        const duplicate = current.owned.includes(roll.companion.id);
        const refund = duplicate ? duplicateRefund(roll.companion.id) : 0;
        const next: MarketData = {
          ...current,
          balance: current.balance - price + refund,
          owned: duplicate ? current.owned : [...current.owned, roll.companion.id],
          collectedAt: duplicate
            ? current.collectedAt
            : { ...current.collectedAt, [roll.companion.id]: new Date().toISOString() },
          // Global pity: resets on any Rare-or-better drop.
          pity: chest.rarePity
            ? PITY_RESET_RARITIES.includes(roll.companion.rarity)
              ? 0
              : current.pity + 1
            : 0,
          // Legendary Chest Mythic pity: resets on the Mythic, counts otherwise.
          legendaryPity: chest.mythicPity
            ? roll.companion.rarity === 'mythic'
              ? 0
              : current.legendaryPity + 1
            : current.legendaryPity,
        };
        commit(next);
        return {
          companionId: roll.companion.id,
          rarity: roll.companion.rarity,
          duplicate,
          refund,
          forcedByPity: roll.forcedByPity,
          chestPrice: price,
        };
      } finally {
        mutatingRef.current = false;
      }
    },
    [commit],
  );

  const buyListing = useCallback<MarketActions['buyListing']>(
    (listingId, companionId, price) => {
      if (mutatingRef.current) return false;
      const safe = Math.round(price);
      if (!Number.isFinite(safe) || safe <= 0) return false;
      const current = dataRef.current;
      if (current.balance < safe) return false;
      if (current.owned.includes(companionId)) return false;
      if (current.purchasedListingIds.includes(listingId)) return false;
      if (!getCatalogCompanion(companionId)) return false;
      mutatingRef.current = true;
      try {
        commit({
          ...current,
          balance: current.balance - safe,
          owned: [...current.owned, companionId],
          collectedAt: { ...current.collectedAt, [companionId]: new Date().toISOString() },
          purchasedListingIds: [...current.purchasedListingIds, listingId],
        });
        return true;
      } finally {
        mutatingRef.current = false;
      }
    },
    [commit],
  );

  const quickSell = useCallback<MarketActions['quickSell']>(
    (companionId) => {
      if (mutatingRef.current) return 0;
      const current = dataRef.current;
      if (!current.owned.includes(companionId)) return 0;
      // The equipped companion cannot be sold (same guard as listCompanion):
      // unequip it first (which switches back to the starter companion).
      if (current.equipped === companionId) return 0;
      // The Mythic is account-bound: it can never be sold.
      if (getCatalogCompanion(companionId)?.bound) return 0;
      const payout = quickSellPayout(companionId);
      mutatingRef.current = true;
      try {
        commit({
          ...current,
          balance: current.balance + payout,
          owned: current.owned.filter((id) => id !== companionId),
        });
        assertEquipInvariantsDev(dataRef.current, 'quickSell');
        return payout;
      } finally {
        mutatingRef.current = false;
      }
    },
    [commit],
  );

  const listCompanion = useCallback<MarketActions['listCompanion']>(
    (companionId, price) => {
      if (mutatingRef.current) return false;
      const current = dataRef.current;
      if (!current.owned.includes(companionId)) return false;
      if (current.equipped === companionId) return false;
      const companion = getCatalogCompanion(companionId);
      // The Mythic is account-bound: it can never be listed.
      if (!companion || companion.bound) return false;
      // Guard rails come from the pricing module (floor/ceiling per companion).
      const validation = validateListingPrice(companionId, price);
      if (!validation.ok) return false;
      mutatingRef.current = true;
      try {
        commit({
          ...current,
          owned: current.owned.filter((id) => id !== companionId),
          listings: [
            ...current.listings,
            {
              id: `own-${companionId}-${Date.now()}`,
              companionId,
              price: validation.clamped,
              status: 'active',
              listedAt: new Date().toISOString(),
            },
          ],
        });
        assertEquipInvariantsDev(dataRef.current, 'listCompanion');
        return true;
      } finally {
        mutatingRef.current = false;
      }
    },
    [commit],
  );

  const cancelListing = useCallback<MarketActions['cancelListing']>(
    (listingId) => {
      if (mutatingRef.current) return false;
      const current = dataRef.current;
      const listing = current.listings.find((l) => l.id === listingId);
      if (!listing) return false;
      mutatingRef.current = true;
      try {
        commit({
          ...current,
          listings: current.listings.filter((l) => l.id !== listingId),
          owned: current.owned.includes(listing.companionId)
            ? current.owned
            : [...current.owned, listing.companionId],
        });
        return true;
      } finally {
        mutatingRef.current = false;
      }
    },
    [commit],
  );

  const equip = useCallback<MarketActions['equip']>(
    (companionId) => {
      // Same re-entrancy guard as the financial actions: rapid double-taps
      // must not race the optimistic equip toggle.
      if (mutatingRef.current) return;
      const current = dataRef.current;
      if (companionId && !current.owned.includes(companionId)) return;
      // Invariant: exactly ONE companion is equipped at all times. The legacy
      // "unequip to null" resolves to the starter companion instead (it is
      // always owned), so equipping B atomically replaces A and the slot is
      // never empty.
      const nextEquipped = companionId ?? STARTER_COMPANION_ID;
      mutatingRef.current = true;
      try {
        commit({ ...current, equipped: nextEquipped });
        assertEquipInvariantsDev(dataRef.current, 'equip');
      } finally {
        mutatingRef.current = false;
      }
    },
    [commit],
  );

  const claimMilestone = useCallback<MarketActions['claimMilestone']>(
    (companionId) => {
      if (mutatingRef.current) return false;
      const companion = getCatalogCompanion(companionId);
      if (!companion || !companion.obtain.some((o) => o.type === 'milestone')) return false;
      const current = dataRef.current;
      if (current.claimed.includes(companionId)) return false;
      mutatingRef.current = true;
      try {
        const alreadyOwned = current.owned.includes(companionId);
        commit({
          ...current,
          claimed: [...current.claimed, companionId],
          owned: alreadyOwned ? current.owned : [...current.owned, companionId],
          collectedAt: alreadyOwned
            ? current.collectedAt
            : { ...current.collectedAt, [companionId]: new Date().toISOString() },
        });
        return true;
      } finally {
        mutatingRef.current = false;
      }
    },
    [commit],
  );

  const setCompanionPrefs = useCallback<MarketActions['setCompanionPrefs']>(
    (sort, filter) => {
      const current = dataRef.current;
      if (current.companionSort === sort && current.companionFilter === filter) return;
      commit({ ...current, companionSort: sort, companionFilter: filter });
    },
    [commit],
  );

  const unlockCourse = useCallback<MarketActions['unlockCourse']>(
    (courseId) => {
      const current = dataRef.current;
      if (current.unlockedCourses.includes(courseId)) return;
      commit({ ...current, unlockedCourses: [...current.unlockedCourses, courseId] });
    },
    [commit],
  );

  const devGrant = useCallback<MarketActions['devGrant']>(
    (companionIds) => {
      const current = dataRef.current;
      const additions = companionIds.filter((id) => !current.owned.includes(id));
      if (additions.length === 0) return;
      const collectedAt = { ...current.collectedAt };
      for (const id of additions) collectedAt[id] = new Date().toISOString();
      commit({
        ...current,
        owned: [...current.owned, ...additions],
        claimed: [...new Set([...current.claimed, ...additions.filter((id) => getCatalogCompanion(id)?.obtain.some((o) => o.type === 'milestone'))])],
        collectedAt,
      });
    },
    [commit],
  );

  const resetDemo = useCallback(() => {
    // A pending debounced write would resurrect the deleted row.
    cancelPendingMarketSave(scopeRef.current);
    void deleteMarketData(scopeRef.current);
    const fresh = defaultMarketData();
    dataRef.current = fresh;
    setData(fresh);
  }, []);

  const actions = useMemo<MarketActions>(
    () => ({
      spend,
      earn,
      openChest,
      buyListing,
      quickSell,
      listCompanion,
      cancelListing,
      equip,
      claimMilestone,
      setCompanionPrefs,
      unlockCourse,
      devGrant,
      resetDemo,
    }),
    [spend, earn, openChest, buyListing, quickSell, listCompanion, cancelListing, equip, claimMilestone, setCompanionPrefs, unlockCourse, devGrant, resetDemo],
  );

  const value = useMemo<MarketContextValue>(
    () => ({ ready, data, scope, isGuest: scope === GUEST_SCOPE, actions }),
    [ready, data, scope, actions],
  );

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}

export function useMarketStore(): MarketContextValue {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error('useMarketStore must be used inside MarketProvider');
  return ctx;
}
