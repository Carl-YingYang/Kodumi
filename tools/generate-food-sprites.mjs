#!/usr/bin/env node
/**
 * Food sprite generator (care room, Part D5).
 *
 * The Cozy Food & Cooking lite pack (assets/foods/) ships 25 cooking icons —
 * NONE of them is a rice ball, dumpling or spirit fruit, and mislabeling an
 * unrelated sprite (e.g. curry rice as a rice ball) is forbidden. This tool
 * draws the three custom sprites IN CODE instead, following the pack's own
 * conventions:
 *   - art on a 16x16 grid, 1px dark outline (outline color = the pack
 *     palette's darkest ink, assets/foods/palette.hex);
 *   - only palette colors, binary alpha, transparent background;
 *   - 32px output = exact 2x nearest-neighbour upscale of the 16x16 art
 *     (the pack's own 32px files are made the same way);
 *   - written to assets/foods/icons/outline/32px/custom/{id}.png.
 *
 * Pure Node built-ins (zlib + fs), deterministic, no dependencies — the PNG
 * encoder / canvas helpers mirror tools/generate-sprites.mjs.
 *
 * Run:
 *   bun tools/generate-food-sprites.mjs            # write the three PNGs
 *   bun tools/generate-food-sprites.mjs --preview  # decode the written PNGs
 *                                                  # back and print pixel
 *                                                  # ASCII grids (no write)
 */
import { deflateSync, inflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = (...p) => join(ROOT, ...p);
const PREVIEW = process.argv.includes('--preview');

// ---------------------------------------------------------------------------
// Minimal PNG encoder + decoder (RGBA, 8-bit, filter 0) — same approach as
// tools/generate-sprites.mjs; the decoder is a strict inverse so --preview
// round-trips the ACTUAL files on disk, not the in-memory canvas.
// ---------------------------------------------------------------------------
const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePNG(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter 0 (none)
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function decodePNG(path) {
  const buf = readFileSync(path);
  let off = 8; // skip signature
  let width = 0;
  let height = 0;
  let idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6) throw new Error(`${path}: expected 8-bit RGBA`);
    } else if (type === 'IDAT') {
      idat.push(data);
    }
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    if (raw[y * (stride + 1)] !== 0) throw new Error(`${path}: unexpected row filter`);
    raw.copy(rgba, y * stride, y * (stride + 1) + 1, (y + 1) * (stride + 1));
  }
  return { width, height, data: rgba };
}

