/**
 * Companion voice check (dev tool, run with: bun tools/check-companion-voices.mts).
 *
 * Validates the phase 6a voice layer WITHOUT importing the engine (soundEngine
 * pulls react-native + expo-audio, which do not run under bun):
 *   - exactly 20 voices, keyed by the 20 catalog ids (catalog.voice wired);
 *   - catalog validateCatalog() passes (catalog is react-native-free);
 *   - every parameter set is pairwise DISTINCT (canonicalized JSON hash) so
 *     no two species share the exact same cry;
 *   - per-field sonic bounds: wave enum, baseHz 60..2200, motif 1..8 notes,
 *     noteMs 40..400, brightness 400..8000, noiseMix 0..1, accent enum,
 *     sane attack/decay/vibrato/glide, motif duration <= 900ms;
 *   - RANK_FLAIR: common = null, uncommon..mythic present with ascending note
 *     counts 1..5, twinkle only on mythic, total flair duration <= 700ms.
 * Exits non-zero on any failure. NOT shipped in the app bundle.
 */
import './dev-preload'; // must be the FIRST import so __DEV__ exists before catalog evaluation

import {
  COMPANION_CATALOG,
  RARITY_ORDER,
  validateCatalog,
} from '../src/features/companions/catalog';
import { COMPANION_VOICES, RANK_FLAIR, type VoiceDef } from '../src/features/companions/sound/voices';

let failures = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL - ${name}: ${(e as Error).message}`);
  }
}

const WAVES = new Set(['sine', 'triangle', 'square', 'sawtooth']);
const ACCENTS = new Set(['none', 'blip', 'sparkle', 'croak', 'bell', 'noise-puff']);

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

/** Canonical JSON so field order never affects the hash. */
function canonicalJson(def: VoiceDef): string {
  return JSON.stringify({
    accent: def.accent,
    attackMs: def.attackMs,
    baseHz: def.baseHz,
    brightness: def.brightness,
    decayMs: def.decayMs,
    glideSemitones: def.glideSemitones,
    motif: def.motif,
    noiseMix: def.noiseMix,
    noteMs: def.noteMs,
    vibrato: def.vibrato,
    wave: def.wave,
  });
}

check('catalog dev validation (incl. voice wiring)', () => validateCatalog());

check('exactly 20 voices keyed by catalog ids', () => {
  assert(COMPANION_CATALOG.length === 20, `catalog has ${COMPANION_CATALOG.length}`);
  const voiceKeys = Object.keys(COMPANION_VOICES);
  assert(voiceKeys.length === 20, `voices count ${voiceKeys.length}`);
  for (const entry of COMPANION_CATALOG) {
    assert(COMPANION_VOICES[entry.voice] !== undefined, `${entry.id}: voice '${entry.voice}' missing`);
    assert(entry.voice === entry.id, `${entry.id}: voice key should equal id`);
  }
  const catalogIds = new Set(COMPANION_CATALOG.map((c) => c.id));
  for (const key of voiceKeys) {
    assert(catalogIds.has(key), `voice '${key}' not a catalog id`);
  }
});

check('all voice parameter hashes pairwise distinct', () => {
  const seen = new Map<string, string>();
  for (const [id, def] of Object.entries(COMPANION_VOICES)) {
    const hash = canonicalJson(def);
    const other = seen.get(hash);
    assert(other === undefined, `${id} duplicates the parameters of ${other}`);
    seen.set(hash, id);
  }
  assert(seen.size === 20, `distinct hashes ${seen.size}`);
});

check('waves valid, accents valid, bounds per field', () => {
  for (const [id, def] of Object.entries(COMPANION_VOICES)) {
    assert(WAVES.has(def.wave), `${id}: bad wave ${def.wave}`);
    assert(ACCENTS.has(def.accent), `${id}: bad accent ${def.accent}`);
    assert(Number.isFinite(def.baseHz) && def.baseHz >= 60 && def.baseHz <= 2200, `${id}: baseHz ${def.baseHz}`);
    assert(Array.isArray(def.motif) && def.motif.length >= 1 && def.motif.length <= 8, `${id}: motif length ${def.motif.length}`);
    assert(def.motif.every((n) => Number.isFinite(n) && n >= -24 && n <= 36), `${id}: motif range`);
    assert(def.noteMs >= 40 && def.noteMs <= 400, `${id}: noteMs ${def.noteMs}`);
    assert(def.brightness >= 400 && def.brightness <= 8000, `${id}: brightness ${def.brightness}`);
    assert(def.noiseMix >= 0 && def.noiseMix <= 1, `${id}: noiseMix ${def.noiseMix}`);
    assert(def.attackMs >= 0 && def.attackMs <= 300, `${id}: attackMs ${def.attackMs}`);
    assert(def.decayMs >= 20 && def.decayMs <= 400, `${id}: decayMs ${def.decayMs}`);
    assert(Math.abs(def.glideSemitones) <= 12, `${id}: glide ${def.glideSemitones}`);
    if (def.vibrato !== null) {
      assert(def.vibrato.rateHz >= 0.5 && def.vibrato.rateHz <= 16, `${id}: vibrato rate`);
      assert(def.vibrato.depthSemitones > 0 && def.vibrato.depthSemitones <= 2, `${id}: vibrato depth`);
    }
  }
});

check('voice motif durations <= 900ms', () => {
  for (const [id, def] of Object.entries(COMPANION_VOICES)) {
    const dur = def.motif.length * def.noteMs;
    assert(dur <= 900, `${id}: motif duration ${dur}ms > 900ms`);
  }
});

check('RANK_FLAIR: common null, uncommon..mythic ascending 1..5 notes', () => {
  assert(RANK_FLAIR.common === null, 'common must have no flair');
  const expected: Record<string, number> = { uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };
  let prev = 0;
  for (const rarity of RARITY_ORDER) {
    if (rarity === 'common') continue;
    const flair = RANK_FLAIR[rarity];
    assert(flair !== null, `${rarity}: missing flair`);
    assert(flair!.notes.length === expected[rarity], `${rarity}: ${flair!.notes.length} notes != ${expected[rarity]}`);
    assert(flair!.notes.length > prev, `${rarity}: note count not ascending`);
    prev = flair!.notes.length;
    assert(flair!.kind === 'sparkle' || flair!.kind === 'twinkle', `${rarity}: bad kind`);
    assert(rarity !== 'mythic' || flair!.kind === 'twinkle', 'mythic must twinkle');
    assert(rarity === 'mythic' || flair!.kind === 'sparkle', 'only mythic twinkles');
    assert(flair!.noteMs >= 40 && flair!.noteMs <= 160, `${rarity}: noteMs ${flair!.noteMs}`);
    assert(flair!.notes.every((n) => n >= 0 && n <= 36), `${rarity}: flair semitone range`);
    const flairMs = flair!.notes.length * flair!.noteMs;
    assert(flairMs <= 700, `${rarity}: flair duration ${flairMs}ms > 700ms`);
  }
});

check('sting budget: chime + mythic flair <= 1400ms', () => {
  // Neutral sting body = 3 chime notes x 110ms (see soundEngine buildChimeNotes).
  const chimeMs = 3 * 110;
  const mythic = RANK_FLAIR.mythic!;
  assert(chimeMs + mythic.notes.length * mythic.noteMs + 250 <= 1400, 'mythic sting over budget');
});

console.log(failures > 0 ? `\n${failures} FAILURES` : '\nAll companion-voice invariants pass.');
if (failures > 0) process.exit(1);
