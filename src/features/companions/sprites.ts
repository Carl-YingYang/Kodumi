// PROTOTYPE DATA, replace with backend later.
//
// Pixel-art bodies for all 20 companions, authored in code as 32x32 character
// grids (same grid size, outline weight, blush and palette approach as the
// original Kodumi squid generator in tools/generate-sprites.mjs). Each builder
// returns string[] rows ('.' = transparent); the shared PixelSprite renderer
// applies the navy outline pass on the boundary and encodes the result to a
// cached PNG data URI.
//
// Char conventions inside builders: '.'/ '~' transparent, letters mapped in
// the companion's palette below. The outline is applied automatically on every
// filled pixel that touches transparency (outline color = 'o' in the palette,
// navy by default) - exactly like the generator's outlinePass. Interior ink
// strokes use 'x' (mapped to navy) so the outline pass never touches them.

export const GRID = 32;

/** Kodumi ink navy - the outline color of the whole sprite family. */
export const NAVY = '#273451';

/** Transparent-fill marker used to cut notches/gaps inside shapes. */
const CUT = '~';

// ---------------------------------------------------------------------------
// Tiny character-canvas helpers (mirror the generator's primitives)
// ---------------------------------------------------------------------------

class Px {
  data: string[][];

  constructor() {
    this.data = Array.from({ length: GRID }, () => Array.from({ length: GRID }, () => '.'));
  }

  set(x: number, y: number, ch: string) {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= GRID || yi >= GRID) return;
    this.data[yi][xi] = ch;
  }

  rect(x: number, y: number, w: number, h: number, ch: string) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, ch);
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, ch: string) {
    for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) {
      for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, ch);
      }
    }
  }

  circle(cx: number, cy: number, r: number, ch: string) {
    this.ellipse(cx, cy, r, r, ch);
  }

  tri(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, ch: string) {
    const minX = Math.floor(Math.min(x1, x2, x3)) - 1;
    const maxX = Math.ceil(Math.max(x1, x2, x3)) + 1;
    const minY = Math.floor(Math.min(y1, y2, y3)) - 1;
    const maxY = Math.ceil(Math.max(y1, y2, y3)) + 1;
    const sign = (ax: number, ay: number, bx: number, by: number, px: number, py: number) =>
      (bx - ax) * (py - ay) - (by - ay) * (px - ax);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d1 = sign(x1, y1, x2, y2, x, y);
        const d2 = sign(x2, y2, x3, y3, x, y);
        const d3 = sign(x3, y3, x1, y1, x, y);
        const neg = d1 < 0 || d2 < 0 || d3 < 0;
        const pos = d1 > 0 || d2 > 0 || d3 > 0;
        if (!(neg && pos)) this.set(x, y, ch);
      }
    }
  }

  diamond(cx: number, cy: number, r: number, ch: string) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (Math.abs(x - cx) + Math.abs(y - cy) <= r) this.set(x, y, ch);
      }
    }
  }

  /** Plus/star sparkle. */
  plus(cx: number, cy: number, ch: string) {
    this.set(cx, cy, ch);
    this.set(cx - 1, cy, ch);
    this.set(cx + 1, cy, ch);
    this.set(cx, cy - 1, ch);
    this.set(cx, cy + 1, ch);
  }

  /** Elliptical arc band (rings, curled tails); angles in degrees. */
  ringArc(cx: number, cy: number, a: number, b: number, rIn: number, rOut: number, a0deg: number, a1deg: number, ch: string, rotDeg = 0) {
    const rot = (rotDeg * Math.PI) / 180;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const span = Math.max(a, b) + 2;
    for (let y = Math.floor(cy - span); y <= Math.ceil(cy + span); y++) {
      for (let x = Math.floor(cx - span); x <= Math.ceil(cx + span); x++) {
        const dx = x - cx;
        const dy = y - cy;
        const u = cos * dx + sin * dy;
        const v = -sin * dx + cos * dy;
        const val = Math.sqrt((u / a) * (u / a) + (v / b) * (v / b));
        if (val < rIn || val > rOut) continue;
        const angle = (Math.atan2(v, u) * 180) / Math.PI;
        const norm = angle < 0 ? angle + 360 : angle;
        const start = ((a0deg % 360) + 360) % 360;
        const end = ((a1deg % 360) + 360) % 360;
        const inRange = start <= end ? norm >= start && norm <= end : norm >= start || norm <= end;
        if (inRange) this.set(x, y, ch);
      }
    }
  }

  /** Crops to the smallest bounding box of non-transparent pixels. */
  crop(): { rows: string[]; x: number; y: number } {
    let minX = GRID;
    let minY = GRID;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        if (this.data[y][x] !== '.' && this.data[y][x] !== CUT) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return { rows: [], x: 0, y: 0 };
    const rows: string[] = [];
    for (let y = minY; y <= maxY; y++) rows.push(this.data[y].slice(minX, maxX + 1).join(''));
    return { rows, x: minX, y: minY };
  }

  rows(): string[] {
    return this.data.map((row) => row.join(''));
  }
}

