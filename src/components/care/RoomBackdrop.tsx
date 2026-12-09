/**
 * RoomBackdrop: the care room's scenery, drawn ENTIRELY in code with theme
 * tokens (no new image assets): wall + wainscot, floor boards, a window whose
 * sky follows the real local time (night/dawn/day/dusk), a rug and two small
 * props. Kodumi style: thick dark outlines, rounded shapes, pastel palette.
 * Static by design (no continuous animation, no frame-time cost) — only the
 * sky bucket changes, at most once every few minutes.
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
      {/* Wall */}
      <View style={[styles.wall, { backgroundColor: C.inkbitSoft }]} />
      {/* Wainscot band */}
      <View style={[styles.wainscot, { backgroundColor: C.surface, borderTopColor: C.outline }]} />
      {/* Floor */}
      <View style={[styles.floor, { backgroundColor: C.yellow, borderTopColor: C.outline }]}>
        {/* Floor boards */}
        <View style={[styles.boardLine, { backgroundColor: C.shadow, top: '34%' }]} />
        <View style={[styles.boardLine, { backgroundColor: C.shadow, top: '67%' }]} />
      </View>
      {/* Window */}
      <View style={[styles.window, { backgroundColor: sky, borderColor: C.outline }]}>
        {/* Sun or moon */}
        <View style={[styles.orb, { backgroundColor: orb, borderColor: C.outline }, isNight ? styles.moon : null]} />
        {/* Clouds by day, stars by night */}
        {isNight ? (
          <>
            <View style={[styles.star, { backgroundColor: C.surface }, styles.starA]} />
            <View style={[styles.star, { backgroundColor: C.surface }, styles.starB]} />
            <View style={[styles.star, { backgroundColor: C.surface }, styles.starC]} />
          </>
        ) : (
          <View style={[styles.cloud, { backgroundColor: C.surface, borderColor: C.outline }]} />
        )}
        {/* Mullions */}
        <View style={[styles.mullionH, { backgroundColor: C.outline }]} />
        <View style={[styles.mullionV, { backgroundColor: C.outline }]} />
      </View>
      {/* Picture frame prop */}
      <View style={[styles.frame, { backgroundColor: C.surface, borderColor: C.outline }]}>
        <View style={[styles.frameArt, { backgroundColor: C.mint }]} />
      </View>
      {/* Potted plant prop */}
      <View style={styles.plant}>
        <View style={[styles.leaf, { backgroundColor: C.mint, borderColor: C.outline }, styles.leafA]} />
        <View style={[styles.leaf, { backgroundColor: C.mint, borderColor: C.outline }, styles.leafB]} />
        <View style={[styles.leaf, { backgroundColor: C.mint, borderColor: C.outline }, styles.leafC]} />
        <View style={[styles.pot, { backgroundColor: C.coral, borderColor: C.outline }]} />
      </View>
      {/* Rug */}
      <View style={[styles.rug, { backgroundColor: C.mint, borderColor: C.outline }]}>
        <View style={[styles.rugInner, { borderColor: C.surface }]} />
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
    wainscot: {
      position: 'absolute',
      top: '58%',
      left: 0,
      right: 0,
      height: 10,
      borderTopWidth: 2.5,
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
    boardLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 2,
      opacity: 0.55,
    },
    window: {
      position: 'absolute',
      top: '12%',
      left: 24,
      width: 96,
      height: 108,
      borderRadius: RADIUS.lg,
      borderWidth: 2.5,
      overflow: 'hidden',
    },
    orb: {
      position: 'absolute',
      top: 16,
      right: 16,
      width: 30,
      height: 30,
      borderRadius: 999,
      borderWidth: 2.5,
    },
    moon: {
      // Slightly smaller so the night orb reads as a moon.
      width: 24,
      height: 24,
      top: 20,
      right: 18,
    },
    cloud: {
      position: 'absolute',
      top: 26,
      left: 10,
      width: 40,
      height: 14,
      borderRadius: 999,
      borderWidth: 2,
      opacity: 0.9,
    },
    star: {
      position: 'absolute',
      width: 5,
      height: 5,
      borderRadius: 999,
      opacity: 0.85,
    },
    starA: { top: 20, left: 14 },
    starB: { top: 44, left: 34 },
    starC: { top: 70, left: 20 },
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
      top: '16%',
      right: 28,
      width: 54,
      height: 64,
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
    plant: {
      position: 'absolute',
      bottom: '34%',
      right: 34,
      width: 56,
      height: 74,
    },
    leaf: {
      position: 'absolute',
      width: 22,
      height: 22,
      borderRadius: 999,
      borderWidth: 2.5,
    },
    leafA: { top: 4, left: 17 },
    leafB: { top: 16, left: 4 },
    leafC: { top: 16, left: 30 },
    pot: {
      position: 'absolute',
      bottom: 0,
      left: 10,
      width: 36,
      height: 30,
      borderBottomLeftRadius: 8,
      borderBottomRightRadius: 8,
      borderTopLeftRadius: 4,
      borderTopRightRadius: 4,
      borderWidth: 2.5,
    },
    rug: {
      position: 'absolute',
      bottom: '7%',
      alignSelf: 'center',
      width: '64%',
      maxWidth: 320,
      height: 72,
      borderRadius: 999,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rugInner: {
      width: '70%',
      height: 40,
      borderRadius: 999,
      borderWidth: 2,
      opacity: 0.6,
    },
  });
