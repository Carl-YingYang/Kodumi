#!/usr/bin/env node
/**
 * CodeQuest sprite generator.
 *
 * Produces five original pixel-art companion characters with 4 animation
 * states (idle, happy, confused, celebrate), 4 frames each, at three integer
 * scales (96 / 128 / 192), plus app icons, a sparkle particle sprite, the
 * TypeScript sprite registry and preview contact sheets.
 *
 * Pure Node built-ins. Deterministic. Run: bun tools/generate-sprites.mjs
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = (...p) => join(ROOT, ...p);

// ---------------------------------------------------------------------------
// Minimal PNG encoder (RGBA, 8-bit, no filter)
// ---------------------------------------------------------------------------
const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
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
    raw[y * (stride + 1)] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function savePNG(path, canvas) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodePNG(canvas.width, canvas.height, canvas.data));
}

// ---------------------------------------------------------------------------
// Canvas + drawing primitives
// ---------------------------------------------------------------------------
function makeCanvas(w, h) {
  return { width: w, height: h, data: Buffer.alloc(w * h * 4) };
}
function hex(str, a = 255) {
  const r = parseInt(str.slice(1, 3), 16);
  const g = parseInt(str.slice(3, 5), 16);
  const b = parseInt(str.slice(5, 7), 16);
  return [r, g, b, a];
}
function putPx(c, x, y, rgb) {
  if (x < 0 || y < 0 || x >= c.width || y >= c.height) return;
  const i = (y * c.width + x) * 4;
  if (rgb === null) {
    c.data[i] = 0; c.data[i + 1] = 0; c.data[i + 2] = 0; c.data[i + 3] = 0;
    return;
  }
  c.data[i] = rgb[0]; c.data[i + 1] = rgb[1]; c.data[i + 2] = rgb[2]; c.data[i + 3] = rgb[3] ?? 255;
}
function getAlpha(c, x, y) {
  if (x < 0 || y < 0 || x >= c.width || y >= c.height) return 0;
  return c.data[(y * c.width + x) * 4 + 3];
}
function fillRect(c, x, y, w, h, rgb, clip = {}) {
  for (let yy = y; yy < y + h; yy++) {
    if (clip.maxY !== undefined && yy > clip.maxY) continue;
    if (clip.minY !== undefined && yy < clip.minY) continue;
    for (let xx = x; xx < x + w; xx++) putPx(c, xx, yy, rgb);
  }
}
function fillEllipse(c, cx, cy, rx, ry, rgb, clip = {}) {
  const x0 = Math.floor(cx - rx) - 1, x1 = Math.ceil(cx + rx) + 1;
  const y0 = Math.floor(cy - ry) - 1, y1 = Math.ceil(cy + ry) + 1;
  for (let y = y0; y <= y1; y++) {
    if (clip.maxY !== undefined && y > clip.maxY) continue;
    if (clip.minY !== undefined && y < clip.minY) continue;
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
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
/** Arc band of an ellipse (optionally rotated), used for rings and tails. */
function fillRingArc(c, cx, cy, a, b, rIn, rOut, a0deg, a1deg, rotDeg, rgb, half = 'all') {
  const rot = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const span = Math.max(a, b) + 2;
  for (let y = Math.floor(cy - span); y <= Math.ceil(cy + span); y++) {
    for (let x = Math.floor(cx - span); x <= Math.ceil(cx + span); x++) {
      const dx = x - cx, dy = y - cy;
      const u = cos * dx + sin * dy;
      const v = -sin * dx + cos * dy;
      const val = Math.sqrt((u / a) * (u / a) + (v / b) * (v / b));
      if (val < rIn || val > rOut) continue;
      if (half === 'front' && v <= 0.15) continue;
      if (half === 'back' && v > 0.15) continue;
      putPx(c, x, y, rgb);
    }
  }
}
function plus(c, cx, cy, rgb) {
  putPx(c, cx, cy, rgb);
  putPx(c, cx - 1, cy, rgb);
  putPx(c, cx + 1, cy, rgb);
  putPx(c, cx, cy - 1, rgb);
  putPx(c, cx, cy + 1, rgb);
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
        c.data[i] = rgb[0]; c.data[i + 1] = rgb[1]; c.data[i + 2] = rgb[2];
      }
    }
  }
}
function blit(dst, src, ox, oy) {
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const i = (y * src.width + x) * 4;
      if (src.data[i + 3] === 0) continue;
      const dx = x + ox, dy = y + oy;
      if (dx < 0 || dy < 0 || dx >= dst.width || dy >= dst.height) continue;
      const j = (dy * dst.width + dx) * 4;
      dst.data[j] = src.data[i];
      dst.data[j + 1] = src.data[i + 1];
      dst.data[j + 2] = src.data[i + 2];
      dst.data[j + 3] = src.data[i + 3];
    }
  }
}
function shiftCanvas(src, dx, dy) {
  const out = makeCanvas(src.width, src.height);
  blit(out, src, dx, dy);
  return out;
}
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
function scaleNonInteger(src, w, h) {
  const out = makeCanvas(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (Math.min(src.height - 1, Math.floor((y * src.height) / h)) * src.width + Math.min(src.width - 1, Math.floor((x * src.width) / w))) * 4;
      const j = (y * w + x) * 4;
      out.data[j] = src.data[i];
      out.data[j + 1] = src.data[i + 1];
      out.data[j + 2] = src.data[i + 2];
      out.data[j + 3] = src.data[i + 3];
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Shared palette
// ---------------------------------------------------------------------------
const NAVY = hex('#273451');
const WHITE = hex('#FFFFFF');
const BLUSH = hex('#FFB3A8');
const GOLD = hex('#FFE08A');
const SWEAT = hex('#9CC2F5');

// ---------------------------------------------------------------------------
// Character builders (each returns a 32x32 body canvas WITH outline applied)
// ---------------------------------------------------------------------------
function paintFace(c, face, eyeMode, mouthMode) {
  const O = NAVY;
  const [lx, ly, lw, lh] = face.eyes[0];
  const [rx, ry, rw, rh] = face.eyes[1];
  const eye = (x, y, w, h, mode) => {
    if (mode === 'open') {
      fillRect(c, x, y, w, h, O);
      if (face.glint === 'tl') putPx(c, x, y, WHITE);
      if (face.glint === 'bl') { putPx(c, x, y + h - 1, WHITE); putPx(c, x + w - 1, y + 1, WHITE); }
    } else if (mode === 'blink') {
      fillRect(c, x, y, w, h, face.restore);
      fillRect(c, x, y + 1, w, 1, O);
    } else if (mode === 'happy') {
      fillRect(c, x, y, w, h, face.restore);
      putPx(c, x, y + 1, O);
      putPx(c, x + 1, y, O);
      putPx(c, x + 2, y + 1, O);
    } else if (mode === 'flat') {
      fillRect(c, x, y, w, h, face.restore);
      fillRect(c, x, y + 1, w, 1, O);
    }
  };
  eye(lx, ly, lw, lh, eyeMode === 'confused' ? 'open' : eyeMode);
  eye(rx, ry, rw, rh, eyeMode === 'confused' ? 'flat' : eyeMode);

  const [mx, my, mw, mh] = face.mouthRect;
  if (mouthMode === 'flat') {
    fillRect(c, mx, my, mw, mh, face.restore);
    fillRect(c, mx, my + Math.floor(mh / 2) - (mh >= 3 ? 1 : 0), mw - 2, 1, O);
  } else if (mouthMode && face.mouths[mouthMode]) {
    face.mouths[mouthMode](c);
  }
  for (const [bx, by] of face.blush) fillRect(c, bx, by, 2, face.blushH ?? 2, BLUSH);
}

function buildNimbus({ armsUp = false } = {}) {
  const c = makeCanvas(32, 32);
  const body = hex('#C9D8FF'), shade = hex('#A3B8F0'), hat = hex('#B7A4FF'), band = hex('#8E79E8');
  // wizard hat (tilted cone + brim + band)
  fillTri(c, 7, 4, 4, 11, 13, 11, hat);
  fillEllipse(c, 10, 11.5, 6, 1.8, hat);
  fillEllipse(c, 10, 11, 6, 0.9, band);
  putPx(c, 6, 7, GOLD);
  putPx(c, 7, 6, GOLD);
  // ghost body
  fillEllipse(c, 16, 18, 8, 8, body);
  fillEllipse(c, 16, 23.5, 6, 3, shade);
  // wavy three-lobed tail
  fillEllipse(c, 9, 26, 2.2, 2.6, body);
  fillEllipse(c, 16, 27, 2.4, 2.4, body);
  fillEllipse(c, 23, 26, 2.2, 2.6, body);
  fillEllipse(c, 12.5, 26, 1.4, 3.2, null);
  fillEllipse(c, 19.5, 26, 1.4, 3.2, null);
  // stubby arm nubs
  const ay = armsUp ? 16 : 20.5;
  fillEllipse(c, 7, ay, 2, 2, body);
  fillEllipse(c, 25, ay, 2, 2, body);
  outlinePass(c, NAVY);
  return c;
}

function buildMochi({ armsUp = false } = {}) {
  const c = makeCanvas(32, 32);
  const body = hex('#FFF2D9'), shade = hex('#F3DCB3'), ear = hex('#FFC9D6'), crown = hex('#FFD866');
  // ears
  fillTri(c, 9, 4, 6, 12, 14, 11, body);
  fillTri(c, 9.5, 7, 8, 11, 12.5, 10.5, ear);
  fillTri(c, 23, 4, 18, 11, 26, 12, body);
  fillTri(c, 22.5, 7, 19.5, 10.5, 24, 11, ear);
  // curled tail (behind body)
  fillRingArc(c, 24, 18, 1, 1, 4.4, 5.6, -75, 85, 0, shade);
  // tiny crown
  fillTri(c, 11, 7.5, 13, 4, 15, 7.5, crown);
  fillTri(c, 14, 7.5, 16, 4, 18, 7.5, crown);
  fillTri(c, 17, 7.5, 19, 4, 21, 7.5, crown);
  fillRect(c, 11, 7, 10, 2, crown);
  // fluffy body blob
  fillEllipse(c, 16, 18, 10, 8, body);
  fillEllipse(c, 16, 13, 9, 5, body);
  fillEllipse(c, 16, 24, 8, 2.6, shade);
  // muzzle + paws
  fillEllipse(c, 16, 19, 5, 2.6, WHITE);
  fillEllipse(c, 10, 25, 2, 2, body);
  fillEllipse(c, 22, 25, 2, 2, body);
  if (armsUp) fillEllipse(c, 26, 13, 1.8, 1.8, body);
  outlinePass(c, NAVY);
  // gems sit on the crown base
  putPx(c, 13, 8, hex('#FF9E6B'));
  putPx(c, 16, 8, hex('#FF9E6B'));
  putPx(c, 19, 8, hex('#FF9E6B'));
  return c;
}

function buildEmber({ armsUp = false } = {}) {
  const c = makeCanvas(32, 32);
  const body = hex('#5D4B78'), shade = hex('#4A3A61'), wing = hex('#F2764F'), wingEdge = hex('#D9553B');
  const horn = hex('#FFE3B3'), belly = hex('#FFB07C');
  // bat wings (behind body)
  if (armsUp) {
    fillTri(c, 7, 4, 2, 17, 14, 15, wingEdge);
    fillTri(c, 8, 7, 4, 16, 13, 14, wing);
    fillTri(c, 25, 4, 29, 17, 18, 15, wingEdge);
    fillTri(c, 24, 7, 28, 16, 19, 14, wing);
  } else {
    fillTri(c, 7, 7, 2, 20, 14, 17, wingEdge);
    fillTri(c, 8, 10, 4, 19, 13, 16, wing);
    fillTri(c, 25, 7, 29, 20, 18, 17, wingEdge);
    fillTri(c, 24, 10, 28, 19, 19, 16, wing);
  }
  // horns
  fillTri(c, 11, 6, 10, 10, 14, 10, horn);
  fillTri(c, 21, 6, 18, 10, 22, 10, horn);
  // body + head
  fillEllipse(c, 16, 14, 7, 5, body);
  fillEllipse(c, 16, 20, 8, 8, body);
  fillEllipse(c, 16, 23, 6.5, 3.4, shade);
  // belly plate
  fillEllipse(c, 16, 22, 5, 4, belly);
  // tail with spade tip
  for (const [x, y] of [[22, 26], [23, 27], [24, 27], [25, 27], [26, 26]]) putPx(c, x, y, shade);
  fillDiamond(c, 27, 24, 1.6, wing);
  outlinePass(c, NAVY);
  return c;
}

function buildMoss({ armsUp = false } = {}) {
  const c = makeCanvas(32, 32);
  const cap = hex('#8ED273'), capLight = hex('#B6E59A'), stem = hex('#F7EEDA'), leaf = hex('#7FC46A');
  // leaf sprout (behind cap)
  fillRect(c, 23, 5, 1, 4, leaf);
  fillEllipse(c, 23, 4.5, 1.6, 1.1, leaf);
  // feet (behind stem body)
  fillRect(c, 11, 24, 3, 4, stem);
  fillRect(c, 18, 24, 3, 4, stem);
  // stem body
  fillRect(c, 11, 14, 10, 11, stem);
  fillEllipse(c, 16, 25, 5, 1.5, stem);
  // mushroom cap (flat underside at y14)
  fillEllipse(c, 16, 12, 10, 6, cap, { maxY: 14 });
  fillEllipse(c, 16, 10, 7, 4, capLight, { maxY: 14 });
  // stubby arms
  const ay = armsUp ? 16 : 20;
  fillEllipse(c, 9, ay, 1.8, 1.8, stem);
  fillEllipse(c, 23, ay, 1.8, 1.8, stem);
  outlinePass(c, NAVY);
  // cap spots
  fillRect(c, 10, 9, 2, 2, WHITE);
  fillRect(c, 21, 8, 2, 2, WHITE);
  fillRect(c, 15, 12, 2, 2, WHITE);
  return c;
}

function buildOrbit({ armsUp = false } = {}) {
  const c = makeCanvas(32, 32);
  const body = hex('#97ABF2'), shade = hex('#7A8EE0'), ring = hex('#CBB8FF');
  // antenna + star
  fillRect(c, 16, 6, 1, 4, body);
  plus(c, 16, 5, GOLD);
  // planetary ring (back half) - sits below the face like a Saturn ring
  const drawRing = (half) => {
    const rot = (-15 * Math.PI) / 180;
    for (let t = 0; t < 360; t += 1) {
      const rad = (t * Math.PI) / 180;
      const u = 12.5 * Math.cos(rad);
      const v = 3 * Math.sin(rad);
      if (half === 'front' && v <= 0.2) continue;
      const xu = Math.round(16 + u * Math.cos(rot) - v * Math.sin(rot));
      const yu = Math.round(19 + u * Math.sin(rot) + v * Math.cos(rot));
      const xv = Math.round(16 + u * Math.cos(rot) - (v + 1.2) * Math.sin(rot));
      const yv = Math.round(19 + u * Math.sin(rot) + (v + 1.2) * Math.cos(rot));
      putPx(c, xu, yu, ring);
      putPx(c, xv, yv, ring);
    }
  };
  drawRing('all');
  // round body
  fillCircle(c, 16, 17, 8, body);
  fillEllipse(c, 16, 20, 6.5, 4, shade);
  // ring front half (passes in front of the body)
  drawRing('front');
  // tiny arm nubs when celebrating
  if (armsUp) {
    fillEllipse(c, 7, 14, 1.8, 1.8, body);
    fillEllipse(c, 25, 14, 1.8, 1.8, body);
  }
  outlinePass(c, NAVY);
  // star decals
  plus(c, 11, 21, WHITE);
  putPx(c, 22, 15, WHITE);
  putPx(c, 23, 14, WHITE);
  return c;
}

// ---------------------------------------------------------------------------
// Face configuration per character
// ---------------------------------------------------------------------------
const FACES = {
  nimbus: {
    eyes: [[11, 16, 2, 3], [19, 16, 2, 3]],
    glint: 'tl',
    restore: hex('#C9D8FF'),
    mouthRect: [13, 21, 6, 3],
    blush: [[8, 20], [21, 20]],
    defaultMouth: 'open',
    mouths: {
      open: (c) => fillEllipse(c, 15.5, 22, 1.5, 0.9, NAVY),
      happy: (c) => fillEllipse(c, 15.5, 22, 1.9, 1.3, NAVY),
      flat: (c) => fillRect(c, 14, 22, 4, 1, NAVY),
    },
  },
  mochi: {
    eyes: [[11, 13, 2, 3], [19, 13, 2, 3]],
    glint: 'tl',
    restore: hex('#FFFFFF'),
    mouthRect: [13, 18, 5, 2],
    blush: [[8, 16], [22, 16]],
    defaultMouth: 'closed',
    mouths: {
      closed: (c) => { putPx(c, 13, 18, NAVY); putPx(c, 14, 19, NAVY); putPx(c, 15, 19, NAVY); putPx(c, 16, 19, NAVY); putPx(c, 17, 18, NAVY); },
      happy: (c) => fillEllipse(c, 15.5, 19, 2, 1.4, NAVY),
      flat: (c) => fillRect(c, 13, 19, 4, 1, NAVY),
    },
  },
  ember: {
    eyes: [[11, 13, 2, 3], [19, 13, 2, 3]],
    glint: 'tl',
    restore: hex('#5D4B78'),
    mouthRect: [12, 17, 9, 3],
    blush: [[9, 16], [21, 16]],
    defaultMouth: 'grin',
    mouths: {
      grin: (c) => { fillEllipse(c, 16, 18, 4, 1.2, NAVY); putPx(c, 13, 19, WHITE); putPx(c, 19, 19, WHITE); },
      happy: (c) => { fillEllipse(c, 16, 18, 3.4, 1.7, NAVY); putPx(c, 14, 20, WHITE); putPx(c, 18, 20, WHITE); },
      flat: (c) => fillRect(c, 13, 18, 5, 1, NAVY),
    },
  },
  moss: {
    eyes: [[12, 17, 2, 2], [18, 17, 2, 2]],
    glint: 'tl',
    restore: hex('#F7EEDA'),
    mouthRect: [14, 19, 5, 2],
    blush: [[10, 19], [20, 19]],
    blushH: 1,
    defaultMouth: 'closed',
    mouths: {
      closed: (c) => { putPx(c, 14, 19, NAVY); putPx(c, 15, 20, NAVY); putPx(c, 16, 20, NAVY); putPx(c, 17, 19, NAVY); },
      happy: (c) => fillEllipse(c, 16, 20, 1.8, 1.2, NAVY),
      flat: (c) => fillRect(c, 14, 20, 4, 1, NAVY),
    },
  },
  orbit: {
    eyes: [[11, 13, 3, 4], [18, 13, 3, 4]],
    glint: 'bl',
    restore: hex('#97ABF2'),
    mouthRect: [14, 20, 5, 4],
    blush: [[9, 19], [21, 19]],
    blushH: 1,
    defaultMouth: 'open',
    mouths: {
      open: (c) => fillEllipse(c, 16, 22, 1.8, 1.6, NAVY),
      happy: (c) => fillEllipse(c, 16, 21.5, 2.2, 1.8, NAVY),
      flat: (c) => fillRect(c, 14, 22, 4, 1, NAVY),
    },
  },
};

const BUILDERS = { nimbus: buildNimbus, mochi: buildMochi, ember: buildEmber, moss: buildMoss, orbit: buildOrbit };
const SWEAT_AT = { nimbus: [26, 11], mochi: [27, 10], ember: [15, 5], moss: [26, 9], orbit: [26, 9] };
const SPARKLE_SETS = {
  a: [[5, 6], [27, 12], [22, 5], [9, 26]],
  b: [[6, 23], [28, 6], [11, 5], [25, 26]],
};

function assertDesignBounds(c, id) {
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      if (getAlpha(c, x, y) === 0) continue;
      if (x < 2 || x > 29 || y < 4 || y > 29) {
        throw new Error(`${id}: content out of safe margins at (${x},${y})`);
      }
    }
  }
}