// ---------------------------------------------------------------------------
// Shared palette fragments
// ---------------------------------------------------------------------------

const BLUSH = '#FFB3A8';
const WHITE = '#FFFFFF';
const GOLD = '#FFE08A';

export interface SpritePalette {
  /** char -> hex ('.' is always transparent). */
  [char: string]: string;
}

// ---------------------------------------------------------------------------
// Body builders (32x32, face zone kept clear for the shared face overlay)
// ---------------------------------------------------------------------------

/** Kodumi: the classic squid with the wizard hat (style reference). */
function buildKodumi(): Px {
  const c = new Px();
  const body = 'b';
  const shade = 'd';
  // wizard hat (tilted cone + brim + band + gold pom)
  c.tri(12, 3, 8, 11, 15, 11, 'h');
  c.ellipse(11, 11.5, 6, 1.8, 'h');
  c.ellipse(11, 11, 6, 0.9, 'e');
  c.plus(9, 6, 'g');
  // ghost-squid dome
  c.ellipse(16, 19, 8, 8, body);
  c.ellipse(16, 24.5, 6, 3, shade);
  // wavy three-lobed bottom
  c.ellipse(9, 26, 2.2, 2.6, body);
  c.ellipse(16, 27, 2.4, 2.4, body);
  c.ellipse(23, 26, 2.2, 2.6, body);
  c.ellipse(12.5, 26, 1.4, 3.2, CUT);
  c.ellipse(19.5, 26, 1.4, 3.2, CUT);
  // stubby arm nubs
  c.ellipse(7, 20.5, 2, 2, body);
  c.ellipse(25, 20.5, 2, 2, body);
  // blush cheeks (beside the face anchor at 10,15)
  c.rect(8, 19, 2, 2, 'k');
  c.rect(21, 19, 2, 2, 'k');
  return c;
}

/** Bytecat: kitten with pixel-notched ears and a curled tail (tail = part). */
function buildBytecat(): Px {
  const c = new Px();
  const body = 'b';
  const inner = 'p';
  // head-body blob
  c.ellipse(16, 18, 9, 9, body);
  c.ellipse(16, 23.5, 6.5, 3, 'd');
  // ears (triangles) with a notch bitten into the left one
  c.tri(8, 5, 6, 13, 14, 12, body);
  c.tri(8.5, 8, 7.5, 12, 11, 11.5, inner);
  c.tri(24, 5, 18, 12, 26, 13, body);
  c.tri(23.5, 8, 20.5, 11.5, 24.5, 12, inner);
  c.tri(7.5, 4.5, 6.5, 9, 11, 8.5, CUT);
  // muzzle + chest patch
  c.ellipse(16, 21, 4.5, 3, 'w');
  // blush
  c.rect(9, 19, 2, 2, 'k');
  c.rect(21, 19, 2, 2, 'k');
  return c;
}

/** Loopy: snail with a spiral shell (eye stalks = part). */
function buildLoopy(): Px {
  const c = new Px();
  // shell: concentric circles read as a spiral
  c.circle(14, 12, 7, 'c');
  c.circle(14, 12, 4.6, 's');
  c.circle(14, 12, 2.4, 'c');
  c.circle(14, 12, 0.9, 's');
  // slug body sliding right
  c.ellipse(14, 24, 10, 3.4, 'b');
  c.ellipse(23, 22.5, 4, 2.4, 'b');
  // face zone on the body front (anchor 9,19)
  c.rect(8, 23, 2, 2, 'k');
  c.rect(20, 23, 2, 2, 'k');
  return c;
}

