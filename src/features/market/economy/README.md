# Inkbits economy spec

Inkbits are Kodumi's in-app currency: the squid mascot's ink + coding bits.
This document is the design source of truth; the implementation lives in
`economy/constants.ts`, `economy/pricing.ts`, `economy/rewards.ts` and
`economy/trade.ts` (pure constants/functions; lesson completion is wired in the
lesson screen). The market price model (reference prices, demand, listing
guard rails) lives in `economy/pricing.ts`; the dev check
`tools/check-market-economy.mts` asserts the chest EV and every anti-exploit
invariant in this document. Companion power budgets, per-companion perks and
the global caps live in `src/features/companions/power.ts` (validated at dev
time).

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
- Companions on the Companion Market.
- Cosmetic items (future).

## Companion base values (single source)

`COMPANION_BASE_VALUE` in `economy/constants.ts` (re-exported by
`features/companions/catalog.ts` as `COMPANION_BASE_VALUE_BY_RARITY`):

| Rarity | Base value | Quick sell (55%) | Duplicate refund (30%) | Listing floor (75%) |
| --- | --- | --- | --- | --- |
| Common | 40 | 22 | 12 | 30 |
| Uncommon | 140 | 77 | 42 | 105 |
| Rare | 450 | 248 | 135 | 338 |
| Epic | 1,500 | 825 | 450 | 1,125 |
| Legendary | 5,000 | 2,750 | 1,500 | 3,750 |
| Mythic | 9,000 | **0 (bound)** | 2,700 (refund math only) | n/a |

The Mythic value exists ONLY for duplicate-refund math: the Mythic is
account-bound and never sellable (`quickSellPayout` returns 0, listings are
rejected, and `marketStore.quickSell`/`listCompanion` refuse bound companions).

## Pricing model (economy/pricing.ts)

Price chain: **base value -> demand multiplier [Simulated] -> reference ->
guard rails**.

```
demandMultiplier(id)  = clamp(0.85, 1.5,
        1 + (mood - 0.5) x 0.2        // FNV-1a("demand:v1:<id>"), +/-10%, stable across sessions
          + interest x 0.25           // FNV-1a("interest:v1:<id>") -> simulated recent-interest "buzz"
          + supplyAdjustment)         // -6 pts per ACTIVE listing beyond the first, +5 pts if unlisted
referencePrice(id)    = round(baseValue(rarity) x demandMultiplier(id))
listingFloor(id)      = ceil(baseValue x 0.75)            // below -> rejected
listingCeiling(id)    = round(referencePrice x 2.5)       // above -> capped to the ceiling
suggestedListingPrice = referencePrice                    // the Sell panel quick-fill
```

- All inputs are deterministic local data: the companion id (stable across
  sessions) seeds the hash channels and the "supply" input is the count of
  active mock listings of that companion (`mock/listingSeeds.ts`). No network,
  no clock - the same market every session until the data changes.
- **"Simulated" labeling**: demand, supply and every figure derived from them
  are model output, not real player activity. Every screen that shows them
  (market listing rows, buy detail, sell panel) carries a small **Simulated**
  chip. When a real backend arrives, supply/interest become real data and the
  labels go away.
- The 15 mock listings are generated, not hard-coded: each listing prices at a
  deterministic `0.9-1.2x` variation of the reference price, seeded by its
  stable listing id (`sellerListingPrice`), so the market looks organic but
  never reshuffles. Generated price sheet (current demand):

| Listing | Rarity | Reference | Floor | Listing price |
| --- | --- | --- | --- | --- |
| Bytecat | Common | 44 | 30 | 45 |
| Nibble | Common | 45 | 30 | 49 |
| Pip | Common | 37 | 30 | 35 |
| Syntax Fox | Uncommon | 160 | 105 | 187 |
| Stack Turtle | Uncommon | 160 | 105 | 165 |
| Boolean Bat | Uncommon | 166 | 105 | 159 |
| Cache Hedgehog | Uncommon | 140 | 105 | 137 |
| Debug Panda | Rare | 486 | 338 | 516 |
| Cloud Whale | Rare | 500 | 338 | 578 |
| Recursion Owl | Rare | 443 | 338 | 406 |
| Regex Raccoon | Rare | 433 | 338 | 466 |
| Compile Dragon | Epic | 1,789 | 1,125 | 1,850 |
| Kernel Kitsune | Epic | 1,762 | 1,125 | 1,701 |
| Commit Phoenix | Legendary | 5,189 | 3,750 | 4,694 |
| Root Stag | Legendary | 6,121 | 3,750 | 6,965 |

- Buying at a listing price and quick-selling is ALWAYS a net loss (invariant:
  `0.55 x base < floor x 0.9 = 0.675 x base <= any listing x 0.9`). Listing at
  the reference price nets 90% back, so a buy-at-reference -> sell-at-reference
  round trip loses only the 10% tax.

## Selling and tax

- **Quick Sell** (to the shop): instant, **no tax**, pays **55%** of the
  companion's base value (`QUICK_SELL_RATE`). 55% (up from the first draft's
  40%) so quick sell is always dominated by listing at the floor - the shop
  buys convenience, not profit.
