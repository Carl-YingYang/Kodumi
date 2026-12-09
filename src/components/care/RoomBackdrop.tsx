/**
 * RoomBackdrop: the care room's scenery, drawn ENTIRELY in code with theme
 * tokens (no new image assets, no new dependencies, zero continuous
 * animation — static by design, only the sky bucket changes on a slow
 * interval).
 *
 * Layered for depth (back -> front):
 *  1. Wall + ceiling wash, soft light pool behind the companion (keeps the
 *     companion the clear focal point), wainscot paneling + baseboard.
 *  2. Floor boards with a soft junction shadow so the wall reads as farther
 *     away; rug with an under-shadow so it sits ON the floor.
 *  3. Middle-ground props: a bigger window (sky follows real local time:
 *     night/dawn/day/dusk) with a sill and a soft outer glow, a two-frame
 *     gallery cluster, a potted plant and a small stack of toy blocks —
 *     everything anchored to the room edges so the center stays clear for
 *     the companion on every screen size.
 *
 * Kodumi style: thick dark outlines, rounded shapes, pastel palette.
 */
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RADIUS, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export type SkyBucket = 'night' | 'dawn' | 'day' | 'dusk';

/** Real local time -> sky bucket (cheap; callers re-check on a slow interval). */
export function skyBucketForHour(hour: number): SkyBucket {
  if (hour >= 6 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

/** Sky + celestial colors per bucket from theme tokens (light/dark aware). */
function skyColors(bucket: SkyBucket, C: Palette): { sky: string; orb: string } {
  switch (bucket) {
    case 'day':
      return { sky: C.secondaryBlue, orb: C.yellow };
    case 'dawn':
    case 'dusk':
      return { sky: C.yellow, orb: C.coral };
    case 'night':
      return { sky: C.navy, orb: C.lavender };
  }
}

export function RoomBackdrop() {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  // Sky bucket follows the device clock; re-checked on a slow interval and
  // only committed to state when the bucket actually changes.
  const [bucket, setBucket] = useState<SkyBucket>(() => skyBucketForHour(new Date().getHours()));

  useEffect(() => {
    const timer = setInterval(() => {
      const next = skyBucketForHour(new Date().getHours());
      setBucket((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const { sky, orb } = skyColors(bucket, C);
  const isNight = bucket === 'night';

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* --- Ground: wall + paneling + floor ------------------------------- */}
      <View style={[styles.wall, { backgroundColor: C.inkbitSoft }]} />
      {/* Soft light pool framing the companion (static, very low contrast). */}
      <View style={[styles.lightPool, { backgroundColor: C.surface }]} />
      {/* Wainscot paneling band + baseboard at the wall/floor junction. */}
      <View style={[styles.wainscot, { backgroundColor: C.surface, borderTopColor: C.outline, borderBottomColor: C.outline }]} />
      <View style={[styles.baseboard, { backgroundColor: C.shadow }]} />
      {/* Floor */}
      <View style={[styles.floor, { backgroundColor: C.yellow, borderTopColor: C.outline }]}>
        {/* Junction shadow: the wall reads as standing behind the floor. */}
        <View style={[styles.junctionShadow, { backgroundColor: C.shadow }]} />
        {/* Floor boards */}
        <View style={[styles.boardLine, { backgroundColor: C.shadow, top: '38%' }]} />
        <View style={[styles.boardLine, { backgroundColor: C.shadow, top: '72%' }]} />
      </View>

      {/* --- Window with sill, glow, sky, weather -------------------------- */}
      <View style={[styles.windowGlow, { backgroundColor: C.surface }]} />
      <View style={[styles.window, { backgroundColor: sky, borderColor: C.outline }]}>
        {/* Sun or moon */}
        <View style={[styles.orb, { backgroundColor: orb, borderColor: C.outline }, isNight ? styles.moon : null]} />
        {/* Clouds by day, stars by night */}
        {isNight ? (
          <>
            <View style={[styles.star, { backgroundColor: C.surface }, styles.starA]} />
            <View style={[styles.star, { backgroundColor: C.surface }, styles.starB]} />
            <View style={[styles.star, { backgroundColor: C.surface }, styles.starC]} />
            <View style={[styles.star, { backgroundColor: C.surface }, styles.starD]} />
          </>
        ) : (
          <>
            <View style={[styles.cloud, { backgroundColor: C.surface, borderColor: C.outline }]} />
            <View style={[styles.cloudSmall, { backgroundColor: C.surface, borderColor: C.outline }]} />
          </>
        )}
        {/* Mullions */}
        <View style={[styles.mullionH, { backgroundColor: C.outline }]} />
        <View style={[styles.mullionV, { backgroundColor: C.outline }]} />
      </View>
      <View style={[styles.sill, { backgroundColor: C.surface, borderColor: C.outline }]} />

      {/* --- Wall gallery: two frames --------------------------------------- */}
      <View style={[styles.frame, { backgroundColor: C.surface, borderColor: C.outline }]}>
        <View style={[styles.frameArt, { backgroundColor: C.mint }]} />
      </View>
      <View style={[styles.frameSmall, { backgroundColor: C.surface, borderColor: C.outline }]}>
        <View style={[styles.frameArtSmall, { backgroundColor: C.coral }]} />
      </View>

      {/* --- Floor props (edges only; center stays clear) ------------------- */}
      {/* Potted plant, right */}
      <View style={styles.plant}>
        <View style={[styles.leaf, { backgroundColor: C.mint, borderColor: C.outline }, styles.leafA]} />
        <View style={[styles.leaf, { backgroundColor: C.mint, borderColor: C.outline }, styles.leafB]} />
        <View style={[styles.leaf, { backgroundColor: C.mint, borderColor: C.outline }, styles.leafC]} />
        <View style={[styles.pot, { backgroundColor: C.coral, borderColor: C.outline }]} />
      </View>
      {/* Toy blocks, left */}
      <View style={styles.blocks}>
        <View style={[styles.block, { backgroundColor: C.yellow, borderColor: C.outline }, styles.blockA]} />
        <View style={[styles.block, { backgroundColor: C.mint, borderColor: C.outline }, styles.blockB]} />
        <View style={[styles.block, { backgroundColor: C.coral, borderColor: C.outline }, styles.blockC]} />
      </View>

      {/* --- Rug (front layer, sits on the floor via its under-shadow) ------ */}
      <View style={[styles.rugShadow, { backgroundColor: C.shadow }]} />
      <View style={[styles.rug, { backgroundColor: C.mint, borderColor: C.outline }]}>
        <View style={[styles.rugInner, { borderColor: C.surface }]} />
        <View style={[styles.rugCore, { backgroundColor: C.surface }]} />
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wall: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: '58%',
    },
    lightPool: {
      position: 'absolute',
      top: '17%',
      left: '50%',
      marginLeft: '-34%',
      width: '68%',
      aspectRatio: 1.15,
      borderRadius: 9999,
      opacity: 0.22,
    },
    wainscot: {
      position: 'absolute',
      top: '58%',
      left: 0,
      right: 0,
      height: 12,
      borderTopWidth: 2.5,
      borderBottomWidth: 2,
    },
    baseboard: {
      position: 'absolute',
      top: '58%',
      marginTop: 14,
      left: 0,
      right: 0,
      height: 4,
      opacity: 0.28,
    },
    floor: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: '42%',
      borderTopWidth: 2.5,
      overflow: 'hidden',
    },
    junctionShadow: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 10,
      opacity: 0.16,
    },
    boardLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 2,
      opacity: 0.55,
    },
    windowGlow: {
      position: 'absolute',
      top: '9.5%',
      left: 14,
      width: 132,
      height: 150,
      borderRadius: RADIUS.xl,
      opacity: 0.3,
    },
    window: {
      position: 'absolute',
      top: '12%',
      left: 22,
      width: 108,
      height: 122,
      borderRadius: RADIUS.lg,
      borderWidth: 2.5,
      overflow: 'hidden',
    },
    sill: {
      position: 'absolute',
      top: '12%',
      marginTop: 124,
      left: 14,
      width: 124,
      height: 9,
      borderRadius: RADIUS.sm,
      borderWidth: 2,
    },
    orb: {
      position: 'absolute',
      top: 18,
      right: 18,
      width: 32,
      height: 32,
      borderRadius: 999,
      borderWidth: 2.5,
    },
    moon: {
      // Slightly smaller so the night orb reads as a moon.
      width: 26,
      height: 26,
      top: 22,
      right: 20,
    },
    cloud: {
      position: 'absolute',
      top: 30,
      left: 10,
      width: 44,
      height: 15,
      borderRadius: 999,
      borderWidth: 2,
      opacity: 0.9,
    },
    cloudSmall: {
      position: 'absolute',
      top: 54,
      left: 36,
      width: 28,
      height: 11,
      borderRadius: 999,
      borderWidth: 2,
      opacity: 0.75,
    },
    star: {
      position: 'absolute',
      width: 5,
      height: 5,
      borderRadius: 999,
      opacity: 0.85,
    },
    starA: { top: 22, left: 14 },
    starB: { top: 48, left: 36 },
    starC: { top: 78, left: 22 },
    starD: { top: 62, left: 68, width: 4, height: 4 },
    mullionH: {
      position: 'absolute',
      top: '50%',
      left: 0,
      right: 0,
      height: 2.5,
    },
    mullionV: {
      position: 'absolute',
      left: '50%',
      top: 0,
      bottom: 0,
      width: 2.5,
    },
    frame: {
      position: 'absolute',
      top: '15%',
      right: 24,
      width: 56,
      height: 66,
      borderRadius: RADIUS.sm,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    frameArt: {
      width: 34,
      height: 40,
      borderRadius: 6,
    },
    frameSmall: {
      position: 'absolute',
      top: '25.5%',
      right: 88,
      width: 38,
      height: 44,
      borderRadius: RADIUS.sm,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    frameArtSmall: {
      width: 22,
      height: 26,
      borderRadius: 5,
    },
    plant: {
      position: 'absolute',
      bottom: '33%',
      right: 30,
      width: 60,
      height: 78,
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
      opacity: 0.18,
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
