/**
 * Companion voice SYNTHESIS ENGINE (module singleton, non-React).
 *
 * Turns the pure-data voice definitions in `voices.ts` into sound on two
 * backends, chosen at runtime:
 *
 * - WEB (react-native-web): real Web Audio. The AudioContext is created AND
 *   resumed lazily inside a user-gesture call (every entry point is called
 *   from a gesture handler by design - taps, presses, chest opens). A one-time
 *   `pointerdown` listener is attached as a resume fallback. Synth chain per
 *   note: OscillatorNode (frequency automation for glide, LFO->detune for
 *   vibrato) + white-noise AudioBuffer blend -> lowpass BiquadFilter
 *   (brightness) -> GainNode envelope (attack/decay) -> master GainNode 0.35.
 *
 * - NATIVE (iOS/Android): no AudioContext exists in RN. The same envelope
 *   math is rendered into PCM (16-bit mono 22050 Hz), wrapped in a WAV
 *   container, base64-encoded into a data URI and played through expo-audio
 *   `createAudioPlayer`. Players/WAVs are cached per voice+variant key. Data
 *   URI support is uncertain on native, so it is feature-detected: if the
 *   FIRST attempt throws, the backend is permanently disabled (logged once in
 *   dev) and never retried.
 *
 * Engine rules enforced for BOTH backends by the shared scheduler below:
 * - polyphony cap of 4 concurrent voices (oldest is dropped);
 * - same-voice throttle: identical companion+variant within 120ms is ignored;
 * - page hidden (AppState / visibilitychange) stops everything instantly;
 * - every web node is disconnected in `onended` (no leaks);
 * - NOTHING autoplays: every entry point must be invoked from a user gesture
 *   handler. Calling them from render/effects is a programming error (the
 *   browser will just refuse to start the AudioContext - by design).
 *
 * Deliberate split: reduced motion NEVER touches this engine. Sounds are
 * governed solely by the companion-voice toggle (`setCompanionVoiceEnabled`)
 * and the master mute (`setCompanionVoiceMuted`); reduced motion is a visual
 * concern handled in components.
 */
import { AppState, Platform } from 'react-native';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { getCatalogCompanion, type Rarity } from '@/features/companions/catalog';
import {
  COMPANION_VOICES,
  RANK_FLAIR,
  type FlairDef,
  type VoiceDef,
  type WaveName,
} from './voices';

// ---------------------------------------------------------------------------
// Tuning constants
// ---------------------------------------------------------------------------

/** Master volume for every synthesized voice (web GainNode / native volume). */
const MASTER_GAIN = 0.35;
/** Max concurrent voices; starting a new one beyond this drops the oldest. */
const POLYPHONY_CAP = 4;
/** Identical companion+variant plays closer than this are ignored. */
const SAME_VOICE_THROTTLE_MS = 120;
/** Shared white-noise buffer length on web (generated once, looped). */
const NOISE_BUFFER_MS = 200;
/** Native PCM render sample rate (compact but voice-quality). */
const NATIVE_SAMPLE_RATE = 22050;
/** Purr rumble pitch + tremolo speed (both chosen to loop seamlessly). */
const PURR_HZ = 30;
const PURR_TREMOLO_HZ = 7;
const PURR_BUFFER_MS = 2000;

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
/** Convert a Hz value up/down by `semis` semitones. */
const semitones = (hz: number, semis: number): number => hz * Math.pow(2, semis / 12);

// ---------------------------------------------------------------------------
// Shared note "score" - backend-agnostic description both backends render
// ---------------------------------------------------------------------------

/** One synthesized note. Motif/accent/flair builders produce these; the web
 *  backend maps them to Web Audio automation, the native backend renders them
 *  into PCM samples with the same envelope math. */
interface NoteSpec {
  wave: WaveName;
  /** Frequency at note start (glide origin), Hz. */
  fStart: number;
  /** Frequency at note end (glide target), Hz. */
  fTarget: number;
  /** Start offset from the play() call, ms. */
  offsetMs: number;
  /** Note body (attack + sustain window); the glide spans this, ms. */
  bodyMs: number;
  /** Linear rise from silence, ms. */
  attackMs: number;
  /** Exponential fade-out after the body, ms. */
  decayMs: number;
  /** Linear gain of this note (0..1). */
  peak: number;
  /** Lowpass cutoff (brightness), Hz. */
  lowpassHz: number;
  /** White-noise blend 0..1 (tone is scaled by 1 - noiseMix). */
  noiseMix: number;
  /** Vibrato rate, Hz (0 = none). */
  vibratoHz: number;
  /** Vibrato depth in semitones. */
  vibratoSemitones: number;
}

export type CompanionExpression = 'normal' | 'happy';