/** Compose one animation frame. */
function frame(id, { eyes = 'open', mouth, dx = 0, dy = 0, armsUp = false, sweat = false, sparkles = null } = {}) {
  const face = FACES[id];
  const design = BUILDERS[id]({ armsUp });
  paintFace(design, face, eyes, mouth ?? face.defaultMouth);
  assertDesignBounds(design, id);
  const out = shiftCanvas(design, dx, dy);
  if (sweat) {
    const [sx, sy] = SWEAT_AT[id];
    putPx(out, sx + 1, sy, SWEAT);
    putPx(out, sx, sy + 1, SWEAT);
    putPx(out, sx + 1, sy + 1, SWEAT);
    putPx(out, sx + 2, sy + 1, SWEAT);
    putPx(out, sx + 1, sy + 2, SWEAT);
  }
  if (sparkles) {
    sparkles.forEach(([x, y], i) => plus(out, x, y, i % 2 === 0 ? GOLD : WHITE));
  }
  return out;
}

function frameSet(id) {
  return {
    idle: [
      frame(id, { dy: 0 }),
      frame(id, { dy: 1 }),
      frame(id, { dy: 0 }),
      frame(id, { dy: 1, eyes: 'blink' }),
    ],
    happy: [
      frame(id, { eyes: 'happy', mouth: 'happy', dy: 0 }),
      frame(id, { eyes: 'happy', mouth: 'happy', dy: -2 }),
      frame(id, { eyes: 'happy', mouth: 'happy', dy: -4 }),
      frame(id, { eyes: 'happy', mouth: 'happy', dy: -1 }),
    ],
    confused: [
      frame(id, { eyes: 'confused', mouth: 'flat', dx: -1 }),
      frame(id, { eyes: 'confused', mouth: 'flat', dx: 1, sweat: true }),
      frame(id, { eyes: 'confused', mouth: 'flat', dx: -1, sweat: true }),
      frame(id, { eyes: 'open', mouth: 'flat', dx: 0 }),
    ],
    celebrate: [
      frame(id, { eyes: 'happy', mouth: 'happy', armsUp: true, dy: 0 }),
      frame(id, { eyes: 'happy', mouth: 'happy', armsUp: true, dy: -3, sparkles: SPARKLE_SETS.a }),
      frame(id, { eyes: 'happy', mouth: 'happy', armsUp: true, dy: -1 }),
      frame(id, { eyes: 'happy', mouth: 'happy', armsUp: true, dy: -3, sparkles: SPARKLE_SETS.b }),
    ],
  };
}

