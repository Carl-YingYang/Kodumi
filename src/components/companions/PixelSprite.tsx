/**
 * PixelSprite: renders a character grid (string[] rows) + palette map as a
 * crisp pixel image. RN has no SVG without a new dependency, so the grid is
 * encoded at runtime into a PNG data URI (pure TS: CRC32 + stored-deflate
 * zlib, the same approach as tools/generate-sprites.mjs) and displayed 1:1 at
 * an integer pixel scale. Encodings are cached, so each grid/palette pair is
 * encoded once per app session.
 */
import { memo, useMemo } from 'react';
import { Image, StyleSheet, type StyleProp, type ImageStyle } from 'react-native';

import { NAVY, type SpritePalette } from '@/features/companions/sprites';
import { FACE_HEART, FACE_INK } from '@/features/companions/expressions';

// ---------------------------------------------------------------------------
// Minimal PNG encoder (RGBA, 8-bit, stored-deflate blocks, no dependencies)
// ---------------------------------------------------------------------------

const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(buf: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < buf.length; i++) {
    a = (a + buf[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function u32be(value: number): Uint8Array {
  const out = new Uint8Array(4);
  out[0] = (value >>> 24) & 0xff;
  out[1] = (value >>> 16) & 0xff;
  out[2] = (value >>> 8) & 0xff;
  out[3] = value & 0xff;
  return out;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = new Uint8Array(4 + data.length);
  body.set([type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)]);
  body.set(data, 4);
  const out = new Uint8Array(body.length + 8);
  out.set(u32be(data.length), 0);
  out.set(body, 4);
  out.set(u32be(crc32(body)), body.length + 4);
  return out;
}

/** zlib stream using stored (uncompressed) deflate blocks. */
function zlibStored(raw: Uint8Array): Uint8Array {
  const blocks: Uint8Array[] = [];
  blocks.push(new Uint8Array([0x78, 0x01]));
  for (let offset = 0; offset < raw.length; offset += 65535) {
    const slice = raw.subarray(offset, Math.min(offset + 65535, raw.length));
    const final = offset + 65535 >= raw.length ? 1 : 0;
    const len = slice.length;
    const header = new Uint8Array(5);
    header[0] = final;
    header[1] = len & 0xff;
    header[2] = (len >>> 8) & 0xff;
    header[3] = ~len & 0xff;
    header[4] = (~len >>> 8) & 0xff;
    blocks.push(header, slice);
  }
  const sum = adler32(raw);
  blocks.push(new Uint8Array([(sum >>> 24) & 0xff, (sum >>> 16) & 0xff, (sum >>> 8) & 0xff, sum & 0xff]));
  let total = 0;
  for (const b of blocks) total += b.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const b of blocks) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[b0 >>> 2];
    out += B64[((b0 & 3) << 4) | (b1 >>> 4)];
    out += i + 1 < bytes.length ? B64[((b1 & 15) << 2) | (b2 >>> 6)] : '=';
    out += i + 2 < bytes.length ? B64[b2 & 63] : '=';
  }
  return out;
}

function encodePNG(width: number, height: number, rgba: Uint8Array): string {
  const ihdr = new Uint8Array(13);
  ihdr[0] = (width >>> 24) & 0xff;
  ihdr[1] = (width >>> 16) & 0xff;
  ihdr[2] = (width >>> 8) & 0xff;
  ihdr[3] = width & 0xff;
  ihdr[4] = (height >>> 24) & 0xff;
  ihdr[5] = (height >>> 16) & 0xff;
  ihdr[6] = (height >>> 8) & 0xff;
  ihdr[7] = height & 0xff;
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  // raw scanlines with filter byte 0
  const raw = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (1 + width * 4) + 1);
  }
  const idat = zlibStored(raw);
  const ihdrChunk = chunk('IHDR', ihdr);
  const idatChunk = chunk('IDAT', idat);
  const iendChunk = chunk('IEND', new Uint8Array(0));
  const png = new Uint8Array(8 + ihdrChunk.length + idatChunk.length + iendChunk.length);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  png.set(ihdrChunk, 8);
  png.set(idatChunk, 8 + ihdrChunk.length);
  png.set(iendChunk, 8 + ihdrChunk.length + idatChunk.length);
  return `data:image/png;base64,${toBase64(png)}`;
}