interface PlayOpts {
  /** 'happy' transposes +2 semitones, plays ~12% faster and slightly brighter. */
  expression?: CompanionExpression;
  /** Tempo multiplier 0.5..2 (1 = as defined). */
  rate?: number;
  /** Additive pitch shift in semitones, clamped to ±12 (rapid-tap excitement
   *  uses fractions of a semitone per tap; a "happy" expression stacks on top). */
  pitchOffsetSemitones?: number;
}

function toneNote(spec: {
  wave: WaveName;
  f: number;
  offsetMs: number;
  bodyMs: number;
  attackMs: number;
  decayMs: number;
  peak: number;
  lowpassHz: number;
  noiseMix?: number;
  fTarget?: number;
}): NoteSpec {
  return {
    wave: spec.wave,
    fStart: spec.f,
    fTarget: spec.fTarget ?? spec.f,
    offsetMs: spec.offsetMs,
    bodyMs: spec.bodyMs,
    attackMs: spec.attackMs,
    decayMs: spec.decayMs,
    peak: spec.peak,
    lowpassHz: spec.lowpassHz,
    noiseMix: spec.noiseMix ?? 0.02,
    vibratoHz: 0,
    vibratoSemitones: 0,
  };
}

/** Expand a VoiceDef motif into note specs. Expression/rate adjust tempo,
 *  pitch and brightness; peaks are scaled by 1/sqrt(len) so long motifs are
 *  not louder than short ones. */
function buildMotifNotes(def: VoiceDef, opts?: PlayOpts): { specs: NoteSpec[]; totalMs: number } {
  const happy = opts?.expression === 'happy';
  const rate = clamp((opts?.rate ?? 1) * (happy ? 1.12 : 1), 0.5, 2);
  const noteMs = def.noteMs / rate;
  const transpose = (happy ? 2 : 0) + clamp(opts?.pitchOffsetSemitones ?? 0, -12, 12);
  const brightness = clamp(def.brightness * (happy ? 1.15 : 1), 400, 8000);
  const peakBase = (0.5 / Math.sqrt(Math.max(1, def.motif.length))) * (happy ? 1.05 : 1);
  const specs: NoteSpec[] = def.motif.map((semis, i) => {
    const fTarget = semitones(def.baseHz, semis + transpose);
    // Positive glide = start below the target and scoop up; negative = start
    // above and fall in (see VoiceDef.glideSemitones JSDoc).
    const fStart = fTarget * Math.pow(2, -def.glideSemitones / 12);
    return {
      wave: def.wave,
      fStart,
      fTarget,
      offsetMs: i * noteMs,
      bodyMs: noteMs,
      attackMs: Math.min(def.attackMs, noteMs * 0.5),
      decayMs: def.decayMs,
      peak: peakBase,
      lowpassHz: brightness,
      noiseMix: def.noiseMix,
      vibratoHz: def.vibrato?.rateHz ?? 0,
      vibratoSemitones: def.vibrato?.depthSemitones ?? 0,
    };
  });
  return { specs, totalMs: def.motif.length * noteMs };
}

/** Accent flourish appended right after a motif ends. */
function buildAccentNotes(def: VoiceDef, startMs: number, happy: boolean, pitchOffset = 0): NoteSpec[] {
  const root = semitones(def.baseHz, (happy ? 2 : 0) + clamp(pitchOffset, -12, 12));
  switch (def.accent) {
    case 'none':
      return [];
    case 'blip':
      return [
        toneNote({ wave: 'sine', f: semitones(root, 12), offsetMs: startMs, bodyMs: 45, attackMs: 4, decayMs: 25, peak: 0.22, lowpassHz: 6000 }),
      ];
    case 'sparkle':
      return [12, 19, 24].map((s, i) =>
        toneNote({ wave: 'triangle', f: semitones(root, s), offsetMs: startMs + i * 55, bodyMs: 40, attackMs: 4, decayMs: 70, peak: 0.16, lowpassHz: 8000 })
      );
    case 'croak':
      return [
        toneNote({ wave: 'square', f: root / 2, fTarget: (root / 2) * 0.8, offsetMs: startMs, bodyMs: 70, attackMs: 8, decayMs: 70, peak: 0.3, lowpassHz: 700 }),
      ];
    case 'bell':
      return [
        toneNote({ wave: 'triangle', f: semitones(root, 12), offsetMs: startMs, bodyMs: 30, attackMs: 4, decayMs: 420, peak: 0.2, lowpassHz: 6400 }),
      ];
    case 'noise-puff':
      return [
        {
          wave: 'sine',
          fStart: 180,
          fTarget: 150,
          offsetMs: startMs,
          bodyMs: 70,
          attackMs: 12,
          decayMs: 90,
          peak: 0.3,
          lowpassHz: 1400,
          noiseMix: 0.9,
          vibratoHz: 0,
          vibratoSemitones: 0,
        },
      ];
  }
}