// ---------------------------------------------------------------------------
// Sparkle particle sprite
// ---------------------------------------------------------------------------
function sparkleSprite() {
  const c = makeCanvas(32, 32);
  const light = GOLD, dark = hex('#E8B24A');
  for (let y = 9; y <= 22; y++) putPx(c, 16, y, y % 2 === 0 ? light : dark);
  for (let x = 9; x <= 22; x++) putPx(c, x, 16, x % 2 === 0 ? light : dark);
  putPx(c, 13, 13, dark); putPx(c, 18, 13, dark); putPx(c, 13, 18, dark); putPx(c, 18, 18, dark);
  fillRect(c, 15, 15, 2, 2, WHITE);
  return c;
}

// ---------------------------------------------------------------------------
// Icon compositions
// ---------------------------------------------------------------------------
function nimbusBase() {
  const c = buildNimbus({});
  paintFace(c, FACES.nimbus, 'open', 'open');
  return c;
}
function monochrome(src) {
  const out = makeCanvas(src.width, src.height);
  for (let i = 0; i < src.data.length; i += 4) {
    if (src.data[i + 3] > 0) {
      out.data[i] = 255; out.data[i + 1] = 255; out.data[i + 2] = 255; out.data[i + 3] = 255;
    }
  }
  return out;
}
function buildIcons(base) {
  // icon.png 1024, opaque, full-bleed blue with nimbus at 24x
  let c = makeCanvas(1024, 1024);
  fillRect(c, 0, 0, 1024, 1024, hex('#5B7CFA'));
  blit(c, scaleCanvas(base, 24), 128, 128);
  savePNG(OUT('assets', 'images', 'icon.png'), c);

  // favicon 48
  c = makeCanvas(48, 48);
  fillRect(c, 0, 0, 48, 48, hex('#5B7CFA'));
  blit(c, scaleNonInteger(base, 48, 48), 0, 0);
  savePNG(OUT('assets', 'images', 'favicon.png'), c);

  // adaptive foreground: transparent, art within center 66%
  c = makeCanvas(1024, 1024);
  blit(c, scaleCanvas(base, 20), 192, 192);
  savePNG(OUT('assets', 'images', 'android-icon-foreground.png'), c);

  // adaptive background: plain fill
  c = makeCanvas(1024, 1024);
  fillRect(c, 0, 0, 1024, 1024, hex('#5B7CFA'));
  savePNG(OUT('assets', 'images', 'android-icon-background.png'), c);

  // adaptive monochrome: white silhouette
  c = makeCanvas(1024, 1024);
  blit(c, scaleCanvas(monochrome(base), 20), 192, 192);
  savePNG(OUT('assets', 'images', 'android-icon-monochrome.png'), c);

  // splash icon 384x512 transparent
  c = makeCanvas(384, 512);
  blit(c, scaleCanvas(base, 9), 48, 112);
  savePNG(OUT('assets', 'images', 'splash-icon.png'), c);
}

