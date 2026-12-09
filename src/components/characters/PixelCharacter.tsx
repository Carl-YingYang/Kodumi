import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Asset } from 'expo-asset';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useThemeColors } from '@/state/ThemeProvider';
import {
  CHARACTER_ART,
  resolveCharacterState,
  type CharacterAnimState,
  type CharacterArt,
  type CharacterDirection,
} from '@/features/companions/characterManifest';
import {
  REACTION_LOOPS,
  applyFrameWindow,
  nextSleepFrame,
  sleepPhaseForFrame,
  type FrameWindow,
  type SleepPlayback,
  type SleepPlaybackPhase,
} from '@/features/companions/characterPlayback';

import { getPixelPerfectSize, type PixelArtSet } from './pixelSize';
import { subscribeSpriteTicker, spriteTickerSubscriberCount } from './spriteTicker';

// ---------------------------------------------------------------------------
// Preloading: decode all frames of a state ahead of time so frame swaps cause
// no flicker or decode hitch (expo-image memory cache + asset download).
// ---------------------------------------------------------------------------

const preloadedSources = new Set<string>();

export async function preloadCharacterFrames(sources: (ImageSourcePropType | null)[]): Promise<void> {
  for (const source of sources) {
    if (source === null || typeof source !== 'number') continue;
    const key = String(source);
    if (preloadedSources.has(key)) continue;
    preloadedSources.add(key);
    try {
      const asset = Asset.fromModule(source);
      if (!asset.downloaded) await asset.downloadAsync();
      const uri = asset.localUri ?? asset.uri;
      if (uri && typeof Image.prefetch === 'function') {
        await Image.prefetch(uri);
      }
    } catch {
      // Preloading is an optimization only — never break rendering.
    }
  }
}

export function getPreloadQueueSize(): number {
  return preloadedSources.size;
}

// ---------------------------------------------------------------------------
// Baked-set accessors. Every integer scale step maps onto one baked set that
// renders exactly at that step (see pixelSize.ts). If a build was produced
// without pre-scaled sets, everything falls back to the base canvas.
// ---------------------------------------------------------------------------

function rotationsInSet(art: CharacterArt, set: PixelArtSet): CharacterArt['rotations'] {
  if (set === 1) return art.rotations;
  return art.scaled[set]?.rotations ?? art.rotations;
}

function statesInSet(art: CharacterArt, set: PixelArtSet): CharacterArt['states'] {
  if (set === 1) return art.states;
  return art.scaled[set]?.states ?? art.states;
}

function maskInSet(art: CharacterArt, kind: 'solid' | 'rim', set: PixelArtSet): CharacterArt['mask']['solid'] {
  if (set === 1) return art.mask[kind];
  return art.mask.scaled[set]?.[kind] ?? art.mask[kind];
}

// ---------------------------------------------------------------------------
// Direction from touch (8-way look-around with a dead zone)
// ---------------------------------------------------------------------------

const DIRECTION_BY_SECTOR: CharacterDirection[] = [
  'south',
  'south-west',
  'west',
  'north-west',
  'north',
  'north-east',
  'east',
  'south-east',
];

/**
 * Map a touch delta (screen coords, y grows downward) to one of the 8 sprite
 * directions. Returns null inside the dead zone (finger barely moved).
 * south = toward the viewer/down on screen.
 */
export function directionFromTouch(dx: number, dy: number, deadZone = 10): CharacterDirection | null {
  const dist = Math.hypot(dx, dy);
  if (dist < deadZone) return null;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI; // 0=east, 90=down=south
  const normalized = (deg - 90 + 360) % 360; // 0 at south, growing counter-clockwise
  const sector = Math.round(normalized / 45) % 8;
  return DIRECTION_BY_SECTOR[sector];
}

// ---------------------------------------------------------------------------
// Mounted-image accounting (bench metrics)
// ---------------------------------------------------------------------------

let mountedCount = 0;

export function getMountedPixelCharacterCount(): number {
  return mountedCount;
}

export function getAnimatedPixelCharacterCount(): number {
  return spriteTickerSubscriberCount();
}