/** Rank flair pings (equip jingle + chest stings). Twinkle cascades get a
 *  slightly softer, fading triangle sound. */
function buildFlairNotes(flair: FlairDef, startMs: number): NoteSpec[] {
  const base = 880; // fixed high ping register (A5-ish)
  return flair.notes.map((semis, i) =>
    toneNote({
      wave: flair.kind === 'twinkle' ? 'triangle' : 'sine',
      f: semitones(base, semis),
      offsetMs: startMs + i * flair.noteMs,
      bodyMs: flair.noteMs * 0.7,
      attackMs: 4,
      decayMs: 120 + i * 25,
      peak: (flair.kind === 'twinkle' ? 0.14 : 0.16) * (1 - i * 0.12),
      lowpassHz: 8000,
      noiseMix: 0.01,
    })
  );
}

/** Neutral chime used as the body of rank stings. */
function buildChimeNotes(semisArr: number[]): NoteSpec[] {
  return semisArr.map((s, i) =>
    toneNote({ wave: 'triangle', f: semitones(523.25, s), offsetMs: i * 110, bodyMs: 110, attackMs: 8, decayMs: 140, peak: 0.3, lowpassHz: 4800, noiseMix: 0.01 })
  );
}

/** "Access denied" double blip for locked interactions. */
function buildLockedBlipSpecs(): NoteSpec[] {
  return [0, 110].map((offsetMs) => ({
    wave: 'sine' as const,
    fStart: 220,
    fTarget: 175,
    offsetMs,
    bodyMs: 80,
    attackMs: 6,
    decayMs: 55,
    peak: 0.32,
    lowpassHz: 900,
    noiseMix: 0.02,
    vibratoHz: 0,
    vibratoSemitones: 0,
  }));
}

/** Tiny rising "awake again" blip for waking a sleepy companion (phase 6b). */
function buildWakeBlipSpecs(): NoteSpec[] {
  return [
    toneNote({
      wave: 'sine',
      f: 392,
      fTarget: 660,
      offsetMs: 0,
      bodyMs: 70,
      attackMs: 5,
      decayMs: 65,
      peak: 0.26,
      lowpassHz: 3200,
      noiseMix: 0.02,
    }),
  ];
}

const totalMsOf = (specs: NoteSpec[]): number =>
  specs.reduce((max, s) => Math.max(max, s.offsetMs + s.bodyMs + s.decayMs), 0);

// ---------------------------------------------------------------------------
// Engine state (module singleton)
// ---------------------------------------------------------------------------

type Backend = 'none' | 'web' | 'native' | 'disabled';

interface ActiveVoice {
  id: number;
  stop: () => void;
}

const state = {
  initialized: false,
  backend: 'none' as Backend,
  /** Companion-voice toggle (settings screen). */
  enabled: true,
  /** Master mute from AudioProvider prefs. */
  muted: false,
  /** Page/app currently hidden - all plays no-op while true. */
  hidden: false,
  active: [] as ActiveVoice[],
  nextVoiceId: 1,
  lastPlayAt: new Map<string, number>(),
  purrRunning: false,
  nativeFailureLogged: false,
};

/** Dev-only counters. Not part of the app's UX; safe to import in tools. */
export const __voiceDebug = {
  /** Successful plays per throttled key ("voice:kodumi:normal", "sting:rare"...). */
  plays: {} as Record<string, number>,
  /** Refused plays: disabled, muted, hidden, throttled, unknown id, backend failure. */
  blocked: 0,
  /** Current backend: 'none' | 'web' | 'native' | 'disabled'. */
  get backend(): Backend {
    return state.backend;
  },
  /** True once the web AudioContext exists (it is created lazily, inside a
   *  gesture-driven call; before that no audio resource is allocated). */
  get contextCreated(): boolean {
    return webCtx !== null;
  },
};

function countPlay(key: string): void {
  __voiceDebug.plays[key] = (__voiceDebug.plays[key] ?? 0) + 1;
}

// ---------------------------------------------------------------------------
// Shared scheduler: gating, throttling, polyphony, lifecycle
// ---------------------------------------------------------------------------

function ensureInitialized(): void {
  if (state.initialized) return;
  initCompanionVoiceEngine();
}

/** Returns true when a play may proceed; counts a blocked attempt otherwise. */
function canPlay(key: string): boolean {
  if (!state.enabled || state.muted || state.hidden || state.backend === 'disabled' || state.backend === 'none') {
    __voiceDebug.blocked += 1;
    return false;
  }
  const now = Date.now();
  const last = state.lastPlayAt.get(key);
  if (last !== undefined && now - last < SAME_VOICE_THROTTLE_MS) {
    __voiceDebug.blocked += 1;
    return false;
  }
  state.lastPlayAt.set(key, now);
  return true;
}

