#!/usr/bin/env node
/**
 * Kodumi audio asset generator (deterministic, zero dependencies).
 *
 * Generates original, license-free audio:
 *   assets/audio/bgm-kodumi-loop.wav   - soft fantasy chiptune loop (~27 s)
 *   assets/audio/sfx-*.wav             - short UI / learning / exam effects
 *
 * All sounds are synthesized with primitive waveforms (sine / triangle /
 * square / noise) and written as 16-bit PCM WAV files. Re-run any time:
 *   node tools/generate-audio.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'assets', 'audio');
mkdirSync(outDir, { recursive: true });

const SAMPLE_RATE = 22050;

function writeWav(name, samples) {
  const bytes = samples.length * 2;
  const buffer = Buffer.alloc(44 + bytes);
  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + bytes, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(bytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  writeFileSync(join(outDir, name), buffer);
  console.log(`  ${name}: ${(samples.length / SAMPLE_RATE).toFixed(2)}s`);
}

// ---------------------------------------------------------------------------
// Synth primitives
// ---------------------------------------------------------------------------
const NOTE_FREQ = (() => {
  // A4 = 440 Hz
  const names = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2 };
  const out = {};
  for (const [name, semitonesFromA] of Object.entries(names)) {
    for (let octave = 1; octave <= 7; octave++) {
      const semis = semitonesFromA + (octave - 4) * 12;
      out[`${name}${octave}`] = 440 * Math.pow(2, semis / 12);
    }
  }
  return out;
})();

function osc(type, phase) {
  switch (type) {
    case 'sine':
      return Math.sin(phase * Math.PI * 2);
    case 'triangle':
      return 4 * Math.abs(phase - Math.floor(phase + 0.5)) - 1;
    case 'square':
      return phase - Math.floor(phase) < 0.5 ? 0.6 : -0.6;
    default:
      return 0;
  }
}

/**
 * Adds a note into the sample buffer with a soft attack/decay envelope.
 * `vibrato` adds a gentle pitch wobble for a whimsical feel.
 */
