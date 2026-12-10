import { Image } from 'expo-image';
import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import {
  tilePanelCenter,
  tilePanelCornerBl,
  tilePanelCornerBr,
  tilePanelCornerTl,
  tilePanelCornerTr,
  tilePanelEdgeBottom,
  tilePanelEdgeLeft,
  tilePanelEdgeRight,
  tilePanelEdgeTop,
} from './pixelAssets';
import { cornerDp, KIT, PixelScale, snappedDp, tileCount } from './pixelKit';

/**
 * Wooden pixel panel built from the kit's 16 modular panel tiles
 * (assets/UI_Kit/3x/tiles/panel_wood — kit recommended_mode: "tile",
 * tile_safe: true). Corners are fixed, edges and center are composed from
 * whole tile copies inside overflow-hidden bands, so every rendered pixel
 * stays on the art grid on Android, iOS and web.
 *
 * Content participates in normal layout (padded by the nine-slice insets),
 * and the tile mosaic is drawn absolutely underneath from onLayout sizes —
 * so panels can size themselves to their content or take explicit dims.
 *
 * SIZING LAW: no percentage sizes are used inside auto-height parents (the
 * Yoga owner-height trap — see NineSlice's doc). For very large panels the
 * center/edge mosaics fall back to single stretch bands instead of spawning
 * unbounded Image copies (defensive perf cap; stretch grain tolerance is the
 * kit's own recommended_mode for panels larger than the tile budget).
 */

/** Max Image copies before a mosaic axis falls back to one stretched band. */
const CENTER_TILE_CAP = 96;
const EDGE_TILE_CAP = 32;