function unregisterActive(id: number): void {
  state.active = state.active.filter((v) => v.id !== id);
}

function registerActive(stop: () => void, totalMs: number): void {
  const id = state.nextVoiceId++;
  state.active.push({ id, stop });
  // Polyphony cap: drop the oldest voice when over capacity.
  while (state.active.length > POLYPHONY_CAP) {
    const oldest = state.active.shift();
    try {
      oldest?.stop();
    } catch {
      // Dropping must never throw into the caller.
    }
  }
  setTimeout(() => unregisterActive(id), totalMs + 200);
}

function stopAllInternal(): void {
  for (const voice of state.active) {
    try {
      voice.stop();
    } catch {
      // Ignore races with nodes that already ended.
    }
  }
  state.active = [];
  stopPurr();
}

function onAppStateChanged(appState: string): void {
  const hidden = appState !== 'active';
  if (hidden !== state.hidden) {
    state.hidden = hidden;
    if (hidden) stopAllInternal();
  }
}

function onWebVisibilityChanged(): void {
  if (typeof document === 'undefined') return;
  if (document.hidden !== state.hidden) {
    state.hidden = document.hidden;
    if (state.hidden) stopAllInternal();
  }
}

/**
 * Idempotent engine bootstrap: detects the backend and attaches the page
 * lifecycle listeners. Safe to call multiple times (AudioProvider calls it on
 * every prefs load; play calls lazily run it too). Does NOT create any audio
 * resources - nothing autoplays and no AudioContext is made outside a
 * user gesture.
 */
export function initCompanionVoiceEngine(): void {
  if (state.initialized) return;
  state.initialized = true;

  if (Platform.OS === 'web') {
    const Ctor =
      typeof window === 'undefined'
        ? undefined
        : window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    state.backend = Ctor ? 'web' : 'disabled';
    if (Ctor && typeof document !== 'undefined') {
      // One-time gesture fallback: create/resume the AudioContext on the first
      // pointerdown so the very first play always finds a live context.
      document.addEventListener(
        'pointerdown',
        () => {
          ensureWebContext();
        },
        { once: true }
      );
      document.addEventListener('visibilitychange', onWebVisibilityChanged);
    }
  } else {
    state.backend = 'native';
  }

  // Module singleton: the subscription intentionally lives for the whole app
  // session (there is no unmount for a non-React module).
  AppState.addEventListener('change', onAppStateChanged);
}

// ---------------------------------------------------------------------------
// WEB backend: Web Audio synthesis
// ---------------------------------------------------------------------------

let webCtx: AudioContext | null = null;
let webMaster: GainNode | null = null;
let webNoiseBuffer: AudioBuffer | null = null;

function makeNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const length = Math.floor((ctx.sampleRate * NOISE_BUFFER_MS) / 1000);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/**
 * Lazily create/resume the AudioContext. MUST only run inside a user-gesture
 * call path (all engine entry points are gesture-driven; init also attaches a
 * one-time pointerdown fallback). Autoplay policies refuse context creation
 * outside gestures - that refusal is the intended "assert".
 */
function ensureWebContext(): AudioContext | null {
  if (Platform.OS !== 'web' || state.backend !== 'web') return null;
  if (webCtx) {
    if (webCtx.state === 'suspended') void webCtx.resume().catch(() => undefined);
    return webCtx;
  }
  const Ctor =
    typeof window === 'undefined'
      ? undefined
      : window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    state.backend = 'disabled';
    return null;
  }
  try {
    webCtx = new Ctor();
    webMaster = webCtx.createGain();
    webMaster.gain.value = MASTER_GAIN;
    webMaster.connect(webCtx.destination);
    webNoiseBuffer = makeNoiseBuffer(webCtx);
  } catch {
    state.backend = 'disabled';
    webCtx = null;
    webMaster = null;
    webNoiseBuffer = null;
  }
  return webCtx;
}


interface WebVoiceHandle {
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  cleaned: boolean;
}