// ---------------------------------------------------------------------------
// Preview sheets
// ---------------------------------------------------------------------------
function contactSheet(frames) {
  const ids = ['nimbus', 'mochi', 'ember', 'moss', 'orbit'];
  const states = ['idle', 'happy', 'confused', 'celebrate'];
  const cell = 192, gap = 8, margin = 8;
  const W = margin * 2 + 4 * cell + 3 * gap;
  const H = margin * 2 + 5 * cell + 4 * gap;
  const sheet = makeCanvas(W, H);
  fillRect(sheet, 0, 0, W, H, hex('#F4F8FF'));
  ids.forEach((id, r) => {
    states.forEach((st, col) => {
      blit(sheet, scaleCanvas(frames[id][st][0], 6), margin + col * (cell + gap), margin + r * (cell + gap));
    });
  });
  return sheet;
}
function framesSheet(frames) {
  const ids = ['nimbus', 'mochi', 'ember', 'moss', 'orbit'];
  const cell = 96, gap = 8, margin = 8;
  const W = margin * 2 + 4 * cell + 3 * gap;
  const H = margin * 2 + 5 * cell + 4 * gap;
  const sheet = makeCanvas(W, H);
  fillRect(sheet, 0, 0, W, H, hex('#F4F8FF'));
  ids.forEach((id, r) => {
    frames[id].idle.forEach((f, col) => {
      blit(sheet, scaleCanvas(f, 3), margin + col * (cell + gap), margin + r * (cell + gap));
    });
  });
  return sheet;
}

