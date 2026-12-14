/**
 * SKYBOUND pixel-art assets - original hot air balloon + landmark sprites.
 *
 * Authored in code as character grids (same approach as the companion
 * sprites: '.'/' '~' = transparent, letters mapped through palettes, the
 * 'o' slot is the navy outline applied automatically by PixelSprite).
 * The balloon is its own sprite family - companion sprites are never reused.
 */

import type { SpritePalette } from '@/features/companions/sprites';

// ---------------------------------------------------------------------------
// Tiny grid canvas helper (mirrors the companion sprite builder pattern)
// ---------------------------------------------------------------------------

class Px {
  data: string[][];

  constructor(width: number, height: number) {
    this.data = Array.from({ length: height }, () => Array.from({ length: width }, () => '.'));
  }

  set(x: number, y: number, ch: string) {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || yi < 0 || yi >= this.data.length || xi >= this.data[0].length) return;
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

  /** Mirrors the grid horizontally around its center. */
  mirror() {
    const w = this.data[0].length;
    for (const row of this.data) {
      for (let x = 0; x < Math.floor(w / 2); x++) {
        const other = w - 1 - x;
        [row[x], row[other]] = [row[other], row[x]];
      }
    }
  }

  rows(): string[] {
    return this.data.map((row) => row.join(''));
  }
}

// ---------------------------------------------------------------------------
// Palettes
// ---------------------------------------------------------------------------

/** The SKYBOUND hero balloon - warm red envelope, cream panels, wicker basket. */
export const BALLOON_PALETTE: SpritePalette = {
  o: '#273451', // outline (auto-applied)
  r: '#E25C4A', // red panel
  d: '#C74A3C', // red shade
  c: '#F6EBD9', // cream panel
  s: '#E8D5B5', // cream shade
  b: '#A9713F', // wicker
  w: '#8A5A2F', // wicker shade
  f: '#F7B32B', // flame core
  g: '#F27E1C', // flame edge
  k: '#4A3B6B', // rope accent
  x: '#273451', // ink strokes
};

export const SKY_PALETTE: SpritePalette = {
  o: '#273451',
  g: '#79B98B', // grass
  t: '#5E9E70', // grass shade
  h: '#E8D5B5', // house wall
  f: '#D96C4F', // roof
  w: '#3E7BC0', // water
  s: '#F4F8FF', // snow
  e: '#5B8FD6', // snow shade / distant
  k: '#E25C4A', // kite red
  y: '#F7B32B', // yellow accents
  v: '#F086A4', // violet / pink band
  n: '#E9A23B', // gold (starbound)
  m: '#F3E7C8', // moon surface
  c: '#C8D8EA', // cloud body
  a: '#9FB8D8', // cloud shade
  p: '#8899AA', // metal
  q: '#E8D9F2', // pale panel (station)
  z: '#8E5BD9', // galaxy violet
  l: '#C9A6E8', // galaxy light violet
  x: '#273451',
  i: '#79C7F2', // ice / glint
  d: '#2BAE9C', // teal accents
};

export const LANDMARK_PALETTE = SKY_PALETTE;

// ---------------------------------------------------------------------------
// The hero balloon (32 x 26 envelope + basket, 5 flame frames below)
// ---------------------------------------------------------------------------

function buildBalloon(): string[] {
  const p = new Px(32, 26);
  // Envelope: vertical striped hot air balloon, wider at the top.
  p.ellipse(16, 8.4, 12.4, 8.4, 'r');
  // Cream gores (vertical panels).
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 32; x++) {
      if (p.data[y]?.[x] === '.') continue;
      if (x === 11 || x === 12 || x === 19 || x === 20) p.set(x, y, 'c');
      if (x === 4 || x === 5 || x === 26 || x === 27) p.set(x, y, 'c');
    }
  }
  // Shading on the right edge of each stripe group.
  for (let y = 0; y < 20; y++) {
    for (const x of [6, 13, 21, 28]) {
      if (p.data[y]?.[x] === 'c') p.set(x, y, 's');
      if (p.data[y]?.[x] === 'r' && x === 29) p.set(x, y, 'd');
    }
  }
  // Skirt narrowing into the mouth.
  p.rect(12, 17, 8, 2, 'r');
  p.rect(13, 19, 6, 1, 'd');
  // Ropes.
  p.set(12, 20, 'k');
  p.set(13, 20, 'k');
  p.set(18, 20, 'k');
  p.set(19, 20, 'k');
  p.set(12, 21, 'k');
  p.set(19, 21, 'k');
  // Basket.
  p.rect(11, 22, 10, 3, 'b');
  p.rect(11, 24, 10, 1, 'w');
  p.set(14, 23, 'w');
  p.set(17, 23, 'w');
  // Sandbag hanging on the side.
  p.set(22, 22, 's');
  p.set(22, 23, 's');
  p.set(21, 21, 'k');
  return p.rows();
}