function scheduleWebNotes(specs: NoteSpec[]): (() => void) | null {
  const ctx = ensureWebContext();
  if (!ctx || !webMaster || !webNoiseBuffer) return null;

  const t0 = ctx.currentTime + 0.03;
  const handle: WebVoiceHandle = { sources: [], nodes: [], cleaned: false };
  const cleanup = () => {
    if (handle.cleaned) return;
    handle.cleaned = true;
    for (const node of handle.nodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
    }
    handle.nodes = [];
    handle.sources = [];
  };

  let lastEnd = 0;
  for (const spec of specs) {
    const start = t0 + spec.offsetMs / 1000;
    const bodyEnd = start + spec.bodyMs / 1000;
    const end = bodyEnd + spec.decayMs / 1000;
    lastEnd = Math.max(lastEnd, end);

    const attack = Math.max(0.002, spec.attackMs / 1000);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = clamp(spec.lowpassHz, 100, 12000);
    filter.Q.value = 0.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(Math.max(0.001, spec.peak), start + attack);
    env.gain.setValueAtTime(Math.max(0.001, spec.peak), bodyEnd);
    env.gain.exponentialRampToValueAtTime(0.0008, end);

    const toneGain = ctx.createGain();
    toneGain.gain.value = clamp(1 - spec.noiseMix, 0, 1);
    toneGain.connect(filter);

    const osc = ctx.createOscillator();
    osc.type = spec.wave;
    osc.frequency.setValueAtTime(Math.max(20, spec.fStart), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, spec.fTarget), bodyEnd);
    osc.connect(toneGain);
    osc.start(start);
    osc.stop(end + 0.03);
    handle.nodes.push(osc, toneGain, filter, env);
    handle.sources.push(osc);

    // Vibrato: LFO -> gain (semitones -> cents) -> oscillator detune.
    if (spec.vibratoHz > 0 && spec.vibratoSemitones > 0) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = clamp(spec.vibratoHz, 0.1, 30);
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = spec.vibratoSemitones * 100;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      lfo.start(start);
      lfo.stop(end + 0.03);
      handle.nodes.push(lfo, lfoGain);
      handle.sources.push(lfo);
    }

    // Breathiness: looped white noise blended into the same filter.
    if (spec.noiseMix > 0.001) {
      const noise = ctx.createBufferSource();
      noise.buffer = webNoiseBuffer;
      noise.loop = true;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = spec.noiseMix;
      noise.connect(noiseGain);
      noiseGain.connect(filter);
      noise.start(start);
      noise.stop(end + 0.03);
      handle.nodes.push(noise, noiseGain);
      handle.sources.push(noise);
    }

    filter.connect(env);
    env.connect(webMaster);

    // No-leak rule: when this note's oscillator ends, drop the whole note's
    // node subgraph (the last note's onended also tears down shared nodes).
    osc.onended = () => {
      try {
        osc.disconnect();
        toneGain.disconnect();
        filter.disconnect();
        env.disconnect();
      } catch {
        // Already cleaned by an early stop.
      }
    };
  }

  // Schedule the final cleanup (LFO/noise nodes + any stragglers) after the
  // longest tail. A tiny timer is more reliable than chaining onended here
  // because stop() on early drop races with pending onended callbacks.
  setTimeout(cleanup, Math.max(0, (lastEnd - ctx.currentTime) * 1000) + 80);

  return () => {
    for (const src of handle.sources) {
      try {
        src.stop();
      } catch {
        // Already stopped/ended.
      }
    }
    cleanup();
  };
}

let webPurr: {
  osc: OscillatorNode;
  trem: OscillatorNode;
  tremGain: GainNode;
  filter: BiquadFilterNode;
  env: GainNode;
} | null = null;

function startWebPurr(): boolean {
  const ctx = ensureWebContext();
  if (!ctx || !webMaster) return false;
  if (webPurr) return true; // already running
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = PURR_HZ;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 240;
  const env = ctx.createGain();
  const now = ctx.currentTime;
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(0.55, now + 0.15);
  const trem = ctx.createOscillator();
  trem.type = 'sine';
  trem.frequency.value = PURR_TREMOLO_HZ;
  const tremGain = ctx.createGain();
  tremGain.gain.value = 0.4;
  trem.connect(tremGain);
  tremGain.connect(env.gain);
  osc.connect(filter);
  filter.connect(env);
  env.connect(webMaster);
  osc.start(now);
  trem.start(now);
  webPurr = { osc, trem, tremGain, filter, env };
  return true;
}

function stopWebPurr(): void {
  if (!webPurr || !webCtx) return;
  const purr = webPurr;
  webPurr = null;
  const now = webCtx.currentTime;
  try {
    purr.env.gain.cancelScheduledValues(now);
    purr.env.gain.setValueAtTime(purr.env.gain.value, now);
    purr.env.gain.linearRampToValueAtTime(0.0001, now + 0.12);
  } catch {
    // Gain automation can race with a suspended context; stop anyway.
  }
  setTimeout(() => {
    try {
      purr.osc.stop();
      purr.trem.stop();
    } catch {
      // Already stopped.
    }
    for (const node of [purr.osc, purr.trem, purr.tremGain, purr.filter, purr.env]) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
    }
  }, 180);
}

// ---------------------------------------------------------------------------
// NATIVE backend: PCM WAV synthesis -> expo-audio data-URI players
// ---------------------------------------------------------------------------

const nativeWavCache = new Map<string, string>();
const nativePlayers = new Map<string, AudioPlayer>();

