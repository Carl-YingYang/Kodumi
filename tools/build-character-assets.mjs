#!/usr/bin/env node
/**
 * Build-time character asset pipeline.
 *
 * Reads the AI-generated sprite exports in `assets/kodumi_char/<Name>/`,
 * normalizes every PNG of a character onto ONE common canvas with a
 * consistent bottom-center foot-point anchor, writes clean files to
 * `assets/characters-v2/<id>/`, generates the Metro-compatible
 * `src/features/companions/characterManifest.ts` (static `require()` calls)
 * and dev-only contact sheets + a report into `tools/output/`.
 *
 * Handles the known inconsistencies WITHOUT hand edits:
 *  - `rotation/` (Kodumi) vs `rotations/`
 *  - state folder casing (`Idle` vs `eating`)
 *  - per-character canvas sizes (64 rotations vs 84/88 animation frames)
 *  - Kodumi has no `surprised`; Kernel Kitsune has an extra `blinkk`
 *    (mapped to nothing, reported as warning) and no `eating`
 *  - metadata.json keys are prompt-derived and ignored
 *
 * Pixel-perfect rendering support: expo-image (v58) has no nearest-neighbor
 * filter, so runtime upscaling is bilinear-smoothed on both platforms. The
 * pipeline therefore bakes pre-scaled sets (nearest-neighbor, x4 and x6 by
 * default) that render EXACTLY at integer multiples of the source grid: a
 * set is displayed 1:1 (k=set) or downscaled by an exact integer divisor
 * (k=2 from x4, k=3 from x6), which stays pixel-exact even under bilinear
 * sampling. `getPixelPerfectSize()` on the runtime side picks the k/set.
 *
 * Silhouette support: locked companions get TWO baked masks per rotation and
 * the idle frame — a SOLID mask (white where alpha > 0) and a 1px-dilated
 * OUTER rim mask (white). Runtime tints rim (behind) + solid (front) with
 * the theme tokens: one solid shape, no outline-only artifacts.
 *
 * Pure Node built-ins (zlib) — no image dependencies. Nearest-neighbor only,
 * never resamples with smoothing.
 *
 * Usage:
 *   node tools/build-character-assets.mjs [--report-only] [--prescale=4,6|none]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(REPO_ROOT, 'assets', 'kodumi_char');
const OUT_DIR = path.join(REPO_ROOT, 'assets', 'characters-v2');
const DEV_DIR = path.join(REPO_ROOT, 'tools', 'output');
const SHEET_DIR = path.join(DEV_DIR, 'contact-sheets');
const MANIFEST_PATH = path.join(REPO_ROOT, 'src', 'features', 'companions', 'characterManifest.ts');
const CATALOG_PATH = path.join(REPO_ROOT, 'src', 'features', 'companions', 'catalog.ts');

const args = process.argv.slice(2);
const REPORT_ONLY = args.includes('--report-only');
// Pre-scaled nearest-neighbor sets for pixel-perfect rendering. Chosen so
// every useful integer k (1,2,3,4,6) renders exactly: k=1 -> base, k=2/4 ->
// x4, k=3/6 -> x6. Override with --prescale=4,6 or disable with --prescale=none.
const prescaleArg = args.find((a) => a.startsWith('--prescale'));
const PRESCALE = prescaleArg
  ? prescaleArg.split('=')[1] === 'none'
    ? []
    : prescaleArg.split('=')[1].split(',').map(Number).filter((n) => n > 1)
  : [4, 6];

const DIRECTIONS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
const STATES = ['idle', 'happy', 'sad', 'surprised', 'eating', 'sleeping'];
// Which state to show when the requested one is missing on disk.
const STATE_FALLBACKS = {
  surprised: ['happy', 'idle'],
  eating: ['happy', 'idle'],
  happy: ['idle'],
  sad: ['idle'],
  sleeping: ['idle'],
  idle: [],
};
const PAD = 2; // px margin kept around the character on the normalized canvas

// ---------------------------------------------------------------------------
// Minimal PNG codec (8-bit depth, interlace 0, color types 0/2/3/4/6)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

/** Decode a PNG into { w, h, rgba: Uint8Array }. Throws on unsupported layouts. */
function decodePNG(buf, label) {
  if (buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a) {
    throw new Error(`${label}: not a PNG file`);
  }
  let off = 8;
  let w = 0;
  let h = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat = [];
  let palette = null;
  let trns = null;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') {
      palette = Buffer.from(data);
    } else if (type === 'tRNS') {
      trns = Buffer.from(data);
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  if (bitDepth !== 8) throw new Error(`${label}: unsupported bit depth ${bitDepth} (need 8)`);
  if (interlace !== 0) throw new Error(`${label}: interlaced PNG not supported`);
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`${label}: unsupported color type ${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * channels;
  // Un-filter scanlines (filters 0..4).
  const out = Buffer.allocUnsafe(h * stride);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[pos++];
    const rowStart = y * stride;
    const row = raw.subarray(pos, pos + stride);
    pos += stride;
    const prev = y > 0 ? out.subarray(rowStart - stride, rowStart) : null;
    const dst = out.subarray(rowStart, rowStart + stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? dst[x - channels] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= channels ? prev[x - channels] : 0;
      let v = row[x];
      if (filter === 1) v = (v + a) & 0xff;
      else if (filter === 2) v = (v + b) & 0xff;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      dst[x] = v;
    }
  }
  // Expand to RGBA.
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const s = i * channels;
    switch (colorType) {
      case 6:
        rgba[o] = out[s];
        rgba[o + 1] = out[s + 1];
        rgba[o + 2] = out[s + 2];
        rgba[o + 3] = out[s + 3];
        break;
      case 2:
        rgba[o] = out[s];
        rgba[o + 1] = out[s + 1];
        rgba[o + 2] = out[s + 2];
        rgba[o + 3] = 255;
        break;
      case 0:
        rgba[o] = rgba[o + 1] = rgba[o + 2] = out[s];
        rgba[o + 3] = 255;
        break;
      case 4:
        rgba[o] = rgba[o + 1] = rgba[o + 2] = out[s];
        rgba[o + 3] = out[s + 1];
        break;
      case 3: {
        const idx = out[s];
        const p = idx * 3;
        rgba[o] = palette[p];
        rgba[o + 1] = palette[p + 1];
        rgba[o + 2] = palette[p + 2];
        rgba[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
        break;
      }
    }
  }
  return { w, h, rgba };
}

/** Encode RGBA pixels as a PNG (filter 0 rows, max deflate). */
function encodePNG(w, h, rgba) {
  const stride = w * 4;
  const raw = Buffer.allocUnsafe(h * (stride + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0; // filter type none
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const ihdrChunk = pngChunk('IHDR', ihdr);
  const idatChunk = pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 }));
  const iendChunk = pngChunk('IEND', Buffer.alloc(0));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ihdrChunk,
    idatChunk,
    iendChunk,
  ]);
}

// ---------------------------------------------------------------------------
// Pixel helpers
// ---------------------------------------------------------------------------

/** Bounding box of pixels whose alpha exceeds `thr`. */
function alphaBBox(img, thr = 8) {
  const { w, h, rgba } = img;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > thr) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { x: 0, y: 0, w: 0, h: 0, empty: true };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, empty: false };
}

/** Nearest-neighbor resample (no smoothing). */
function resizeNearest(img, nw, nh) {
  const { w, h, rgba } = img;
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(h - 1, Math.floor((y * h) / nh));
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(w - 1, Math.floor((x * w) / nw));
      const s = (sy * w + sx) * 4;
      const d = (y * nw + x) * 4;
      out[d] = rgba[s];
      out[d + 1] = rgba[s + 1];
      out[d + 2] = rgba[s + 2];
      out[d + 3] = rgba[s + 3];
    }
  }
  return { w: nw, h: nh, rgba: out };
}

/** Blit `src` into a transparent canvas so the alpha-bbox foot point
 *  (bottom-center) lands on (anchorX, anchorY). 1:1 pixels unless
 *  `scaleFactor` is a number > 0 (nearest-neighbor). */
function placeOnCanvas(img, bb, canvasW, canvasH, anchorX, anchorY, scaleFactor = 0) {
  let src = img;
  let box = bb;
  if (scaleFactor && scaleFactor !== 1) {
    src = resizeNearest(img, Math.round(img.w * scaleFactor), Math.round(img.h * scaleFactor));
    box = alphaBBox(src);
  }
  const out = new Uint8Array(canvasW * canvasH * 4);
  if (box.empty) return { img: { w: canvasW, h: canvasH, rgba: out }, dx: 0, dy: 0 };
  const dx = Math.round(anchorX - (box.x + box.w / 2));
  const dy = Math.round(anchorY - (box.y + box.h));
  for (let y = 0; y < src.h; y++) {
    const ty = y + dy;
    if (ty < 0 || ty >= canvasH) continue;
    for (let x = 0; x < src.w; x++) {
      const tx = x + dx;
      if (tx < 0 || tx >= canvasW) continue;
      const s = (y * src.w + x) * 4;
      if (src.rgba[s + 3] === 0) continue;
      const d = (ty * canvasW + tx) * 4;
      // Straight-alpha overwrite (no blending needed: opaque over transparent).
      out[d] = src.rgba[s];
      out[d + 1] = src.rgba[s + 1];
      out[d + 2] = src.rgba[s + 2];
      out[d + 3] = src.rgba[s + 3];
    }
  }
  return { img: { w: canvasW, h: canvasH, rgba: out }, dx, dy };
}

/** SOLID silhouette mask: fully opaque white wherever the character has any
 *  alpha, transparent elsewhere. Tinted at runtime with the theme silhouette
 *  token — renders as ONE solid shape (horns, tails, accessories included).
 *  Hard alpha threshold: no half-transparent interior, no dotted artifacts. */
function buildSolidMask(img) {
  const { w, h, rgba } = img;
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    if (rgba[i * 4 + 3] > 8) {
      out[i * 4] = 255;
      out[i * 4 + 1] = 255;
      out[i * 4 + 2] = 255;
      out[i * 4 + 3] = 255;
    }
  }
  return { w, h, rgba: out };
}

/** 1px-dilated OUTER rim mask: every transparent pixel touching the solid
 *  shape (8-neighborhood, so diagonals stay closed) becomes opaque white.
 *  Rendered BEHIND the solid mask and tinted with the theme silhouetteRim
 *  token — in dark mode the rim keeps the black silhouette readable. */
function buildRimMask(img) {
  const { w, h, rgba } = img;
  const solidAt = (x, y) => x >= 0 && y >= 0 && x < w && y < h && rgba[(y * w + x) * 4 + 3] > 8;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (solidAt(x, y)) continue;
      let touching = false;
      for (let dy = -1; dy <= 1 && !touching; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (solidAt(x + dx, y + dy)) {
            touching = true;
            break;
          }
        }
      }
      if (touching) {
        const i = (y * w + x) * 4;
        out[i] = 255;
        out[i + 1] = 255;
        out[i + 2] = 255;
        out[i + 3] = 255;
      }
    }
  }
  return { w, h, rgba: out };
}

function roundUpTo(n, multiple) {
  return Math.ceil(n / multiple) * multiple;
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

function findRotationsDir(charDir) {
  // Standard layout: <Name>/rotations[/]. Some exports (ByteCat, Loopy,
  // Nibble) nest everything one level deeper under a state root
  // (<Name>/Idle/rotations) — accept that too so the character is not
  // silently skipped.
  for (const name of ['rotations', 'rotation']) {
    const p = path.join(charDir, name);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return p;
  }
  for (const entry of fs.readdirSync(charDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    for (const name of ['rotations', 'rotation']) {
      const p = path.join(charDir, entry.name, name);
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return p;
    }
  }
  return null;
}

/**
 * Animations root: <Name>/animations in the standard layout, or the same
 * one-level-deeper nested root (<Name>/Idle/animations) some exports use.
 */
function findAnimationsDir(charDir) {
  const direct = path.join(charDir, 'animations');
  if (fs.existsSync(direct) && fs.statSync(direct).isDirectory()) return direct;
  for (const entry of fs.readdirSync(charDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const nested = path.join(charDir, entry.name, 'animations');
    if (fs.existsSync(nested) && fs.statSync(nested).isDirectory()) return nested;
  }
  return null;
}

function discoverCharacters() {
  const catalogSrc = fs.readFileSync(CATALOG_PATH, 'utf8');
  const catalogIds = new Set([...catalogSrc.matchAll(/id:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]));

  const names = fs
    .readdirSync(SRC_DIR)
    .filter((n) => fs.statSync(path.join(SRC_DIR, n)).isDirectory())
    .sort();

  const characters = [];
  const warnings = [];
  for (const name of names) {
    // Folder display name -> catalog id (normalize spaces to hyphens).
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (!catalogIds.has(id)) {
      warnings.push(`Folder "${name}" normalized to id "${id}" which is NOT in catalog.ts — skipped`);
      continue;
    }
    const rotDir = findRotationsDir(path.join(SRC_DIR, name));
    if (!rotDir) {
      warnings.push(`"${name}": no rotations/ or rotation/ folder — skipped`);
      continue;
    }
    const animDir = findAnimationsDir(path.join(SRC_DIR, name));
    if (!animDir) {
      warnings.push(`"${name}": no animations/ folder — skipped`);
      continue;
    }
    characters.push({ name, id, rotDir, animDir });
  }
  return { characters, warnings, catalogIds };
}

// ---------------------------------------------------------------------------
// Load + normalize one character
// ---------------------------------------------------------------------------

function loadCharacter({ name, id, rotDir, animDir }, warnings) {
  const label = `kodumi_char/${name}`;
  const rotations = {}; // direction -> { file, img, bb }
  const missingRotations = [];
  for (const dir of DIRECTIONS) {
    const file = path.join(rotDir, `${dir}.png`);
    if (!fs.existsSync(file)) {
      missingRotations.push(dir);
      continue;
    }
    const img = decodePNG(fs.readFileSync(file), `${label}/rotations/${dir}.png`);
    rotations[dir] = { file, img, bb: alphaBBox(img) };
  }
  if (missingRotations.length) {
    warnings.push(`"${name}": missing rotation frames: ${missingRotations.join(', ')}`);
  }

  const stateDirs = fs
    .readdirSync(animDir)
    .filter((n) => fs.statSync(path.join(animDir, n)).isDirectory());
  const states = {}; // state -> frame list
  const unknownStates = [];
  for (const dirName of stateDirs) {
    const state = dirName.toLowerCase();
    if (!STATES.includes(state)) {
      unknownStates.push(dirName);
      continue;
    }
    const southDir = path.join(animDir, dirName, 'south');
    if (!fs.existsSync(southDir)) {
      warnings.push(`"${name}": state "${dirName}" has no south/ folder — state skipped`);
      continue;
    }
    const frames = fs
      .readdirSync(southDir)
      .filter((f) => f.endsWith('.png'))
      .sort()
      .map((f) => {
        const img = decodePNG(fs.readFileSync(path.join(southDir, f)), `${label}/${dirName}/south/${f}`);
        return { file: path.join(southDir, f), img, bb: alphaBBox(img) };
      });
    if (!frames.length) {
      warnings.push(`"${name}": state "${dirName}" has no PNG frames — state skipped`);
      continue;
    }
    states[state] = frames;
  }
  if (unknownStates.length) {
    warnings.push(
      `"${name}": unknown animation state folder(s) ${unknownStates.join(', ')} ignored (not in ${STATES.join('/')})`,
    );
  }
  const missingStates = STATES.filter((s) => !(s in states));
  if (missingStates.length) {
    warnings.push(
      `"${name}": missing states ${missingStates.join(', ')} — runtime fallback chain ${JSON.stringify(STATE_FALLBACKS)} applies`,
    );
  }

  return { name, id, rotations, states, missingRotations, missingStates };
}

/** Decide the normalized canvas for a character from all its alpha bboxes. */
function planCanvas(char) {
  const all = [...Object.values(char.rotations), ...Object.values(char.states).flat()];
  let maxW = 0;
  let maxH = 0;
  for (const f of all) {
    if (f.bb.empty) continue;
    maxW = Math.max(maxW, f.bb.w);
    maxH = Math.max(maxH, f.bb.h);
  }
  const canvasW = roundUpTo(maxW + PAD * 2, 4);
  const canvasH = roundUpTo(maxH + PAD * 2, 4);
  return { canvasW, canvasH, anchorX: canvasW / 2, anchorY: canvasH - PAD };
}

/** Per-group bbox height range (informational). */
function groupBBoxStats(char) {
  const groups = { rotations: [], ...Object.fromEntries(Object.keys(char.states).map((s) => [s, []])) };
  for (const f of Object.values(char.rotations)) if (!f.bb.empty) groups.rotations.push(f.bb);
  for (const [state, frames] of Object.entries(char.states)) {
    for (const f of frames) if (!f.bb.empty) groups[state].push(f.bb);
  }
  const stats = {};
  for (const [group, boxes] of Object.entries(groups)) {
    if (!boxes.length) continue;
    const hs = boxes.map((b) => b.h);
    stats[group] = { min: Math.min(...hs), max: Math.max(...hs) };
  }
  return stats;
}

/** Aggregate bbox audit per group. Natural pose variation (a few px) is
 *  expected; only genuine scale mismatches (a group whose height deviates
 *  >25% from the tallest, or a frame below 60% of it) are flagged. */
function scaleAudit(char, canvas) {
  const groups = { rotations: [], ...Object.fromEntries(Object.keys(char.states).map((s) => [s, []])) };
  for (const f of Object.values(char.rotations)) if (!f.bb.empty) groups.rotations.push(f.bb);
  for (const [state, frames] of Object.entries(char.states)) {
    for (const f of frames) if (!f.bb.empty) groups[state].push(f.bb);
  }
  const allH = Object.values(groups).flat().map((b) => b.h);
  const refH = Math.max(...allH);
  const issues = [];
  for (const [group, boxes] of Object.entries(groups)) {
    if (!boxes.length) continue;
    const hs = boxes.map((b) => b.h);
    const min = Math.min(...hs);
    const max = Math.max(...hs);
    const deviation = Math.abs((min + max) / 2 - refH) / refH;
    if (deviation > 0.25) {
      issues.push(
        `${group}: character height ${min}-${max}px vs tallest group ${refH}px (>25% off) — real scale mismatch, NOT auto-stretched`,
      );
    }
    const outlier = boxes.find((b) => b.h < refH * 0.6 || b.h > refH * 1.4);
    if (outlier) {
      issues.push(`${group}: outlier frame bbox ${outlier.w}x${outlier.h} vs tallest ${refH}px`);
    }
  }
  void canvas;
  return issues;
}

// ---------------------------------------------------------------------------
// Contact sheets (dev-only visual proof of alignment)
// ---------------------------------------------------------------------------

function buildContactSheet(char, canvas, sheetOut) {
  const cell = { w: canvas.canvasW + 4, h: canvas.canvasH + 8 };
  const rows = [
    { label: 'rotations', frames: DIRECTIONS.map((d) => char.sheetFrames.rotations[d]).filter(Boolean) },
    ...STATES.filter((s) => char.sheetFrames.states[s]).map((s) => ({
      label: s,
      frames: char.sheetFrames.states[s],
    })),
  ];
  const maxCols = Math.max(...rows.map((r) => r.frames.length));
  const W = maxCols * cell.w + 8;
  const H = rows.length * cell.h + 8;
  const rgba = new Uint8Array(W * H * 4);
  const bg = [22, 24, 29, 255];
  const line = [58, 64, 82, 255];
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4] = bg[0];
    rgba[i * 4 + 1] = bg[1];
    rgba[i * 4 + 2] = bg[2];
    rgba[i * 4 + 3] = 255;
  }
  rows.forEach((row, r) => {
    const rowY = 4 + r * cell.h;
    // Anchor line at the character foot point of every row.
    const footY = rowY + 2 + (canvas.anchorY - 1);
    for (let x = 0; x < W; x++) {
      const d = (footY * W + x) * 4;
      rgba[d] = line[0];
      rgba[d + 1] = line[1];
      rgba[d + 2] = line[2];
    }
    row.frames.forEach((frame, c) => {
      const ox = 4 + c * cell.w + 2;
      const oy = rowY + 2;
      for (let y = 0; y < frame.img.h; y++) {
        for (let x = 0; x < frame.img.w; x++) {
          const s = (y * frame.img.w + x) * 4;
          if (frame.img.rgba[s + 3] === 0) continue;
          const d = ((oy + y) * W + (ox + x)) * 4;
          rgba[d] = frame.img.rgba[s];
          rgba[d + 1] = frame.img.rgba[s + 1];
          rgba[d + 2] = frame.img.rgba[s + 2];
          rgba[d + 3] = 255;
        }
      }
    });
  });
  const outPath = path.join(SHEET_DIR, `${char.id}.png`);
  fs.writeFileSync(outPath, encodePNG(W, H, rgba));
  return outPath;
}

// ---------------------------------------------------------------------------
// Manifest generation (static requires — Metro cannot handle dynamic ones)
// ---------------------------------------------------------------------------

function manifestTS(normalized) {
  const lines = [];
  lines.push('// AUTO-GENERATED by tools/build-character-assets.mjs. Do not edit by hand.');
  lines.push('// Source: assets/kodumi_char/<Name>/ — normalized onto per-character canvases');
  lines.push('// with a consistent bottom-center foot-point anchor (no resampling).');
  lines.push("import type { ImageSourcePropType } from 'react-native';");
  lines.push('');
  lines.push('/** Pre-scaled nearest-neighbor sets baked by the pipeline (pixel-perfect rendering). */');
  lines.push(`export const CHARACTER_SCALES = [${PRESCALE.join(', ')}] as const;`);
  lines.push('');
  lines.push('export type CharacterScale = (typeof CHARACTER_SCALES)[number];');
  lines.push('');
  lines.push('export const CHARACTER_DIRS = [');
  for (const d of DIRECTIONS) lines.push(`  '${d}',`);
  lines.push('] as const;');
  lines.push('');
  lines.push('export type CharacterDirection = (typeof CHARACTER_DIRS)[number];');
  lines.push('');
  lines.push('export const CHARACTER_STATES = [');
  for (const s of STATES) lines.push(`  '${s}',`);
  lines.push('] as const;');
  lines.push('');
  lines.push('export type CharacterAnimState = (typeof CHARACTER_STATES)[number];');
  lines.push('');
  lines.push('/** Runtime fallback order when a state is missing on disk. */');
  lines.push('export const CHARACTER_STATE_FALLBACKS: Record<CharacterAnimState, readonly CharacterAnimState[]> = {');
  for (const s of STATES) {
    lines.push(`  ${s}: [${STATE_FALLBACKS[s].map((f) => `'${f}'`).join(', ')}],`);
  }
  lines.push('};');
  lines.push('');
  lines.push('/** One full art set (rotations + animation frames) at a fixed scale. */');
  lines.push('export interface CharacterArtSet {');
  lines.push('  rotations: Record<CharacterDirection, ImageSourcePropType | null>;');
  lines.push('  states: Partial<Record<CharacterAnimState, ImageSourcePropType[]>>;');
  lines.push('}');
  lines.push('');
  lines.push('/** Silhouette masks for locked companions (white, tinted at runtime). */');
  lines.push('export interface CharacterMaskSet {');
  lines.push('  rotations: Record<CharacterDirection, ImageSourcePropType | null>;');
  lines.push('  idle: ImageSourcePropType | null;');
  lines.push('}');
  lines.push('');
  lines.push('export interface CharacterArt {');
  lines.push('  /** Normalized canvas size every frame of this character shares. */');
  lines.push('  size: { w: number; h: number };');
  lines.push('  /** Foot-point anchor (bottom-center) on the normalized canvas. */');
  lines.push('  anchor: { x: number; y: number };');
  lines.push('  rotations: Record<CharacterDirection, ImageSourcePropType | null>;');
  lines.push('  states: Partial<Record<CharacterAnimState, ImageSourcePropType[]>>;');
  lines.push('  /** Pre-scaled nearest-neighbor sets: display k=4/6 at 1:1, k=2/3 by exact');
  lines.push('   *  integer-divisor downscale (k=2 from x4, k=3 from x6) — pixel-exact');
  lines.push('   *  even when the renderer samples bilinearly. */');
  lines.push('  scaled: Record<CharacterScale, CharacterArtSet>;');
  lines.push('  /** Solid + 1px outer rim masks for locked silhouettes (rim renders');
  lines.push('   *  behind solid; both tinted with the theme tokens at runtime). */');
  lines.push('  mask: {');
  lines.push('    solid: CharacterMaskSet;');
  lines.push('    rim: CharacterMaskSet;');
  lines.push('    scaled: Record<CharacterScale, { solid: CharacterMaskSet; rim: CharacterMaskSet }>;');
  lines.push('  };');
  lines.push('  /** States requested by the app that have no art on disk. */');
  lines.push('  missingStates: CharacterAnimState[];');
  lines.push('  missingRotations: CharacterDirection[];');
  lines.push('  /** Decoded bytes per frame at base scale (w * h * 4). */');
  lines.push('  bytesPerFrameDecoded: number;');
  lines.push('  /** Decoded bytes per frame of each pre-scaled set. */');
  lines.push('  bytesPerFrameDecodedScaled: Record<CharacterScale, number>;');
  lines.push('}');
  lines.push('');
  lines.push('export const CHARACTER_ART: Record<string, CharacterArt> = {');
  for (const entry of normalized) {
    const { char, canvas, out } = entry;
    lines.push(`  '${char.id}': {`);
    lines.push(`    size: { w: ${canvas.canvasW}, h: ${canvas.canvasH} },`);
    lines.push(`    anchor: { x: ${canvas.anchorX}, y: ${canvas.anchorY} },`);
    lines.push('    rotations: {');
    for (const d of DIRECTIONS) {
      const f = out.rotations[d];
      const req = f
        ? `require('../../../assets/characters-v2/${char.id}/rotations/${d}.png')`
        : 'null';
      lines.push(`      '${d}': ${req},`);
    }
    lines.push('    },');
    // Pre-scaled sets (pixel-perfect rendering).
    lines.push('    scaled: {');
    for (const factor of PRESCALE) {
      lines.push(`      ${factor}: {`);
      lines.push('        rotations: {');
      for (const d of DIRECTIONS) {
        const f = out.rotations[d];
        const req = f ? `require('../../../assets/characters-v2/${char.id}/rotations@x${factor}/${d}.png')` : 'null';
        lines.push(`          '${d}': ${req},`);
      }
      lines.push('        },');
      lines.push('        states: {');
      for (const s of STATES.filter((st) => out.states[st])) {
        const frames = out.states[s];
        lines.push(`          ${s}: [`);
        frames.forEach((_, i) => {
          const idx = String(i).padStart(2, '0');
          lines.push(`            require('../../../assets/characters-v2/${char.id}/states@x${factor}/${s}/${s}_${idx}.png'),`);
        });
        lines.push('          ],');
      }
      lines.push('        },');
      lines.push('      },');
    }
    lines.push('    },');
    // Silhouette masks (solid + rim), base scale and pre-scaled sets.
    lines.push('    mask: {');
    for (const kind of ['solid', 'rim']) {
      lines.push(`      ${kind}: {`);
      lines.push('        rotations: {');
      for (const d of DIRECTIONS) {
        const has = Boolean(out.rotations[d]);
        const req = has ? `require('../../../assets/characters-v2/${char.id}/mask/${kind}/rotations/${d}.png')` : 'null';
        lines.push(`          '${d}': ${req},`);
      }
      lines.push('        },');
      const idleFrames = out.states.idle;
      lines.push(
        `        idle: ${idleFrames ? `require('../../../assets/characters-v2/${char.id}/mask/${kind}/states/idle/idle_00.png')` : 'null'},`,
      );
      lines.push('      },');
    }
    lines.push('      scaled: {');
    for (const factor of PRESCALE) {
      lines.push(`        ${factor}: {`);
      for (const kind of ['solid', 'rim']) {
        lines.push(`          ${kind}: {`);
          lines.push('            rotations: {');
          for (const d of DIRECTIONS) {
            const has = Boolean(out.rotations[d]);
            const req = has ? `require('../../../assets/characters-v2/${char.id}/mask/${kind}@x${factor}/rotations/${d}.png')` : 'null';
            lines.push(`              '${d}': ${req},`);
          }
          lines.push('            },');
          const idleFrames = out.states.idle;
          lines.push(
            `            idle: ${idleFrames ? `require('../../../assets/characters-v2/${char.id}/mask/${kind}@x${factor}/states/idle/idle_00.png')` : 'null'},`,
          );
          lines.push('          },');
        }
        lines.push('        },');
      }
      lines.push('      },');
    lines.push('    },');
    lines.push('    states: {');
    for (const s of STATES.filter((st) => out.states[st])) {
      const frames = out.states[s];
      lines.push(`      ${s}: [`);
      frames.forEach((_, i) => {
        const idx = String(i).padStart(2, '0');
        lines.push(`        require('../../../assets/characters-v2/${char.id}/states/${s}/${s}_${idx}.png'),`);
      });
      lines.push('      ],');
    }
    lines.push('    },');
    lines.push(`    missingStates: [${char.missingStates.map((s) => `'${s}'`).join(', ')}],`);
    lines.push(`    missingRotations: [${char.missingRotations.map((s) => `'${s}'`).join(', ')}],`);
    lines.push(`    bytesPerFrameDecoded: ${canvas.canvasW * canvas.canvasH * 4},`);
    lines.push('    bytesPerFrameDecodedScaled: {');
    for (const factor of PRESCALE) {
      lines.push(`      ${factor}: ${canvas.canvasW * factor * (canvas.canvasH * factor) * 4},`);
    }
    lines.push('    },');
    lines.push('  },');
  }
  lines.push('};');
  lines.push('');
  lines.push('export const CHARACTER_ART_IDS = Object.keys(CHARACTER_ART);');
  lines.push('');
  lines.push('export function hasCharacterArt(companionId: string): boolean {');
  lines.push('  return Object.prototype.hasOwnProperty.call(CHARACTER_ART, companionId);');
  lines.push('}');
  lines.push('');
  lines.push('/** Resolve a requested state to available frames, applying the fallback chain. */');
  lines.push('export function resolveCharacterState(');
  lines.push('  companionId: string,');
  lines.push('  state: CharacterAnimState,');
  lines.push('): { state: CharacterAnimState; frames: ImageSourcePropType[]; fellBack: boolean } | null {');
  lines.push('  const art = CHARACTER_ART[companionId];');
  lines.push('  if (!art) return null;');
  lines.push('  const chain: CharacterAnimState[] = [state, ...CHARACTER_STATE_FALLBACKS[state], "idle"];');
  lines.push('  for (const candidate of chain) {');
  lines.push('    const frames = art.states[candidate];');
  lines.push('    if (frames && frames.length > 0) {');
  lines.push('      return { state: candidate, frames, fellBack: candidate !== state };');
  lines.push('    }');
  lines.push('  }');
  lines.push('  return null;');
  lines.push('}');
  lines.push('');
  return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main() {
  const report = [];
  const say = (s = '') => {
    console.log(s);
    report.push(s);
  };
  say(`# build-character-assets report`);
  say(`mode: ${REPORT_ONLY ? 'REPORT-ONLY (no files written)' : 'BUILD'}`);
  say('');

  const { characters, warnings } = discoverCharacters();
  say(`source folders: ${characters.length} mapped, warnings: ${warnings.length}`);
  for (const w of warnings) say(`  [discover] ${w}`);
  say('');

  const loaded = characters.map((c) => loadCharacter(c, warnings));
  const planned = loaded.map((char) => ({ char, canvas: planCanvas(char) }));

  say('## Per-character plan (normalized canvas, alpha bbox audit)');
  let totalFrames = 0;
  let totalDecodedBytes = 0;
  let totalDiskBytes = 0;
  const perCompanionMemory = [];
  const scaledDecoded = {};
  for (const factor of PRESCALE) scaledDecoded[factor] = 0;
  for (const { char, canvas } of planned) {
    const rotFrames = Object.keys(char.rotations).length;
    const stateFrameCount = Object.values(char.states).reduce((n, f) => n + f.length, 0);
    const frames = rotFrames + stateFrameCount;
    totalFrames += frames;
    const decoded = canvas.canvasW * canvas.canvasH * 4 * frames;
    totalDecodedBytes += decoded;
    for (const factor of PRESCALE) {
      scaledDecoded[factor] += frames * canvas.canvasW * factor * canvas.canvasH * factor * 4;
    }
    perCompanionMemory.push([char.id, decoded]);
    const sizes = new Set(
      [...Object.values(char.rotations), ...Object.values(char.states).flat()].map((f) => `${f.img.w}x${f.img.h}`),
    );
    say(
      `  ${char.id}: canvas ${canvas.canvasW}x${canvas.canvasH} anchor (${canvas.anchorX},${canvas.anchorY}), ` +
        `${rotFrames} rotations + ${stateFrameCount} animation frames = ${frames} total, ` +
        `source canvas sizes {${[...sizes].join(', ')}}, decoded ≈ ${(decoded / 1024 / 1024).toFixed(2)} MB, ` +
        `missing states: ${char.missingStates.join(',') || 'none'}`,
    );
    const stats = groupBBoxStats(char);
    say(
      `    bbox h by group — ` +
        Object.entries(stats)
          .map(([g, s]) => `${g}:${s.min}-${s.max}px`)
          .join(', '),
    );
    const issues = scaleAudit(char, canvas);
    for (const i of issues) say(`    [scale-drift] ${char.id} ${i}`);
  }
  say('');
  const scaledTotals = PRESCALE.map(
    (f) => ` x${f} set ≈ ${(scaledDecoded[f] / 1024 / 1024).toFixed(2)} MB`,
  ).join(', ');
  say(
    `## Totals: ${totalFrames} frames per scale set (${PRESCALE.length ? `base + ${PRESCALE.map((f) => `x${f}`).join('/')}` : 'base only'})` +
      ` — decoded memory per set: base ≈ ${(totalDecodedBytes / 1024 / 1024).toFixed(2)} MB` +
      `${PRESCALE.length ? `,${scaledTotals}` : ''} (if every frame of every companion is decoded at that scale)`,
  );
  say('');

  if (REPORT_ONLY) {
    fs.mkdirSync(DEV_DIR, { recursive: true });
    fs.writeFileSync(path.join(DEV_DIR, 'build-report.txt'), report.join('\n') + '\n');
    return;
  }

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.rmSync(SHEET_DIR, { recursive: true, force: true });
  fs.mkdirSync(SHEET_DIR, { recursive: true });

  const normalized = [];
  const diskGroups = { base: 0, scaled: 0, masks: 0 };
  for (const { char, canvas } of planned) {
    const charOutDir = path.join(OUT_DIR, char.id);
    const out = { rotations: {}, states: {} };
    let charDisk = 0;
    const writeImg = (rel, img) => {
      const abs = path.join(charOutDir, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      const buf = encodePNG(img.w, img.h, img.rgba);
      fs.writeFileSync(abs, buf);
      charDisk += buf.length;
      const group = rel.includes('@x') ? 'scaled' : rel.startsWith('mask') ? 'masks' : 'base';
      diskGroups[group] += buf.length;
    };
    for (const d of DIRECTIONS) {
      const f = char.rotations[d];
      if (!f) continue;
      const placed = placeOnCanvas(f.img, f.bb, canvas.canvasW, canvas.canvasH, canvas.anchorX, canvas.anchorY);
      writeImg(path.join('rotations', `${d}.png`), placed.img);
      out.rotations[d] = { file: path.join('rotations', `${d}.png`), img: placed.img, dx: placed.dx, dy: placed.dy };
      if (PRESCALE.length) {
        for (const factor of PRESCALE) {
          const scaled = resizeNearest(placed.img, canvas.canvasW * factor, canvas.canvasH * factor);
          writeImg(path.join(`rotations@x${factor}`, `${d}.png`), scaled);
        }
      }
    }
    for (const s of STATES.filter((st) => char.states[st])) {
      const frames = char.states[s];
      out.states[s] = [];
      frames.forEach((f, i) => {
        const placed = placeOnCanvas(f.img, f.bb, canvas.canvasW, canvas.canvasH, canvas.anchorX, canvas.anchorY);
        const idx = String(i).padStart(2, '0');
        const rel = path.join('states', s, `${s}_${idx}.png`);
        writeImg(rel, placed.img);
        out.states[s].push({ file: rel, img: placed.img, dx: placed.dx, dy: placed.dy });
        if (PRESCALE.length) {
          for (const factor of PRESCALE) {
            const scaled = resizeNearest(placed.img, canvas.canvasW * factor, canvas.canvasH * factor);
            writeImg(path.join(`states@x${factor}`, s, `${s}_${idx}.png`), scaled);
          }
        }
      });
    }
    char.sheetFrames = {
      rotations: Object.fromEntries(Object.entries(out.rotations).map(([d, f]) => [d, f])),
      states: Object.fromEntries(Object.entries(out.states).map(([s, fs2]) => [s, fs2])),
    };
    // Silhouette masks (locked companions): SOLID + 1px outer rim for the 8
    // rotations and the idle frame 0, at base scale and every pre-scaled set
    // (masks align with the scaled sprites so runtime stays pixel-exact).
    const maskSets = [{ suffix: '', factor: 1 }, ...PRESCALE.map((f) => ({ suffix: `@x${f}`, factor: f }))];
    for (const d of DIRECTIONS) {
      const f = out.rotations[d];
      if (!f) continue;
      for (const m of maskSets) {
        const src =
          m.factor === 1 ? f.img : resizeNearest(f.img, canvas.canvasW * m.factor, canvas.canvasH * m.factor);
        writeImg(path.join('mask', 'solid' + m.suffix, 'rotations', `${d}.png`), buildSolidMask(src));
        writeImg(path.join('mask', 'rim' + m.suffix, 'rotations', `${d}.png`), buildRimMask(src));
      }
    }
    const idleFramesOut = out.states.idle;
    if (idleFramesOut && idleFramesOut.length) {
      for (const m of maskSets) {
        const src =
          m.factor === 1
            ? idleFramesOut[0].img
            : resizeNearest(idleFramesOut[0].img, canvas.canvasW * m.factor, canvas.canvasH * m.factor);
        writeImg(path.join('mask', 'solid' + m.suffix, 'states', 'idle', 'idle_00.png'), buildSolidMask(src));
        writeImg(path.join('mask', 'rim' + m.suffix, 'states', 'idle', 'idle_00.png'), buildRimMask(src));
      }
    }
    const sheetPath = buildContactSheet(char, canvas, SHEET_DIR);
    totalDiskBytes += charDisk;
    normalized.push({ char, canvas, out, sheetPath, diskBytes: charDisk });
    say(
      `  wrote ${char.id}: ${Object.keys(out.rotations).length} rotations + ${Object.values(out.states).reduce((n, f) => n + f.length, 0)} frames, ` +
        `disk ${(charDisk / 1024).toFixed(0)} KB, sheet ${path.relative(REPO_ROOT, sheetPath)}`,
    );
  }
  say('');
  say(`## Output: ${OUT_DIR ? path.relative(REPO_ROOT, OUT_DIR) : ''}`);
  say(
    `disk total: ${(totalDiskBytes / 1024).toFixed(0)} KB ` +
      `(base ${Math.round(diskGroups.base / 1024)} KB, pre-scaled ${Math.round(diskGroups.scaled / 1024)} KB, masks ${Math.round(diskGroups.masks / 1024)} KB)`,
  );
  say(`manifest: ${path.relative(REPO_ROOT, MANIFEST_PATH)}`);
  fs.writeFileSync(MANIFEST_PATH, manifestTS(normalized));

  say('');
  say('## Remaining warnings');
  if (!warnings.length) say('  none');
  for (const w of warnings) say(`  - ${w}`);

  fs.mkdirSync(DEV_DIR, { recursive: true });
  fs.writeFileSync(path.join(DEV_DIR, 'build-report.txt'), report.join('\n') + '\n');
  say('');
  say('done.');
}

main();
