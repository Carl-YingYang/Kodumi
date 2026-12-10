/**
 * PURE pixel-kit geometry — deliberately imports NOTHING (no react-native),
 * so this file runs standalone under `bun run` in the repo's test convention
 * (see pixelKitCore.test.ts). pixelKit.ts re-exports everything from here and
 * adds the PixelRatio-bound wrappers used by the components.
 *
 * Sizing law (unchanged from the original pixelKit design): the kit exports
 * every sprite at 3x (one art pixel = 3 texels) and each texel maps to an
 * INTEGER number of physical screen pixels (k = 2 compact / 3 default /
 * 4 hero), so sprites stay crisp and never bilinear-blur.
 */

/** Integer texel:physical-pixel rungs. */
export type PixelScale = 2 | 3 | 4;

/** Default texel:physical-pixel ratio for UI kit elements. */
export const DEFAULT_PIXEL_SCALE: PixelScale = 3;

/** Kit art metadata (from assets/UI_Kit/ui_kit.json), in 1x art pixels. */
export const KIT = {
  button: { w: 32, h: 16, inset: { left: 4, top: 4, right: 4, bottom: 5 } },
  barFrame: { w: 32, h: 10, inset: { left: 3, top: 3, right: 3, bottom: 3 } },
  barFill: { w: 8, h: 5, inset: { left: 1, top: 1, right: 1, bottom: 1 } },
  slot: { w: 18, h: 18, inset: { left: 4, top: 4, right: 4, bottom: 4 } },
  tab: { w: 24, h: 12, inset: { left: 4, top: 4, right: 4, bottom: 2 } },
  panelTile: { w: 24, h: 24, inset: { left: 6, top: 6, right: 6, bottom: 6 } },
  dialog: { w: 32, h: 24, inset: { left: 5, top: 5, right: 5, bottom: 5 } },
  checkbox: { w: 10, h: 10 },
  icon: { w: 16, h: 16 },
} as const;

/**
 * Snap a dp value onto whole physical pixels for a device density — the pure
 * mirror of React Native's PixelRatio.roundToNearestPixel:
 * `Math.round(dp * dpr) / dpr`.
 */
export function roundToPixelDp(dp: number, dpr: number): number {
  const ratio = dpr > 0 ? dpr : 1;
  return Math.round(dp * ratio) / ratio;
}

/**
 * dp for a 3x-asset texel count at rung k on a dpr device. Mathematically
 * identical to `PixelRatio.roundToNearestPixel((texels3x * k) / dpr)` (the
 * two roundings collapse into one: round(t*k)/dpr), so on-device values and
 * pure-test values always agree.
 */
export function snappedDpForDpr(texels3x: number, k: PixelScale = DEFAULT_PIXEL_SCALE, dpr: number): number {
  const ratio = dpr > 0 ? dpr : 1;
  return Math.round(texels3x * k) / ratio;
}

/** Corner thickness dp for a nine-slice with 1x insets (pure form). */
export function cornerDpForDpr(inset1x: number, k: PixelScale = DEFAULT_PIXEL_SCALE, dpr: number): number {
  return snappedDpForDpr(inset1x * 3, k, dpr);
}

/** Size of a full sprite given its 1x dimensions (pure form). */
export function pixelSizeForDpr(
  w1x: number,
  h1x: number,
  k: PixelScale = DEFAULT_PIXEL_SCALE,
  dpr: number,
): { width: number; height: number } {
  return { width: snappedDpForDpr(w1x * 3, k, dpr), height: snappedDpForDpr(h1x * 3, k, dpr) };
}

/**
 * How many whole tiles of `tileDp` fit into `edgeDp`, always at least 1 so
 * short edges still show one full tile (clipped by the overflow container).
 */
export function tileCount(edgeDp: number, tileDp: number): number {
  if (tileDp <= 0) return 1;
  return Math.max(1, Math.ceil(edgeDp / tileDp));
}

/**
 * Complete geometry for one kit progress bar at rung k on a dpr device.
 *
 * THE bar sizing law (fixes the giant-frame bug): the frame is ALWAYS exactly
 * the kit art height (barFrame 32x10 -> frameH dp), never content- or
 * parent-stretched, and the fill lives in an inner track of a FIXED height
 * derived from the same numbers. Consumers (PixelProgressBar and the care
 * room's MeterFill overlay) must both come here, so the frame and any fill
 * overlay can never disagree by even a pixel.
 */
export interface BarGeometry {
  /** Fixed frame height dp (art height at rung k — e.g. 30dp at k=3,dpr=3). */
  frameH: number;
  /** Nine-slice corner thickness dp (bar frame inset is 3 on all sides). */
  inset: number;
  /** Fill tile dp (8x5 art tile). */
  tileW: number;
  tileH: number;
  /** Inner track height dp between the corner bands (>= 0). */
  innerH: number;
}

export function barGeometryForDpr(k: PixelScale = DEFAULT_PIXEL_SCALE, dpr: number): BarGeometry {
  const inset = cornerDpForDpr(KIT.barFrame.inset.left, k, dpr);
  const frameH = snappedDpForDpr(KIT.barFrame.h * 3, k, dpr);
  return {
    frameH,
    inset,
    tileW: snappedDpForDpr(KIT.barFill.w * 3, k, dpr),
    tileH: snappedDpForDpr(KIT.barFill.h * 3, k, dpr),
    innerH: Math.max(0, frameH - inset * 2),
  };
}