export const BALLOON_ROWS = buildBalloon();

/** Flame frames: intensity 0 (puff), 1 (medium), 2 (burst). */
function buildFlame(size: number): string[] {
  const p = new Px(8, 8);
  const h = size; // 2 small, 4 medium, 6 burst
  p.rect(3, 7 - h + 1, 2, h - 1, 'g');
  p.rect(3, 7 - Math.floor(h / 2) + 1, 2, Math.max(1, Math.floor(h / 2)), 'f');
  if (size >= 4) {
    p.set(2, 6, 'g');
    p.set(5, 6, 'g');
  }
  if (size >= 6) {
    p.set(1, 5, 'g');
    p.set(6, 5, 'g');
    p.set(4, 5, 'f');
  }
  return p.rows();
}

export const FLAME_FRAMES: string[][] = [buildFlame(2), buildFlame(4), buildFlame(6)];
export const FLAME_PALETTE: SpritePalette = {
  o: '#273451',
  g: '#F27E1C',
  f: '#F7B32B',
};

// ---------------------------------------------------------------------------
// Landmarks (each a small grid rendered by PixelSprite at landmark size)
// ---------------------------------------------------------------------------

function buildGround(): string[] {
  const p = new Px(64, 18);
  // Grass strip.
  p.rect(0, 12, 64, 6, 'g');
  p.rect(0, 16, 64, 2, 't');
  // Two tiny houses.
  p.rect(8, 6, 10, 7, 'h');
  p.rect(7, 4, 12, 3, 'f');
  p.rect(12, 9, 2, 4, 'k');
  p.rect(44, 7, 9, 6, 'h');
  p.rect(43, 5, 11, 3, 'f');
  // Trees.
  for (const [x, y] of [[26, 8], [33, 6], [55, 9]] as const) {
    p.circle(x, y, 3, 't');
    p.rect(x, y + 2, 1, 3, 'k');
  }
  return p.rows();
}

function buildMountains(): string[] {
  const p = new Px(48, 20);
  // Two overlapping green mountains with simple triangles.
  for (let y = 0; y < 20; y++) {
    const half = Math.max(0, 12 - Math.abs(y - 8) * 2);
    if (half > 0) p.rect(12 - half, y, half * 2 + 1, 1, 'g');
    const half2 = Math.max(0, 10 - Math.abs(y - 11) * 2);
    if (half2 > 0) p.rect(34 - half2, y, half2 * 2 + 1, 1, 't');
  }
  return p.rows();
}

function buildRiver(): string[] {
  const p = new Px(32, 10);
  // Winding blue band.
  for (let x = 0; x < 32; x++) {
    const center = 5 + Math.round(Math.sin(x / 5) * 2);
    p.rect(x, center - 1, 1, 3, 'w');
    p.set(x, center + 1, 'i');
  }
  return p.rows();
}

function buildKite(): string[] {
  const p = new Px(14, 16);
  // Diamond.
  for (let y = 0; y < 8; y++) {
    const half = y;
    p.rect(6 - half, y, half * 2 + 1, 1, 'k');
  }
  for (let y = 8; y < 15; y++) {
    const half = 14 - y - 1;
    p.rect(6 - Math.max(0, half), y, Math.max(1, half * 2 + 1), 1, 'y');
  }
  // Tail bows.
  p.set(4, 12, 'v');
  p.set(8, 13, 'v');
  p.set(3, 14, 'v');
  return p.rows();
}

function buildBirds(): string[] {
  const p = new Px(24, 10);
  // Three simple gull marks.
  for (const [x, y] of [[3, 2], [12, 5], [19, 3]] as const) {
    p.set(x, y, 'x');
    p.set(x + 1, y - 1, 'x');
    p.set(x + 2, y, 'x');
  }
  return p.rows();
}