function addNote(buf, { freq, start, dur, type = 'triangle', gain = 0.2, attack = 0.02, release = 0.15, vibrato = 0 }) {
  const startIdx = Math.floor(start * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  for (let i = 0; i < len && startIdx + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const env =
      Math.min(1, t / Math.max(0.001, attack)) *
      Math.min(1, Math.max(0, (dur - t) / Math.max(0.001, release)));
    const wobble = vibrato > 0 ? 1 + vibrato * Math.sin(t * Math.PI * 2 * 5) : 1;
    const phase = (freq * wobble * (startIdx + i)) / SAMPLE_RATE;
    buf[startIdx + i] += osc(type, phase) * env * gain;
  }
}

function addNoiseHit(buf, { start, dur = 0.08, gain = 0.1 }) {
  const startIdx = Math.floor(start * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  let seed = 12345;
  for (let i = 0; i < len && startIdx + i < buf.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const noise = (seed / 0x3fffffff - 1) * 0.5;
    const env = 1 - i / len;
    buf[startIdx + i] += noise * env * gain;
  }
}

/** Master soft-clipper to keep layered notes pleasant. */
function finalize(samples, masterGain = 1) {
  return samples.map((s) => Math.tanh(s * masterGain) * 0.92);
}

// ---------------------------------------------------------------------------
// Background music - gentle loop (8 bars at 84 BPM, 4/4)
// ---------------------------------------------------------------------------
function generateBgm() {
  const bpm = 84;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = 8;
  const total = bar * bars;
  const buf = new Float32Array(Math.round(total * SAMPLE_RATE));

  // Chord progression: C - G - Am - F, two bars each, soft pad-like triangles.
  const chords = [
    ['C4', 'E4', 'G4'],
    ['G3', 'B3', 'D4'],
    ['A3', 'C4', 'E4'],
    ['F3', 'A3', 'C4'],
  ];

  for (let b = 0; b < bars; b++) {
    const chord = chords[Math.floor(b / 2) % chords.length];
    const barStart = b * bar;
    // Sustained pad (very soft)
    for (const n of chord) {
      addNote(buf, {
        freq: NOTE_FREQ[n],
        start: barStart,
        dur: bar,
        type: 'triangle',
        gain: 0.045,
        attack: 0.4,
        release: 0.6,
        vibrato: 0.004,
      });
    }
    // Gentle bass on beats 1 and 3
    addNote(buf, { freq: NOTE_FREQ[chord[0]] / 2, start: barStart, dur: beat * 1.6, type: 'sine', gain: 0.09, attack: 0.03, release: 0.3 });
    addNote(buf, { freq: NOTE_FREQ[chord[0]] / 2, start: barStart + beat * 2, dur: beat * 1.6, type: 'sine', gain: 0.07, attack: 0.03, release: 0.3 });

    // Whimsical arpeggio (eighth notes, alternating up-down)
    const arpPattern = [0, 1, 2, 1, 2, 1, 0, 1];
    for (let e = 0; e < 8; e++) {
      const noteName = chord[arpPattern[e] % chord.length];
      addNote(buf, {
        freq: NOTE_FREQ[noteName] * 2,
        start: barStart + e * (beat / 2),
        dur: beat / 2,
        type: 'triangle',
        gain: 0.055,
        attack: 0.01,
        release: 0.12,
      });
    }
    // Sparkle bell on the last bar of each chord pair
    if (b % 2 === 1) {
      const sparkle = ['C6', 'E6', 'G6', 'A6'][Math.floor(Math.abs(Math.sin(b * 2.3)) * 4) % 4];
      addNote(buf, { freq: NOTE_FREQ[sparkle], start: barStart + beat * 3, dur: beat, type: 'sine', gain: 0.05, attack: 0.005, release: 0.5 });
    }
  }

  // Ensure a clean loop point: taper the final release into the start pad.
  writeWav('bgm-kodumi-loop.wav', finalize(buf, 1.6));
}

// ---------------------------------------------------------------------------
// Sound effects
// ---------------------------------------------------------------------------
function sfxTap() {
  const buf = new Float32Array(SAMPLE_RATE * 0.09);
  addNote(buf, { freq: NOTE_FREQ.C6, start: 0, dur: 0.07, type: 'square', gain: 0.16, attack: 0.004, release: 0.05 });
  writeWav('sfx-tap.wav', finalize(buf, 1.2));
}

function sfxCorrect() {
  const buf = new Float32Array(SAMPLE_RATE * 0.55);
  const notes = ['E5', 'G5', 'C6'];
  notes.forEach((n, i) => {
    addNote(buf, { freq: NOTE_FREQ[n], start: i * 0.11, dur: 0.3, type: 'triangle', gain: 0.2, attack: 0.008, release: 0.2 });
  });
  addNote(buf, { freq: NOTE_FREQ.E6, start: 0.33, dur: 0.2, type: 'sine', gain: 0.1, attack: 0.005, release: 0.15 });
  writeWav('sfx-correct.wav', finalize(buf, 1.3));
}

function sfxWrong() {
  const buf = new Float32Array(SAMPLE_RATE * 0.5);
  addNote(buf, { freq: NOTE_FREQ.E4, start: 0, dur: 0.18, type: 'triangle', gain: 0.18, attack: 0.006, release: 0.1 });
  addNote(buf, { freq: NOTE_FREQ['C#4'], start: 0.16, dur: 0.28, type: 'triangle', gain: 0.18, attack: 0.006, release: 0.2 });
  writeWav('sfx-wrong.wav', finalize(buf, 1.3));
}

function sfxXp() {
  const buf = new Float32Array(SAMPLE_RATE * 0.35);
  // Upward sparkle glissando
  for (let i = 0; i < 6; i++) {
    const f = NOTE_FREQ.C5 * Math.pow(2, i / 6);
    addNote(buf, { freq: f, start: i * 0.045, dur: 0.1, type: 'sine', gain: 0.14, attack: 0.004, release: 0.07 });
  }
  writeWav('sfx-xp.wav', finalize(buf, 1.3));
}

function sfxLessonComplete() {
  const buf = new Float32Array(SAMPLE_RATE * 1.6);
  const fanfare = [
    ['C5', 0, 0.22],
    ['E5', 0.16, 0.22],
    ['G5', 0.32, 0.22],
    ['C6', 0.48, 0.5],
    ['G5', 0.8, 0.24],
    ['C6', 1.0, 0.55],
  ];
  for (const [n, s, d] of fanfare) {
    addNote(buf, { freq: NOTE_FREQ[n], start: s, dur: d, type: 'triangle', gain: 0.2, attack: 0.01, release: d * 0.6 });
    addNote(buf, { freq: NOTE_FREQ[n] * 2, start: s, dur: d * 0.7, type: 'sine', gain: 0.06, attack: 0.01, release: d * 0.5 });
  }
  addNoiseHit(buf, { start: 0.48, dur: 0.2, gain: 0.05 });
  writeWav('sfx-lesson-complete.wav', finalize(buf, 1.35));
}

function sfxAchievement() {
  const buf = new Float32Array(SAMPLE_RATE * 1.5);
  const seq = [
    ['G5', 0, 0.18],
    ['A5', 0.14, 0.18],
    ['B5', 0.28, 0.18],
    ['E6', 0.44, 0.6],
  ];
  for (const [n, s, d] of seq) {
    addNote(buf, { freq: NOTE_FREQ[n], start: s, dur: d, type: 'triangle', gain: 0.2, attack: 0.008, release: d * 0.55 });
    addNote(buf, { freq: NOTE_FREQ[n] / 2, start: s, dur: d, type: 'sine', gain: 0.08, attack: 0.01, release: d * 0.5 });
  }
  writeWav('sfx-achievement.wav', finalize(buf, 1.35));
}

function sfxCompanionUnlock() {
  const buf = new Float32Array(SAMPLE_RATE * 1.4);
  const seq = [
    ['C6', 0, 0.14],
    ['E6', 0.12, 0.14],
    ['G6', 0.24, 0.3],
    ['C7', 0.42, 0.5],
  ];
  for (const [n, s, d] of seq) {
    addNote(buf, { freq: NOTE_FREQ[n], start: s, dur: d, type: 'sine', gain: 0.17, attack: 0.006, release: d * 0.6, vibrato: 0.006 });
  }
  addNoiseHit(buf, { start: 0.42, dur: 0.25, gain: 0.045 });
  writeWav('sfx-companion-unlock.wav', finalize(buf, 1.3));
}

function sfxExamSubmit() {
  const buf = new Float32Array(SAMPLE_RATE * 0.9);
  // Whoosh + confirm
  addNoiseHit(buf, { start: 0, dur: 0.3, gain: 0.09 });
  addNote(buf, { freq: NOTE_FREQ.G4, start: 0.28, dur: 0.2, type: 'triangle', gain: 0.16, attack: 0.01, release: 0.12 });
  addNote(buf, { freq: NOTE_FREQ.C5, start: 0.45, dur: 0.4, type: 'triangle', gain: 0.18, attack: 0.01, release: 0.3 });
  writeWav('sfx-exam-submit.wav', finalize(buf, 1.3));
}

function sfxExamResult() {
  const buf = new Float32Array(SAMPLE_RATE * 1.3);
  const seq = [
    ['E5', 0, 0.2],
    ['C5', 0.18, 0.2],
    ['G4', 0.36, 0.45],
  ];
  for (const [n, s, d] of seq) {
    addNote(buf, { freq: NOTE_FREQ[n], start: s, dur: d, type: 'triangle', gain: 0.17, attack: 0.01, release: d * 0.5 });
  }
  writeWav('sfx-exam-result.wav', finalize(buf, 1.3));
}

function sfxCelebrate() {
  const buf = new Float32Array(SAMPLE_RATE * 0.9);
  const arp = ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'];
  arp.forEach((n, i) => {
    addNote(buf, { freq: NOTE_FREQ[n], start: i * 0.09, dur: 0.22, type: 'square', gain: 0.11, attack: 0.006, release: 0.14 });
  });
  addNoiseHit(buf, { start: 0.5, dur: 0.25, gain: 0.06 });
  writeWav('sfx-celebrate.wav', finalize(buf, 1.3));
}

console.log('Generating Kodumi audio assets...');
generateBgm();
sfxTap();
sfxCorrect();
sfxWrong();
sfxXp();
sfxLessonComplete();
sfxAchievement();
sfxCompanionUnlock();
sfxExamSubmit();
sfxExamResult();
sfxCelebrate();
console.log('Done. All assets written to assets/audio/');
