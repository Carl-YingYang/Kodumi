# Companion care system (the Care Room)

The Companion tab is a Pou/Talking-Tom-style care room: the EQUIPPED companion
lives there, the player feeds it, plays with it and tucks it in. Caring earns
Growth Points; growth evolves the companion over WEEKS. Companions never talk —
icon thought-bubbles, expressions, motion and particles only.

This module is SEPARATE from and additive to the market store: it never touches
catalog data, perks, power math, lesson logic or existing persistence formats.

## Files

| File | Role |
| --- | --- |
| `careConstants.ts` | Every rate, threshold, cap and reward (tune here). |
| `careEngine.ts` | Pure state functions (`tickCareData` with auto-wake, `wakeIfRested`, `computeMood`, `resolveFeed`/`applyFeed`, `resolvePlay`/`applyPlay`, `toggleSleep`, `resolvePet`/`applyPet`, `claimRoutine`, `canEvolve`/`applyEvolve`). No React/RN/storage. |
| `visualState.ts` | Pure display-state derivation: sleeping frames ONLY when `care.sleeping` — low energy/idle time surface as idle + a brief yawn reaction, never the sleeping loop. |
| `dayNight.ts` | Pure day/night sky factor from local time (smoothstep dawn/dusk; day 07:00–17:30, night 19:00–05:30) + the dev-only time override singleton. |
| `careTypes.ts` | State shapes and action results. |
| `persistence.ts` | `care_state` table (migration v6), scope-keyed like `market_state`, debounced trailing writes (300 ms), flush on scope switch/background, `sanitizeCareData` fallbacks. |
| `careStore.tsx` | `CareProvider`/`useCareStore` React context; coordinates Inkbits with the market store's atomic `spend`/`earn`. |
| `careEngine.test.ts` | Pure engine tests; standalone-runnable (`bun run src/features/care/careEngine.test.ts`) AND in-app (dev Care debug sheet). |
| `carePersistence.test.ts` | Sanitization/account-separation tests (runs in-app, dev only). |

## State shape (persisted JSON per scope in `care_state`)

```ts
{
  v: 1,
  companions: {
    [companionId]: {
      stage: 'baby'|'teen'|'adult'|'max',
      growthPoints: number,          // lifetime, never spent/reset
      careDays: number,              // distinct local days with >=1 effective care action
      lastCareDate: 'YYYY-MM-DD'|null,
      needs: { hunger, happiness, energy },   // 0..100
      lastTickAt: number|null,       // decay anchor (ms)
      sleeping: boolean,
      sleepStartedAt: number|null,   // nap duration check
      today: { date, feeds, plays, sleeps, gpToday },
      petWindowStart: number|null, petsInWindow: number,  // pet rate limit
    }
  },
  routine: { date, done: { feed, play, sleep }, claimed },   // per local day
  careStreak: { current, best, lastCompletedDate },
}
```

Entries are created lazily (first touch). Unequipped companions are **resting**:
their needs are frozen (never decayed) and their growth progress is kept.

## Decay (timestamps only — no background timers)

Ticks run when the app loads, when it returns to the foreground, and on a light
60 s interval while the Companion tab is focused. Each tick computes
`now - lastTickAt` and applies, per hour:

| Need | Awake decay/h | Asleep | Notes |
| --- | --- | --- | --- |
| Hunger | 70/12 ≈ 5.83 | ×0.4 | full bar → ~30 in 12 h |
| Happiness | 60/12 = 5 | ×0.4 | |
| Energy | 50/12 ≈ 4.17 | **+600/h (10/min)** | a 0→100 sleep takes exactly **10 minutes**; auto-wakes at 100 on the next tick/foreground |

- **Absence cap**: decay can never pull a need below **20** (no matter how long
  the app was closed). Values already below 20 (e.g. Energy spent by playing)
  are never *raised* by decay.
- **Sleep math is timestamp-based** (`sleepStartedAt` → `now`), so sleep that
  completes while the app is CLOSED resolves correctly on the next tick or
  foreground. The companion **auto-wakes at full Energy** through the same pure
  wake path as a manual wake (`wakeIfRested` / the tick): nap counting, per-day
  nap caps + GP, and the routine's Nap task all apply. Sleeping frames on the
  stage play ONLY while `care.sleeping` is true (see `visualState.ts`) — low
  energy shows a brief yawn reaction, never the sleeping loop.