/** Nibble: mouse with big ears and a cursor-arrow tail (tail = part). */
function buildNibble(): Px {
  const c = new Px();
  // round body
  c.ellipse(16, 19, 8.5, 8.5, 'b');
  c.ellipse(16, 24, 6, 3, 'd');
  // big round ears with pink centers
  c.circle(9, 10, 3.6, 'b');
  c.circle(23, 10, 3.6, 'b');
  c.circle(9, 10, 2, 'p');
  c.circle(23, 10, 2, 'p');
  // white belly
  c.ellipse(16, 23, 4.5, 3, 'w');
  // blush (beside the mouth, anchor 11,14)
  c.rect(9, 17, 2, 2, 'k');
  c.rect(21, 17, 2, 2, 'k');
  return c;
}

/** Pip: chick hatching from an eggshell printed with {}. */
function buildPip(): Px {
  const c = new Px();
  // chick head/body above the shell
  c.circle(16, 13, 6.5, 'y');
  c.ellipse(16, 16, 5, 2.4, 's');
  // little wings
  c.ellipse(9.5, 15, 2, 1.4, 'y');
  c.ellipse(22.5, 15, 2, 1.4, 'y');
  // eggshell cup with zigzag rim
  c.ellipse(16, 23, 8, 6.5, 'w');
  c.rect(8, 18, 17, 5, 'w');
  for (let i = 0; i < 4; i++) {
    c.tri(9 + i * 4, 18, 11 + i * 4, 18, 10 + i * 4, 20.8, CUT);
  }
  c.ellipse(16, 27.5, 6.5, 2, 'l');
  // {} printed on the shell (interior ink strokes)
  c.rect(12, 20, 1, 6, 'x');
  c.set(11, 21, 'x');
  c.set(11, 24, 'x');
  c.rect(20, 20, 1, 6, 'x');
  c.set(22, 21, 'x');
  c.set(22, 24, 'x');
  // blush on the chick cheeks
  c.rect(9, 13, 2, 2, 'k');
  c.rect(21, 13, 2, 2, 'k');
  return c;
}

/** Bugsy: ladybug with a center seam, dots and an antenna bow. */
function buildBugsy(): Px {
  const c = new Px();
  // dome
  c.ellipse(16, 18, 9, 8, 'r');
  c.ellipse(16, 23, 6.5, 2.6, 's');
  // head bump on top
  c.circle(16, 10.5, 3.6, 'r');
  // antennae with a tiny gold bow on the right one
  c.rect(14, 6, 1, 3, 'x');
  c.rect(18, 6, 1, 3, 'x');
  c.diamond(18.5, 5, 1.5, 'g');
  c.set(18, 6, 'g');
  // center seam + dots (interior ink; kept clear of the face zone)
  c.rect(15, 12, 2, 13, 'x');
  c.rect(11, 21, 2, 2, 'x');
  c.rect(19, 21, 2, 2, 'x');
  // blush
  c.rect(8, 19, 2, 2, 'k');
  c.rect(21, 19, 2, 2, 'k');
  return c;
}

/** Syntax Fox: fox with pointed ears; bracket tail = part. */
function buildSyntaxFox(): Px {
  const c = new Px();
  // head
  c.circle(16, 15, 7.5, 'f');
  // ears
  c.tri(8, 4, 6.5, 12, 14, 11, 'f');
  c.tri(24, 4, 18, 11, 25.5, 12, 'f');
  c.tri(9, 7, 8.5, 11, 12, 10.5, 'p');
  c.tri(23, 7, 20, 10.5, 23.5, 11, 'p');
  // white muzzle
  c.ellipse(16, 19, 5, 3.2, 'w');
  // small chest
  c.ellipse(16, 25.5, 5.5, 3, 'f');
  // blush
  c.rect(9, 17, 2, 2, 'k');
  c.rect(21, 17, 2, 2, 'k');
  return c;
}

/** Stack Turtle: turtle carrying three stacked blocks. */
function buildStackTurtle(): Px {
  const c = new Px();
  // stacked block shell (three blocks, alternating tints)
  c.rect(11, 6, 13, 5, 'g');
  c.rect(12, 11, 11, 5, 'm');
  c.rect(13, 16, 9, 5, 'g');
  // block seams (interior ink)
  c.rect(12, 11, 11, 1, 'x');
  c.rect(13, 16, 9, 1, 'x');
  // head on the lower left + legs + tail
  c.circle(9, 23, 5.5, 'b');
  c.rect(15, 25, 3, 4, 'b');
  c.rect(20, 25, 3, 4, 'b');
  c.tri(24, 22, 28, 24, 24, 26, 'b');
  // blush on the head (anchor 4,19)
  c.rect(5, 22, 2, 2, 'k');
  c.rect(12, 22, 2, 2, 'k');
  return c;
}

