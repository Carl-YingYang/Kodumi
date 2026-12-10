/**
 * Visual-state derivation tests — PURE assertions, no framework. Runs
 * standalone: `bun run src/features/care/visualState.test.ts`
 * Covers the four spec cases: awake + low energy (NEVER sleeping frames),
 * care sleep, just woke (surprised -> idle), companion swap (fresh mount).
 */
import { deriveVisualState, shouldPlaySleepFrames } from './visualState';

// ---------------------------------------------------------------------------
// Tiny assertion harness (mirrors the other care test files)
// ---------------------------------------------------------------------------

const failures: string[] = [];
let passed = 0;

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed += 1;
  } else {
    failures.push(`${label} — expected ${e}, got ${a}`);
  }
}

// ---------------------------------------------------------------------------
// deriveVisualState
// ---------------------------------------------------------------------------

// 1) Awake + LOW ENERGY: idle time and low energy must NEVER show sleeping
//    frames — the yawn is a finite 'surprised' reaction, the resting state
//    is plain idle.
eq(
  deriveVisualState({ sleeping: false }, { eating: false, petting: false, reaction: null }),
  'idle',
  'awake + nothing happening -> idle (never sleeping)',
);
eq(
  deriveVisualState({ sleeping: false }, { eating: false, petting: false, reaction: 'surprised' }),
  'surprised',
  'awake + low-energy yawn -> surprised reaction (not the sleeping loop)',
);
eq(
  deriveVisualState({ sleeping: false }, { eating: false, petting: false, reaction: null }),
  'idle',
  'awake + low energy WITHOUT any reaction -> idle (moon bubble carries the signal)',
);

// 2) Care sleep: the ONLY path to sleeping frames.
eq(
  deriveVisualState({ sleeping: true }, { eating: false, petting: false, reaction: null }),
  'sleeping',
  'care.sleeping true -> sleeping frames',
);
eq(
  deriveVisualState({ sleeping: true }, { eating: true, petting: true, reaction: 'happy' }),
  'sleeping',
  'care sleep wins over every transient (eating/petting/reaction)',
);

// 3) Just woke: the wake reaction is a brief surprised, then idle.
eq(
  deriveVisualState({ sleeping: false }, { eating: false, petting: false, reaction: 'surprised' }),
  'surprised',
  'just woke -> surprised first',
);
eq(
  deriveVisualState({ sleeping: false }, { eating: false, petting: false, reaction: null }),
  'idle',
  'wake reaction finished -> idle',
);

// 4) Companion swap: the stage remounts with clean state — a companion that
//    is persisted asleep shows sleeping; an awake one shows idle with NO
//    leftover reaction from the previous companion.
eq(
  deriveVisualState({ sleeping: true }, { eating: false, petting: false, reaction: null }),
  'sleeping',
  'swapped onto a sleeping companion -> sleeping (resumed resting loop, no intro)',
);
eq(
  deriveVisualState({ sleeping: false }, { eating: false, petting: false, reaction: null }),
  'idle',
  'swapped onto an awake companion -> idle (no stale reaction)',
);

// Extras: eating + petting priority below sleep.
eq(
  deriveVisualState({ sleeping: false }, { eating: true, petting: false, reaction: 'sad' }),
  'eating',
  'eating beats a finite reaction',
);
eq(
  deriveVisualState({ sleeping: false }, { eating: false, petting: true, reaction: 'sad' }),
  'happy',
  'pet hold beats a finite reaction',
);
eq(
  deriveVisualState({ sleeping: false }, { eating: false, petting: false, reaction: 'happy' }),
  'happy',
  'finite reaction plays while awake',
);

// One rule, one place: the playback gate matches the display branch.
eq(shouldPlaySleepFrames(true), true, 'playback gate true only for care sleep');
eq(shouldPlaySleepFrames(false), false, 'playback gate false while awake');

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

if (failures.length > 0) {
  console.error(`visualState: ${failures.length} FAILED`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
} else {
  console.log(`visualState: all ${passed} assertions passed`);
}
