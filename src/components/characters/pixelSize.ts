import { PixelRatio } from 'react-native';

import { type CharacterScale } from '@/features/companions/characterManifest';

/**
 * Pixel-perfect sizing for PNG sprites.
 *
 * Problem: the normalized canvases are 60-68 px but are displayed at 64-200 dp.
 * dp * PixelRatio gives PHYSICAL pixels; e.g. 128 dp on a 2.75-density screen
 * is 352 physical px = 5.18x the 68 px canvas — a fractional, bilinear-smoothed
 * scale. expo-image (v58) exposes no nearest-neighbor filter, so runtime
 * upscaling is always smoothed on both platforms.
 *
 * Fix (two halves, one approach):
 *  1. Build time: the pipeline bakes nearest-neighbor pre-scaled sets (x4 and
 *     x6) — see tools/build-character-assets.mjs.
 *  2. Runtime: this helper picks the largest integer k whose physical size
 *     (srcW * k) still fits the requested box, then maps k onto a baked set:
 *       k=1 -> base canvas, k=2 -> x4 (exact 1/2 downscale),
 *       k=3 -> x6 (exact 1/2 downscale), k=4 -> x4 (1:1), k=6 -> x6 (1:1).
 *     Every mapping is an exact integer divisor of the baked set, so the
 *     rendered result is pixel-exact even when the renderer samples with
 *     bilinear filtering (dest pixel centers land on single texels or inside
 *     uniform blocks of the pre-scaled image).
 */

/** Integer scale steps the runtime may use (k = source-pixel multiple). */
const ALLOWED_K = [1, 2, 3, 4, 6] as const;

/** Which baked asset set renders step k exactly. */
export type PixelArtSet = 1 | CharacterScale;

export function artSetForStep(k: number): PixelArtSet {
  if (k <= 1) return 1;
  if (k === 8) return 8;
  // k=2 and k=4 come from the x4 set; k=3 and k=6 from the x6 set.
  return k === 3 || k === 6 ? 6 : 4;
}

export interface PixelPerfectSize {
  /** Exact display width in dp (a whole number of physical pixels). */
  widthDp: number;
  /** Exact display height in dp. */
  heightDp: number;
  /** Integer multiple of the source grid that is displayed. */
  k: number;
  /** Baked set the frame must be read from (1 = base canvas). */
  set: PixelArtSet;
}

/**
 * Largest pixel-perfect size for a sprite of srcW x srcH source pixels inside
 * a maxDp box (square). `maxK` optionally caps the step (bench scenarios).
 * `extraStep` optionally EXTENDS the ladder (e.g. 8 -> the baked x8 set) for
 * hero stages that want a larger sprite; existing callers omit it and keep
 * the standard ladder (k <= 6), byte-for-byte unchanged behavior.
 * Always returns at least k=1, even when the box is smaller than one source
 * pixel multiple.
 */
export function getPixelPerfectSize(srcW: number, srcH: number, maxDp: number, maxK?: number, extraStep?: number): PixelPerfectSize {
  const dpr = PixelRatio.get();
  const natural = Math.floor(Math.min((maxDp * dpr) / srcW, (maxDp * dpr) / srcH));
  const capped = Math.max(1, maxK ? Math.min(natural, maxK) : natural);
  const steps: readonly number[] = extraStep && extraStep > 6 ? [...ALLOWED_K, extraStep] : ALLOWED_K;
  const allowed = steps.filter((k) => k <= capped);
  const k = allowed.length ? allowed[allowed.length - 1] : 1;
  // Snap dp onto the physical pixel grid so the view is exactly src*k px.
  const snap = (px: number) => PixelRatio.roundToNearestPixel(px / dpr);
  return { widthDp: snap(srcW * k), heightDp: snap(srcH * k), k, set: artSetForStep(k) };
}
