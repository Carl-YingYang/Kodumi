# Inkbits economy spec

Inkbits are Kodumi's in-app currency: the squid mascot's ink + coding bits.
This document is the design source of truth; the implementation lives in
`economy/constants.ts`, `economy/rewards.ts` and `economy/trade.ts` (all pure
constants/functions, no UI wiring to lessons yet).

## Earning (designed, implemented as `calculateLessonReward(...)`, NOT wired)

| Event | Reward |
| --- | --- |
| Lesson completed | Base: 1 Ink per ~10 lesson XP, min 5 (flat 10 when no XP data) |
| First-try perfect lesson | +5 |
| Daily streak bonus | +1 per streak day, capped at +10 |
| Unit/module completed | +50 and a Wooden Chest |
| Course completed | +200 and a Silver Chest |
| Equipped companion perk | +3%..+15% Ink (see perk table), capped, ONE companion at a time |

The perk applies to the base reward only. Only the ONE equipped companion's
perk counts - perks never stack.

## Spending (sinks)

- Chests: Wooden 75, Silver 300, Golden 900.
- Advanced course unlocks (see `mock/coursePrices.ts`).
- Companions on the Companion Market.
- Cosmetic items (future).

## Selling and tax

- **Quick Sell** (to the shop): instant, **no tax**, pays 40% of the
  companion's base value (`QUICK_SELL_RATE`).
- **List on Market** (to other players): seller picks a price inside the
  rarity's band; a **10% market tax** is deducted from the sale, so the seller
  receives 90%. The buyer pays the listed price; **the tax is destroyed**
  (a sink). The breakdown (Price / Tax / You receive) is shown before
  confirming.
- Price bands prevent exploits:
  Common 20-80, Uncommon 60-250, Rare 200-800, Epic 600-2,500,
  Legendary 2,000-9,000 (`PRICE_BANDS`).
- Duplicates from chests convert into Inkbits (30% of base value) and the
  reveal says so.

## Companion base values

Common 40, Uncommon 120, Rare 350, Epic 900, Legendary 3000
(`COMPANION_BASE_VALUE`). Quick sell = 40% of base; chest duplicate refund =
30% of base.

## Companion perks (prototype: descriptions only, not functional)

| Rarity | Inkbits perk | XP perk | Skill (cosmetic description) |
| --- | --- | --- | --- |
| Common (1 pip) | none | none | "Cheer Up" - a basic cheer |
| Uncommon (2 pips) | +3% | none | "Encore" - an extra cheer |
| Rare (3 pips) | +6% | none | "Hint Spark" - 1 free hint per day |
| Epic (4 pips) | +10% | +5% | "Second Wind" - retry a failed exercise once per day |
| Legendary (5 pips) | +15% | +10% | "Streak Shield" - protects the streak once per week |

Perk bonuses are capped at `MAX_PERK_BONUS_PERCENT` (15%).

## Pity

A Rare-or-better companion is guaranteed within 10 chest opens without one
(`PITY_THRESHOLD`). When the guarantee triggers, odds are Rare 60% / Epic 30% /
Legendary 10% (`PITY_RATES`). The counter resets on any Rare-or-better drop.

## Free vs paid courses

The first (basic) course of each category is free. Additional available
courses carry an Inkbits price from `mock/coursePrices.ts`. These are shown
and unlocked (locally, prototype) in the Market's "Course Unlocks" only -
integrating real gating with the Courses tab is a follow-up.

## Prototype status

Everything in `src/features/market/mock/` is PROTOTYPE DATA to be replaced by
a backend later. Wallet, inventory and purchases persist locally per account
scope (signed-in user id or `guest`) in the separate `market_state` table; no
backend, no real-money purchases, no player-to-player trading yet.
