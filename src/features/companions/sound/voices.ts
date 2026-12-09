/**
 * Companion voice DEFINITIONS (pure data - no React, no react-native, no
 * engine). The synthesis engine in `soundEngine.ts` turns these into either
 * Web Audio automation (web) or rendered PCM WAVs (native).
 *
 * Design language per species is documented inline; every field has a sonic
 * meaning in the JSDoc on `VoiceDef`. Duration budget: a voice's scheduled
 * motif (motif.length x noteMs) stays <= 900ms and rank stings stay <= 1400ms
 * so taps never drone (see tools/check-companion-voices.mts).
 *
 * NOTE (deliberate split): sounds are governed ONLY by the companion-voice
 * toggle + master mute. Reduced motion affects visuals exclusively and never
 * silences these voices (they are feedback, not decoration).
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Oscillator shapes available to the synth. */
export type WaveName = 'sine' | 'triangle' | 'square' | 'sawtooth';

/** Secondary flourish played after a voice's motif ends. */
export type AccentName = 'none' | 'blip' | 'sparkle' | 'croak' | 'bell' | 'noise-puff';

/**
 * One species voice. All fields together describe a tiny melodic phrase -
 * think "ringtone, 200-800ms, made of one oscillator".
 */
export interface VoiceDef {
  /** Base oscillator shape. sine = soft/round, triangle = hollow/woody,
   *  square = game-boy buzzy, sawtooth = raspy/feral. */
  wave: WaveName;
  /** Pitch of motif offset 0, in Hz. The "body" register of the species:
   *  60-200 whale/turtle lows, 300-700 speech mids, 900-2200 squeaks. */
  baseHz: number;
  /** The melody as semitone offsets from baseHz (0 = root, 12 = octave,
   *  negative = below). 1-8 notes; shape reads as the species' character. */
  motif: number[];
  /** Duration of ONE motif note in ms (40-400). Short = staccato/twitchy,
   *  long = calm/humming. */
  noteMs: number;
  /** Per-note pitch scoop in semitones. Positive: the note starts this many
   *  semitones BELOW its target and glides up (dog yip, bloop). Negative:
   *  starts above and falls in (whale moan, bwomp). 0 = crisp no-glide. */
  glideSemitones: number;
  /** Pitch wobble during each note. null = steady tone. Small depths (<=0.5)
   *  read organic/warm, larger depths read silly/dreamy. */
  vibrato: { rateHz: number; depthSemitones: number } | null;
  /** Tone color: lowpass cutoff in Hz (400..8000). Low = muffled/underwater,
   *  high = bright/glassy. Keeps harsh waves (square/saw) listenable. */
  brightness: number;
  /** Breathiness: 0..1 white-noise blend into each note. 0 = pure tone,
   *  0.2+ = whisper/chitter/rustle textures. */
  noiseMix: number;
  /** Rise from silence to full volume in ms. Long = soft pad swell,
   *  tiny (<=10ms) = percussive blip. */
  attackMs: number;
  /** Fade-out tail AFTER the note body in ms. Long = bells/pads,
   *  short = ticks/chitters. */
  decayMs: number;
  /** Small signature sound layered right after the motif:
   *  blip = one extra high tick, sparkle = 2-3 ascending fairy pings,
   *  croak = low throaty thump, bell = ringing overtone tail,
   *  noise-puff = airy breath burst (sniff/spout). */
  accent: AccentName;
}

/** Rarity flourish layer used by equip jingles + chest stings. */
export interface FlairDef {
  /** sparkle = clean high sine pings; twinkle = softer triangle cascades. */
  kind: 'sparkle' | 'twinkle';
  /** Semitone offsets from a fixed high ping register (A5-ish). */
  notes: number[];
  /** Spacing of the pings in ms. */
  noteMs: number;
}

// ---------------------------------------------------------------------------
// The 20 species voices (keys == catalog ids in features/companions/catalog.ts)
// ---------------------------------------------------------------------------