// ---------------------------------------------------------------------------
// Canvas + drawing primitives (mirrors tools/generate-sprites.mjs)
// ---------------------------------------------------------------------------
function makeCanvas(w, h) {
  return { width: w, height: h, data: Buffer.alloc(w * h * 4) };
}
function hex(str, a = 255) {
  return [parseInt(str.slice(1, 3), 16), parseInt(str.slice(3, 5), 16), parseInt(str.slice(5, 7), 16), a];
}
function putPx(c, x, y, rgb) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= c.width || y >= c.height) return;
  const i = (y * c.width + x) * 4;
  if (rgb === null) {
    c.data[i] = 0;
    c.data[i + 1] = 0;
    c.data[i + 2] = 0;
    c.data[i + 3] = 0;
    return;
  }
  c.data[i] = rgb[0];
  c.data[i + 1] = rgb[1];
  c.data[i + 2] = rgb[2];
  c.data[i + 3] = rgb[3] ?? 255;
}
function fillRect(c, x, y, w, h, rgb) {
  for (let yy = Math.round(y); yy < Math.round(y + h); yy++) {
    for (let xx = Math.round(x); xx < Math.round(x + w); xx++) putPx(c, xx, yy, rgb);
  }
}
function fillEllipse(c, cx, cy, rx, ry, rgb, clip = {}) {
  for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) {
    if (clip.minY !== undefined && y < clip.minY) continue;
    if (clip.maxY !== undefined && y > clip.maxY) continue;
    for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) putPx(c, x, y, rgb);
    }
  }
}
function fillCircle(c, cx, cy, r, rgb, clip = {}) {
  fillEllipse(c, cx, cy, r, r, rgb, clip);
}
function fillTri(c, x1, y1, x2, y2, x3, y3, rgb) {
  const minX = Math.floor(Math.min(x1, x2, x3)) - 1;
  const maxX = Math.ceil(Math.max(x1, x2, x3)) + 1;
  const minY = Math.floor(Math.min(y1, y2, y3)) - 1;
  const maxY = Math.ceil(Math.max(y1, y2, y3)) + 1;
  const sign = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const d1 = sign(x1, y1, x2, y2, x, y);
      const d2 = sign(x2, y2, x3, y3, x, y);
      const d3 = sign(x3, y3, x1, y1, x, y);
      const neg = d1 < 0 || d2 < 0 || d3 < 0;
      const pos = d1 > 0 || d2 > 0 || d3 > 0;
      if (!(neg && pos)) putPx(c, x, y, rgb);
    }
  }
}
function fillDiamond(c, cx, cy, r, rgb) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (Math.abs(x - cx) + Math.abs(y - cy) <= r) putPx(c, x, y, rgb);
    }
  }
}
/** Adds a 1px closed outline to every filled pixel that touches transparency. */
function outlinePass(c, rgb) {
  const snap = Buffer.from(c.data);
  const solid = (x, y) => (x < 0 || y < 0 || x >= c.width || y >= c.height ? 0 : snap[(y * c.width + x) * 4 + 3]);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      if (snap[i + 3] === 0) continue;
      if (solid(x - 1, y) === 0 || solid(x + 1, y) === 0 || solid(x, y - 1) === 0 || solid(x, y + 1) === 0) {
        c.data[i] = rgb[0];
        c.data[i + 1] = rgb[1];
        c.data[i + 2] = rgb[2];
      }
    }
  }
}
/** Exact integer nearest-neighbour upscale (the pack's 32px = 2x of 16px). */
function scaleCanvas(src, s) {
  const out = makeCanvas(src.width * s, src.height * s);
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const i = (Math.floor(y / s) * src.width + Math.floor(x / s)) * 4;
      const j = (y * out.width + x) * 4;
      out.data[j] = src.data[i];
      out.data[j + 1] = src.data[i + 1];
      out.data[j + 2] = src.data[i + 2];
      out.data[j + 3] = src.data[i + 3];
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// The pack palette (assets/foods/palette.hex) — ONLY these colors, with the
// darkest ink as the 1px outline. Loaded from the file so the sprites can
// never drift from the pack's own palette.
// ---------------------------------------------------------------------------
const PALETTE_HEX = readFileSync(OUT('assets', 'foods', 'palette.hex'), 'utf8')
  .split('\n')
  .map((l) => l.trim().replace(/^#/, ''))
  .filter((l) => /^[0-9a-fA-F]{6}$/.test(l));
if (PALETTE_HEX.length !== 28) throw new Error(`palette.hex: expected 28 colors, got ${PALETTE_HEX.length}`);
const PALETTE_SET = new Set(PALETTE_HEX.map((h) => h.toLowerCase()));

const pick = (needle) => {
  const hit = PALETTE_HEX.find((h) => h.toLowerCase() === needle);
  if (!hit) throw new Error(`color #${needle} is not in the pack palette`);
  return hex(`#${hit}`);
};

const OUTLINE = pick('2b1d24'); // darkest ink = the pack's 1px dark outline
// Rice ball
const RICE = pick('fff6e6');
const RICE_SHADE = pick('c9c4c8');
const NORI = pick('3f6b3a');
const NORI_HI = pick('6aa84f');
// Dumpling
const DOUGH = pick('f2dcb3');
const DOUGH_SHADE = pick('e3b9a0');
const DOUGH_DEEP = pick('d6a26b');
// Spirit fruit
const FRUIT = pick('b99ad8');
const FRUIT_DEEP = pick('7a5c9e');
const FRUIT_CORE = pick('5b7fc4');
const SPARKLE = pick('f7e08b');
const LEAF = pick('6aa84f');
const LEAF_DARK = pick('3f6b3a');
const STEM = pick('4a2f2a');

// ---------------------------------------------------------------------------
// Sprite builders (16x16 art canvases, outlined, then 2x-upscaled to 32x32)
// ---------------------------------------------------------------------------

/** Rice ball: white ovoid (rounded triangle), nori band, light from top-left. */
function buildRiceBall() {
  const c = makeCanvas(16, 16);
  // Silhouette in the shade color first; the main white pass sits slightly
  // up-left inside it, leaving shade on the right + bottom edges.
  fillEllipse(c, 8, 10.4, 5.7, 3.9, RICE_SHADE);
  fillTri(c, 8, 1.4, 2.5, 10.8, 13.5, 10.8, RICE_SHADE);
  // Main white body.
  fillEllipse(c, 7.5, 10.0, 5.2, 3.5, RICE);
  fillTri(c, 7.4, 1.8, 3.0, 10.4, 12.4, 10.4, RICE);
  // A few rice-grain notches (shade flecks) so the mass reads as rice.
  putPx(c, 5, 7, RICE_SHADE);
  putPx(c, 10, 6, RICE_SHADE);
  putPx(c, 7, 5, RICE_SHADE);
  // Nori band on the lower half, with a lighter top edge.
  fillRect(c, 5, 10, 6, 4, NORI);
  fillRect(c, 5, 10, 6, 1, NORI_HI);
  outlinePass(c, OUTLINE);
  return c;
}

/** Dumpling: cream pleated half-moon (gyoza), flat base, pleat strokes. */
function buildDumpling() {
  const c = makeCanvas(16, 16);
  // Silhouette (deep dough) — dome clipped to a flat base.
  fillEllipse(c, 8, 9.8, 5.8, 4.2, DOUGH_DEEP, { maxY: 13 });
  fillRect(c, 2.4, 11.6, 12, 1.6, DOUGH_DEEP);
  // Main cream dome, shifted up-left for shade on the right + base.
  fillEllipse(c, 7.5, 9.3, 5.2, 3.7, DOUGH, { maxY: 12 });
  fillRect(c, 2.8, 11.2, 10.4, 1.2, DOUGH);
  // Right-side shade crescent (light from top-left), painted after the main
  // dome so it survives as a visible sliver against the outline.
  fillEllipse(c, 11.1, 10.0, 1.9, 2.0, DOUGH_SHADE, { maxY: 11 });
  // Base crust.
  fillRect(c, 3, 12, 11, 1.2, DOUGH_DEEP);
  // Pleats: three short strokes INSIDE the dome, fanning from the top arc
  // (strokes outside the silhouette would get outlined as orphan dots).
  for (const [px, py0, py1] of [
    [5, 7.2, 8.4],
    [8, 6.4, 8.6],
    [11, 7.2, 8.4],
  ]) {
    for (let y = py0; y <= py1; y++) putPx(c, px, y, DOUGH_SHADE);
  }
  outlinePass(c, OUTLINE);
  return c;
}

/** Spirit fruit: violet gem-like berry + leaf + sparkle facet. */
function buildSpiritFruit() {
  const c = makeCanvas(16, 16);
  // Stem between leaf and berry (the leaf covers rows 1-3 at this column).
  fillRect(c, 8, 3.4, 1, 1.8, STEM);
  // Leaf: light green base + dark half.
  fillEllipse(c, 10.8, 2.9, 3.0, 1.5, LEAF);
  fillEllipse(c, 11.6, 3.0, 1.7, 1.0, LEAF_DARK);
  // Berry silhouette (deep purple) then main body shifted up-left.
  fillCircle(c, 8, 9.6, 5.1, FRUIT_DEEP);
  fillCircle(c, 7.5, 9.1, 4.5, FRUIT);
  // Gem facets: an indigo core low-right + sparkle facet upper-left.
  fillDiamond(c, 9.6, 11.2, 1.9, FRUIT_CORE);
  fillDiamond(c, 6.0, 7.4, 1.5, SPARKLE);
  outlinePass(c, OUTLINE);
  return c;
}

// ---------------------------------------------------------------------------
// Legend + ASCII preview (chars map 1:1 to art-grid pixels)
// ---------------------------------------------------------------------------
const LEGEND = [
  ['.', 'transparent'],
  ['o', OUTLINE],
  ['w', RICE],
  ['s', RICE_SHADE],
  ['n', NORI],
  ['N', NORI_HI],
  ['d', DOUGH],
  ['h', DOUGH_SHADE],
  ['b', DOUGH_DEEP],
  ['f', FRUIT],
  ['g', FRUIT_DEEP],
  ['c', FRUIT_CORE],
  ['y', SPARKLE],
  ['l', LEAF],
  ['k', LEAF_DARK],
  ['t', STEM],
];
const COLOR_TO_CHAR = new Map();
for (const [ch, rgb] of LEGEND) {
  if (ch === '.') continue;
  const key = rgbToKey(rgb);
  if (!COLOR_TO_CHAR.has(key)) COLOR_TO_CHAR.set(key, ch); // first wins (nori before leaf etc.)
}
function rgbToKey(rgb) {
  return `${rgb[0]},${rgb[1]},${rgb[2]}`;
}

function asciiGrid(canvas) {
  const rows = [];
  for (let y = 0; y < canvas.height; y++) {
    let row = '';
    for (let x = 0; x < canvas.width; x++) {
      const i = (y * canvas.width + x) * 4;
      if (canvas.data[i + 3] === 0) {
        row += '.';
        continue;
      }
      const key = rgbToKey([canvas.data[i], canvas.data[i + 1], canvas.data[i + 2]]);
      row += COLOR_TO_CHAR.get(key) ?? '?';
    }
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const SPRITES = [
  { id: 'rice-ball', name: 'Rice ball', build: buildRiceBall },
  { id: 'dumpling', name: 'Dumpling', build: buildDumpling },
  { id: 'spirit-fruit', name: 'Spirit fruit', build: buildSpiritFruit },
];

const OUT_DIR = OUT('assets', 'foods', 'icons', 'outline', '32px', 'custom');

let failed = 0;
for (const sprite of SPRITES) {
  const art = sprite.build();
  const png = scaleCanvas(art, 2); // 32x32, pack convention (2x NN upscale)
  const file = join(OUT_DIR, `${sprite.id}.png`);
  const bytes = encodePNG(png.width, png.height, png.data);
  if (!PREVIEW) {
    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(file, bytes);
    console.log(`wrote ${file} (${png.width}x${png.height}, ${bytes.length} bytes)`);
  }

  // --- Validate: size, palette membership, binary alpha, outline presence --
  // Preview mode round-trips the ACTUAL file on disk when it exists (genuine
  // decode); otherwise it validates the in-memory canvas.
  const decoded =
    PREVIEW && existsSync(file) ? decodePNG(file) : { width: png.width, height: png.height, data: png.data };
  if (decoded.width !== 32 || decoded.height !== 32) {
    console.error(`FAIL ${sprite.id}: expected 32x32, got ${decoded.width}x${decoded.height}`);
    failed += 1;
  }
  const paletteKeys = new Set([...PALETTE_SET].map((h) => {
    const rgb = hex(`#${h}`);
    return rgbToKey(rgb);
  }));
  let outlinePx = 0;
  for (let i = 0; i < decoded.data.length; i += 4) {
    const a = decoded.data[i + 3];
    if (a !== 0 && a !== 255) {
      console.error(`FAIL ${sprite.id}: non-binary alpha ${a} at byte ${i}`);
      failed += 1;
      break;
    }
    if (a === 0) continue;
    const key = rgbToKey([decoded.data[i], decoded.data[i + 1], decoded.data[i + 2]]);
    if (!paletteKeys.has(key)) {
      console.error(`FAIL ${sprite.id}: color rgb(${key}) is not in palette.hex`);
      failed += 1;
      break;
    }
    if (key === rgbToKey(OUTLINE)) outlinePx += 1;
  }
  if (outlinePx === 0) {
    console.error(`FAIL ${sprite.id}: no 1px outline ink found`);
    failed += 1;
  }

  // --- ASCII preview of the 16x16 ART GRID (decoding the file) --------------
  // The file is an exact 2x NN upscale, so sample every 2nd texel to show
  // the true art grid.
  const rows = asciiGrid({ width: decoded.width, height: decoded.height, data: decoded.data });
  console.log(`\n${sprite.name} (${sprite.id}) — 16x16 art grid (32x32 file is a 2x upscale):`);
  for (let y = 0; y < rows.length; y += 2) {
    const artRow = rows[y]
      .split('')
      .filter((_, x) => x % 2 === 0)
      .join('');
    console.log(`  ${artRow}`);
  }
  if (rows.some((r) => r.includes('?'))) {
    console.error(`FAIL ${sprite.id}: unknown colors in preview`);
    failed += 1;
  }
}

if (PREVIEW) {
  console.log(`\nlegend: ${LEGEND.map(([ch, rgb]) => (ch === '.' ? `${ch}=transparent` : `${ch}=${'#' + rgbToKey(rgb).split(',').map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`)).join(' ')}`);
}

if (failed > 0) {
  console.error(`\n${failed} validation failure(s)`);
  process.exit(1);
}
if (!PREVIEW) {
  console.log('Done. 3 custom food sprites written (16x16 art, 1px outline, 2x upscale to 32x32).');
} else {
  console.log('\nPreview OK (decoded from the written files; palette + outline validated).');
}
