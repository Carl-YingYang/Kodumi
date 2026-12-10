/**
 * RoomBackdrop: the care room's scenery.
 *
 * Base environment layer (Part D1): the room art — assets/room/day.png and
 * night.png (1024x1536-ish, 2:3 portrait) — shown through expo-image with
 * contentFit="cover", centered, NEVER stretched. An opaque themed color sits
 * BENEATH the photo so unusual aspect ratios never flash through (on much
 * wider windows the cover crop trims the sides; on much taller ones it trims
 * top/bottom — the central floor region stays clear either way and the
 * companion remains the focal point).
 *
 * Local-time switching (PRESERVED): skyBucketForHour re-checks the device
 * clock on a slow 60s interval and only commits state when the bucket
 * actually changes. The night bucket swaps in night.png; expo-image's
 * built-in `transition` crossfades the swap (320ms; 0 under reduced motion).
 * Only the ACTIVE variant is mounted — no duplicate room variants are loaded
 * simultaneously — and expo-image's default disk/memory cache makes the
 * first swap the only slow one. No new continuous animations: the layer is
 * static between bucket changes.
 *
 * Depth accents (from the 796afb3 drawn room, kept ONLY where they still
 * harmonize over the photographic backdrop): the soft light pool keeps the
 * center bright so the companion pops; the rug + under-shadow ground the
 * companion on the photographic floor; the potted plant and toy blocks stay
 * edge-anchored so the middle of the room reads open. The drawn wall,
 * wainscot/baseboard, floor boards, window (+ sky/orb/clouds/stars) and
 * gallery frames were REMOVED — they duplicated and fought the backdrop
 * photograph. Colors/opacity tuned so the kept accents blend over the art.
 */
import { useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export type SkyBucket = 'night' | 'dawn' | 'day' | 'dusk';

/** Real local time -> sky bucket (cheap; callers re-check on a slow interval). */
export function skyBucketForHour(hour: number): SkyBucket {
  if (hour >= 6 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

const ROOM_DAY = require('../../../assets/room/day.png');
const ROOM_NIGHT = require('../../../assets/room/night.png');

export function RoomBackdrop() {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const reducedMotion = useReducedMotion();
  // Sky bucket follows the device clock; re-checked on a slow interval and
  // only committed to state when the bucket actually changes (preserved).
  const [bucket, setBucket] = useState<SkyBucket>(() => skyBucketForHour(new Date().getHours()));

  useEffect(() => {
    const timer = setInterval(() => {
      const next = skyBucketForHour(new Date().getHours());
      setBucket((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const isNight = bucket === 'night';

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Opaque fallback beneath the cover art (unusual aspect ratios /
          first decode): a themed color that matches each artwork's mood. */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: isNight ? C.silhouette : C.secondaryBlue }]} />
      {/* Photographic room: cover + centered, never stretched. Crossfades on
          the day <-> night swap (0ms under reduced motion). */}
      <Image
        source={isNight ? ROOM_NIGHT : ROOM_DAY}
        contentFit="cover"
        transition={reducedMotion ? 0 : 320}
        style={styles.photo}
        accessible={false}
      />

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