function buildSnowPeaks(): string[] {
  const p = new Px(48, 20);
  for (let y = 0; y < 20; y++) {
    const half = Math.max(0, 14 - Math.abs(y - 10) * 1.6);
    if (half > 0) p.rect(16 - half, y, half * 2 + 1, 1, 'e');
    const half2 = Math.max(0, 9 - Math.abs(y - 13) * 1.8);
    if (half2 > 0) p.rect(38 - half2, y, half2 * 2 + 1, 1, 'e');
  }
  // Snow caps.
  p.circle(16, 5, 4, 's');
  p.circle(38, 9, 3, 's');
  return p.rows();
}

function buildEagle(): string[] {
  const p = new Px(26, 14);
  // Spread wings + body.
  p.rect(2, 4, 9, 2, 'd');
  p.rect(15, 4, 9, 2, 'd');
  p.rect(10, 5, 6, 3, 'k');
  p.circle(12, 4, 2, 'k');
  p.set(13, 3, 'y');
  p.rect(11, 8, 1, 2, 'k');
  p.rect(14, 8, 1, 2, 'k');
  return p.rows();
}

function buildRainbow(): string[] {
  const p = new Px(40, 14);
  // Concentric arcs.
  const bands: Array<[string, number]> = [
    ['v', 15],
    ['y', 12.5],
    ['g', 10],
    ['w', 7.5],
  ];
  for (const [ch, radius] of bands) {
    for (let x = 0; x < 40; x++) {
      const dx = (x - 20) / radius;
      const y = Math.round(12 - Math.sqrt(Math.max(0, 1 - dx * dx)) * radius);
      if (y >= 0 && y < 14) p.set(x, y, ch);
    }
  }
  // Cloud puffs at both ends.
  p.circle(2, 12, 3, 'c');
  p.circle(37, 12, 3, 'c');
  return p.rows();
}

function buildFlock(): string[] {
  const p = new Px(20, 8);
  for (const [x, y] of [[2, 1], [8, 4], [14, 2]] as const) {
    p.set(x, y, 'x');
    p.set(x + 1, y - 1, 'x');
    p.set(x + 2, y, 'x');
  }
  return p.rows();
}

function buildFleetBalloon(): string[] {
  const p = new Px(14, 20);
  p.ellipse(7, 6, 5, 6, 'y');
  // Cream stripes on the small balloon.
  for (let y = 0; y < 13; y++) {
    if (p.data[y]?.[4]) p.set(4, y, 'c');
    if (p.data[y]?.[9]) p.set(9, y, 'c');
  }
  p.rect(5, 13, 4, 1, 'd');
  p.set(5, 14, 'k');
  p.set(8, 14, 'k');
  p.rect(4, 15, 6, 3, 'b');
  p.rect(4, 17, 6, 1, 'w');
  return p.rows();
}

function buildCloud(): string[] {
  const p = new Px(32, 14);
  p.circle(8, 9, 5, 'c');
  p.circle(16, 7, 6, 'c');
  p.circle(24, 9, 5, 'c');
  p.rect(4, 9, 24, 3, 'c');
  p.rect(6, 11, 20, 1, 'a');
  return p.rows();
}

function buildCloudSmall(): string[] {
  const p = new Px(20, 8);
  p.circle(5, 5, 3, 'c');
  p.circle(11, 4, 4, 'c');
  p.circle(16, 5, 3, 'c');
  p.rect(3, 5, 14, 2, 'c');
  return p.rows();
}

function buildAirplane(): string[] {
  const p = new Px(36, 14);
  // Fuselage.
  p.ellipse(18, 6, 15, 2.4, 'p');
  // Tail fin.
  p.rect(2, 2, 3, 4, 'q');
  p.rect(4, 5, 6, 2, 'p');
  // Wings.
  p.rect(14, 7, 9, 2, 'q');
  p.rect(12, 4, 7, 2, 'q');
  // Windows.
  for (let x = 20; x < 30; x += 3) p.set(x, 5, 'i');
  return p.rows();
}

function buildWeatherBalloon(): string[] {
  const p = new Px(12, 20);
  p.ellipse(6, 5, 4.5, 5, 'q');
  p.set(5, 10, 'k');
  p.set(6, 10, 'k');
  p.set(5, 11, 'k');
  p.set(6, 11, 'k');
  p.rect(4, 12, 4, 3, 'p');
  p.set(5, 13, 'i');
  return p.rows();
}

