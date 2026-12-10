# Inkbits economy spec

Inkbits are Kodumi's in-app currency: the squid mascot's ink + coding bits.
This document is the design source of truth; the implementation lives in
`economy/constants.ts`, `economy/currency.ts` and `economy/rewards.ts`
(pure constants/functions; lesson completion is wired in the lesson screen).
Companion power budgets, per-companion perks and the global caps live in
`src/features/companions/power.ts` (validated at dev time). The chest EV
simulation lives in `tools/check-market-economy.mts`.

**Where companions come from (updated with the market cleanup):** companions
are obtained via learning MILESTONES and CHESTS. There is no player-to-player
market, no listings and no quick sell anymore - the Companion Market and My
Collection screens were removed. Duplicate chest pulls convert into Inkbits
automatically (30% of base value) via `duplicateRefund`.

## Earning (implemented as `calculateLessonReward(...)`, wired at lesson completion)

| Event | Reward |
| --- | --- |
| Lesson completed | Base: 1 Ink per ~8 lesson XP, min 6 (flat 12 when no XP data) |
| First-try perfect lesson | +5 |
| Daily streak bonus | +1 per streak day, capped at +10 |
| Unit/module completed | +50 and a Wooden Chest |
| Course completed | +200 and a Silver Chest |
| Equipped companion perk | +2%..+25% Ink (rank budgets), capped, ONE companion at a time |

In practice a completed lesson lands at **~16-22 Ink** (12-18 base + streak
share), so a casual player earns **~55-70 Ink/day** and a regular player
**~90-100/day**. Wiring: the lesson screen calls `calculateLessonReward` after
a FIRST completion (`finishLesson` returns `isNewLesson`) and credits the
breakdown total via the market store's `earn()`. **Replays earn no Inkbits** -
they award no XP by the anti-farm rule, so the earning event is the first
completion only (reduced replay rule).

The perk applies to the base reward only. Only the ONE equipped companion's
perk counts - perks never stack, and perks NEVER apply in Games/Duels scoring
(competitive fairness).

## Spending (sinks)

- Chests: Wooden 95, Silver 300, Golden 900, **Legendary 1,600**
  (guaranteed Epic or better; the ONLY source of the Mythic). Prices are
  simulation-tuned (see "Chest EV simulation" below).
- Advanced course unlocks (see `mock/coursePrices.ts`).
- Care room food and treats (see the care economy section below).

## Companion base values (single source)

`COMPANION_BASE_VALUE` in `economy/constants.ts` (re-exported by
`features/companions/catalog.ts` as `COMPANION_BASE_VALUE_BY_RARITY`).
Base values now drive the DUPLICATE REFUND only (chests):

| Rarity | Base value | Duplicate refund (30%) |
| --- | --- | --- |
| Common | 40 | 12 |
| Uncommon | 140 | 42 |
| Rare | 450 | 135 |
| Epic | 1,500 | 450 |
| Legendary | 5,000 | 1,500 |
| Mythic | 9,000 | 2,700 (refund math only) |

The Mythic value exists ONLY for duplicate-refund math: the Mythic is
account-bound and can never be sold (and once owned it leaves every drop pool,
so a refund never actually fires for it).

## Chest EV simulation (tools/check-market-economy.mts)

10,000 simulated players open each chest type until their collection of that
chest's obtainable pool is complete (real roll logic incl. both pities and the
Mythic redistribution, seeded PRNG). Net value per open = duplicate refunds +
0.9 x base value for new sellable pulls (bound Mythic counts 0). The
no-money-printer target: **average net per open <= 100% of the chest price**.

| Chest | Price | Avg opens to complete pool | Avg net/open | % of price | Fresh EV/open (all-new) |
| --- | --- | --- | --- | --- | --- |
| Wooden | 95 | ~56 | ~89 | ~94% | ~82 (87%) |
| Silver | 300 | ~72 | ~130 | ~43% | ~233 (78%) |
| Golden | 900 | ~148 | ~323 | ~36% | ~836 (93%) |
| Legendary | 1,600 | ~12 | ~1,466 | ~92% | ~2,231 (139%) |

- The wooden fresh-collection EV (~83 vs 95) is close to the price by design:
  a fresh collection is the most generous point of the curve and self-limits
  (each companion can only be pulled new once; every later pull refunds 30%).
- The legendary fresh EV (139%) is the headline-pull moment; the journey
  average (92%) is the actual repeat-loop number the printer test uses.
- **Simulator-found fixes** (before tuning): the Legendary Chest at 1,100 was a
  printer (133% of price - fresh legendary pulls alone beat the chest), and the
  Wooden Chest at 75 was a printer (168%) because the global pity used to roll
  **Legendary 10%** every <=10 opens, injecting ~5,000-Ink companions into a
  75-Ink chest. Fixes: Legendary price 1,100 -> **1,600** and PITY_RATES lost
  the Legendary branch (Rare 60/30/10 -> **Rare 70 / Epic 30**; the guarantee
  still only promises "Rare or better"). DUPLICATE_REFUND_RATE stayed 0.3
  (0.25 moved the journey averages by only a few points - measured, not
  enough, kept at 0.3).