// ---------------------------------------------------------------------------
// Dev-only one-shot fallback logging
// ---------------------------------------------------------------------------

const loggedFallbacks = new Set<string>();

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface PixelCharacterProps {
  companionId: string;
  state?: CharacterAnimState;
  /** Static rotation frame for 8-way look-around; disables the animation while set. */
  direction?: CharacterDirection | null;
  /** Display BOX size in dp (max). The sprite renders at the largest
   *  pixel-perfect integer scale that fits the box, centered inside it. */
  size?: number;
  /** Cap on the integer scale step k (bench stress scenarios). */
  maxScaleK?: number;
  /** Opt-in extra scale step (e.g. 8 -> the baked x8 set) for hero stages
   *  that need a LARGER pixel-perfect sprite. Omitted by default: every
   *  existing caller keeps the standard ladder (k <= 6) unchanged. */
  upscaleTo?: number;
  /** Frame swaps per second (default 8). */
  fps?: number;
  /** Freeze the animation (screen blurred, off-screen). */
  paused?: boolean;
  /** Solid theme-colored silhouette (locked companions). */
  silhouette?: boolean;
  /** Gentle idle float loop — hero stage only, never grids. */
  floating?: boolean;
  /** Static single frame (grid cards) vs animated loop (hero/detail). */
  animate?: boolean;
  onPress?: () => void;
  /** Fires once when the first frame has actually painted (cold-start metric). */
  onFirstPaint?: () => void;
  // --- Optional playback controls (backward compatible; existing callers
  // that omit them keep the default infinite loop, unchanged) ---

  /** Restrict the active loop to a sub-range of the state's frames, e.g. the
   *  settled sleeping subset (05-08). Applied ONLY when the RESOLVED state
   *  matches `window.state` — manifest fallbacks always play the full list. */
  frameWindow?: FrameWindow | null;
  /** Optional TWO-PHASE sleeping playback (sleep-intro -> sleep-loop). When
   *  set and the RESOLVED state is 'sleeping': with `playIntro` the intro
   *  window's frames play exactly ONCE (frame-counted on the shared ticker,
   *  never a timeout) and the loop window then repeats until wake; without
   *  `playIntro` (persisted sleep / remount) playback starts directly in the
   *  resting loop. Pause/resume preserves the phase and the current frame
   *  position — the introduction never restarts after a background, and a
   *  completed intro always resumes in the resting loop. Manifest fallbacks
   *  never engage it (resolved 'idle' keeps playing untouched). Ignored for
   *  every other state; has no effect on the code-drawn fallback renderer. */
  sleepPlayback?: SleepPlayback | null;
  /** Finite playback: display the resolved frame list `loops` times, then
   *  fire onPlaybackComplete exactly once. Default false (infinite loop). */
  finite?: boolean;
  /** Complete cycles for finite playback (default REACTION_LOOPS = 2). */
  loops?: number;
  /** Playback generation token: bumping it restarts a finite run from frame 0
   *  (latest interaction wins) without changing the state. */
  playbackId?: number;
  /** Fires exactly once per finite playback run, after the final frame of the
   *  final loop has been displayed. Never fires for infinite playback. If the
   *  sprite cannot animate (reduced motion, paused, static, single frame),
   *  completion fires immediately so a reaction can never get stuck. */
  onPlaybackComplete?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Efficient PNG pixel-character renderer with pixel-perfect scaling.
 *
 * Design (chosen by measurement trade-off, see sprite-bench):
 *  - exactly ONE image element per sprite; the frame source is swapped in
 *    place instead of mounting every frame as stacked layers.
 *  - the display size is an integer multiple of the source pixel grid in
 *    PHYSICAL pixels (getPixelPerfectSize), and frames come from the baked
 *    pre-scaled set for that step — never a fractional, smoothed scale.
 *  - all frames of the active state are preloaded/decoded ahead of time
 *    (`preloadCharacterFrames`) so swaps come straight from the memory cache.
 *  - frame stepping runs on ONE shared global ticker that only notifies the
 *    subscribed leaf component — no parent re-renders, no per-frame state in
 *    lists; the leaf re-render at 6-8 fps is a single memoized <Image> swap.
 *  - grids render static frames with no timers at all.
 *  - locked silhouettes are TWO baked masks (1px outer rim behind, solid
 *    fill in front), tinted with the theme tokens — one solid shape, no
 *    outline artifacts, no runtime scaling hacks.
 *
 * Two-phase sleeping playback (`sleepPlayback` prop, optional):
 *  - the sleeping state plays an explicit `sleep-intro` phase (the intro
 *    window's frames — 00-08 — exactly ONCE, frame-counted on the shared
 *    ticker) and then an explicit `sleep-loop` phase (the resting window's
 *    frames — 05-08 — repeating until wake); the 08 -> 05 seam wraps the
 *    progression index onto the LOOP START (`nextSleepFrame`), so the intro
 *    can never replay — one subscription, no second timer, no completion
 *    callback that could go stale;
 *  - `playIntro: false` (persisted sleep, room remount, app restart) begins
 *    directly in the resting loop — the falling-asleep pass is replayed
 *    only by a genuine awake -> sleeping transition;
 *  - pause/resume preserves the phase and the frozen frame: sleep ticks
 *    always ADVANCE, never reset, so backgrounding can never restart the
 *    00-08 pass nor drop a sleeping companion back to idle;
 *  - reduced motion never steps frames: one stable resting-subset frame
 *    (05-08) while asleep, the static idle representation when awake.
 */
function PixelCharacterInner({
  companionId,
  state = 'idle',
  direction = null,
  size = 128,
  maxScaleK,
  upscaleTo,
  fps = 8,
  paused = false,
  silhouette = false,
  floating = false,
  animate = true,
  onPress,
  onFirstPaint,
  frameWindow = null,
  sleepPlayback = null,
  finite = false,
  loops = REACTION_LOOPS,
  playbackId = 0,
  onPlaybackComplete,
  accessibilityLabel,
  style,
}: PixelCharacterProps) {
  const art = CHARACTER_ART[companionId];
  const C = useThemeColors();
  const reduceMotion = useReducedMotion();

  const pp = useMemo(
    () => (art ? getPixelPerfectSize(art.size.w, art.size.h, size, maxScaleK, upscaleTo) : null),
    [art, size, maxScaleK, upscaleTo],
  );
  const set: PixelArtSet = pp?.set ?? 1;

  const resolved = useMemo(() => (art ? resolveCharacterState(companionId, state) : null), [art, companionId, state]);

  // One-shot dev log when a state falls back (e.g. Kodumi has no `surprised`).
  useEffect(() => {
    if (!__DEV__ || !resolved || !resolved.fellBack) return;
    const key = `${companionId}:${state}`;
    if (loggedFallbacks.has(key)) return;
    loggedFallbacks.add(key);
    console.log(
      `[PixelCharacter] ${companionId}: state "${state}" missing on disk, using "${resolved.state}" (manifest fallback)`,
    );
  }, [companionId, state, resolved]);

  // The state actually shown; for state changes we preload the target frames
  // first, then swap — no blank flashes, no decode hitches on rapid taps.
  // Only the frames that will actually DISPLAY are preloaded (the two-phase
  // sleep preloads its intro pass — the resting loop is a subset — or just
  // the resting subset under reduced motion).
  const [shown, setShown] = useState(resolved);
  useEffect(() => {
    if (!resolved || resolved.state === shown?.state) return;
    let alive = true;
    const full = statesInSet(art, set)[resolved.state] ?? [];
    // The sleep target's actually-displayed set: the intro pass on a genuine
    // transition (the resting loop is its subset) — or just the resting
    // subset when the intro will not play (persisted sleep) or cannot
    // (reduced motion: one stable resting frame).
    const sleepWindow =
      sleepPlayback && resolved.state === sleepPlayback.loop.state && resolved.state === sleepPlayback.intro.state
        ? reduceMotion || !sleepPlayback.playIntro
          ? sleepPlayback.loop
          : sleepPlayback.intro
        : null;
    const target = sleepWindow
      ? applyFrameWindow(full, resolved.state, sleepWindow)
      : applyFrameWindow(full, resolved.state, frameWindow);
    void preloadCharacterFrames(target).then(() => {
      if (alive) setShown(resolved);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved, shown?.state, set, reduceMotion, sleepPlayback]);

  // --- Two-phase sleeping playback plan (sleep-intro -> sleep-loop) --------
  // Engages ONLY when the RESOLVED state is 'sleeping' (a manifest fallback
  // such as sleeping -> idle never engages: the fallback list plays intact).
  // The plan is derived from PRIMITIVE props so its identity is stable across
  // unrelated parent re-renders — the ticker subscription never churns.
  const sleepRequested = Boolean(sleepPlayback);
  const sleepPlayIntro = Boolean(sleepPlayback?.playIntro);
  const sleepIntroFrom = sleepPlayback?.intro.from ?? -1;
  const sleepIntroTo = sleepPlayback?.intro.to ?? -1;
  const sleepLoopFrom = sleepPlayback?.loop.from ?? -1;
  const sleepLoopTo = sleepPlayback?.loop.to ?? -1;
  const sleepPlan = useMemo(() => {
    if (!sleepPlayback || !resolved || resolved.state !== 'sleeping') return null;
    if ((shown?.state ?? resolved.state) !== 'sleeping') return null;
    const full = statesInSet(art, set).sleeping ?? [];
    // The intro pass plays only on a genuine awake -> sleeping transition;
    // persisted sleep starts with an empty intro (straight in the loop).
    const intro = sleepPlayback.playIntro ? applyFrameWindow(full, 'sleeping', sleepPlayback.intro) : [];
    const loop = applyFrameWindow(full, 'sleeping', sleepPlayback.loop);
    if (!loop.length || (sleepPlayback.playIntro && !intro.length)) return null;
    return { intro, loop };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleepRequested, sleepPlayIntro, sleepIntroFrom, sleepIntroTo, sleepLoopFrom, sleepLoopTo, resolved, shown?.state, art, set]);

  const frames = useMemo(() => {
    if (!resolved) return [];
    // Two-phase sleep: one progression list — the intro frames first (played
    // once), then the resting loop frames (repeated). The intro -> loop
    // handoff happens INSIDE one ticker subscription via the index mapping
    // below; there is no second timer and no subscription churn at the seam.
    if (sleepPlan) return [...sleepPlan.intro, ...sleepPlan.loop];
    const list = statesInSet(art, set)[shown?.state ?? resolved.state] ?? [];
    return applyFrameWindow(list, shown?.state ?? resolved.state, frameWindow);
  }, [art, set, shown?.state, resolved, frameWindow, sleepPlan]);
  const hasDirection = direction !== null && direction !== undefined;

  // Render-phase frame reset (react.dev "adjusting state when props change"):
  // a NEW animation run (state swap, playback restart, companion switch,
  // window or sleep-mode change) starts from progression frame 0 on its
  // first committed paint — it never inherits a stale index. Idle restarts
  // from its beginning after waking, a genuine wake -> sleep intro opens on
  // sleeping_00, and a persisted sleep opens on sleeping_05.
  const runKey = `${companionId}:${shown?.state ?? ''}:${playbackId}:${
    frameWindow ? `${frameWindow.state}:${frameWindow.from}:${frameWindow.to}` : ''
  }:${sleepRequested ? `${sleepPlayIntro ? 'intro' : 'loop'}:${sleepIntroFrom}-${sleepIntroTo}:${sleepLoopFrom}-${sleepLoopTo}` : ''}`;
  const [prevRunKey, setPrevRunKey] = useState(runKey);
  const [frame, setFrame] = useState(0);
  if (runKey !== prevRunKey) {
    setPrevRunKey(runKey);
    setFrame(0);
  }

  // Preload the active state (+ idle as the default baseline) on mount. For
  // the two-phase sleep only frames that can actually DISPLAY are preloaded:
  // the intro pass (the resting loop is its subset) — or just the resting
  // subset under reduced motion (no frame playback at all).
  useEffect(() => {
    if (!art || !resolved) return;
    const idle = statesInSet(art, set).idle ?? [];
    const displayFrames = sleepPlan
      ? reduceMotion
        ? sleepPlan.loop
        : [...sleepPlan.intro, ...sleepPlan.loop]
      : frames;
    void preloadCharacterFrames([...displayFrames, ...idle]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, resolved?.state, set, sleepPlan, reduceMotion]);

  // Mount accounting + first-paint reset on identity change.
  useEffect(() => {
    mountedCount += 1;
    return () => {
      mountedCount -= 1;
    };
  }, [companionId]);

  const hasPaintedRef = useRef(false);
  useEffect(() => {
    hasPaintedRef.current = false;
  }, [companionId, shown?.state]);

  const handleLoad = useCallback(() => {
    if (!hasPaintedRef.current) {
      hasPaintedRef.current = true;
      onFirstPaint?.();
    }
  }, [onFirstPaint]);

  // Playback completion — kept in a ref so the latest callback always wins
  // and no stale closure can ever resolve an older run.
  const completeRef = useRef(onPlaybackComplete);
  useEffect(() => {
    completeRef.current = onPlaybackComplete;
  }, [onPlaybackComplete]);

  // Frame stepping through the shared ticker. Static grids, silhouettes,
  // direction look-around, paused and reduced-motion sprites never subscribe.
  // Finite runs count DISPLAYED frames of the resolved (and windowed) list:
  // after `loops` complete cycles the completion callback fires exactly once
  // and the run stops — never a third cycle.
  //
  // The two-phase sleep cycle is INFINITE and lives inside ONE subscription:
  // every tick advances the progression index through the concatenated
  // [intro..., loop...] list; the intro -> loop handoff is pure index
  // arithmetic at the seam (see `source`), so there is no second timer, no
  // completion callback, and no subscription churn when the phase flips.
  // Waking (state leaves 'sleeping') tears the subscription down — there is
  // never a pending intro-to-loop callback left behind.
  const animating = Boolean(art && resolved && animate && !hasDirection && !paused && !silhouette && !reduceMotion && frames.length > 1);
  useEffect(() => {
    if (!animating) return;
    const count = frames.length;
    const sleepCycle = sleepPlan !== null;
    // Finite runs (reactions) end by frame count; the sleep cycle ends only
    // at wake, which unmounts this subscription.
    const total = finite && !sleepCycle ? count * Math.max(1, loops) : Number.POSITIVE_INFINITY;
    let first = true;
    let displayed = 0;
    let finished = false;
    // Two-phase sleep wrap target: the START of the resting loop (index ===
    // intro length), never 0 — after the one-pass intro hands off at frame
    // 08, playback continues 05-08 forever and frames 00-04 cannot reappear.
    // With no intro (persisted sleep) the wrap target is 0, which IS the
    // loop start. `nextSleepFrame` is the shared, tool-tested contract.
    const sleepWrapTo = sleepPlan ? sleepPlan.intro.length : 0;
    return subscribeSpriteTicker(fps, () => {
      if (finished) return;
      if (first) {
        first = false;
        if (sleepCycle) {
          // The render-phase reset already painted progression frame 0
          // (sleeping_00 on a genuine wake -> sleep intro, sleeping_05 for
          // a persisted sleep). EVERY sleep tick — fresh or resumed-from-
          // pause — advances the preserved position; the intro therefore
          // never restarts when the tab regains focus or the app resumes.
          setFrame((current) => nextSleepFrame(current, count, sleepWrapTo));
        } else {
          displayed = 1;
          setFrame(0);
        }
      } else {
        if (!sleepCycle) displayed += 1;
        if (sleepCycle) {
          setFrame((current) => nextSleepFrame(current, count, sleepWrapTo));
        } else {
          setFrame((current) => (current + 1) % count);
        }
      }
      if (displayed >= total) {
        finished = true;
        completeRef.current?.();
      }
    });
  }, [animating, fps, frames.length, shown?.state, finite, loops, playbackId, sleepPlan]);

  // Finite playback that cannot animate RIGHT NOW (reduced motion, paused,
  // static direction pose, silhouette, single-frame state) completes
  // immediately — a reaction must never get stuck just because the shared
  // ticker is not running. The once-per-run guard keeps the callback to a
  // single fire even when the effect re-runs within the same run (e.g. the
  // preloaded state swap changing `shown`); the parent transitions to idle.
  const completedRunRef = useRef<string | null>(null);
  useEffect(() => {
    if (!finite || animating) return;
    const runKey = `${playbackId}:${shown?.state ?? ''}`;
    if (completedRunRef.current === runKey) return;
    completedRunRef.current = runKey;
    completeRef.current?.();
  }, [finite, animating, playbackId, shown?.state]);

  // --- Explicit sleeping playback phase -------------------------------------
  // sleep-intro | sleep-loop, derived from the ACTUAL frame progression on
  // the shared ticker (never from a timeout): the phase is 'sleep-intro'
  // while the one-pass introduction is still playing and flips to
  // 'sleep-loop' exactly when the intro's frame sequence has completed.
  const sleepPhase: SleepPlaybackPhase | null = sleepPlan ? sleepPhaseForFrame(frame, sleepPlan.intro.length) : null;
  const loggedSleepPhaseRef = useRef<SleepPlaybackPhase | null>(null);
  useEffect(() => {
    if (!__DEV__ || !sleepPhase) return;
    if (loggedSleepPhaseRef.current === sleepPhase) return;
    const from = loggedSleepPhaseRef.current;
    loggedSleepPhaseRef.current = sleepPhase;
    console.log(
      `[PixelCharacter] ${companionId}: sleep ${from ?? 'none'} -> ${sleepPhase} at progression frame ${frame}` +
        (sleepPlan ? ` (intro ${sleepPlan.intro.length}f, loop ${sleepPlan.loop.length}f, playIntro ${sleepPlayIntro})` : ''),
    );
  }, [sleepPhase, sleepPlan, sleepPlayIntro, companionId, frame]);

  // Pick the source for the current visual mode. All manifest entries are
  // static require() numbers (Metro-compatible), which expo-image accepts.
  const source: number | null = useMemo(() => {
    if (!art) return null;
    const rotations = rotationsInSet(art, set);
    if (hasDirection) {
      return (rotations[direction as CharacterDirection] ?? rotations.south ?? frames[0] ?? null) as number | null;
    }
    if (sleepPlan) {
      const introLen = sleepPlan.intro.length;
      const loopLen = sleepPlan.loop.length || 1;
      const idx = frame < introLen ? frame : introLen + ((frame - introLen) % loopLen);
      // Reduced motion skips animated frame playback entirely: one stable
      // frame from the resting subset (05-08) — never an intro frame.
      if (!animating && reduceMotion) {
        return (sleepPlan.loop[0] ?? null) as number | null;
      }
      // Paused (tab blurred / backgrounded): freeze on the CURRENT
      // progression frame — phase and position survive the blur, so the
      // intro resumes where it stopped instead of restarting.
      return (frames[Math.min(idx, frames.length - 1)] ?? null) as number | null;
    }
    if (!animating && !animate) {
      // Static single frame (grid cards): canonical front view.
      return (rotations.south ?? frames[0] ?? null) as number | null;
    }
    if (!frames.length) return null;
    return frames[frame % frames.length] as number;
  }, [art, set, hasDirection, direction, animating, animate, frames, frame, sleepPlan, reduceMotion]);

  // Idle float (UI thread only, hero stage).
  const floatY = useSharedValue(0);
  useEffect(() => {
    if (!floating || reduceMotion || paused || hasDirection || silhouette) {
      cancelAnimation(floatY);
      floatY.value = withTiming(0, { duration: 150 });
      return;
    }
    floatY.value = withRepeat(
      withTiming(-Math.max(3, Math.round(size * 0.03)), {
        duration: 1300,
        easing: Easing.inOut(Easing.quad),
        reduceMotion: ReduceMotion.System,
      }),
      -1,
      true,
    );
    return () => cancelAnimation(floatY);
  }, [floating, reduceMotion, paused, hasDirection, silhouette, size, floatY]);

  const motion = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
  }));

  const silhouetteSource = useMemo(() => {
    if (!art || !silhouette) return null;
    const masks = maskInSet(art, 'solid', set);
    if (hasDirection) {
      return (masks.rotations[direction as CharacterDirection] ?? masks.rotations.south ?? masks.idle ?? null) as number | null;
    }
    return (masks.idle ?? masks.rotations.south ?? null) as number | null;
  }, [art, silhouette, set, hasDirection, direction]);

  const rimSource = useMemo(() => {
    if (!art || !silhouette) return null;
    const masks = maskInSet(art, 'rim', set);
    if (hasDirection) {
      return (masks.rotations[direction as CharacterDirection] ?? masks.rotations.south ?? masks.idle ?? null) as number | null;
    }
    return (masks.idle ?? masks.rotations.south ?? null) as number | null;
  }, [art, silhouette, set, hasDirection, direction]);

  if (!art || !pp || !resolved) {
    if (__DEV__ && !art) {
      console.log(`[PixelCharacter] no PNG art for "${companionId}" — caller must fall back to PixelCompanion`);
    }
    return null;
  }

  const exactStyle = { width: pp.widthDp, height: pp.heightDp };
  const imageProps = {
    cachePolicy: 'memory' as const,
    transition: 0,
    onLoad: handleLoad,
  };

  const body = (
    <Animated.View style={[exactStyle, motion]}>
      {silhouette ? (
        <View style={exactStyle}>
          {rimSource ? (
            <Image
              source={rimSource}
              style={[StyleSheet.absoluteFill, exactStyle]}
              contentFit="fill"
              cachePolicy="memory"
              transition={0}
              recyclingKey={`rim:${companionId}`}
              tintColor={C.silhouetteRim}
            />
          ) : null}
          {silhouetteSource ? (
            <Image
              source={silhouetteSource}
              style={[StyleSheet.absoluteFill, exactStyle]}
              contentFit="fill"
              cachePolicy="memory"
              transition={0}
              onLoad={handleLoad}
              recyclingKey={`sil:${companionId}`}
              tintColor={C.silhouette}
            />
          ) : null}
        </View>
      ) : source ? (
        <Image
          source={source}
          style={exactStyle}
          contentFit="fill"
          {...imageProps}
          recyclingKey={`char:${companionId}`}
        />
      ) : null}
    </Animated.View>
  );

  if (!onPress) return <View style={style}>{body}</View>;

  return (
    <Pressable onPress={onPress} accessibilityRole="imagebutton" accessibilityLabel={accessibilityLabel ?? `${companionId} companion`} style={style}>
      {body}
    </Pressable>
  );
}

/**
 * Memoized leaf: re-renders only itself on frame swaps (8 fps), never its
 * parents. Grids use `animate={false}` and cost one static image.
 *
 * Playback contract (see features/companions/characterPlayback.ts):
 *  - default (no playback props): infinite loop of the resolved state — the
 *    behavior every existing screen relies on;
 *  - `finite` + `onPlaybackComplete`: plays the resolved frame list exactly
 *    `loops` (2) times, counted from the ACTUAL frames, then fires once;
 *  - `frameWindow`: loops a sub-range only when the resolved state matches,
 *    leaving manifest fallbacks untouched;
 *  - `sleepPlayback`: two-phase sleeping playback — the intro window's
 *    frames play ONCE (sleep-intro), then the resting window repeats until
 *    wake (sleep-loop); persisted sleep (`playIntro: false`) starts in the
 *    resting loop; pause/resume preserves phase and frame position;
 *  - `playbackId`: latest interaction wins — a bump restarts the run from
 *    frame 0 and the previous subscription is torn down by effect cleanup.
 */
export const PixelCharacter = memo(PixelCharacterInner);

// Convenience re-export so screens can compute memory estimates without
// importing the manifest directly. scale=1 (default) is the base canvas set.
export function getTotalCharacterMemoryEstimate(scale: 1 | 4 | 6 | 8 = 1): number {
  return Object.values(CHARACTER_ART).reduce((total, art) => {
    const frames = Object.values(art.states).reduce((n, list) => n + (list?.length ?? 0), 0) + 8;
    const bytesPerFrame = scale === 1 ? art.bytesPerFrameDecoded : (art.bytesPerFrameDecodedScaled[scale] ?? art.bytesPerFrameDecoded);
    return total + frames * bytesPerFrame;
  }, 0);
}
