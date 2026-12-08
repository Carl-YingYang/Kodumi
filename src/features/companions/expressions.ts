// PROTOTYPE DATA, replace with backend later.
//
// Shared pixel FACE LIBRARY. Every companion gets every expression without
// redrawing bodies: the face is a 12x8 char grid overlaid at the companion's
// face anchor (catalog `faceAnchor`). Two eye variants (round 2x2 / tall 2x3)
// keep faces from looking identical across the family.
//
// Face chars: 'x' = ink (navy), 'w' = white glint, 'h' = heart pink.
// Cheeks are NOT part of the face - they live in the body grids.
import { NAVY } from './sprites';

export const FACE_W = 12;
export const FACE_H = 8;

export const EXPRESSIONS = [
  'neutral',
  'happy',
  'excited',
  'love',
  'sleepy',
  'surprised',
  'sad',
  'thinking',
  'proud',
  'wink',
] as const;

/** Micro-states (used by reactions, not part of the main expression set). */
export const MICRO_EXPRESSIONS = ['blink', 'dizzy'] as const;

export type Expression = (typeof EXPRESSIONS)[number] | (typeof MICRO_EXPRESSIONS)[number];

export type EyeStyle = 'round' | 'tall';

class FaceCanvas {
  data: string[][];

  constructor() {
    this.data = Array.from({ length: FACE_H }, () => Array.from({ length: FACE_W }, () => '.'));
  }

  set(x: number, y: number, ch: string) {
    if (x < 0 || y < 0 || x >= FACE_W || y >= FACE_H) return;
    this.data[y][x] = ch;
  }

  rect(x: number, y: number, w: number, h: number, ch: string) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, ch);
  }

  rows(): string[] {
    return this.data.map((row) => row.join(''));
  }
}

// Left eye zone: cols 1-2. Right eye zone: cols 9-10. Mouth zone: cols 4-7.
// Tall eyes occupy rows 1-3 (mouth rows 5-7); round eyes rows 1-2 (mouth 3-5).

type Eye = 'open' | 'closed' | 'arc' | 'heart' | 'look-up' | 'down' | 'dizzy' | 'half-open';

function drawEye(c: FaceCanvas, col: number, style: EyeStyle, mode: Eye, mirrored: boolean) {
  const tall = style === 'tall';
  const top = 1;
  const put = (x: number, y: number, ch = 'x') => c.set(col + x, y, ch);
  switch (mode) {
    case 'open': {
      const h = tall ? 3 : 2;
      c.rect(col + 1, top, 2, h, 'x');
      put(1, top, 'w');
      break;
    }
    case 'half-open': {
      // lowered lid (looking down / drowsy variants)
      const y = tall ? top + 2 : top + 1;
      c.rect(col + 1, y, 2, 1, 'x');
      break;
    }
    case 'closed': {
      const y = tall ? top + 2 : top + 1;
      c.rect(col + 1, y, 2, 1, 'x');
      break;
    }
    case 'arc': {
      // happy ^ (mirrored so both eyes arch outward-up)
      if (!mirrored) {
        put(1, top + (tall ? 2 : 1));
        put(2, top);
      } else {
        put(1, top);
        put(2, top + (tall ? 2 : 1));
      }
      break;
    }
    case 'heart': {
      const rows = tall ? 3 : 2;
      c.rect(col + 1, top, 2, rows, 'h');
      put(1, top, 'w');
      break;
    }
    case 'look-up': {
      // pupil parked at the top of the eye (thinking)
      const h = tall ? 2 : 1;
      c.rect(col + 1, top, 2, h, 'x');
      if (tall) put(1, top + 2);
      break;
    }
    case 'down': {
      // sad diagonal droop
      if (!mirrored) {
        put(1, top);
        put(2, top + 1);
        if (tall) put(2, top + 2);
      } else {
        put(2, top);
        put(1, top + 1);
        if (tall) put(1, top + 2);
      }
      break;
    }
    case 'dizzy': {
      put(1, top);
      put(2, top + 1);
      put(2, top);
      put(1, top + 1);
      break;
    }
  }
}

type Mouth = 'none' | 'flat' | 'smile' | 'open-big' | 'o' | 'frown' | 'smirk' | 'wavy' | 'grin' | 'small-o';

