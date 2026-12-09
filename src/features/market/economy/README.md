# Inkbits economy spec

Inkbits are Kodumi's in-app currency: the squid mascot's ink + coding bits.
This document is the design source of truth; the implementation lives in
`economy/constants.ts`, `economy/rewards.ts` and `economy/trade.ts` (pure
constants/functions; lesson completion is wired in the lesson screen).
Companion power budgets,
per-companion perks and the global caps live in
`src/features/companions/power.ts` (validated at dev time).

## Earning (implemented as `calculateLessonReward(...)`, wired at lesson completion)

| Event | Reward |
| --- | --- |
| Lesson completed | Base: 1 Ink per ~8 lesson XP, min 6 (flat 12 when no XP data) |
| First-try perfect lesson | +5 |
| Daily streak bonus | +1 per streak day, capped at +10 |
| Unit/module completed | +50 and a Wooden Chest |
| Course completed | +200 and a Silver Chest |
| Equipped companion perk | +2%..+25% Ink (rank budgets), capped, ONE companion at a time |

Wiring: the lesson screen calls `calculateLessonReward` after a FIRST completion
(`finishLesson` returns `isNewLesson`) and credits the breakdown total via the
market store's `earn()`. **Replays earn no Inkbits** - they award no XP by the
anti-farm rule, so the earning event is the first completion only (reduced
replay rule). Chests from unit/course bonuses are informational in the
breakdown (no chest-granting inventory exists yet).

The perk applies to the base reward only. Only the ONE equipped companion's
perk counts - perks never stack, and perks NEVER apply in Games/Duels scoring
(competitive fairness).

## Spending (sinks)

- Chests: Wooden 75, Silver 300, Golden 900, **Legendary 1,100**
  (guaranteed Epic or better; the ONLY source of the Mythic).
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
  confirming. The equipped companion can reduce the tax (Epic -2 pts,
  Mythic -4 pts), floored at 6% (`PERK_CAPS.taxFloorRate`).
- Price bands prevent exploits:
  Common 20-80, Uncommon 60-250, Rare 200-800, Epic 600-2,500,
  Legendary 2,000-9,000 (`PRICE_BANDS`).
- Duplicates from chests convert into Inkbits (30% of base value) and the
  reveal says so.
- The Mythic is **account-bound**: it can never be listed or quick-sold.

## Companion base values

Common 40, Uncommon 120, Rare 350, Epic 750, Legendary 3,000, Mythic 9,000
(`COMPANION_BASE_VALUE_BY_RARITY`). Quick sell = 40% of base; chest duplicate
refund = 30% of base.

## Companion perks (prototype: descriptions only, not functional)

Ranks set a power BUDGET; each companion spends it differently:

| Rank | Inkbits perk | XP perk | Utility | Skill (descriptive) |
| --- | --- | --- | --- | --- |
| Common (1 pip) | none | none | none | cosmetic cheer |
| Uncommon (2 pips) | +2-4% | up to +4% | none | none / minor |
| Rare (3 pips) | +2-8% | up to +6% | none | Hint Spark (1 hint/day) |
| Epic (4 pips) | +8-13% | up to +5% | tax -2 pts | Second Wind (1 retry/day) |
| Legendary (5 pips) | +15-18% | +10-12% | chest -5% | Streak Shield (1/week) |
| Mythic (6 pips) | +25% | +20% | tax -4 pts, chest -10% | Streak Shield (1/3 days) + Golden Ink |

Hard caps (`PERK_CAPS`): Inkbits +30%, XP +25%, tax floor 6%, chest discount
10%. Enforced by the pure `getActivePerk(equippedId, context)` function.

## Chests and pity

| Chest | Price | Odds |
| --- | --- | --- |
| Wooden | 75 | Common 70 / Uncommon 25 / Rare 5 |
| Silver | 300 | Common 35 / Uncommon 40 / Rare 20 / Epic 5 |
| Golden | 900 | Common 10 / Uncommon 30 / Rare 35 / Epic 18 / Legendary 7 |
| Legendary | 1,100 | Epic 60 / Legendary 25 / **Mythic 15** |

- Global pity: a Rare-or-better drop is guaranteed within 10 chest opens
  without one (`PITY_THRESHOLD`); the guarantee rolls Rare 60 / Epic 30 /
  Legendary 10. Resets on any Rare-or-better drop.
- Legendary Chest Mythic pity: a Mythic is guaranteed within 8 Legendary
  Chest opens without one (`MYTHIC_PITY_OPENS`). The counter only counts
  Legendary Chest opens.
- Once the Mythic is owned it is removed from the drop pool and its odds are
  redistributed proportionally to the remaining rarities.

## Economy tuning (the math behind the numbers)

Assumptions for a REGULAR player (documented so future tuning can re-run it):

- ~4 lessons/day, ~8-12 Ink base each -> ~40-48/day.
- Streak bonus reaches the +10 cap in the second week -> +10/day average.
- A unit every 2-3 days (+50 + Wooden Chest) -> ~+20/day amortized.
- **Total: ~90-100 Ink/day** for a regular player; ~65/day for a casual start.
- Chest spend: ~2 Golden or Legendary chests per week (~2,000/wk ≈ 285/day of
  chest spend available for discounts to act on).

### Payback table (Inkbits bonus + tax savings + chest discounts)

| Companion | Typical cost | Daily value | Payback |
| --- | --- | --- | --- |
| Uncommon (+3%) | ~150 (market) | +2.9/day | ~7 weeks |
| Epic (+10-13% or +8% + tax -2 pts) | ~900-1,100 | +10-16/day | **~2-3 months** |
| Legendary (+15-18%, chest -5%) | ~3,200-4,500 | +18 + ~14 chest = ~32/day | **~3 months** |
| Mythic (+25%, tax -4 pts, chest -10%) | expected ~7,300 (1/0.15 ≈ 6.7 opens, pity at 8 -> min(6.7, 8) × 1,100) | +25 + ~28 chest + ~4 tax = ~57/day | **~4.5 months** |

Targets held: Epic/Legendary pay back in roughly 1-3 months of regular play;
the Mythic (including expected cost with pity) in roughly 4-6 months.

**Constants changed vs the first economy draft to hit these targets** (market
constants only, never lesson logic): chest base rewards 1 Ink per ~8 XP (min 6,
flat 12), Epic base value 900 -> 750, the Legendary Chest (price 1,100) added,
Mythic odds 15% with a hard pity at 8 opens, Legendary perks raised to the
15-18% budget, and the utility perks (tax reduction / chest discount) added.

## Free vs paid courses

The first (basic) course of each category is free. Additional available
courses carry an Inkbits price from `mock/coursePrices.ts`. These are shown
and unlocked (locally, prototype) in the Market's "Course Unlocks" only -
integrating real gating with the Courses tab is a follow-up.

## Prototype status

Everything in `src/features/market/mock/` is PROTOTYPE DATA to be replaced by
a backend later. Wallet, inventory and purchases persist locally per account
scope (signed-in user id or `guest`) in the separate `market_state` table; no
backend, no real-money purchases, no player-to-player trading yet. The ONE
equipped companion's Inkbits perk IS wired into lesson completion (via
`calculateLessonReward`); the other perk effects remain descriptive.