export const COMPANION_VOICES: Record<string, VoiceDef> = {
  /** Kodumi (Squid, starter): friendly two-note "bloop-blip" - soft sine with
   *  a gentle up-scoop, bright but not squeaky. */
  kodumi: {
    wave: 'sine',
    baseHz: 330,
    motif: [0, 7, 5],
    noteMs: 110,
    glideSemitones: 2,
    vibrato: null,
    brightness: 1800,
    noiseMix: 0.02,
    attackMs: 10,
    decayMs: 90,
    accent: 'blip',
  },

  /** Bytecat (Kitten): meow-chirp - slight square edge, motif rises then
   *  falls (0 -> 5 -> 2) with an upward scoop on every note. */
  bytecat: {
    wave: 'square',
    baseHz: 420,
    motif: [0, 5, 2],
    noteMs: 140,
    glideSemitones: 3,
    vibrato: null,
    brightness: 1600,
    noiseMix: 0.03,
    attackMs: 12,
    decayMs: 110,
    accent: 'none',
  },

  /** Loopy (Snail): wet bloop - low sine, slow heavy downward glide into each
   *  note, lazy vibrato, croak accent. Sounds under water. */
  loopy: {
    wave: 'sine',
    baseHz: 180,
    motif: [0, 3],
    noteMs: 220,
    glideSemitones: 4,
    vibrato: { rateHz: 4, depthSemitones: 0.4 },
    brightness: 900,
    noiseMix: 0.05,
    attackMs: 30,
    decayMs: 160,
    accent: 'croak',
  },

  /** Nibble (Mouse): high squeak - very high base, fast nervous notes,
   *  crisp attack, almost no tail. */
  nibble: {
    wave: 'sine',
    baseHz: 1400,
    motif: [0, 4, 0, 4],
    noteMs: 70,
    glideSemitones: 1,
    vibrato: null,
    brightness: 5200,
    noiseMix: 0.03,
    attackMs: 5,
    decayMs: 50,
    accent: 'none',
  },

  /** Pip (Chick): double peep - two quick high sine notes, same pitch, tiny
   *  upward scoop, bright and round. */
  pip: {
    wave: 'sine',
    baseHz: 1560,
    motif: [0, 0],
    noteMs: 80,
    glideSemitones: 2,
    vibrato: null,
    brightness: 5600,
    noiseMix: 0.02,
    attackMs: 8,
    decayMs: 60,
    accent: 'none',
  },

  /** Bugsy (Ladybug): tick-tink - short staccato triangle pair a fifth apart,
   *  tiny noise floor for the wing-case tick. */
  bugsy: {
    wave: 'triangle',
    baseHz: 880,
    motif: [0, 7],
    noteMs: 55,
    glideSemitones: 0,
    vibrato: null,
    brightness: 3400,
    noiseMix: 0.06,
    attackMs: 4,
    decayMs: 40,
    accent: 'none',
  },

  /** Syntax Fox (Fox): yip-yip with a hiccup - two identical square yips that
   *  scoop up hard, then a trailing higher short note (the hiccup). */
  'syntax-fox': {
    wave: 'square',
    baseHz: 620,
    motif: [0, 0, 5],
    noteMs: 90,
    glideSemitones: 3,
    vibrato: null,
    brightness: 2600,
    noiseMix: 0.04,
    attackMs: 8,
    decayMs: 60,
    accent: 'blip',
  },

  /** Stack Turtle (Turtle): bwomp - very low square pushed through a dark
   *  lowpass, slow notes that sag downward. Deliberately heavy. */
  'stack-turtle': {
    wave: 'square',
    baseHz: 96,
    motif: [0, -2],
    noteMs: 240,
    glideSemitones: -2,
    vibrato: null,
    brightness: 480,
    noiseMix: 0.03,
    attackMs: 40,
    decayMs: 220,
    accent: 'none',
  },

  /** Cache Hedgehog (Hedgehog): sniff + squeak - breathy noise-heavy lead-in
   *  note, then a high short squeak a fifth up; ends on a sniffy puff. */
  'cache-hedgehog': {
    wave: 'sine',
    baseHz: 1200,
    motif: [0, 7],
    noteMs: 75,
    glideSemitones: 1,
    vibrato: null,
    brightness: 4200,
    noiseMix: 0.25,
    attackMs: 6,
    decayMs: 55,
    accent: 'noise-puff',
  },

  /** Boolean Bat (Bat): double ping - two identical very high sine pings with
   *  a faint shimmer vibrato and a bell tail (echolocation). */
  'boolean-bat': {
    wave: 'sine',
    baseHz: 1760,
    motif: [0, 0],
    noteMs: 90,
    glideSemitones: 0,
    vibrato: { rateHz: 6, depthSemitones: 0.3 },
    brightness: 6400,
    noiseMix: 0.01,
    attackMs: 4,
    decayMs: 80,
    accent: 'bell',
  },

  /** Array Axolotl (Axolotl): bubble triple - three soft sine blips rising a
   *  minor third each time, scooping up like bubbles leaving water. */
  'array-axolotl': {
    wave: 'sine',
    baseHz: 520,
    motif: [0, 3, 6],
    noteMs: 95,
    glideSemitones: 2,
    vibrato: null,
    brightness: 2400,
    noiseMix: 0.04,
    attackMs: 12,
    decayMs: 70,
    accent: 'none',
  },

  /** Debug Panda (Panda): low hum - one very long, very low sine note with a
   *  slow wobble and a soft swell; the calmest voice in the app. */
  'debug-panda': {
    wave: 'sine',
    baseHz: 130,
    motif: [0],
    noteMs: 380,
    glideSemitones: 0,
    vibrato: { rateHz: 5, depthSemitones: 0.5 },
    brightness: 700,
    noiseMix: 0.02,
    attackMs: 80,
    decayMs: 280,
    accent: 'none',
  },

  /** Recursion Owl (Owl): hoo-hoo - two low triangle notes that sag slightly
   *  (negative glide), hollow and warm. */
  'recursion-owl': {
    wave: 'triangle',
    baseHz: 340,
    motif: [0, 0],
    noteMs: 180,
    glideSemitones: -1,
    vibrato: null,
    brightness: 1100,
    noiseMix: 0.02,
    attackMs: 40,
    decayMs: 130,
    accent: 'none',
  },

  /** Cloud Whale (Whale): low sweep + breath tail - one long slow slide down
   *  a fifth with a gentle drift vibrato, ending in an airy noise-puff. */
  'cloud-whale': {
    wave: 'sine',
    baseHz: 220,
    motif: [0, -5],
    noteMs: 300,
    glideSemitones: -5,
    vibrato: { rateHz: 3, depthSemitones: 0.6 },
    brightness: 1000,
    noiseMix: 0.15,
    attackMs: 60,
    decayMs: 240,
    accent: 'noise-puff',
  },

  /** Regex Raccoon (Raccoon): chitter - six rapid tiny triangle notes
   *  alternating 0/2 semitones with a strong noise mix (trash-panda chatter). */
  'regex-raccoon': {
    wave: 'triangle',
    baseHz: 900,
    motif: [0, 2, 0, 2, 0, 2],
    noteMs: 55,
    glideSemitones: 0,
    vibrato: null,
    brightness: 3800,
    noiseMix: 0.2,
    attackMs: 4,
    decayMs: 35,
    accent: 'none',
  },

  /** Compile Dragon (Dragon): roar-puff + spark - low sawtooth burst with a
   *  heavy noise mix (the roar) that ends in ascending sparkle pings. */
  'compile-dragon': {
    wave: 'sawtooth',
    baseHz: 140,
    motif: [0, -2, 0],
    noteMs: 130,
    glideSemitones: -1,
    vibrato: null,
    brightness: 1500,
    noiseMix: 0.3,
    attackMs: 20,
    decayMs: 110,
    accent: 'sparkle',
  },

  /** Kernel Kitsune (Fox spirit): glassy two-tone bell - high triangle root
   *  + fifth with a glassy brightness and a ringing bell tail. */
  'kernel-kitsune': {
    wave: 'triangle',
    baseHz: 1320,
    motif: [0, 7],
    noteMs: 140,
    glideSemitones: 0,
    vibrato: { rateHz: 8, depthSemitones: 0.2 },
    brightness: 7000,
    noiseMix: 0.01,
    attackMs: 6,
    decayMs: 160,
    accent: 'bell',
  },

  /** Commit Phoenix (Phoenix): rising arpeggio + shimmer - four-note major
   *  climb (0/4/7/12) with light scoops and a sparkle run on top. */
  'commit-phoenix': {
    wave: 'triangle',
    baseHz: 520,
    motif: [0, 4, 7, 12],
    noteMs: 110,
    glideSemitones: 1,
    vibrato: null,
    brightness: 5200,
    noiseMix: 0.05,
    attackMs: 8,
    decayMs: 90,
    accent: 'sparkle',
  },

  /** Root Stag (Stag): deep bell + triangle pad - low hollow triangle root
   *  and fifth, long swells and decays, bell accent. Ceremonial. */
  'root-stag': {
    wave: 'triangle',
    baseHz: 165,
    motif: [0, 7],
    noteMs: 200,
    glideSemitones: 0,
    vibrato: { rateHz: 4, depthSemitones: 0.3 },
    brightness: 1600,
    noiseMix: 0.02,
    attackMs: 30,
    decayMs: 300,
    accent: 'bell',
  },

  /** Nebulumi (Cosmic Squid, mythic): star arpeggio - the most exotic voice:
   *  six wide pentatonic notes climbing two octaves, dreamy vibrato, glassy
   *  brightness and a sparkle run. Cosmic evolution of kodumi. */
  nebulumi: {
    wave: 'sine',
    baseHz: 660,
    motif: [0, 5, 9, 12, 17, 21],
    noteMs: 90,
    glideSemitones: 1,
    vibrato: { rateHz: 7, depthSemitones: 0.8 },
    brightness: 7500,
    noiseMix: 0.02,
    attackMs: 8,
    decayMs: 120,
    accent: 'sparkle',
  },
};