export interface PixelPanelProps {
  width?: number | `${number}%`;
  height?: number;
  /** Extra breathing room inside the wooden frame (dp on top of the borders). */
  padding?: number;
  scale?: PixelScale;
  /** Wood tone fallback shown for the single measure frame. */
  fallbackColor?: string;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

export function PixelPanel({
  width,
  height,
  padding = 10,
  scale = 3,
  fallbackColor = '#a8704a',
  style,
  contentStyle,
  children,
}: PixelPanelProps) {
  const [measured, setMeasured] = useState<{ w: number; h: number } | null>(null);
  const numeric =
    typeof width === 'number' && typeof height === 'number' ? { w: width, h: height } : null;
  const box = numeric ?? measured;

  const inset = KIT.panelTile.inset;
  const cl = cornerDp(inset.left, scale);
  const ct = cornerDp(inset.top, scale);
  const cr = cornerDp(inset.right, scale);
  const cb = cornerDp(inset.bottom, scale);

  // Edge tile inner width between corners: (24 - 6 - 6) 1x px -> 3x texels.
  const edgeTexels = (KIT.panelTile.w - inset.left - inset.right) * 3;
  const edgeTileDp = snappedDp(edgeTexels, scale);

  const geo = useMemo(() => {
    if (!box) return null;
    const innerW = Math.max(0, box.w - cl - cr);
    const innerH = Math.max(0, box.h - ct - cb);
    const nx = tileCount(innerW, edgeTileDp);
    const ny = tileCount(innerH, edgeTileDp);
    return {
      innerW,
      innerH,
      nx,
      ny,
      // Defensive perf caps: giant panels stretch one band instead of
      // spawning unbounded tile copies (never a sizing bug — art only).
      tileCenter: nx * ny <= CENTER_TILE_CAP,
      tileEdgesH: nx <= EDGE_TILE_CAP,
      tileEdgesV: ny <= EDGE_TILE_CAP,
    };
  }, [box, cl, ct, cr, cb, edgeTileDp]);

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
      onLayout={numeric ? undefined : onLayout}
      style={[
        {
          width,
          height,
          paddingTop: ct + padding,
          paddingBottom: cb + padding,
          paddingLeft: cl + padding,
          paddingRight: cr + padding,
        },
        style,
      ]}
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: fallbackColor }]} />
        {geo ? (
          <>
            {/* Corners — fixed size, never stretched. */}
            <Image source={tilePanelCornerTl} style={{ position: 'absolute', left: 0, top: 0, width: cl, height: ct }} contentFit="fill" />
            <Image source={tilePanelCornerTr} style={{ position: 'absolute', right: 0, top: 0, width: cr, height: ct }} contentFit="fill" />
            <Image source={tilePanelCornerBl} style={{ position: 'absolute', left: 0, bottom: 0, width: cl, height: cb }} contentFit="fill" />
            <Image source={tilePanelCornerBr} style={{ position: 'absolute', right: 0, bottom: 0, width: cr, height: cb }} contentFit="fill" />
            {/* Top / bottom edges — whole-tile copies clipped by the band. */}
            {geo.tileEdgesH ? (
              Array.from({ length: geo.nx }).map((_, i) => (
                <View
                  key={`t${i}`}
                  style={{ position: 'absolute', left: cl + i * edgeTileDp, top: 0, width: edgeTileDp, height: ct, overflow: 'hidden' }}
                >
                  <Image source={tilePanelEdgeTop} style={{ width: edgeTileDp, height: edgeTileDp }} contentFit="fill" />
                </View>
              ))
            ) : (
              <Image source={tilePanelEdgeTop} style={{ position: 'absolute', left: cl, top: 0, width: geo.innerW, height: ct }} contentFit="fill" />
            )}
            {geo.tileEdgesH ? (
              Array.from({ length: geo.nx }).map((_, i) => (
                <View
                  key={`b${i}`}
                  style={{ position: 'absolute', left: cl + i * edgeTileDp, bottom: 0, width: edgeTileDp, height: cb, overflow: 'hidden' }}
                >
                  <Image source={tilePanelEdgeBottom} style={{ width: edgeTileDp, height: edgeTileDp }} contentFit="fill" />
                </View>
              ))
            ) : (
              <Image source={tilePanelEdgeBottom} style={{ position: 'absolute', left: cl, bottom: 0, width: geo.innerW, height: cb }} contentFit="fill" />
            )}
            {/* Left / right edges. */}
            {geo.tileEdgesV ? (
              Array.from({ length: geo.ny }).map((_, i) => (
                <View
                  key={`l${i}`}
                  style={{ position: 'absolute', left: 0, top: ct + i * edgeTileDp, width: cl, height: edgeTileDp, overflow: 'hidden' }}
                >
                  <Image source={tilePanelEdgeLeft} style={{ width: edgeTileDp, height: edgeTileDp }} contentFit="fill" />
                </View>
              ))
            ) : (
              <Image source={tilePanelEdgeLeft} style={{ position: 'absolute', left: 0, top: ct, width: cl, height: geo.innerH }} contentFit="fill" />
            )}
            {geo.tileEdgesV ? (
              Array.from({ length: geo.ny }).map((_, i) => (
                <View
                  key={`r${i}`}
                  style={{ position: 'absolute', right: 0, top: ct + i * edgeTileDp, width: cr, height: edgeTileDp, overflow: 'hidden' }}
                >
                  <Image source={tilePanelEdgeRight} style={{ width: edgeTileDp, height: edgeTileDp }} contentFit="fill" />
                </View>
              ))
            ) : (
              <Image source={tilePanelEdgeRight} style={{ position: 'absolute', right: 0, top: ct, width: cr, height: geo.innerH }} contentFit="fill" />
            )}
            {/* Center — full tile grid, clipped to the inner box. */}
            {geo.innerW > 0 && geo.innerH > 0 ? (
              geo.tileCenter ? (
                <View style={{ position: 'absolute', left: cl, top: ct, width: geo.innerW, height: geo.innerH, overflow: 'hidden' }}>
                  {Array.from({ length: geo.nx * geo.ny }).map((_, i) => (
                    <Image
                      key={`c${i}`}
                      source={tilePanelCenter}
                      style={{
                        position: 'absolute',
                        left: (i % geo.nx) * edgeTileDp,
                        top: Math.floor(i / geo.nx) * edgeTileDp,
                        width: edgeTileDp,
                        height: edgeTileDp,
                      }}
                      contentFit="fill"
                    />
                  ))}
                </View>
              ) : (
                // Beyond the tile budget: one stretched band (kit stretch mode).
                <Image source={tilePanelCenter} style={{ position: 'absolute', left: cl, top: ct, width: geo.innerW, height: geo.innerH }} contentFit="fill" />
              )
            ) : null}
          </>
        ) : null}
      </View>
      {children ? <View style={contentStyle}>{children}</View> : null}
    </View>
  );
}