/** Cache Hedgehog: spiky back with glowing bits, soft face below. */
function buildCacheHedgehog(): Px {
  const c = new Px();
  // spiky back: big dome with triangle teeth along the top
  c.ellipse(16, 14, 10, 8, 's');
  for (let i = 0; i < 5; i++) {
    const x = 7 + i * 4.5;
    c.tri(x, 8.5, x + 2, 4.5, x + 4, 8.5, 's');
  }
  // glowing bit pixels stored in the spikes
  c.set(10, 8, 'g');
  c.set(16, 5, 'g');
  c.set(22, 8, 'g');
  c.set(13, 11, 'g');
  c.set(19, 11, 'g');
  // soft face body below the spikes (anchor 9,17)
  c.ellipse(14, 21, 7, 6, 'b');
  // blush
  c.rect(8, 21, 2, 2, 'k');
  c.rect(18, 21, 2, 2, 'k');
  return c;
}

/** Boolean Bat: one light wing and one dark wing (true/false). */
function buildBooleanBat(): Px {
  const c = new Px();
  // wings: left = light, right = dark
  c.tri(8, 10, 2, 21, 12, 19, 'l');
  c.tri(8.5, 13, 5, 19.5, 12, 17, 'l');
  c.tri(24, 10, 30, 21, 20, 19, 'u');
  c.tri(23.5, 13, 27, 19.5, 20, 17, 'u');
  // round fuzzy body
  c.ellipse(16, 19, 7, 7.5, 'v');
  c.ellipse(16, 23.5, 5, 2.8, 'd');
  // ears
  c.tri(11, 7, 10, 12, 15, 11, 'v');
  c.tri(21, 7, 17, 11, 22, 12, 'v');
  c.set(12, 9, 'p');
  c.set(20, 9, 'p');
  // blush
  c.rect(10, 19, 2, 2, 'k');
  c.rect(20, 19, 2, 2, 'k');
  return c;
}

/** Array Axolotl: three gill fronds per side + fin tail. */
function buildArrayAxolotl(): Px {
  const c = new Px();
  // round body
  c.ellipse(16, 19, 8.5, 8, 'p');
  c.ellipse(16, 24, 6, 2.8, 'e');
  // three gill fronds per side (indexed 0, 1, 2)
  const ys = [14, 18.5, 23];
  for (const fy of ys) {
    c.ellipse(6, fy, 2, 1.3, 'q');
    c.ellipse(26, fy, 2, 1.3, 'q');
  }
  // fin tail on the right
  c.tri(24, 16, 29.5, 19.5, 24, 23, 'q');
  // blush
  c.rect(9, 19, 2, 2, 'k');
  c.rect(21, 19, 2, 2, 'k');
  return c;
}

/** Debug Panda: white panda; the magnifying glass is a held part. */
function buildDebugPanda(): Px {
  const c = new Px();
  // round head-body
  c.ellipse(16, 18, 9, 9, 'w');
  c.ellipse(16, 24, 6, 2.8, 'l');
  // grey ears
  c.circle(8.5, 9.5, 3.2, 'd');
  c.circle(23.5, 9.5, 3.2, 'd');
  // eye patches (the face overlay's eyes sit inside them)
  c.circle(11.5, 16.5, 2.8, 'd');
  c.circle(20.5, 16.5, 2.8, 'd');
  // blush
  c.rect(8, 19, 2, 2, 'k');
  c.rect(22, 19, 2, 2, 'k');
  return c;
}

/** Recursion Owl: owl with a smaller owl pattern on the belly. */
function buildRecursionOwl(): Px {
  const c = new Px();
  // body
  c.ellipse(16, 18, 9, 9.5, 'n');
  // ear tufts
  c.tri(8, 6, 7, 12, 13, 10, 'n');
  c.tri(24, 6, 19, 10, 25, 12, 'n');
  // big white eye rings
  c.circle(11.5, 14, 3.6, 'w');
  c.circle(20.5, 14, 3.6, 'w');
  // belly with the tiny nested owl (the recursion)
  c.ellipse(16, 23, 6, 4.5, 'c');
  c.set(14, 21, 'x');
  c.set(18, 21, 'x');
  c.rect(13, 22, 1, 3, 'x');
  c.rect(18, 22, 1, 3, 'x');
  c.set(15, 23, 'x');
  c.set(17, 23, 'x');
  // feet
  c.rect(11, 28, 3, 2, 'g');
  c.rect(18, 28, 3, 2, 'g');
  return c;
}