function drawMouth(c: FaceCanvas, style: EyeStyle, mode: Mouth) {
  const tall = style === 'tall';
  const base = tall ? 5 : 3; // first mouth row
  const mid = 5; // mouth center col
  const put = (x: number, y: number) => c.set(x, y, 'x');
  switch (mode) {
    case 'none':
      break;
    case 'flat':
      c.rect(mid - 1, base, 4, 1, 'x');
      break;
    case 'smile':
      put(mid - 1, base);
      put(mid, base + 1);
      put(mid + 1, base + 1);
      put(mid + 2, base);
      break;
    case 'open-big':
      c.rect(mid - 1, base, 4, 2, 'x');
      c.rect(mid, base + 2, 2, tall ? 1 : 0, 'x');
      break;
    case 'o': {
      // hollow round mouth (surprised)
      const top = base;
      c.rect(mid, top, 2, 1, 'x');
      put(mid - 1, top + 1);
      put(mid + 2, top + 1);
      c.rect(mid, top + 2, 2, 1, 'x');
      break;
    }
    case 'small-o':
      c.rect(mid, base, 2, 2, 'x');
      break;
    case 'frown':
      put(mid - 1, base + 2);
      put(mid, base + 1);
      put(mid + 1, base + 1);
      put(mid + 2, base + 2);
      break;
    case 'smirk':
      put(mid - 1, base);
      put(mid, base);
      put(mid + 1, base);
      put(mid + 2, base + 1);
      break;
    case 'wavy':
      put(mid - 1, base + 1);
      put(mid, base);
      put(mid + 1, base + 1);
      put(mid + 2, base);
      break;
    case 'grin':
      put(mid - 2, base);
      put(mid - 1, base);
      put(mid, base);
      put(mid + 1, base);
      put(mid + 2, base);
      put(mid - 2, base + 1);
      put(mid + 2, base + 1);
      c.rect(mid - 1, base + 1, 4, 1, 'x');
      break;
  }
}

function makeFace(style: EyeStyle, expression: Expression): FaceCanvas {
  const c = new FaceCanvas();
  const tall = style === 'tall';
  switch (expression) {
    case 'neutral':
      drawEye(c, 1, style, 'open', false);
      drawEye(c, 9, style, 'open', true);
      drawMouth(c, style, 'flat');
      break;
    case 'happy':
      drawEye(c, 1, style, 'open', false);
      drawEye(c, 9, style, 'open', true);
      drawMouth(c, style, 'smile');
      break;
    case 'excited':
      drawEye(c, 1, style, 'open', false);
      drawEye(c, 9, style, 'open', true);
      drawMouth(c, style, 'open-big');
      break;
    case 'love':
      drawEye(c, 1, style, 'heart', false);
      drawEye(c, 9, style, 'heart', true);
      drawMouth(c, style, 'smile');
      break;
    case 'sleepy':
      drawEye(c, 1, style, 'closed', false);
      drawEye(c, 9, style, 'closed', true);
      drawMouth(c, style, 'small-o');
      break;
    case 'surprised':
      drawEye(c, 1, style, 'open', false);
      drawEye(c, 9, style, 'open', true);
      drawMouth(c, style, 'o');
      break;
    case 'sad':
      drawEye(c, 1, style, 'down', false);
      drawEye(c, 9, style, 'down', true);
      drawMouth(c, style, 'frown');
      break;
    case 'thinking':
      drawEye(c, 1, style, 'look-up', false);
      drawEye(c, 9, style, 'look-up', true);
      drawMouth(c, style, 'flat');
      // shift the flat mouth into a wavy hmm-line
      if (tall) {
        c.rect(6, 5, 2, 1, 'x');
        c.set(8, 6, 'x');
      } else {
        c.rect(6, 3, 2, 1, 'x');
        c.set(8, 4, 'x');
      }
      break;
    case 'proud':
      drawEye(c, 1, style, 'arc', false);
      drawEye(c, 9, style, 'arc', true);
      drawMouth(c, style, 'grin');
      break;
    case 'wink':
      drawEye(c, 1, style, 'open', false);
      drawEye(c, 9, style, 'arc', true);
      drawMouth(c, style, 'smirk');
      break;
    case 'blink':
      drawEye(c, 1, style, 'closed', false);
      drawEye(c, 9, style, 'closed', true);
      drawMouth(c, style, tall ? 'small-o' : 'flat');
      break;
    case 'dizzy':
      drawEye(c, 1, style, 'dizzy', false);
      drawEye(c, 9, style, 'dizzy', true);
      drawMouth(c, style, 'wavy');
      break;
  }
  return c;
}

const cache = new Map<string, string[]>();

/** Face grid rows for a companion's eye style + expression (12 rows of 8... 8 rows of 12). */
export function faceGrid(style: EyeStyle, expression: Expression): string[] {
  const key = `${style}:${expression}`;
  let rows = cache.get(key);
  if (!rows) {
    rows = makeFace(style, expression).rows();
    cache.set(key, rows);
  }
  return rows;
}

/** Ink color for face chars (re-exported for the renderer). */
export const FACE_INK = NAVY;
/** Heart-pink for love eyes. */
export const FACE_HEART = '#F27E9B';

if (__DEV__) {
  for (const style of ['round', 'tall'] as EyeStyle[]) {
    for (const expression of [...EXPRESSIONS, ...MICRO_EXPRESSIONS]) {
      const rows = faceGrid(style, expression);
      if (rows.length !== FACE_H || rows.some((r) => r.length !== FACE_W)) {
        throw new Error(`Face grid ${style}/${expression} malformed`);
      }
    }
  }
}
