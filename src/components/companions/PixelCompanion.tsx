/**
 * PixelCompanion: the layered pixel companion renderer.
 *
 * Layers (bottom to top): rank flair behind (Epic glow / Legendary halo) ->
 * back parts -> BODY -> front parts -> FACE overlay (shared expression
 * library, anchored per companion, offset-able for eye-follow) -> rank flair
 * front (sparkle pin / star / ember pops / Mythic star orbit).
 *
 * `silhouette` collapses every color into the theme's silhouette tokens
 * (locked state): no face, no flair, parts included in the shadow.
 * `animated` runs the idle bob, part motion and random blink; grid cards run
 * static (no timers) for scroll performance.
 */
import { memo, useEffect, useRef, useState } from 'react';
import { AppState as RNAppState, View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import {
  BODY_GRIDS,
  SPRITE_PALETTES,
  SPRITE_PARTS,
  GRID,
} from '@/features/companions/sprites';
import { faceGrid, type Expression } from '@/features/companions/expressions';
import { getCatalogCompanion } from '@/features/companions/catalog';
import { FACE_PALETTE, PixelSprite, type SilhouetteColors } from './PixelSprite';

export interface PixelCompanionProps {
  /** Catalog/sprite key (e.g. 'kodumi'). */
  companionId: string;
  /** Display size of the 32-grid in px (use multiples of 32 for crisp pixels). */
  size: number;
  expression?: Expression;
  /** Locked state: black silhouette (theme tokens), no face, no flair. */
  silhouette?: boolean;
  flip?: boolean;
  /** Idle bob + part motion + random blink. Default false (static). */
  animated?: boolean;
  /** Rank flair layers (never for silhouettes). */
  flair?: boolean;
  /** Face offset in display px (eye-follow), clamped by the caller. */
  faceOffset?: { x: number; y: number };
  style?: StyleProp<ViewStyle>;
}

export const PixelCompanion = memo(function PixelCompanion({
  companionId,
  size,
  expression = 'neutral',
  silhouette = false,
  flip = false,
  animated = false,
  flair = false,
  faceOffset = { x: 0, y: 0 },
  style,
}: PixelCompanionProps) {
  const C = useThemeColors();
  const reducedMotion = useReducedMotion();
  const [blinking, setBlinking] = useState(false);

  // Whether the app is in the foreground; hidden/backgrounded companions
  // pause their blink timers instead of blinking invisibly.
  const isActiveRef = useRef(true);
  useEffect(() => {
    isActiveRef.current = RNAppState.currentState === 'active';
    const sub = RNAppState.addEventListener('change', (appState) => {
      isActiveRef.current = appState === 'active';
    });
    return () => sub.remove();
  }, []);

  // Graceful fallback: unknown/missing sprite falls back to the starter.
  const bodyRows = BODY_GRIDS[companionId] ?? BODY_GRIDS.kodumi;
  const palette = SPRITE_PALETTES[companionId] ?? SPRITE_PALETTES.kodumi;
  const parts = SPRITE_PARTS[companionId] ?? [];
  const entry = getCatalogCompanion(companionId);
  const faceAnchor = entry?.faceAnchor ?? { x: 10, y: 15 };
  const eyeStyle = entry?.eyeStyle ?? 'tall';
  const rarity = entry?.rarity ?? 'common';

  const scale = Math.max(1, Math.round(size / GRID));
  const spritePx = GRID * scale;

  const silhouetteColors: SilhouetteColors | null = silhouette
    ? { fill: C.silhouette, outline: C.silhouetteRim }
    : null;

  // Random blink every 3-6s (a 130ms micro-state; instant swap, safe with
  // reduced motion). The chain pauses entirely while the app is not active
  // and resumes on 'active' - the scheduling is gated on the isActive ref.
  useEffect(() => {
    if (!animated) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      timer = setTimeout(() => {
        timer = null;
        setBlinking(true);
        setTimeout(() => setBlinking(false), 130);
        schedule();
      }, 3000 + Math.random() * 3000);
    };
    const stop = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    if (isActiveRef.current) schedule();
    const sub = RNAppState.addEventListener('change', (appState) => {
      if (appState === 'active') {
        if (!timer) schedule();
      } else {
        stop();
      }
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [animated]);

  const activeExpression: Expression = blinking ? 'blink' : expression;

  // --- Shared values (idle bob + part motion + flair loops) -----------------
  const bob = useSharedValue(0);
  useEffect(() => {
    if (!animated || reducedMotion) {
      bob.value = 0;
      return;
    }
    bob.value = withRepeat(
      withTiming(-3, { duration: 1150, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
      -1,
      true,
    );
    return () => {
      bob.value = 0;
    };
  }, [animated, reducedMotion, bob]);
  const bobStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));

  return (
    <View style={[{ width: spritePx, height: spritePx, alignItems: 'center', justifyContent: 'center' }, style]}>
      {flair && !silhouette ? <FlairBehind rarity={rarity} scale={scale} animated={animated} reducedMotion={!!reducedMotion} C={C} /> : null}
      <Animated.View style={[styles.layer, bobStyle]}>
        {parts
          .filter((p) => p.behind)
          .map((p, i) => (
            <PartLayer key={`b${i}`} part={p} scale={scale} silhouetteColors={silhouetteColors} animated={animated} reducedMotion={!!reducedMotion} />
          ))}
        <PixelSprite rows={bodyRows} palette={palette} size={spritePx} silhouette={silhouetteColors} flip={flip} />
        {parts
          .filter((p) => !p.behind)
          .map((p, i) => (
            <PartLayer key={`f${i}`} part={p} scale={scale} silhouetteColors={silhouetteColors} animated={animated} reducedMotion={!!reducedMotion} />
          ))}
        {!silhouette ? (
          <View style={[styles.faceWrap, { left: faceAnchor.x * scale, top: faceAnchor.y * scale }]}>
            <View style={{ transform: [{ translateX: faceOffset.x }, { translateY: faceOffset.y }] }}>
              <PixelSprite
                rows={faceGrid(eyeStyle, activeExpression)}
                palette={FACE_PALETTE}
                size={12 * scale}
                flip={flip}
              />
            </View>
          </View>
        ) : null}
      </Animated.View>
      {flair && !silhouette ? <FlairFront rarity={rarity} scale={scale} animated={animated} reducedMotion={!!reducedMotion} C={C} /> : null}
    </View>
  );
});

// ---------------------------------------------------------------------------
// Animated parts (ear/tail/aura wiggles)
// ---------------------------------------------------------------------------

function PartLayer({
  part,
  scale,
  silhouetteColors,
  animated,
  reducedMotion,
}: {
  part: (typeof SPRITE_PARTS)[string][number];
  scale: number;
  silhouetteColors: SilhouetteColors | null;
  animated: boolean;
  reducedMotion: boolean;
}) {
  const v = useSharedValue(0);
  useEffect(() => {
    if (!animated || reducedMotion) {
      v.value = 0;
      return;
    }
    const duration = part.motion === 'sway' ? 1600 : part.motion === 'bob' ? 1200 : 900;
    const amplitude = part.motion === 'bob' ? -1.5 : 7;
    if (part.motion === 'bob') {
      v.value = withRepeat(
        withTiming(amplitude, { duration, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
        -1,
        true,
      );
    } else {
      v.value = withRepeat(
        withTiming(amplitude, { duration, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
        -1,
        true,
      );
    }
    return () => {
      v.value = 0;
    };
  }, [animated, reducedMotion, part.motion, v]);

  const motionStyle = useAnimatedStyle(() => ({
    transform:
      part.motion === 'bob'
        ? [{ translateY: v.value }]
        : [{ rotate: `${v.value}deg` }],
  }));

  const px = (part.rows[0]?.length ?? 0) * scale;
  return (
    <Animated.View
      style={[
        styles.part,
        { left: part.x * scale, top: part.y * scale, width: px },
        motionStyle,
      ]}
    >
      <PixelSprite rows={part.rows} palette={part.palette} size={px} silhouette={silhouetteColors} />
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Rank flair (tasteful, token-colored; rarity is NEVER color-only - pips,
// frame and text are handled by RarityBadge/CompanionFrame)
// ---------------------------------------------------------------------------

function FlairBehind({
  rarity,
  scale,
  animated,
  reducedMotion,
  C,
}: {
  rarity: string;
  scale: number;
  animated: boolean;
  reducedMotion: boolean;
  C: Palette;
}) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!animated || reducedMotion) {
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
      -1,
      true,
    );
    return () => {
      pulse.value = 0;
    };
  }, [animated, reducedMotion, pulse]);
  const haloStyle = useAnimatedStyle(() => ({ opacity: 0.35 + pulse.value * 0.25 }));

  if (rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic') {
    const color = rarity === 'epic' ? C.rarityEpic : rarity === 'legendary' ? C.rarityLegendary : C.rarityMythic;
    const soft = rarity === 'epic' ? C.rarityEpicSoft : rarity === 'legendary' ? C.rarityLegendarySoft : C.rarityMythicSoft;
    const ringSize = GRID * scale * 1.28;
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
        <Animated.View
          style={[
            {
              width: ringSize,
              height: ringSize,
              borderRadius: ringSize / 2,
              backgroundColor: soft,
              borderColor: color,
              borderWidth: rarity === 'mythic' ? 2 : 0,
            },
            rarity !== 'epic' ? haloStyle : null,
          ]}
        />
      </View>
    );
  }
  return null;
}

function FlairFront({
  rarity,
  scale,
  animated,
  reducedMotion,
  C,
}: {
  rarity: string;
  scale: number;
  animated: boolean;
  reducedMotion: boolean;
  C: Palette;
}) {
  const orbit = useSharedValue(0);
  useEffect(() => {
    if (!animated || reducedMotion) {
      orbit.value = 0;
      return;
    }
    orbit.value = withRepeat(
      withTiming(360, { duration: 7000, easing: Easing.linear, reduceMotion: ReduceMotion.System }),
      -1,
      false,
    );
    return () => {
      orbit.value = 0;
    };
  }, [animated, reducedMotion, orbit]);
  const orbitStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${orbit.value}deg` }] }));

  const color = rarity === 'mythic' ? C.rarityMythic : C.rarityLegendary;

  if (rarity === 'uncommon' || rarity === 'rare') {
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.pin, { right: -2, top: -2 }]}>
          <Ionicons name={rarity === 'rare' ? 'star' : 'sparkles'} size={12} color={rarity === 'rare' ? C.rarityRare : C.rarityUncommon} />
        </View>
      </View>
    );
  }
  if (rarity === 'legendary') {
    // ember pops drifting up beside the body
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Ember x={2} scale={scale} delay={0} animated={animated && !reducedMotion} color={color} />
        <Ember x={GRID * scale - 10} scale={scale} delay={700} animated={animated && !reducedMotion} color={C.gold} />
      </View>
    );
  }
  if (rarity === 'mythic') {
    // orbiting star ring
    const ring = GRID * scale * 1.16;
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: (GRID * scale - ring) / 2,
              top: (GRID * scale - ring) / 2,
              width: ring,
              height: ring,
            },
            orbitStyle,
          ]}
        >
          {[0, 120, 240].map((deg) => (
            <View
              key={deg}
              style={{
                position: 'absolute',
                left: ring / 2 - 6,
                top: -6,
                transform: [{ rotate: `${deg}deg` }, { translateY: ring / 2 }],
              }}
            >
              <Ionicons name="star" size={12} color={color} />
            </View>
          ))}
        </Animated.View>
      </View>
    );
  }
  return null;
}

function Ember({
  x,
  scale,
  delay,
  animated,
  color,
}: {
  x: number;
  scale: number;
  delay: number;
  animated: boolean;
  color: string;
}) {
  const y = useSharedValue(0);
  useEffect(() => {
    if (!animated) {
      y.value = 0;
      return;
    }
    y.value = withDelay(
      delay,
      withRepeat(
        withTiming(-10 * scale * 0.5, { duration: 1300, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }),
        -1,
        true,
      ),
    );
    return () => {
      y.value = 0;
    };
  }, [animated, delay, scale, y]);
  const style = useAnimatedStyle(() => ({ opacity: 0.8, transform: [{ translateY: y.value }] }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: x,
          top: GRID * scale * 0.3,
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  layer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  part: {
    position: 'absolute',
  },
  faceWrap: {
    position: 'absolute',
  },
  glow: {
    position: 'absolute',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pin: {
    position: 'absolute',
  },
});