function buildDuskStars(): string[] {
  const p = new Px(24, 10);
  for (const [x, y] of [[3, 2], [9, 6], [16, 3], [21, 7]] as const) {
    p.set(x, y, 'y');
    p.set(x - 1, y, 'y');
    p.set(x + 1, y, 'y');
    p.set(x, y - 1, 'y');
    p.set(x, y + 1, 'y');
  }
  return p.rows();
}

function buildMoon(): string[] {
  const p = new Px(26, 26);
  p.circle(13, 13, 11, 'm');
  p.circle(9, 9, 2.4, 'a');
  p.circle(16, 14, 3, 'a');
  p.circle(10, 17, 1.8, 'a');
  p.circle(18, 8, 1.6, 'a');
  return p.rows();
}

function buildShootingStar(): string[] {
  const p = new Px(26, 10);
  // Trail.
  p.rect(2, 5, 12, 1, 'y');
  p.rect(4, 4, 8, 1, 'm');
  // Star.
  p.set(18, 3, 'y');
  p.set(18, 4, 'y');
  p.set(18, 5, 'y');
  p.set(17, 4, 'y');
  p.set(19, 4, 'y');
  p.set(16, 3, 'm');
  p.set(20, 5, 'm');
  return p.rows();
}

function buildSpaceStation(): string[] {
  const p = new Px(36, 16);
  // Core.
  p.rect(12, 6, 12, 4, 'q');
  // Solar panels.
  p.rect(2, 7, 9, 2, 'z');
  p.rect(25, 7, 9, 2, 'z');
  p.rect(4, 7, 1, 2, 'i');
  p.rect(27, 7, 1, 2, 'i');
  p.rect(30, 7, 1, 2, 'i');
  // Docking node + antenna.
  p.circle(18, 5, 2, 'p');
  p.rect(18, 2, 1, 2, 'p');
  p.set(18, 1, 'y');
  return p.rows();
}

function buildGalaxy(): string[] {
  const p = new Px(36, 26);
  p.ellipse(18, 13, 16, 10, 'z');
  p.ellipse(18, 13, 10, 6, 'l');
  p.ellipse(18, 13, 5, 3, 'm');
  p.circle(6, 8, 1.5, 'm');
  p.circle(28, 18, 1.5, 'm');
  p.circle(30, 7, 1, 'c');
  p.circle(4, 19, 1, 'c');
  p.circle(24, 4, 1, 'c');
  p.circle(12, 22, 1, 'c');
  return p.rows();
}

function buildGoldenStar(): string[] {
  const p = new Px(14, 14);
  p.circle(7, 7, 6, 'n');
  p.circle(7, 7, 3.4, 'm');
  p.set(7, 0, 'y');
  p.set(7, 13, 'y');
  p.set(0, 7, 'y');
  p.set(13, 7, 'y');
  return p.rows();
}

export const LANDMARK_SPRITES: Record<string, { rows: string[]; palette: SpritePalette }> = {
  ground: { rows: buildGround(), palette: SKY_PALETTE },
  mountains: { rows: buildMountains(), palette: SKY_PALETTE },
  river: { rows: buildRiver(), palette: SKY_PALETTE },
  kite: { rows: buildKite(), palette: SKY_PALETTE },
  birds: { rows: buildBirds(), palette: SKY_PALETTE },
  snowpeaks: { rows: buildSnowPeaks(), palette: SKY_PALETTE },
  eagle: { rows: buildEagle(), palette: SKY_PALETTE },
  rainbow: { rows: buildRainbow(), palette: SKY_PALETTE },
  flock: { rows: buildFlock(), palette: SKY_PALETTE },
  fleetballoon: { rows: buildFleetBalloon(), palette: SKY_PALETTE },
  cloud: { rows: buildCloud(), palette: SKY_PALETTE },
  cloudsmall: { rows: buildCloudSmall(), palette: SKY_PALETTE },
  airplane: { rows: buildAirplane(), palette: SKY_PALETTE },
  weatherballoon: { rows: buildWeatherBalloon(), palette: SKY_PALETTE },
  duskstars: { rows: buildDuskStars(), palette: SKY_PALETTE },
  moon: { rows: buildMoon(), palette: SKY_PALETTE },
  shootingstar: { rows: buildShootingStar(), palette: SKY_PALETTE },
  spacestation: { rows: buildSpaceStation(), palette: SKY_PALETTE },
  galaxy: { rows: buildGalaxy(), palette: SKY_PALETTE },
  goldenstar: { rows: buildGoldenStar(), palette: SKY_PALETTE },
};