- **Clock safety**: `now < lastTickAt` → the tick is a no-op (clock moved back).
- **Day rollover**: on a new local date the routine and per-day counters reset;
  the streak breaks to 0 when the day before today was not completed (best kept).
- Neglect has **no penalty**: a neglected companion just looks sad. Perks and
  growth are never reduced or paused.
- **Local prototype caveat**: the device clock and timezone drive everything;
  the system can be gamed by changing the device clock. No backend, no push.

## Mood (`computeMood`)

`sleeping` wins → the lowest need ≤ 30 reads `sad` (with which need) → all
needs ≥ 75 read `happy` → else `idle`. Drives expressions and thought bubbles.

## Care actions

| Action | Gate | Effect | GP |
| --- | --- | --- | --- |
| Feed | category-gated (meals: hunger < 90; snacks: happiness < 90; drinks: energy < 90), awake | per-food effects (see economy/README.md "Food"); cost paid atomically, only for effective feeds ("not needed" costs nothing; short on Inkbits → `insufficient_inkbits`); NO free food | first 3 feeds/day: rice 3, dumpling 4, curry 6, pizza 8, snacks 2-5, drinks 2-3, fruit 10 |
| Play session | energy ≥ 15, happiness < 90, awake | +22 happiness, −10 energy, −8 hunger | first 3 sessions/day: 6 |
| Sleep (toggle) | always; nap counts after ≥ 20 s | energy rises in real time (10/min, 0→100 in 10 min); AUTO-wakes at 100 | first 2 counted naps/day: 5 |
| Pet (touch) | awake, ≤ 6/min | +2 happiness per pet | **0** (never) |
| Routine claim | all 3 tasks done, unclaimed | Inkbits reward + streak | +12 |

Daily GP cap: **70** — exactly one perfect day (30 feed + 18 play + 10 sleep
+ 12 routine). The cap is a safety valve; the per-action caps do the tuning.

## Evolution (the reason to come back)

Stage thresholds require BOTH lifetime Growth Points and distinct care days:

| Stage up | GP | Care days | Fastest possible |
| --- | --- | --- | --- |
| baby → teen | 120 | 3 | ~3 days |
| teen → adult | 500 | 10 | ~9 days |
| adult → max | 1500 | 30 | day-gated: 30 days |

A perfect daily routine (70 GP/day) reaches full evolution in **~6 weeks**.
`canEvolve` is pure; evolution is a player action (an "Evolve" button with a
short celebratory flash). Points and care days carry over (thresholds are
absolute). Only the **baby** stage has PNG art today; the renderer looks up
`<id>@<stage>` art in the manifest and honestly falls back to the baby art —
no fake upscaled sprites. The UI shows the stage as a badge. Perks are NOT
changed by stage.

## Daily Care Routine + care streak

Three tasks per local day: Feed once, Play once, Take a nap. Claiming pays
**20 Inkbits**; streak milestones 3/7/14/30 pay **+30/+100/+200/+500** on top.
Missing a full day resets the current streak to 0 (best kept) — nothing else is
lost. Claims are idempotent (`claimed` flag survives restarts; the store's
re-entrancy guard blocks same-tick double taps). Economy math lives in
`src/features/market/economy/README.md` ("Companion care economy").

## Money flow

Feeds spend Inkbits through the market store's atomic `spend` (balance can
never go negative; the feed is applied only after a successful spend). Routine
rewards credit through `earn`. The two stores commit separately but every
individual action is atomic and rapid taps are guarded.

## Testing

- Standalone: `bun run src/features/care/careEngine.test.ts` (also runs under
  `node --experimental-strip-types` on Node ≥ 23).
- In-app (dev builds): Settings → Developer → "Care debug" sheet →
  "Run engine tests". Covers: decay with cap, clock-backward safety, day
  rollover, feed-when-full, insufficient Inkbits, GP caps, evolution gating,
  streak increment/reset, idempotent claim, unequip freeze, corrupted-data
  fallbacks, scope keying.

## Known limitations

- Device clock is trusted (prototype can be gamed).
- No notifications; needs only move while the app runs/foregrounds.
- Baby art only; teen/adult/max reuse the baby art by design until real art
  exists (never upscaled fakes).