// ---------------------------------------------------------------------------
// Grid -> RGBA with the navy boundary outline (mirrors outlinePass)
// ---------------------------------------------------------------------------

function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

export interface SilhouetteColors {
  fill: string;
  outline: string;
}

function gridToRgba(
  rows: string[],
  palette: SpritePalette,
  outlineColor: string,
  silhouette: SilhouetteColors | null,
  scale: number,
): Uint8Array {
  const h = rows.length;
  const w = h > 0 ? rows[0].length : 0;
  const solid = (x: number, y: number): boolean => {
    if (y < 0 || y >= h || x < 0 || x >= w) return false;
    const ch = rows[y][x];
    return ch !== '.' && ch !== ' ';
  };
  const rgba = new Uint8Array(w * scale * h * scale * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      if (ch === '.' || ch === ' ') continue;
      const isBoundary = !solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1);
      let hex: string;
      if (silhouette) {
        hex = isBoundary ? silhouette.outline : silhouette.fill;
      } else if (isBoundary) {
        hex = outlineColor;
      } else {
        hex = palette[ch];
        if (!hex) continue; // unknown char -> transparent (graceful fallback)
      }
      const [r, g, b] = hexToRgb(hex);
      for (let sy = 0; sy < scale; sy++) {
        const rowBase = ((y * scale + sy) * w * scale + x * scale) * 4;
        for (let sx = 0; sx < scale; sx++) {
          const i = rowBase + sx * 4;
          rgba[i] = r;
          rgba[i + 1] = g;
          rgba[i + 2] = b;
          rgba[i + 3] = 255;
        }
      }
    }
  }
  return rgba;
}

// ---------------------------------------------------------------------------
// Encoding cache
// ---------------------------------------------------------------------------

const uriCache = new Map<string, string>();

function gridToUri(
  rows: string[],
  palette: SpritePalette,
  outlineColor: string,
  silhouette: SilhouetteColors | null,
  scale: number,
): string {
  const key = `${rows.join('')}|${outlineColor}|${silhouette ? `${silhouette.fill}/${silhouette.outline}` : ''}|${scale}`;
  const hit = uriCache.get(key);
  if (hit) return hit;
  const w = rows[0]?.length ?? 0;
  const uri = encodePNG(w * scale, rows.length * scale, gridToRgba(rows, palette, outlineColor, silhouette, scale));
  if (uriCache.size > 400) uriCache.clear();
  uriCache.set(key, uri);
  return uri;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface PixelSpriteProps {
  rows: string[];
  palette: SpritePalette;
  /** Display size in px (ideally gridW x integer scale: 64/96/128/160/192). */
  size: number;
  /** Renders every color collapsed to the silhouette fill/outline pair. */
  silhouette?: SilhouetteColors | null;
  flip?: boolean;
  style?: StyleProp<ImageStyle>;
}

/**
 * One pixel grid as a crisp PNG image. The 'o' palette slot is the outline
 * color (navy by default); interior ink strokes are plain palette chars.
 * Memoized: sprites render dozens of times per screen and their props are
 * almost always referentially stable across parent re-renders.
 */
export const PixelSprite = memo(function PixelSprite({ rows, palette, size, silhouette = null, flip = false, style }: PixelSpriteProps) {
  const w = rows[0]?.length ?? 0;
  const h = rows.length;
  const scale = Math.max(1, Math.round(size / Math.max(1, w)));
  const uri = useMemo(
    () => (h === 0 || w === 0 ? null : gridToUri(rows, palette, palette.o ?? NAVY, silhouette, scale)),
    [rows, palette, silhouette, scale, h, w],
  );
  if (!uri) return null;
  return (
    <Image
      source={{ uri }}
      style={[
        { width: w * scale, height: h * scale },
        flip && styles.flip,
        style,
      ]}
      resizeMode="contain"
      fadeDuration={0}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityIgnoresInvertColors
    />
  );
});

/** Face overlay palette (ink strokes + white glints + heart eyes). */
export const FACE_PALETTE: SpritePalette = { o: FACE_INK, x: FACE_INK, w: '#FFFFFF', h: FACE_HEART };

const styles = StyleSheet.create({
  flip: {
    transform: [{ scaleX: -1 }],
  },
});