/** Cloud Whale: baby whale with a cloud spout (cloud = part). */
function buildCloudWhale(): Px {
  const c = new Px();
  // whale body
  c.ellipse(15, 20, 9.5, 6.5, 'b');
  c.ellipse(14, 23.5, 6, 2.4, 'l');
  // tail flukes on the right
  c.tri(24, 18, 29.5, 14.5, 27, 20, 'b');
  c.tri(25, 19, 29.5, 23.5, 25.5, 21, 'b');
  // side fin
  c.ellipse(12, 25, 2.2, 1.5, 'l');
  // blush
  c.rect(9, 21, 2, 2, 'k');
  c.rect(19, 21, 2, 2, 'k');
  return c;
}

/** Regex Raccoon: raccoon in a hoodie with a * charm. */
function buildRegexRaccoon(): Px {
  const c = new Px();
  // body
  c.ellipse(16, 19, 8.5, 8.5, 'h');
  c.ellipse(16, 24, 6, 2.8, 'i');
  // hood rim behind the head
  c.ringArc(16, 14, 8.5, 8, 7.2, 8.8, 150, 390, 'i');
  // ears
  c.tri(9, 6, 8, 12, 14, 11, 'h');
  c.tri(23, 6, 18, 11, 24, 12, 'h');
  // dark eye mask band (face eyes sit on it)
  c.rect(8, 14, 16, 4, 'd');
  // * charm on the chest
  c.plus(16, 24, 'g');
  c.set(15, 23, 'g');
  c.set(17, 23, 'g');
  c.set(15, 25, 'g');
  c.set(17, 25, 'g');
  // blush
  c.rect(8, 19, 2, 2, 'k');
  c.rect(21, 19, 2, 2, 'k');
  return c;
}

/** Compile Dragon: baby dragon with flame-bracket wings. */
function buildCompileDragon(): Px {
  const c = new Px();
  // body
  c.ellipse(16, 18, 8, 8.5, 't');
  c.ellipse(16, 23, 5.5, 3.2, 'c');
  // cream horns
  c.tri(11, 5, 10, 11, 14, 10, 'c');
  c.tri(21, 5, 18, 10, 22, 11, 'c');
  // flame-bracket wings '{' and '}'
  c.tri(7, 9, 2, 19, 10, 17, 'f');
  c.tri(8, 12, 4.5, 17.5, 10, 15.5, 'l');
  c.tri(25, 9, 30, 19, 22, 17, 'f');
  c.tri(24, 12, 27.5, 17.5, 22, 15.5, 'l');
  // tail with a diamond tip
  c.tri(20, 25, 24, 27, 20, 29, 't');
  // blush
  c.rect(9, 18, 2, 2, 'k');
  c.rect(21, 18, 2, 2, 'k');
  return c;
}

/** Kernel Kitsune: two-tailed fox spirit with floating code orbs (parts). */
function buildKernelKitsune(): Px {
  const c = new Px();
  // two curled spirit tails (behind the body)
  c.ringArc(7, 22, 4, 4, 3, 4.4, -80, 80, 'c');
  c.ringArc(25, 22, 4, 4, 3, 4.4, 100, 260, 'c');
  // body
  c.ellipse(16, 19, 8.5, 8.5, 'c');
  c.ellipse(16, 24, 6, 2.8, 'l');
  // pointed ears with pink inner
  c.tri(9, 4, 7.5, 12, 14, 11, 'c');
  c.tri(23, 4, 18, 11, 24.5, 12, 'c');
  c.tri(10, 7, 9, 10.5, 12.5, 10, 'p');
  c.tri(22, 7, 19.5, 10, 23, 10.5, 'p');
  // blush
  c.rect(9, 18, 2, 2, 'k');
  c.rect(21, 18, 2, 2, 'k');
  return c;
}

