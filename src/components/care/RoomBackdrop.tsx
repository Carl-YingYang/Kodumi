/**
 * RoomBackdrop: the care room's scenery.
 *
 * Base environment layer: the room art — assets/room/day.png and night.png
 * (1024x1536-ish, 2:3 portrait) — BOTH mounted and stacked, same size,
 * contentFit="cover", bottom-center anchored, never stretched. An opaque
 * themed color sits BENEATH the art so unusual aspect ratios never flash
 * through (on wider windows the cover crop trims the sides; on taller ones
 * it trims top/bottom — the central floor region stays clear either way and
 * the companion remains the focal point).
 *
 * CONTINUOUS day/night (Phase: "day and night that actually alternates"):
 * the night image's OPACITY is a reanimated shared value driven by the pure
 * `nightFactor` (features/care/dayNight.ts — smoothstep transitions, no
 * binary buckets). The value re-evaluates on mount, on screen focus, on
 * AppState becoming active, and every 60s while focused; changes animate
 * with withTiming (~1.5s) — under reduced motion it snaps. No per-frame
 * React state: all three animated values (night opacity + the two tint
 * alphas) live on the UI thread as shared values; the component holds no
 * sky state at all. The dev-only override (care-debug's "Force time of
 * day") re-evaluates instantly.
 *
 * Dawn/dusk tint: a subtle warm (dusk) or cool (dawn) overlay whose alpha
 * peaks at the middle of a transition (duskStrength/dawnStrength) — theme
 * tokens, always below 0.12 so the art stays the hero.
 *
 * The lights-off sleep overlay is INDEPENDENT of this layer (the room's own
 * dim view sits above and only engages while care.sleeping).
 *
 * Depth accents (kept from the drawn room where they still harmonize): the
 * soft light pool, rug + under-shadow, potted plant and toy blocks stay
 * edge-anchored so the middle of the room reads open.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { AppState, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import {
  dawnStrength,
  duskStrength,
  getDayNightOverride,
  nightFactorFromHours,
  SKY_TINT_MAX_ALPHA,
  subscribeDayNightOverride,
} from '@/features/care/dayNight';

const ROOM_DAY = require('../../../assets/room/day.png');
const ROOM_NIGHT = require('../../../assets/room/night.png');

/** Crossfade duration between two computed factors (ms). */
const SKY_FADE_MS = 1500;

export function RoomBackdrop() {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const reducedMotion = useReducedMotion();
  const isFocused = useIsFocused();

  // Night-art opacity + dawn/dusk tint alphas live on shared values (UI
  // thread). Initial 0: the first effect pass applies the REAL sky (a soft
  // fade-in on mount; a snap under reduced motion). No React state at all.
  const nightOpacity = useSharedValue(0);
  const duskTintAlpha = useSharedValue(0);
  const dawnTintAlpha = useSharedValue(0);

  const applySky = useCallback(() => {
    const override = getDayNightOverride();
    const hour =
      override !== null
        ? override
        : (() => {
            const d = new Date();
            return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 + d.getMilliseconds() / 3_600_000;
          })();
    const factor = nightFactorFromHours(hour);
    const warm = duskStrength(hour) * SKY_TINT_MAX_ALPHA;
    const cool = dawnStrength(hour) * SKY_TINT_MAX_ALPHA;

    const motion = { reduceMotion: ReduceMotion.System };
    // eslint-disable-next-line react-hooks/immutability -- shared value write (reanimated API)
    nightOpacity.value = reducedMotion ? factor : withTiming(factor, { duration: SKY_FADE_MS, easing: Easing.inOut(Easing.quad), ...motion });
    // eslint-disable-next-line react-hooks/immutability -- shared value write (reanimated API)
    duskTintAlpha.value = reducedMotion ? warm : withTiming(warm, { duration: 900, easing: Easing.inOut(Easing.quad), ...motion });
    // eslint-disable-next-line react-hooks/immutability -- shared value write (reanimated API)
    dawnTintAlpha.value = reducedMotion ? cool : withTiming(cool, { duration: 900, easing: Easing.inOut(Easing.quad), ...motion });
  }, [nightOpacity, duskTintAlpha, dawnTintAlpha, reducedMotion]);

  // Re-evaluate: on mount, on focus changes, when the app returns to the
  // foreground, on the dev override, and every 60s while focused.
  useEffect(() => {
    const unsub = subscribeDayNightOverride(applySky);
    return unsub;
  }, [applySky]);

  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setAppActive(state === 'active');
      if (state === 'active') applySky();
    });
    return () => sub.remove();
  }, [applySky]);

  useEffect(() => {
    applySky();
    if (!isFocused) return undefined;
    const timer = setInterval(applySky, 60_000);
    return () => clearInterval(timer);
  }, [isFocused, appActive, applySky]);

  // Both room variants are MOUNTED (the night one at opacity 0), which is
  // the preload itself: expo-image decodes both on mount and caches them,
  // so the very first crossfade has both frames ready. No Image.prefetch:
  // on native, require() yields an asset module id, not a URI string, so
  // prefetch (a URL-only API) would reject on device.

  const nightStyle = useAnimatedStyle(() => ({ opacity: nightOpacity.value }));
  const duskStyle = useAnimatedStyle(() => ({ opacity: duskTintAlpha.value }));
  const dawnStyle = useAnimatedStyle(() => ({ opacity: dawnTintAlpha.value }));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Opaque fallback beneath the cover art (unusual aspect ratios /
          first decode): a themed color that matches the artwork's mood. */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: C.silhouette }]} />
      {/* Day room (base) + night room stacked above it; BOTH always mounted
          so the crossfade is instant. Cover + bottom-center anchor, never
          stretched. No expo-image `transition` — the opacity IS the fade. */}
      <Image source={ROOM_DAY} contentFit="cover" contentPosition="bottom" style={styles.photo} accessible={false} />
      {/* Animated.View wrapper: reanimated's Animated.Image proxies RN's
          Image, not expo-image — so the night art's opacity animates on the
          wrapper while expo-image keeps its full prop set inside. */}
      <Animated.View style={[styles.photo, nightStyle]} accessible={false} importantForAccessibility="no-hide-descendants">
        <Image source={ROOM_NIGHT} contentFit="cover" contentPosition="bottom" style={styles.photoInner} accessible={false} />
      </Animated.View>

      {/* Dawn (cool) + dusk (warm) tints — theme tokens, alpha animated by
          the shared values; both are 0 outside their transition window. */}
      <Animated.View style={[StyleSheet.absoluteFill, duskStyle, { backgroundColor: C.gold }]} />
      <Animated.View style={[StyleSheet.absoluteFill, dawnStyle, { backgroundColor: C.secondaryBlue }]} />

      {/* --- Kept depth accents (tuned for the photographic backdrop) ------- */}
      {/* Soft light pool framing the companion (static, very low contrast). */}
      <View style={[styles.lightPool, { backgroundColor: C.surface }]} />
      {/* Rug + under-shadow: grounds the companion on the photo's floor. */}
      <View style={[styles.rugShadow, { backgroundColor: C.shadow }]} />
      <View style={[styles.rug, { backgroundColor: C.mint, borderColor: C.outline }]}>
        <View style={[styles.rugInner, { borderColor: C.surface }]} />
        <View style={[styles.rugCore, { backgroundColor: C.surface }]} />
      </View>
      {/* Potted plant, right edge */}
      <View style={styles.props}>
        <View style={[styles.leaf, { backgroundColor: C.mint, borderColor: C.outline }, styles.leafA]} />
        <View style={[styles.leaf, { backgroundColor: C.mint, borderColor: C.outline }, styles.leafB]} />
        <View style={[styles.leaf, { backgroundColor: C.mint, borderColor: C.outline }, styles.leafC]} />
        <View style={[styles.pot, { backgroundColor: C.coral, borderColor: C.outline }]} />
      </View>
      {/* Toy blocks, left edge */}
      <View style={styles.blocks}>
        <View style={[styles.block, { backgroundColor: C.yellow, borderColor: C.outline }, styles.blockA]} />
        <View style={[styles.block, { backgroundColor: C.mint, borderColor: C.outline }, styles.blockB]} />
        <View style={[styles.block, { backgroundColor: C.coral, borderColor: C.outline }, styles.blockC]} />
      </View>
    </View>
  );
}

