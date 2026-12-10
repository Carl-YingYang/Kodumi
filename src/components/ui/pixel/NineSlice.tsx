import { Image, type ImageStyle } from 'expo-image';
import React, { useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';

import { cornerDp, PixelScale, snappedDp } from './pixelKit';

/**
 * Deterministic nine-slice renderer for Cozy UI Kit sprites.
 *
 * The kit's ui_kit.json nine_slice insets are honored exactly: corners are
 * rendered as fixed, never-stretched images ("do not arbitrarily stretch
 * corner decorations"), while edge and center bands use the kit's own
 * recommended_mode (stretch for buttons/bars/tabs — whose grain tolerates
 * band stretch — and modular tiles for the wood panel, see PixelPanel).
 *
 * All art is drawn from the 3x exports with each texel mapped to an integer
 * number of physical pixels (pixelKit.snappedDp), so nothing in the corner
 * regions is ever bilinear-blurred.
 *
 * SIZING LAW (the giant-frame fix — do not regress):
 *  - Never place a percentage-height child inside an auto-height NineSlice.
 *    Yoga resolves percentage heights against the inherited "owner height"
 *    (ultimately the window) when no node in the chain defines a height, so
 *    such a child becomes window-tall and the auto-height frame wraps it.
 *    Pass a numeric `height` (e.g. PixelProgressBar's kit-art height) instead.
 *  - When `height` is numeric, the art bands size from it immediately (no
 *    measure round-trip, no fallback flash for the vertical axis).
 *  - `maxWidth` / `maxHeight` exist as defensive clamps for host layouts that
 *    might otherwise stretch a primitive beyond sanity.
 */

export interface NineSliceArt {
  /** Metro require() handle for the 3x PNG (a static require() result). */
  source: number;
  /** Natural sprite size at 1x. */
  w1x: number;
  h1x: number;
  /** Nine-slice insets in 1x pixels (from ui_kit.json). */
  inset: { left: number; top: number; right: number; bottom: number };
}

export interface NineSliceProps {
  art: NineSliceArt;
  scale?: PixelScale;
  width?: number | `${number}%`;
  height?: number;
  /** Defensive clamp: the rendered box can never exceed these. */
  maxWidth?: number | `${number}%`;
  maxHeight?: number;
  /** Fill behind the art while the box is measured (and under transparent art). */
  fallbackColor?: string;
  style?: StyleProp<ViewStyle>;
  /** Style for the inner content box (padding is added on top of insets). */
  contentStyle?: StyleProp<ViewStyle>;
  /** Extra dp padding added inside the nine-slice border. */
  padding?: number;
  children?: React.ReactNode;
}

export function NineSlice({
  art,
  scale = 3,
  width,
  height,
  maxWidth,
  maxHeight,
  fallbackColor = 'transparent',
  style,
  contentStyle,
  padding = 0,
  children,
}: NineSliceProps) {
  const [measured, setMeasured] = useState<{ w: number; h: number } | null>(null);

  const numericW = typeof width === 'number' ? width : null;
  const numericH = typeof height === 'number' ? height : null;
  // Numeric axes size immediately; measured axes wait for onLayout. A numeric
  // axis NEVER reads back from measurement (no feedback loop, no drift).
  // Memoized so the bands useMemo below gets a stable dependency.
  const box = useMemo(
    () =>
      numericW !== null && numericH !== null
        ? { w: numericW, h: numericH }
        : measured
          ? {
              w: numericW ?? measured.w,
              h: numericH ?? measured.h,
            }
          : null,
    [numericW, numericH, measured],
  );

  const cl = cornerDp(art.inset.left, scale);
  const ct = cornerDp(art.inset.top, scale);
  const cr = cornerDp(art.inset.right, scale);
  const cb = cornerDp(art.inset.bottom, scale);

  const bands = useMemo(() => {
    if (!box) return null;
    const w = Math.max(box.w, cl + cr);
    const h = Math.max(box.h, ct + cb);
    const innerW = Math.max(0, w - cl - cr);
    const innerH = Math.max(0, h - ct - cb);
    return { innerW, innerH };
  }, [box, cl, ct, cr, cb]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: mw, height: mh } = e.nativeEvent.layout;
    setMeasured((prev) =>
      prev && Math.abs(prev.w - mw) < 0.5 && Math.abs(prev.h - mh) < 0.5
        ? prev
        : { w: mw, h: mh },
    );
  };

  return (
    <View
      onLayout={numericW !== null && numericH !== null ? undefined : onLayout}
      style={[
        {
          width,
          height,
          maxWidth,
          maxHeight,
          paddingTop: ct + padding,
          paddingBottom: cb + padding,
          paddingLeft: cl + padding,
          paddingRight: cr + padding,
        },
        style,
      ]}
    >
      {/* Art layers live underneath the normal-layout content. */}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
      >
        <View style={[StyleSheet.absoluteFill, { backgroundColor: fallbackColor }]} />
        {bands ? (
          <>
            {/* Corners — fixed size, never stretched. */}
            <Image source={art.source} style={{ position: 'absolute', left: 0, top: 0, width: cl, height: ct }} contentFit="fill" />
            <Image source={art.source} style={{ position: 'absolute', right: 0, top: 0, width: cr, height: ct }} contentFit="fill" />
            <Image source={art.source} style={{ position: 'absolute', left: 0, bottom: 0, width: cl, height: cb }} contentFit="fill" />
            <Image source={art.source} style={{ position: 'absolute', right: 0, bottom: 0, width: cr, height: cb }} contentFit="fill" />
            {/* Edges — stretch bands between intact corners. */}
            {bands.innerW > 0 ? (
              <>
                <Image source={art.source} style={{ position: 'absolute', left: cl, top: 0, width: bands.innerW, height: ct }} contentFit="fill" />
                <Image source={art.source} style={{ position: 'absolute', left: cl, bottom: 0, width: bands.innerW, height: cb }} contentFit="fill" />
              </>
            ) : null}
            {bands.innerH > 0 ? (
              <>
                <Image source={art.source} style={{ position: 'absolute', left: 0, top: ct, width: cl, height: bands.innerH }} contentFit="fill" />
                <Image source={art.source} style={{ position: 'absolute', right: 0, top: ct, width: cr, height: bands.innerH }} contentFit="fill" />
              </>
            ) : null}
            {/* Center — stretched fill. */}
            {bands.innerW > 0 && bands.innerH > 0 ? (
              <Image source={art.source} style={{ position: 'absolute', left: cl, top: ct, width: bands.innerW, height: bands.innerH }} contentFit="fill" />
            ) : null}
          </>
        ) : null}
      </View>
      {children ? <View style={contentStyle}>{children}</View> : null}
    </View>
  );
}

/**
 * Fixed-size sprite rendered at its natural 3x texel count (integer physical
 * pixel multiple) — for kit art used at native size (slots, icons).
 */
export function PixelSprite({
  source,
  w1x,
  h1x,
  scale = 3,
  style,
}: {
  source: number;
  w1x: number;
  h1x: number;
  scale?: PixelScale;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <Image
      source={source}
      style={[
        { width: snappedDp(w1x * 3, scale), height: snappedDp(h1x * 3, scale) },
        style,
      ]}
      contentFit="fill"
    />
  );
}