/** Commit Phoenix: rebirth feathers and ember sparkles. */
function buildCommitPhoenix(): Px {
  const c = new Px();
  // raised flame wings
  c.tri(8, 12, 2, 4, 12, 14, 'f');
  c.tri(9, 14, 4, 8, 12, 16, 'l');
  c.tri(24, 12, 30, 4, 20, 14, 'f');
  c.tri(23, 14, 28, 8, 20, 16, 'l');
  // flame-shaped body (teardrop)
  c.ellipse(16, 19, 8, 9, 'f');
  c.ellipse(16, 23, 4.5, 4.5, 'g');
  // head crest plume
  c.tri(14, 6, 16, 1, 18, 7, 'l');
  // tail flame feathers
  c.tri(12, 27, 16, 31.5, 16, 26, 'f');
  c.tri(16, 26, 16, 31.5, 20, 27, 'l');
  // blush
  c.rect(9, 17, 2, 2, 'k');
  c.rect(21, 17, 2, 2, 'k');
  return c;
}

/** Root Stag: celestial stag with branching star-tipped antlers. */
function buildRootStag(): Px {
  const c = new Px();
  // body + head
  c.ellipse(16, 24, 8, 5.5, 'b');
  c.circle(16, 16, 6.5, 'b');
  // antlers: branching ink lines with gold star tips
  c.rect(12, 3, 1, 6, 'x');
  c.rect(19, 3, 1, 6, 'x');
  c.rect(9, 5, 4, 1, 'x');
  c.rect(19, 5, 4, 1, 'x');
  c.rect(8, 2, 1, 4, 'x');
  c.rect(23, 2, 1, 4, 'x');
  c.plus(8, 1, 'g');
  c.plus(23, 1, 'g');
  c.plus(12, 2, 'g');
  c.plus(19, 2, 'g');
  // legs
  c.rect(10, 29, 3, 3, 'b');
  c.rect(19, 29, 3, 3, 'b');
  // blush
  c.rect(11, 16, 2, 2, 'k');
  c.rect(19, 16, 2, 2, 'k');
  return c;
}

/** Nebulumi: cosmic evolution of the squid (constellation hat, starry ink). */
function buildNebulumi(): Px {
  const c = new Px();
  // constellation hat (cone + brim with star pixels)
  c.tri(12, 3, 8, 11, 15, 11, 'h');
  c.ellipse(11, 11.5, 6, 1.8, 'h');
  c.plus(10, 6, 'g');
  c.set(13, 9, 'g');
  c.set(11, 8, 'w');
  // cosmic dome
  c.ellipse(16, 19, 8, 8, 'v');
  c.ellipse(16, 24.5, 6, 3, 'd');
  // wavy three-lobed bottom (like Kodumi, evolved)
  c.ellipse(9, 26, 2.2, 2.6, 'v');
  c.ellipse(16, 27, 2.4, 2.4, 'v');
  c.ellipse(23, 26, 2.2, 2.6, 'v');
  c.ellipse(12.5, 26, 1.4, 3.2, CUT);
  c.ellipse(19.5, 26, 1.4, 3.2, CUT);
  // stubby arm nubs
  c.ellipse(7, 20.5, 2, 2, 'v');
  c.ellipse(25, 20.5, 2, 2, 'v');
  // starry ink: scattered stars on the body
  c.plus(22, 14, 'w');
  c.set(12, 22, 'g');
  c.set(21, 22, 'w');
  c.set(10, 24, 'w');
  // blush
  c.rect(8, 19, 2, 2, 'k');
  c.rect(21, 19, 2, 2, 'k');
  return c;
}

// ---------------------------------------------------------------------------
// Palettes (char -> hex; '.' transparent, 'o' = outline color slot)
// ---------------------------------------------------------------------------