// ---------------------------------------------------------------------------
// Registry generation
// ---------------------------------------------------------------------------
function registryTS(frames) {
  const ids = ['nimbus', 'mochi', 'ember', 'moss', 'orbit'];
  const states = ['idle', 'happy', 'confused', 'celebrate'];
  const block = (dir) => ids.map((id) => {
    const parts = states.map((st) => {
      const files = [0, 1, 2, 3].map((i) => `require('../../assets/characters/${id}/${dir}${st}_f${i}.png')`);
      return `    ${st}: [\n      ${files.join(',\n      ')},\n    ],`;
    });
    return `  ${id}: {\n${parts.join('\n')}\n  },`;
  }).join('\n');
  return `// AUTO-GENERATED by tools/generate-sprites.mjs. Do not edit by hand.
import type { ImageSourcePropType } from 'react-native';

export type CompanionId = 'nimbus' | 'mochi' | 'ember' | 'moss' | 'orbit';
export type SpriteState = 'idle' | 'happy' | 'confused' | 'celebrate';

export const SPRITES: Record<CompanionId, Record<SpriteState, ImageSourcePropType[]>> = {
${block('')}
};

export const SPRITES_LG: Record<CompanionId, Record<SpriteState, ImageSourcePropType[]>> = {
${block('lg/')}
};

export const HERO_SPRITES: Record<CompanionId, Record<SpriteState, ImageSourcePropType[]>> = {
${block('hero/')}
};

export const STAR_SPARKLE: ImageSourcePropType = require('../../assets/icons/star_sparkle.png');
`;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function main() {
  console.log('Building character frames...');
  const frames = {};
  for (const id of Object.keys(BUILDERS)) {
    frames[id] = frameSet(id);
    const states = Object.keys(frames[id]);
    states.forEach((st) => {
      frames[id][st].forEach((c, i) => {
        if (c.width !== 32 || c.height !== 32) throw new Error(`frame ${id}/${st}/${i} not 32x32`);
      });
    });
  }

  const SCALES = [
    ['', 3, (id, st, i) => OUT('assets', 'characters', id, `${st}_f${i}.png`)],
    ['lg/', 4, (id, st, i) => OUT('assets', 'characters', id, 'lg', `${st}_f${i}.png`)],
    ['hero/', 6, (id, st, i) => OUT('assets', 'characters', id, 'hero', `${st}_f${i}.png`)],
  ];
  let written = 0;
  for (const id of Object.keys(frames)) {
    for (const st of Object.keys(frames[id])) {
      frames[id][st].forEach((c, i) => {
        for (const [dir, s, pathFn] of SCALES) {
          savePNG(pathFn(id, st, i), scaleCanvas(c, s));
          written++;
        }
      });
    }
  }
  console.log(`Frames written: ${written}`);

  const sparkle = sparkleSprite();
  savePNG(OUT('assets', 'icons', 'star_sparkle.png'), sparkle);

  buildIcons(nimbusBase());
  console.log('Icons written: 6');

  savePNG(OUT('tools', 'preview-contact-sheet.png'), contactSheet(frames));
  savePNG(OUT('tools', 'preview-frames.png'), framesSheet(frames));

  mkdirSync(OUT('src', 'assets'), { recursive: true });
  writeFileSync(OUT('src', 'assets', 'sprites.ts'), registryTS(frames));
  console.log('Registry written: src/assets/sprites.ts');

  // Self-checks: re-open every written PNG and verify IHDR dimensions.
  const expected = [];
  for (const id of Object.keys(frames)) {
    for (const st of ['idle', 'happy', 'confused', 'celebrate']) {
      for (let i = 0; i < 4; i++) {
        expected.push([`assets/characters/${id}/${st}_f${i}.png`, 96]);
        expected.push([`assets/characters/${id}/lg/${st}_f${i}.png`, 128]);
        expected.push([`assets/characters/${id}/hero/${st}_f${i}.png`, 192]);
      }
    }
  }
  expected.push(['assets/icons/star_sparkle.png', 32]);
  let verified = 0;
  for (const [rel, size] of expected) {
    const p = OUT(rel);
    if (!existsSync(p)) throw new Error(`missing file: ${rel}`);
    const buf = readFileSync(p);
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    if (w !== size || h !== size) throw new Error(`bad dimensions for ${rel}: ${w}x${h}`);
    verified++;
  }
  for (const [rel, w, h] of [
    ['assets/images/icon.png', 1024, 1024],
    ['assets/images/favicon.png', 48, 48],
    ['assets/images/android-icon-foreground.png', 1024, 1024],
    ['assets/images/android-icon-background.png', 1024, 1024],
    ['assets/images/android-icon-monochrome.png', 1024, 1024],
    ['assets/images/splash-icon.png', 384, 512],
  ]) {
    const buf = readFileSync(OUT(rel));
    const rw = buf.readUInt32BE(16);
    const rh = buf.readUInt32BE(20);
    if (rw !== w || rh !== h) throw new Error(`bad dimensions for ${rel}: ${rw}x${rh}`);
    verified++;
  }
  console.log(`Verified PNGs with correct IHDR: ${verified}`);
  console.log('Done. Total sprite files: 240 frames + 1 sparkle + 6 icons + 2 previews.');
}

main();
