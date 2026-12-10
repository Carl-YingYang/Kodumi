import { PixelRatio } from 'react-native';

import {
  barGeometryForDpr,
  cornerDpForDpr,
  DEFAULT_PIXEL_SCALE,
  pixelSizeForDpr,
  snappedDpForDpr,
  type BarGeometry,
  type PixelScale,
} from './pixelKitCore';

/**
 * Pixel-perfect sizing for Cozy UI Kit sprites (React Native bindings).
 *
 * The PURE math lives in pixelKitCore.ts (no react-native import) so the repo
 * can test it standalone with `bun run pixelKitCore.test.ts`. This file binds
 * that math to the device's PixelRatio and re-exports the shared constants.
 *
 * k = 2 -> compact (slots, inline icons, care meters)
 * k = 3 -> default (buttons, bars, panels) 1 art px = 9 physical px
 * k = 4 -> hero elements
 *
 * `snappedDp` converts a 3x-asset texel count into dp snapped onto the
 * physical pixel grid (PixelRatio.roundToNearestPixel), so a view is exactly
 * `texels * k` physical pixels wide — never a fractional texel scale.
 *
 * IMPORTANT LAYOUT LAW (the giant-frame fix): percentage sizes inside
 * AUTO-height parents resolve against Yoga's inherited "owner height" (the
 * window) on device, NOT the parent — a percent-height child of an
 * auto-height box becomes window-tall. Kit components therefore never place
 * percentage sizes inside auto-height parents: bars use fixed dp from
 * barGeometry(), and every other kit primitive uses numeric sizes or parents
 * with definite sizes only.
 */

export { DEFAULT_PIXEL_SCALE, KIT, tileCount } from './pixelKitCore';
export type { PixelScale, BarGeometry } from './pixelKitCore';

/** Convert a 3x-asset texel count to dp snapped to whole physical pixels. */
export function snappedDp(texels3x: number, k: PixelScale = DEFAULT_PIXEL_SCALE): number {
  return snappedDpForDpr(texels3x, k, PixelRatio.get());
}

/** Size of a full sprite given its 1x dimensions (w1x, h1x). */
export function pixelSize(w1x: number, h1x: number, k: PixelScale = DEFAULT_PIXEL_SCALE) {
  return pixelSizeForDpr(w1x, h1x, k, PixelRatio.get());
}

/** Corner thickness dp for a nine-slice with 1x insets (l/t/r/b). */
export function cornerDp(inset1x: number, k: PixelScale = DEFAULT_PIXEL_SCALE): number {
  return cornerDpForDpr(inset1x, k, PixelRatio.get());
}

/**
 * Complete kit progress-bar geometry on this device (frame height, insets,
 * fill tile size). PixelProgressBar and any fill overlay (care room's
 * MeterFill) must both derive from this so they can never disagree.
 */
export function barGeometry(k: PixelScale = DEFAULT_PIXEL_SCALE): BarGeometry {
  return barGeometryForDpr(k, PixelRatio.get());
}