export const SPRITE_PALETTES: Record<string, SpritePalette> = {
  kodumi: { o: NAVY, b: '#C9D8FF', d: '#A3B8F0', h: '#B7A4FF', e: '#8E79E8', g: GOLD, k: BLUSH, w: WHITE },
  bytecat: { o: NAVY, b: '#BFD8F2', d: '#9DBBDF', p: '#F7C6D4', w: WHITE, k: BLUSH },
  loopy: { o: NAVY, c: '#F2A7B8', s: '#D97E96', b: '#FFE9C9', k: BLUSH, w: WHITE },
  nibble: { o: NAVY, b: '#F2D8A8', d: '#DFBA85', p: '#F7B8C4', w: WHITE, k: BLUSH },
  pip: { o: NAVY, y: '#FFE08A', s: '#E8C46A', w: WHITE, l: '#E9EDF5', x: NAVY, k: BLUSH },
  bugsy: { o: NAVY, r: '#F2764F', s: '#D9553B', x: NAVY, g: GOLD, k: BLUSH },
  'syntax-fox': { o: NAVY, f: '#F2A05E', p: '#FFE3C2', w: WHITE, k: BLUSH, x: NAVY },
  'stack-turtle': { o: NAVY, b: '#A8D8B0', g: '#8ED273', m: '#B6E59A', x: NAVY, k: BLUSH },
  'cache-hedgehog': { o: NAVY, s: '#9FB6E8', b: '#F7EEDA', g: GOLD, k: BLUSH },
  'boolean-bat': { o: NAVY, v: '#B39DE8', u: '#7A5FD0', l: '#E5DCFF', d: '#5E4AA8', p: '#F7C6D4', k: BLUSH },
  'array-axolotl': { o: NAVY, p: '#F7B8D4', e: '#F2D3E4', q: '#F2A0C4', k: BLUSH },
  'debug-panda': { o: NAVY, w: WHITE, d: '#8E9BB8', l: '#E4E9F2', k: BLUSH },
  'recursion-owl': { o: NAVY, n: '#C9A06B', c: '#F7EEDA', w: WHITE, x: NAVY, g: GOLD },
  'cloud-whale': { o: NAVY, b: '#A8CFF2', l: '#8FB8E0', w: WHITE, k: BLUSH },
  'regex-raccoon': { o: NAVY, h: '#B9C4DC', i: '#97A6C7', d: '#6E7AA2', g: GOLD, k: BLUSH },
  'compile-dragon': { o: NAVY, t: '#7FC4B8', c: '#F7EEDA', f: '#F2A05E', l: '#FFD9A8', k: BLUSH },
  'kernel-kitsune': { o: NAVY, c: '#FFF2D9', l: '#F3DCB3', p: '#F7C6D4', k: BLUSH },
  'commit-phoenix': { o: NAVY, f: '#F2A05E', l: '#FFD9A8', g: GOLD, k: BLUSH },
  'root-stag': { o: NAVY, b: '#A8D8C8', x: NAVY, g: GOLD, k: BLUSH },
  nebulumi: { o: NAVY, v: '#5E4BB8', d: '#4A3A9E', h: '#3A2F7E', g: GOLD, w: WHITE, k: BLUSH },
};

// ---------------------------------------------------------------------------
// Animated parts (small grids, placed at an offset, gently animated)
// ---------------------------------------------------------------------------

export interface SpritePart {
  /** Cropped part grid + placement offset on the 32x32 canvas. */
  rows: string[];
  x: number;
  y: number;
  palette: SpritePalette;
  /** Gentle animation applied by PixelCompanion. */
  motion: 'wiggle' | 'sway' | 'bob';
  /** Draw BEFORE (true) or AFTER (false) the body. */
  behind?: boolean;
}

function part(c: Px, x: number, y: number, motion: SpritePart['motion'], palette: SpritePalette, behind = false): SpritePart {
  const cropped = c.crop();
  return { rows: cropped.rows, x: cropped.x + x, y: cropped.y + y, palette, motion, behind };
}

function buildBytecatTail(): Px {
  const c = new Px();
  c.ringArc(4, 4, 3.4, 3.4, 2.2, 3.4, 0, 200, 'b');
  return c;
}

function buildNibbleCursor(): Px {
  const c = new Px();
  // pointer-arrow tail
  c.tri(2, 2, 2, 10, 9, 9, 'w');
  c.rect(2, 9, 2, 3, 'w');
  return c;
}

function buildFoxBracketTail(): Px {
  const c = new Px();
  // fluffy tail with a bracket tip
  c.ellipse(4, 5, 3.6, 5, 'f');
  c.ellipse(5, 8, 2.4, 3.2, 'w');
  c.rect(6, 2, 1, 2, 'x');
  c.set(7, 2, 'x');
  c.rect(6, 7, 1, 2, 'x');
  c.set(7, 8, 'x');
  return c;
}

function buildLoopyStalks(): Px {
  const c = new Px();
  // two eye stalks with light tips (the face itself lives on the body)
  c.rect(3, 4, 1, 6, 'b');
  c.rect(7, 3, 1, 7, 'b');
  c.circle(3, 3, 1.4, 'w');
  c.circle(7, 2, 1.4, 'w');
  return c;
}

function buildWhaleCloud(): Px {
  const c = new Px();
  c.circle(3, 6, 2.4, 'w');
  c.circle(7, 4.5, 3, 'w');
  c.circle(11, 6, 2.4, 'w');
  c.rect(2, 6, 10, 2.4, 'w');
  return c;
}

