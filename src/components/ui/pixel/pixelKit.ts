import { PixelRatio } from 'react-native';

/**
 * Pixel-perfect sizing for Cozy UI Kit sprites.
 *
 * The kit exports every sprite at 3x (one art pixel = 3 texels). To keep the
 * art crisp we render each texel to an INTEGER number of physical screen
 * pixels (k), exactly like the character pipeline's integer-ladder approach:
 * a bilinear sampler shown an exact integer texel:pixel ratio produces uniform
 * texel blocks, i.e. visually identical to nearest-neighbor.
 *
 * k = 2 -> compact (slots, inline icons)
 * k = 3 -> default (buttons, bars, panels) 1 art px = 9 physical px
 * k = 4 -> hero elements
 *
 * `snappedDp` converts a 3x-asset texel count into dp snapped onto the
 * physical pixel grid (PixelRatio.roundToNearestPixel), so a view is exactly
 * `texels * k` physical pixels wide — never a fractional texel scale.
 */

export type PixelScale = 2 | 3 | 4;

/** Default texel:physical-pixel ratio for UI kit elements. */
export const DEFAULT_PIXEL_SCALE: PixelScale = 3;

/** Convert a 3x-asset texel count to dp snapped to whole physical pixels. */
export function snappedDp(texels3x: number, k: PixelScale = DEFAULT_PIXEL_SCALE): number {
  const dpr = PixelRatio.get();
  return PixelRatio.roundToNearestPixel((texels3x * k) / dpr);
}

/** Size of a full sprite given its 1x dimensions (w1x, h1x). */
export function pixelSize(w1x: number, h1x: number, k: PixelScale = DEFAULT_PIXEL_SCALE) {
  return { width: snappedDp(w1x * 3, k), height: snappedDp(h1x * 3, k) };
}

/** Corner thickness dp for a nine-slice with 1x insets (l/t/r/b). */
export function cornerDp(inset1x: number, k: PixelScale = DEFAULT_PIXEL_SCALE): number {
  return snappedDp(inset1x * 3, k);
}

/**
 * How many whole tiles of `tileDp` fit into `edgeDp`, always at least 1 so
 * short edges still show one full tile (clipped by the overflow container).
 */
export function tileCount(edgeDp: number, tileDp: number): number {
  if (tileDp <= 0) return 1;
  return Math.max(1, Math.ceil(edgeDp / tileDp));
}

// --- Kit art metadata (from assets/UI_Kit/ui_kit.json) ----------------------

/** One-signal source-of-truth for the art grid, in 1x pixels. */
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