/** Minimal WAV container (44-byte RIFF header, 16-bit mono PCM). */
function wavHeader(numSamples: number, sampleRate: number): Uint8Array {
  const dataSize = numSamples * 2;
  const view = new DataView(new ArrayBuffer(44));
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, dataSize, true);
  return new Uint8Array(view.buffer);
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64FromBytes(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += B64_CHARS[(n >> 18) & 63] + B64_CHARS[(n >> 12) & 63] + B64_CHARS[(n >> 6) & 63] + B64_CHARS[n & 63];
  }
  const rem = bytes.length - i;
  if (rem === 1) {
    const n = bytes[i] << 16;
    out += B64_CHARS[(n >> 18) & 63] + B64_CHARS[(n >> 12) & 63] + '==';
  } else if (rem === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out += B64_CHARS[(n >> 18) & 63] + B64_CHARS[(n >> 12) & 63] + B64_CHARS[(n >> 6) & 63] + '=';
  }
  return out;
}

function waveSample(wave: WaveName, phase: number): number {
  const s = Math.sin(phase);
  switch (wave) {
    case 'sine':
      return s;
    case 'triangle':
      return (2 / Math.PI) * Math.asin(s);
    case 'square':
      return s >= 0 ? 0.9 : -0.9;
    case 'sawtooth':
      return phase / Math.PI - 1;
  }
}

/** Render one note spec into a float mix buffer (same envelope math as web). */
function renderSpecInto(buf: Float32Array, spec: NoteSpec, sampleRate: number): void {
  const sr = sampleRate;
  const startIdx = Math.floor((spec.offsetMs / 1000) * sr);
  const bodySamples = Math.max(1, Math.floor((spec.bodyMs / 1000) * sr));
  const decaySamples = Math.max(1, Math.floor((spec.decayMs / 1000) * sr));
  const attackSamples = Math.max(1, Math.floor((Math.min(spec.attackMs, spec.bodyMs) / 1000) * sr));
  const total = bodySamples + decaySamples;
  const alpha = 1 - Math.exp((-2 * Math.PI * clamp(spec.lowpassHz, 100, 12000)) / sr);
  let lowpass = 0;
  let phase = 0;
  const fRatio = clamp(spec.fTarget, 20, 20000) / Math.max(20, spec.fStart);

  for (let i = 0; i < total; i++) {
    // Glide: exponential sweep from fStart to fTarget across the note body.
    const freq =
      i < bodySamples
        ? Math.max(20, spec.fStart) * Math.pow(fRatio, i / (bodySamples - 1))
        : Math.max(20, spec.fTarget);
    // Vibrato as semitone-scale frequency modulation.
    let f = freq;
    if (spec.vibratoHz > 0 && spec.vibratoSemitones > 0) {
      f *= Math.pow(2, (spec.vibratoSemitones * Math.sin((2 * Math.PI * spec.vibratoHz * i) / sr)) / 12);
    }
    phase += (2 * Math.PI * f) / sr;
    if (phase >= 2 * Math.PI) phase %= 2 * Math.PI;

    let sample = waveSample(spec.wave, phase);
    if (spec.noiseMix > 0.001) {
      sample = sample * (1 - spec.noiseMix) + (Math.random() * 2 - 1) * spec.noiseMix;
    }

    // Envelope: linear attack, sustain through the body, exponential decay.
    let env: number;
    if (i < attackSamples) {
      env = i / (attackSamples - 1);
    } else if (i < bodySamples) {
      env = 1;
    } else {
      env = Math.pow(0.001, (i - bodySamples) / decaySamples);
    }

    lowpass += alpha * (sample - lowpass);
    const idx = startIdx + i;
    if (idx < buf.length) buf[idx] += lowpass * spec.peak * env;
  }
}

function specsToWavDataUri(specs: NoteSpec[]): string {
  const sr = NATIVE_SAMPLE_RATE;
  const totalSamples = Math.ceil((totalMsOf(specs) / 1000 + 0.04) * sr);
  const mix = new Float32Array(totalSamples);
  for (const spec of specs) renderSpecInto(mix, spec, sr);
  const pcm = new Int16Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    pcm[i] = Math.round(clamp(Math.tanh(mix[i]), -1, 1) * 32767);
  }
  const header = wavHeader(totalSamples, sr);
  const bytes = new Uint8Array(header.length + pcm.byteLength);
  bytes.set(header, 0);
  bytes.set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), header.length);
  return `data:audio/wav;base64,${base64FromBytes(bytes)}`;
}

function disableNative(err: unknown): void {
  state.backend = 'disabled';
  if (__DEV__ && !state.nativeFailureLogged) {
    state.nativeFailureLogged = true;
    console.log(
      '[companionVoice] native audio unavailable, backend disabled (will not retry):',
      err instanceof Error ? err.message : err
    );
  }
}