function buildDragonTailFlame(): Px {
  const c = new Px();
  c.tri(2, 6, 7, 4, 6, 8, 'f');
  c.tri(3, 6, 5, 6.5, 4.5, 8, 'l');
  return c;
}

function buildOrb(): Px {
  const c = new Px();
  c.circle(3, 3, 2.2, 'v');
  c.set(2, 3, 'w');
  c.set(4, 3, 'w');
  c.set(3, 2, 'w');
  return c;
}

function buildPhoenixPlume(): Px {
  const c = new Px();
  c.tri(3, 8, 5, 1, 7, 8, 'l');
  return c;
}

function buildStar(): Px {
  const c = new Px();
  c.plus(3, 3, 'g');
  return c;
}

export const SPRITE_PARTS: Record<string, SpritePart[]> = {
  bytecat: [part(buildBytecatTail(), 21, 13, 'wiggle', SPRITE_PALETTES.bytecat, true)],
  nibble: [part(buildNibbleCursor(), 22, 17, 'wiggle', SPRITE_PALETTES.nibble)],
  loopy: [part(buildLoopyStalks(), 2, 9, 'sway', SPRITE_PALETTES.loopy)],
  'syntax-fox': [part(buildFoxBracketTail(), 22, 9, 'wiggle', SPRITE_PALETTES['syntax-fox'], true)],
  'cloud-whale': [part(buildWhaleCloud(), 6, 1, 'bob', SPRITE_PALETTES['cloud-whale'])],
  'compile-dragon': [part(buildDragonTailFlame(), 21, 23, 'wiggle', SPRITE_PALETTES['compile-dragon'])],
  'kernel-kitsune': [
    part(buildOrb(), 0, 7, 'bob', { v: '#B79CFF', w: WHITE }),
    part(buildOrb(), 25, 5, 'bob', { v: '#F2A0C4', w: WHITE }),
  ],
  'commit-phoenix': [part(buildPhoenixPlume(), 12, 0, 'sway', SPRITE_PALETTES['commit-phoenix'])],
  nebulumi: [
    part(buildStar(), 1, 4, 'bob', SPRITE_PALETTES.nebulumi),
    part(buildStar(), 26, 18, 'bob', SPRITE_PALETTES.nebulumi),
  ],
};

// ---------------------------------------------------------------------------
// Assembled bodies + dev validation
// ---------------------------------------------------------------------------

const BUILDERS: Record<string, () => Px> = {
  kodumi: buildKodumi,
  bytecat: buildBytecat,
  loopy: buildLoopy,
  nibble: buildNibble,
  pip: buildPip,
  bugsy: buildBugsy,
  'syntax-fox': buildSyntaxFox,
  'stack-turtle': buildStackTurtle,
  'cache-hedgehog': buildCacheHedgehog,
  'boolean-bat': buildBooleanBat,
  'array-axolotl': buildArrayAxolotl,
  'debug-panda': buildDebugPanda,
  'recursion-owl': buildRecursionOwl,
  'cloud-whale': buildCloudWhale,
  'regex-raccoon': buildRegexRaccoon,
  'compile-dragon': buildCompileDragon,
  'kernel-kitsune': buildKernelKitsune,
  'commit-phoenix': buildCommitPhoenix,
  'root-stag': buildRootStag,
  nebulumi: buildNebulumi,
};

function toRows(c:Px): string[] {
  return c.rows().map((row) => row.replace(new RegExp(CUT, 'g'), '.'));
}

/** Body grids by companion id (32 rows of 32 chars). */
export const BODY_GRIDS: Record<string, string[]> = Object.fromEntries(
  Object.entries(BUILDERS).map(([id, build]) => [id, toRows(build())]),
);

if (__DEV__) {
  for (const [id, rows] of Object.entries(BODY_GRIDS)) {
    if (rows.length !== GRID || rows.some((r) => r.length !== GRID)) {
      throw new Error(`Sprite grid for ${id} is malformed`);
    }
  }
  for (const [id, parts] of Object.entries(SPRITE_PARTS)) {
    for (const p of parts) {
      if (p.rows.length === 0 || p.rows.some((r) => r.length === 0)) {
        throw new Error(`Empty part grid for ${id}`);
      }
    }
  }
  for (const id of Object.keys(BODY_GRIDS)) {
    if (!SPRITE_PALETTES[id]) throw new Error(`Missing palette for ${id}`);
  }
}
