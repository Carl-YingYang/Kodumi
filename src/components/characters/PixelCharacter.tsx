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
 */
function PixelCharacterInner({
  companionId,
  state = 'idle',
  direction = null,
  size = 128,
  maxScaleK,
  fps = 8,
  paused = false,
  silhouette = false,
  floating = false,
  animate = true,
  onPress,
  onFirstPaint,
  accessibilityLabel,
  style,
}: PixelCharacterProps) {
  const art = CHARACTER_ART[companionId];
  const C = useThemeColors();
  const reduceMotion = useReducedMotion();

  const pp = useMemo(
    () => (art ? getPixelPerfectSize(art.size.w, art.size.h, size, maxScaleK) : null),
    [art, size, maxScaleK],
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
  const [shown, setShown] = useState(resolved);
  useEffect(() => {
    if (!resolved || resolved.state === shown?.state) return;
    let alive = true;
    void preloadCharacterFrames(statesInSet(art, set)[resolved.state] ?? []).then(() => {
      if (alive) setShown(resolved);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved, shown?.state, set]);

  const frames = useMemo(() => {
    if (!resolved) return [];
    return statesInSet(art, set)[shown?.state ?? resolved.state] ?? [];
  }, [art, set, shown?.state, resolved]);
  const hasDirection = direction !== null && direction !== undefined;

  // Preload the active state (+ idle as the default baseline) on mount.
  useEffect(() => {
    if (!art || !resolved) return;
    const idle = statesInSet(art, set).idle ?? [];
    void preloadCharacterFrames([...frames, ...idle]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, resolved?.state, set]);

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

  // Frame stepping through the shared ticker. Static grids, silhouettes,
  // direction look-around, paused and reduced-motion sprites never subscribe.
  const [frame, setFrame] = useState(0);
  const animating = Boolean(art && resolved && animate && !hasDirection && !paused && !silhouette && !reduceMotion && frames.length > 1);
  useEffect(() => {
    if (!animating) return;
    const count = frames.length;
    // The first tick resets to frame 0 (setState inside the subscription
    // callback, not in the effect body); afterwards the loop advances.
    let first = true;
    return subscribeSpriteTicker(fps, () => {
      if (first) {
        first = false;
        setFrame(0);
        return;
      }
      setFrame((current) => (current + 1) % count);
    });
  }, [animating, fps, frames.length, shown?.state]);

  // Pick the source for the current visual mode. All manifest entries are
  // static require() numbers (Metro-compatible), which expo-image accepts.
  const source: number | null = useMemo(() => {
    if (!art) return null;
    const rotations = rotationsInSet(art, set);
    if (hasDirection) {
      return (rotations[direction as CharacterDirection] ?? rotations.south ?? frames[0] ?? null) as number | null;
    }
    if (!animating && !animate) {
      // Static single frame (grid cards): canonical front view.
      return (rotations.south ?? frames[0] ?? null) as number | null;
    }
    if (!frames.length) return null;
    return frames[frame % frames.length] as number;
  }, [art, set, hasDirection, direction, animating, animate, frames, frame]);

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
 */
export const PixelCharacter = memo(PixelCharacterInner);

// Convenience re-export so screens can compute memory estimates without
// importing the manifest directly. scale=1 (default) is the base canvas set.
export function getTotalCharacterMemoryEstimate(scale: 1 | 4 | 6 = 1): number {
  return Object.values(CHARACTER_ART).reduce((total, art) => {
    const frames = Object.values(art.states).reduce((n, list) => n + (list?.length ?? 0), 0) + 8;
    const bytesPerFrame = scale === 1 ? art.bytesPerFrameDecoded : (art.bytesPerFrameDecodedScaled[scale] ?? art.bytesPerFrameDecoded);
    return total + frames * bytesPerFrame;
  }, 0);
}