function playNativeWav(key: string, specs: NoteSpec[]): boolean {
  if (state.backend !== 'native') return false;
  try {
    let player = nativePlayers.get(key);
    if (!player) {
      let uri = nativeWavCache.get(key);
      if (!uri) {
        uri = specsToWavDataUri(specs);
        nativeWavCache.set(key, uri);
      }
      player = createAudioPlayer(uri);
      nativePlayers.set(key, player);
    }
    try {
      void player.seekTo(0);
    } catch {
      // Player may not be buffered yet; play() still restarts from the top
      // when the previous render finished.
    }
    player.volume = MASTER_GAIN;
    player.play();
    return true;
  } catch (err) {
    // Feature-detection: first failure permanently disables the backend.
    disableNative(err);
    return false;
  }
}

function stopNativePlayer(key: string): void {
  const player = nativePlayers.get(key);
  if (!player) return;
  try {
    player.pause();
    void player.seekTo(0);
  } catch {
    // Ignore lifecycle races.
  }
}

function renderPurrDataUri(): string {
  const sr = NATIVE_SAMPLE_RATE;
  const samples = Math.ceil((PURR_BUFFER_MS / 1000) * sr);
  const mix = new Float32Array(samples);
  // Both 30 Hz (60 cycles) and 7 Hz (14 cycles) complete whole cycles inside
  // 2000 ms, so the loop point is seamless.
  const alpha = 1 - Math.exp((-2 * Math.PI * 240) / sr);
  let lowpass = 0;
  let phase = 0;
  for (let i = 0; i < samples; i++) {
    const t = i / sr;
    phase = (PURR_HZ * t) % 1;
    const saw = (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * phase));
    const trem = 0.62 + 0.38 * Math.sin(2 * Math.PI * PURR_TREMOLO_HZ * t);
    lowpass += alpha * (saw * trem - lowpass);
    mix[i] = lowpass * 0.6;
  }
  const pcm = new Int16Array(samples);
  for (let i = 0; i < samples; i++) pcm[i] = Math.round(clamp(Math.tanh(mix[i]), -1, 1) * 32767);
  const header = wavHeader(samples, sr);
  const bytes = new Uint8Array(header.length + pcm.byteLength);
  bytes.set(header, 0);
  bytes.set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), header.length);
  return `data:audio/wav;base64,${base64FromBytes(bytes)}`;
}

// ---------------------------------------------------------------------------
// Backend dispatch
// ---------------------------------------------------------------------------