// ---------------------------------------------------------------------------
// Idle yawn flavor (phase 6b - NOT a species voice)
// ---------------------------------------------------------------------------

/**
 * A slow, low, droopy two-note sag played by CompanionStage when the 15s idle
 * timer fires (the yawn before "sleepy + Zzz"). Deliberately kept OUT of
 * COMPANION_VOICES so the exactly-20-species invariant in
 * tools/check-companion-voices.mts stays intact; it is played via the engine's
 * playVoiceMotif. Subtle by design: low register, dark filter, slow attack,
 * heavy downward glide (the "aaahh" sag), no accent.
 */
export const YAWN_VOICE_DEF: VoiceDef = {
  wave: 'sine',
  baseHz: 196,
  motif: [0, -3],
  noteMs: 260,
  glideSemitones: -2,
  vibrato: null,
  brightness: 700,
  noiseMix: 0.06,
  attackMs: 60,
  decayMs: 220,
  accent: 'none',
};

// ---------------------------------------------------------------------------
// Rank flair layers (equip jingle + chest stings)
// ---------------------------------------------------------------------------

/**
 * Flair per rarity. common = null (no flourish); uncommon..legendary get
 * ascending sparkle ping counts (1/2/3/4); mythic gets a 5-note "orbiting
 * twinkle" cascade. Total flair duration stays <= 700ms.
 */
export const RANK_FLAIR: Record<
  'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic',
  FlairDef | null
> = {
  common: null,
  uncommon: { kind: 'sparkle', notes: [12], noteMs: 90 },
  rare: { kind: 'sparkle', notes: [12, 16], noteMs: 90 },
  epic: { kind: 'sparkle', notes: [12, 16, 19], noteMs: 85 },
  legendary: { kind: 'sparkle', notes: [12, 16, 19, 24], noteMs: 80 },
  mythic: { kind: 'twinkle', notes: [12, 19, 24, 28, 31], noteMs: 75 },
};