const makeStyles = (_C: Palette) =>
  StyleSheet.create({
    photo: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    photoInner: {
      width: '100%',
      height: '100%',
      // Opaque fallback color directly on the image too (expo-image shows it
      // while the first decode lands).
      backgroundColor: '#e8e2d4',
    },
    lightPool: {
      position: 'absolute',
      top: '17%',
      left: '50%',
      marginLeft: '-34%',
      width: '68%',
      aspectRatio: 1.15,
      borderRadius: 9999,
      opacity: 0.16,
    },
    props: {
      position: 'absolute',
      bottom: '33%',
      right: 30,
      width: 60,
      height: 78,
      opacity: 0.92,
    },
    leaf: {
      position: 'absolute',
      width: 24,
      height: 24,
      borderRadius: 999,
      borderWidth: 2.5,
    },
    leafA: { top: 4, left: 18 },
    leafB: { top: 17, left: 4 },
    leafC: { top: 17, left: 32 },
    pot: {
      position: 'absolute',
      bottom: 0,
      left: 11,
      width: 38,
      height: 32,
      borderBottomLeftRadius: 8,
      borderBottomRightRadius: 8,
      borderTopLeftRadius: 4,
      borderTopRightRadius: 4,
      borderWidth: 2.5,
    },
    blocks: {
      position: 'absolute',
      bottom: '13%',
      left: 18,
      width: 78,
      height: 62,
      opacity: 0.92,
    },
    block: {
      position: 'absolute',
      borderRadius: 7,
      borderWidth: 2.5,
    },
    blockA: { bottom: 0, left: 0, width: 30, height: 30 },
    blockB: { bottom: 0, left: 32, width: 26, height: 26 },
    blockC: { bottom: 28, left: 8, width: 24, height: 24 },
    rugShadow: {
      position: 'absolute',
      bottom: '5.5%',
      alignSelf: 'center',
      width: '68%',
      maxWidth: 340,
      height: 78,
      borderRadius: 9999,
      opacity: 0.14,
    },
    rug: {
      position: 'absolute',
      bottom: '7%',
      alignSelf: 'center',
      width: '64%',
      maxWidth: 320,
      height: 72,
      borderRadius: 9999,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: 0.88,
    },
    rugInner: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      borderRadius: 9999,
      borderWidth: 2,
      opacity: 0.6,
    },
    rugCore: {
      width: '42%',
      height: 22,
      borderRadius: 9999,
      opacity: 0.5,
    },
  });