## Chests and pity

| Chest | Price | Odds |
| --- | --- | --- |
| Wooden | 95 | Common 70 / Uncommon 25 / Rare 5 |
| Silver | 300 | Common 35 / Uncommon 40 / Rare 20 / Epic 5 |
| Golden | 900 | Common 10 / Uncommon 30 / Rare 35 / Epic 18 / Legendary 7 |
| Legendary | 1,600 | Epic 60 / Legendary 25 / **Mythic 15** |

- Global pity: a Rare-or-better drop is guaranteed within 10 chest opens
  without one (`PITY_THRESHOLD`); the guarantee rolls **Rare 70 / Epic 30**
  (no Legendary branch - see the simulation findings above). Resets on any
  Rare-or-better drop.
- The equipped companion's chest discount (**Legendary -5%, Mythic -10%**,
  capped) applies EVERYWHERE the chest price is used: display, affordability
  and the actual spend (`chestDiscountedPrice` in `power.ts`, applied in
  `marketStore.openChest` and the Chests modal).
- Legendary Chest Mythic pity: a Mythic is guaranteed within 8 Legendary
  Chest opens without one (`MYTHIC_PITY_OPENS`). The counter only counts
  Legendary Chest opens.
- Once the Mythic is owned it is removed from the drop pool and its odds are
  redistributed proportionally to the remaining rarities.

## Economy tuning (the math behind the numbers)

Assumptions for a REGULAR player (documented so future tuning can re-run it):

- ~4 lessons/day at ~16-22 Ink each -> ~64-88/day.
- Streak bonus reaches the +10 cap in the second week -> +10/day average.
- A unit every 2-3 days (+50 + Wooden Chest) -> ~+20/day amortized.
- **Total: ~90-100 Ink/day** regular; **~55-70/day** casual (2-3 lessons).

With the market removed, companions land at these cadences:

- Milestone companions (Common-Epic): claimed along the natural learning
  milestones - no Inkbits involved.
- Chest companions: a casual player (~60/day) opens the Wooden Chest roughly
  every second day and the Silver/Golden chests across the first weeks; the
  Legendary Chest (~1,600) lands at **~4 weeks casual / ~2.5 weeks regular**
  of dedicated saving, keeping the Mythic chase a long-term goal.

**Constants changed vs the first economy draft to hit these targets** (market
constants only, never lesson logic):

| Constant | Before | After | Why |
| --- | --- | --- | --- |
| Base values (C/U/R/E/L/M) | 40 / 120 / 350 / 750 / 3,000 / 9,000 | **40 / 140 / 450 / 1,500 / 5,000 / 9,000** | Realistic rarity ladder; refunds keep meaningful value |
| `QUICK_SELL_RATE` / `MARKET_TAX_RATE` / listing rails | 0.55 / 0.1 / floor 0.75, ceiling 2.5x | **removed** | The Companion Market (listings, quick sell, tax) was removed; only the duplicate refund remains |
| `CHEST_PRICES.wooden` | 75 | **95** | Simulated printer (168% -> 94%) |
| `CHEST_PRICES.legendary` | 1,100 | **1,600** | Simulated printer (133% -> 92%) |
| `PITY_RATES` | Rare 60 / Epic 30 / Legendary 10 | **Rare 70 / Epic 30** | Legendary pity branch printed legendaries from cheap chests (see simulation findings) |
| `DUPLICATE_REFUND_RATE` | 0.3 | 0.3 (unchanged) | 0.25 was measured to move journey EV by only a few points - kept |

## Free vs paid courses

The first (basic) course of each category is free. Additional available
courses carry an Inkbits price from `mock/coursePrices.ts`. These are shown
and unlocked (locally, prototype) in the Market's "Course Unlocks" only -
integrating real gating with the Courses tab is a follow-up.

## Prototype status

Everything in `src/features/market/mock/` is PROTOTYPE DATA to be replaced by
a backend later. Wallet and purchases persist locally per account scope
(signed-in user id or `guest`) in the separate `market_state` table; no
backend, no real-money purchases, no player-to-player trading. The ONE
equipped companion's Inkbits perk IS wired into lesson completion (via
`calculateLessonReward`, reading the equipped catalog id) and the chest
discount into chest opens; the other perk effects remain descriptive.

**Migration note (market cleanup):** stored market payloads written before the
Companion Market removal may contain `listings` and `purchasedListingIds`.
On load, `marketData.sanitizeMarketData` silently migrates them: every listed
companion RETURNS TO OWNED (stamped into `collectedAt` when missing), the
listing data itself is dropped, and new payloads never contain those fields.
Nothing is lost, nothing crashes (unit-tested in
`src/features/market/marketData.test.ts`).