/** Shared entry for every one-shot play: gate -> polyphony -> backend. */
function dispatchPlay(key: string, specs: NoteSpec[]): void {
  ensureInitialized();
  if (specs.length === 0 || !canPlay(key)) return;
  const totalMs = totalMsOf(specs);
  if (state.backend === 'web') {
    const stop = scheduleWebNotes(specs);
    if (!stop) {
      __voiceDebug.blocked += 1;
      return;
    }
    registerActive(stop, totalMs);
    countPlay(key);
  } else if (state.backend === 'native') {
    const ok = playNativeWav(key, specs);
    if (!ok) {
      __voiceDebug.blocked += 1;
      return;
    }
    registerActive(() => stopNativePlayer(key), totalMs);
    countPlay(key);
  } else {
    __voiceDebug.blocked += 1;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Play a companion's species voice.
 *
 * Gesture contract: call from a tap/press handler (e.g. CompanionStage tap).
 * Never from render or passive effects - browsers refuse AudioContext
 * creation outside gestures and that refusal is by design.
 */
export function playCompanionVoice(companionId: string, opts?: PlayOpts): void {
  const def = COMPANION_VOICES[companionId];
  if (!def) {
    __voiceDebug.blocked += 1;
    return;
  }
  const expression = opts?.expression ?? 'normal';
  const rate = clamp(opts?.rate ?? 1, 0.5, 2);
  const pitchOffset = clamp(opts?.pitchOffsetSemitones ?? 0, -12, 12);
  const key = `voice:${companionId}:${expression}:${rate.toFixed(2)}:${pitchOffset.toFixed(1)}`;
  const happy = expression === 'happy';
  const motif = buildMotifNotes(def, opts);
  const specs = [...motif.specs, ...buildAccentNotes(def, motif.totalMs, happy, pitchOffset)];
  dispatchPlay(key, specs);
}

/**
 * Play an arbitrary VoiceDef (debug tools, future custom calls). Gesture
 * contract identical to playCompanionVoice.
 */
export function playVoiceMotif(def: VoiceDef, opts?: PlayOpts): void {
  const key = `motif:${def.wave}:${def.baseHz}:${def.motif.join('-')}:${opts?.expression ?? 'normal'}:${(opts?.rate ?? 1).toFixed(2)}`;
  const happy = opts?.expression === 'happy';
  const pitchOffset = clamp(opts?.pitchOffsetSemitones ?? 0, -12, 12);
  const motif = buildMotifNotes(def, opts);
  const specs = [...motif.specs, ...buildAccentNotes(def, motif.totalMs, happy, pitchOffset)];
  dispatchPlay(key, specs);
}

/**
 * Chest-open rank sting: neutral rising chime + the rarity's flair layer
 * (common has none). Gesture contract: chest-open handler only.
 */
export function playRankSting(rarity: Rarity): void {
  const key = `sting:${rarity}`;
  const chime = buildChimeNotes(rarity === 'common' ? [4, 7] : [0, 7, 12]);
  const chimeMs = totalMsOf(chime);
  const flair = RANK_FLAIR[rarity];
  const specs = flair ? [...chime, ...buildFlairNotes(flair, chimeMs)] : chime;
  dispatchPlay(key, specs);
}

/**
 * Equip jingle: the companion's own voice motif + its rank flair. Gesture
 * contract: equip button handler only.
 */
export function playEquipJingle(companionId: string): void {
  const def = COMPANION_VOICES[companionId];
  if (!def) {
    __voiceDebug.blocked += 1;
    return;
  }
  const key = `equip:${companionId}`;
  const motif = buildMotifNotes(def, { expression: 'normal' });
  const specs = [...motif.specs, ...buildAccentNotes(def, motif.totalMs, false)];
  const afterMotif = totalMsOf(specs);
  const rarity = getCatalogCompanion(companionId)?.rarity ?? 'common';
  const flair = RANK_FLAIR[rarity];
  const all = flair ? [...specs, ...buildFlairNotes(flair, afterMotif)] : specs;
  dispatchPlay(key, all);
}

/** Low "locked/denied" double blip. Gesture contract: locked-tap handler. */
export function playLockedBlip(): void {
  dispatchPlay('locked', buildLockedBlipSpecs());
}

/**
 * Tiny rising "awake again" blip (phase 6b): plays when an interaction wakes a
 * sleepy companion. Gesture contract: the waking tap/press handler.
 */
export function playWakeBlip(): void {
  dispatchPlay('wake', buildWakeBlipSpecs());
}

/**
 * Prime the audio backend WITHOUT playing anything (phase 6b): creates and/or
 * resumes the web AudioContext so a later, timer-driven play (e.g. the chest
 * reveal sting ~0.6-1.1s after the Open tap) finds a live, running context
 * even though the reveal itself happens outside the original gesture. Call it
 * from a user-gesture handler (the chest Open tap). On native this is a no-op
 * (there is no AudioContext; players are created lazily per sound).
 */
export function primeVoiceEngine(): void {
  ensureInitialized();
  if (state.backend === 'web') ensureWebContext();
}

/**
 * Start the equipped companion's purr (low rumbling tremolo loop) - e.g.
 * while it is equipped and idle on the Companion tab. Gesture/lifecycle
 * driven; no-ops when already running, disabled or muted.
 */
export function startPurr(companionId: string): void {
  ensureInitialized();
  if (state.purrRunning) return;
  if (!canPlay(`purr:${companionId}`)) return;
  let ok = false;
  if (state.backend === 'web') ok = startWebPurr();
  else if (state.backend === 'native') {
    try {
      let player = nativePlayers.get('purr');
      if (!player) {
        player = createAudioPlayer(renderPurrDataUri());
        nativePlayers.set('purr', player);
      }
      player.loop = true;
      player.volume = MASTER_GAIN;
      player.play();
      ok = true;
    } catch (err) {
      disableNative(err);
    }
  }
  if (ok) {
    state.purrRunning = true;
    countPlay('purr');
  } else {
    __voiceDebug.blocked += 1;
  }
}

/** Stop the purr (safe to call even when it is not running). */
export function stopPurr(): void {
  if (!state.purrRunning && !webPurr) return;
  state.purrRunning = false;
  if (state.backend === 'web' || webPurr) {
    stopWebPurr();
  } else {
    stopNativePlayer('purr');
  }
}

/** Toggle (settings). Turning off silences everything including the purr. */
export function setCompanionVoiceEnabled(on: boolean): void {
  state.enabled = on;
  if (!on) stopAllInternal();
}

/** Wire the existing master mute from AudioProvider prefs. */
export function setCompanionVoiceMuted(muted: boolean): void {
  state.muted = muted;
  if (muted) stopAllInternal();
}

export function isCompanionVoiceEnabled(): boolean {
  return state.enabled;
}

// Dev-only QA hook: expose the debug counters on the global object so browser
// automation / console verification can read play counts without importing
// the module. Production builds never attach it.
if (__DEV__) {
  (globalThis as unknown as { __kodumiVoice?: typeof __voiceDebug }).__kodumiVoice = __voiceDebug;
}