- **List on Market** (to other players): seller picks any price; **below the
  floor is rejected** ("Too low - minimum is N") and **above the ceiling is
  capped** to the ceiling on submit. A **10% market tax** is deducted from the
  sale, so the seller receives 90%; **the tax is destroyed** (a sink). The
  exact breakdown (Price / Tax / You receive) is shown BEFORE confirming. The
  equipped companion can reduce the tax (Epic -2 pts, Mythic -4 pts), floored
  at 6% (`PERK_CAPS.taxFloorRate`).
- Guard rails are derived per companion from the pricing model (see above) -
  the old fixed `PRICE_BANDS` per rarity were removed.
- The Sell panel shows Reference, the market range (floor-ceiling), Supply and
  Demand (each labeled "Simulated" where model-derived), a **"Suggested: N"**
  quick-fill button (fills the reference price) and the exact "You receive"
  breakdown before confirming.
- Duplicates from chests convert into Inkbits (**30% of base value**) and the
  reveal says so.
- ONLY the Mythic is **account-bound**: it can never be listed or quick-sold.
  Chest-obtained companions of every other rank sell like any other.

## Chest EV simulation (tools/check-market-economy.mts)

10,000 simulated players open each chest type until their collection of that
chest's obtainable pool is complete (real roll logic incl. both pities and the
Mythic redistribution, seeded PRNG). Net value per open = duplicate refunds +
reference x 0.9 for new sellable pulls (bound Mythic counts 0). The no-money-
printer target: **average net per open <= 100% of the chest price**.

| Chest | Price | Avg opens to complete pool | Avg net/open | % of price | Fresh EV/open (all-new) |
| --- | --- | --- | --- | --- | --- |
| Wooden | 95 | ~56 | 89.6 | **94%** | 82.7 (87%) |
| Silver | 300 | ~72 | 130.4 | **43%** | 233.0 (78%) |
| Golden | 900 | ~148 | 323.2 | **36%** | 836.3 (93%) |
| Legendary | 1,600 | ~12 | 1,466.1 | **92%** | 2,231.2 (139%) |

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

### Payback table

| Companion | Typical cost | Daily value | Payback |
| --- | --- | --- | --- |
| Uncommon (+3-4%) | ~140-190 (market) | +2-3/day | ~2-3 months |
| Epic (+10-13% or +8% + tax -2 pts) | ~1,700-1,850 (market) | +9-16/day | ~4-6 weeks casual, ~2-3 weeks regular |
| Legendary (+15-18%, chest -5%) | ~4,700-7,000 (market) | +18 + ~14 chest = ~32/day | **~10-12 weeks casual (~2 months regular)** |
| Mythic (+25%, tax -4 pts, chest -10%) | expected ~7,800 (E[min(Geom(15%), 8)] = 4.85 Legendary Chest opens x 1,600; pity at 8 caps it at 12,800) | +25 + ~28 chest + ~4 tax = ~57/day | **~4-6 months casual cadence** |

Arithmetic (casual ~60/day, regular ~95/day):

- Epic 1,500-1,900 base cost -> 1,700 / 60 ~= 28 days ~= **3-4 weeks** (1,700 /
  95 ~= 18 days for a regular player). Base value 1,500 / 60 = 25 days.
- Legendary 5,000 -> 5,000 / 60 ~= 83 days ~= **10-12 weeks** casual
  (1-3 months, as targeted); 5,000 / 95 ~= 53 days ~= 7-8 weeks regular.
- Mythic: expected Legendary Chest spend 4.85 x 1,600 ~= 7,760 ->
  7,760 / 60 ~= 130 days ~= **4.3 months** casual (7,760 / 95 ~= 82 days ~= 2.7
  months regular) - inside the 4-6 month cadence the Mythic's power justifies.

Targets held: Epic pays back in roughly 2-4 weeks of casual play, Legendary in
1-3 months, and the Mythic (including expected cost with pity) in roughly 4-6
months.

**Constants changed vs the first economy draft to hit these targets** (market
constants only, never lesson logic):

| Constant | Before | After | Why |
| --- | --- | --- | --- |
| Base values (C/U/R/E/L/M) | 40 / 120 / 350 / 750 / 3,000 / 9,000 | **40 / 140 / 450 / 1,500 / 5,000 / 9,000** | Realistic rarity ladder; Epic/Legendary market costs now match the 1-3 month payback targets |
| `QUICK_SELL_RATE` | 0.4 | **0.55** | Quick sell stays strictly worse than listing at the floor (0.55 < 0.675) while feeling less punitive |
| `PRICE_BANDS` (fixed per rarity) | 20-80 ... 2,000-9,000 | **removed** | Replaced by derived per-companion floor (75% of base) + ceiling (2.5x reference) from `pricing.ts` |
| Mock listing prices | hard-coded 40-4,500 literals | **generated** 0.9-1.2x reference per listing | Buy side always tracks the pricing model; no stray literals |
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
a backend later (the listing seeds' "supply" input is the first thing that
becomes real). Wallet, inventory and purchases persist locally per account
scope (signed-in user id or `guest`) in the separate `market_state` table; no
backend, no real-money purchases, no player-to-player trading yet. The ONE
equipped companion's Inkbits perk IS wired into lesson completion (via
`calculateLessonReward`) and the chest discount into chest opens; the other
perk effects remain descriptive.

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