## Companion care economy (features/care)

The care room spends and earns Inkbits through the market store's atomic
`spend`/`earn` only. Rates (constants in `features/care/careConstants.ts`):

**Spending (foods, pay per use, no inventory)**

| Food | Cost | Hunger | GP | Daily GP cap |
| --- | --- | --- | --- | --- |
| Rice ball | Free | +25 | 4 | 3 feeds/day |
| Dumpling | 20 | +40 | 7 | 3 feeds/day |
| Spirit fruit | 60 | +70 | 10 | 3 feeds/day |

**Earning (daily care)**

| Event | Reward |
| --- | --- |
| Daily routine claimed (feed + play + nap) | +20 |
| Care streak milestones (3/7/14/30 days) | +30/+100/+200/+500 |
| Growth Points from care | 70 GP/day cap (30 feed + 18 play + 10 sleep + 12 routine) |

**Break-even check.** A casual player earns ~55-70 Ink/day from lessons. The
routine pays 20/day (~30% of casual income) but ONLY when all three care tasks
are done, so it rewards returning without dominating lesson income. The food
sink counterbalances it: buying only Spirit fruit at the 3-feed cap costs
135/day against the 20 routine refund (net -115/day, a deliberate voluntary
sink). Streak milestones (30/100/200/500 every 3/7/14/30 days) average ~28/day
across a perfect month - under half a casual day's lesson income, paid only on
actual milestone days. Growth pacing: 70 GP/day cap with stage gates of
120/500/1500 GP AND 3/10/30 care days means full evolution takes ~6 weeks of
daily care - the loop is a retention hook, not an Inkbits faucet: max routine
income is 20 + milestone amortization (< 50/day), always below the food sink
ceiling.

## Food (companion feeding — care/companion constants only)

Implemented in `features/care/careConstants.ts` (FOODS) + the care engine's
category-gated `resolveFeed`; the tray lives in `components/care/FoodTray.tsx`.
**No free food**: every food costs Inkbits, spent ATOMICALLY through the
market store's `spend` only for an EFFECTIVE feed (a feed whose gating need is
already satisfied costs nothing and shows the crossed "not needed" bubble;
short funds block the feed; the balance can never go negative). All ids map
1:1 to existing art in `assets/foods`.

| Category | Food | Price | Effects | GP |
| --- | --- | --- | --- | --- |
| Meal | Rice ball | 6 | +18 Hunger | 3 |
| Meal | Dumpling | 10 | +26 Hunger | 4 |
| Meal | Curry rice | 18 | +38 Hunger | 6 |
| Meal | Pizza party | 30 | +55 Hunger | 8 |
| Snack | Macarons | 8 | +15 Happiness, +5 Hunger | 2 |
| Snack | Waffle | 14 | +22 Happiness, +7 Hunger | 3 |
| Snack | Cinnamon roll | 20 | +30 Happiness, +10 Hunger | 5 |
| Drink | Hot cocoa | 10 | +15 Energy | 2 |
| Drink | Lemonade | 14 | +22 Energy | 3 |
| Premium | Spirit fruit | 45 | +60 Hunger, +15 Happiness | 10 |

**Gating (one rule, one place):** meals + premium gate on `hunger < 90`,
snacks on `happiness < 90`, drinks on `energy < 90` (the `FEED_*_THRESHOLD`
constants; a snack's +5 hunger bonus can NEVER make it "needed" while the
companion is happy). Feeds beyond the first 3/day still restore needs but
grant 0 GP (per-day caps unchanged); GP_DAILY_CAP 70 still equals one perfect
day (3 premium feeds 30 + 3 plays 18 + 2 naps 10 + routine 12).

**Economy check (the spec's three assertions):**

1. **Feeding costs ~20-30% of an average day.** A cheap day = 3 Rice balls
   = 18 Ink against a casual 55-70/day = **26-33%** (against the ~70 Ink
   blended average = 26%). A comfortable dumpling mix (dumpling + rice ball
   + rice ball = 22) lands at 31-40% of casual income; the premium 135/day
   splurge is a deliberate choice, never a requirement.
2. **The cheapest food is always affordable after one lesson.** Rice ball 6
   vs. a lesson at ~16-22 Ink (base 12-18 + streak share): 3x headroom even
   at the lesson floor.
3. **The routine reward never becomes a trap.** Routine pays 20/day >
   cheapest daily feed (6) AND > the cheapest full feeding day (18), so a
   player who only does the routine can feed their companion and keep the
   remainder — the loop always nets positive at the budget tier.

Broke state (balance < 6): the tray shows a friendly note + a "Finish a
lesson to earn Inkbits" button to Home. No penalty; the companion stays
hungry/sad until fed.
