// Each scene's music (ADR-0044), synthesised in the browser with the Web Audio API like the
// sounds: no audio files, original by construction (ADR-0010). Loaded only when music is on.
// A theme is eight bars over four chords, looped; a scheduler books its notes a little ahead.
// Music never carries information: every cue it follows has its own picture and words.

import type { SceneId } from '@quizcrown/contracts';
import type { MusicLevel } from './music-state';

export interface MusicPlayer {
  setLevel(level: MusicLevel): void;
  stop(): void;
}

/** Gain at each level, under the sounds' own volume. Low sits well under a question's ticks. */
const LEVELS: Record<Exclude<MusicLevel, 'swell'>, number> = { full: 0.22, low: 0.07, paused: 0 };
const SWELL = 0.32;
/** How far ahead notes are booked, and how often the scheduler wakes. */
const AHEAD_S = 0.6;
const WAKE_MS = 150;
/** Eighth notes in the loop: 8 bars of 8, each chord held for 2 bars. */
const STEPS = 64;
const STEPS_PER_CHORD = 16;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

interface Voices {
  ac: AudioContext;
  out: AudioNode;
}

/** One note's envelope: a quick or slow rise, then an exponential fall to silence. */
function envelope(v: Voices, t: number, attack: number, dur: number, vol: number): GainNode {
  const g = v.ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(v.out);
  return g;
}

function osc(
  v: Voices,
  type: OscillatorType,
  freq: number,
  t: number,
  dur: number,
  to: AudioNode,
  detune = 0,
) {
  const o = v.ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.detune.setValueAtTime(detune, t);
  o.connect(to);
  o.start(t);
  o.stop(t + dur + 0.1);
}

/** Two detuned saws through a soft low-pass, rising slowly: a string-like pad. */
function pad(v: Voices, midi: number, t: number, dur: number, vol: number, cutoff = 900) {
  const g = envelope(v, t, Math.min(1.2, dur / 3), dur, vol);
  const f = v.ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  f.connect(g);
  osc(v, 'sawtooth', hz(midi), t, dur, f, -7);
  osc(v, 'sawtooth', hz(midi), t, dur, f, 7);
}

/** A plucked string: a triangle that falls away. */
function pluck(v: Voices, midi: number, t: number, vol: number, dur = 1.2) {
  osc(v, 'triangle', hz(midi), t, dur, envelope(v, t, 0.005, dur, vol));
}

/** A soft piano-like note: a sine with two quiet harmonics, the upper ones dying first. */
function piano(v: Voices, midi: number, t: number, vol: number) {
  const f = hz(midi);
  osc(v, 'sine', f, t, 2.4, envelope(v, t, 0.01, 2.4, vol));
  osc(v, 'sine', f * 2, t, 1.2, envelope(v, t, 0.01, 1.2, vol * 0.3));
  osc(v, 'sine', f * 3, t, 0.6, envelope(v, t, 0.01, 0.6, vol * 0.1));
}

/** A bell: inharmonic partials, the high ones short. */
function bell(v: Voices, midi: number, t: number, vol: number) {
  const f = hz(midi);
  [
    [1, 1, 3.2],
    [2.76, 0.45, 2],
    [5.4, 0.22, 1.2],
    [8.93, 0.1, 0.7],
  ].forEach(([ratio = 1, level = 1, dur = 1]) => {
    osc(v, 'sine', f * ratio, t, dur, envelope(v, t, 0.004, dur, vol * level));
  });
}

/** A marimba: a sine with a quick high overtone. */
function mallet(v: Voices, midi: number, t: number, vol: number) {
  const f = hz(midi);
  osc(v, 'sine', f, t, 0.5, envelope(v, t, 0.004, 0.5, vol));
  osc(v, 'sine', f * 4, t, 0.1, envelope(v, t, 0.002, 0.1, vol * 0.3));
}

/** A low, warm hum held under the chord. */
function drone(v: Voices, midi: number, t: number, dur: number, vol: number) {
  const g = envelope(v, t, 1.5, dur, vol);
  const f = v.ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 400;
  f.connect(g);
  osc(v, 'sine', hz(midi), t, dur, f);
  osc(v, 'triangle', hz(midi + 7), t, dur, f);
}

/** Wide, airy sines, one to each side, slightly apart in pitch. */
function air(v: Voices, midi: number, t: number, dur: number, vol: number) {
  const panned = (pan: number, cents: number) => {
    const g = envelope(v, t, Math.min(2, dur / 3), dur, vol);
    let to: AudioNode = g;
    if (typeof v.ac.createStereoPanner === 'function') {
      const p = v.ac.createStereoPanner();
      p.pan.value = pan;
      p.connect(g);
      to = p;
    }
    osc(v, 'sine', hz(midi), t, dur, to, cents);
  };
  panned(-0.6, -5);
  panned(0.6, 5);
}

/** A steady, deterministic choice: the same loop every time. */
const pick = <T>(list: readonly T[], n: number): T => list[(n * 7 + 3) % list.length] as T;

interface Theme {
  bpm: number;
  /** Four chords, low to high, as MIDI notes. */
  chords: readonly (readonly number[])[];
  /** Books what plays on step `i` (0–63) at time `t`, over `chord`. */
  step(v: Voices, i: number, t: number, chord: readonly number[], stepS: number): void;
  /** Anything that sounds all the time, started once. Returns its stop. */
  bed?(v: Voices): () => void;
}

const THEMES: Record<SceneId, Theme> = {
  // Slow string-like pads and a harp arpeggio, in C: C, A minor, F, G.
  crownRoom: {
    bpm: 66,
    chords: [
      [48, 55, 60, 64],
      [45, 52, 57, 60],
      [41, 48, 53, 57],
      [43, 50, 55, 59],
    ],
    step(v, i, t, chord, stepS) {
      if (i % STEPS_PER_CHORD === 0) {
        for (const note of chord.slice(1)) pad(v, note, t, stepS * STEPS_PER_CHORD + 1, 0.05);
      }
      const up = chord.map((n) => n + 12);
      const order = [0, 1, 2, 3, 2, 1, 2, 3];
      pluck(v, up[order[i % 8] ?? 0] ?? 60, t, 0.09, 1.6);
    },
  },
  // Soft piano notes over a warm low drone, in F: F, D minor, B flat, C.
  library: {
    bpm: 60,
    chords: [
      [41, 53, 57, 60],
      [38, 50, 53, 57],
      [34, 50, 53, 58],
      [36, 52, 55, 60],
    ],
    step(v, i, t, chord, stepS) {
      if (i % STEPS_PER_CHORD === 0)
        drone(v, (chord[0] ?? 41) - 12, t, stepS * STEPS_PER_CHORD + 1, 0.12);
      const bar = Math.floor(i / 8);
      const inBar = i % 8;
      if (inBar === 0) piano(v, (chord[1] ?? 53) + 12, t, 0.1);
      if (inBar === 3 || inBar === 6) piano(v, pick(chord.slice(1), bar + inBar) + 12, t, 0.07);
      if (inBar === 5 && bar % 2 === 1) piano(v, (chord[3] ?? 60) + 12, t, 0.06);
    },
  },
  // Bell tones and airy pads, slow and wide, in D: D, G, B minor, A.
  observatory: {
    bpm: 54,
    chords: [
      [50, 57, 62, 66],
      [43, 55, 59, 62],
      [47, 54, 59, 62],
      [45, 52, 57, 61],
    ],
    step(v, i, t, chord, stepS) {
      if (i % STEPS_PER_CHORD === 0) {
        for (const note of chord.slice(1)) air(v, note, t, stepS * STEPS_PER_CHORD + 1.5, 0.035);
      }
      if (i % 4 === 0) bell(v, pick(chord.slice(1), i) + 24, t, 0.05);
      if (i % 16 === 10) bell(v, (chord[1] ?? 57) + 12, t, 0.04);
    },
  },
  // Plucked notes, a gentle marimba line and a quiet night texture, in G: G, E minor, C, D.
  nightGarden: {
    bpm: 84,
    chords: [
      [43, 55, 59, 62],
      [40, 52, 55, 59],
      [36, 48, 52, 55],
      [38, 50, 54, 57],
    ],
    step(v, i, t, chord) {
      const inBar = i % 8;
      if (inBar === 0 || inBar === 4) pluck(v, chord[0] ?? 43, t, 0.12, 0.9);
      if (inBar === 2 || inBar === 6) pluck(v, chord[1] ?? 55, t, 0.06, 0.6);
      // The marimba keeps to the scale's five friendliest notes.
      const line = [67, 69, 71, 74, 76, 74, 71, 69];
      if (inBar !== 1 && inBar !== 5)
        mallet(v, line[(i + Math.floor(i / 8)) % line.length] ?? 67, t, 0.08);
    },
    bed(v) {
      // A soft, shimmering hiss, high and narrow, swaying slowly: the night air.
      const seconds = 2;
      const buffer = v.ac.createBuffer(1, v.ac.sampleRate * seconds, v.ac.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 1;
      for (let n = 0; n < data.length; n++) {
        seed = (seed * 16807) % 2147483647;
        data[n] = (seed / 2147483647) * 2 - 1;
      }
      const noise = v.ac.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = v.ac.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 4200;
      band.Q.value = 6;
      const g = v.ac.createGain();
      g.gain.value = 0.012;
      const sway = v.ac.createOscillator();
      sway.frequency.value = 0.15;
      const depth = v.ac.createGain();
      depth.gain.value = 0.008;
      sway.connect(depth).connect(g.gain);
      noise.connect(band).connect(g).connect(v.out);
      noise.start();
      sway.start();
      return () => {
        noise.stop();
        sway.stop();
      };
    },
  },
};

/** Starts a scene's theme on `out`, at the given level. Stop it before starting another. */
export function startMusic(
  ac: AudioContext,
  out: AudioNode,
  scene: SceneId,
  level: MusicLevel,
): MusicPlayer {
  const theme = THEMES[scene];
  const gain = ac.createGain();
  gain.gain.value = 0.0001;
  gain.connect(out);
  const v: Voices = { ac, out: gain };
  const stepS = 60 / theme.bpm / 2;
  let step = 0;
  let next = ac.currentTime + 0.1;
  const stopBed = theme.bed?.(v);

  const book = () => {
    while (next < ac.currentTime + AHEAD_S) {
      const chord = theme.chords[Math.floor(step / STEPS_PER_CHORD)] ?? theme.chords[0] ?? [];
      theme.step(v, step, next, chord, stepS);
      step = (step + 1) % STEPS;
      next += stepS;
    }
  };
  book();
  const timer = setInterval(book, WAKE_MS);

  const setLevel = (to: MusicLevel) => {
    const now = ac.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
    if (to === 'swell') {
      // Up for the podium, then settle back to full.
      gain.gain.linearRampToValueAtTime(SWELL, now + 1.5);
      gain.gain.linearRampToValueAtTime(LEVELS.full, now + 5.5);
    } else {
      gain.gain.setTargetAtTime(Math.max(LEVELS[to], 0.0001), now, to === 'paused' ? 0.08 : 0.4);
    }
  };
  setLevel(level);

  return {
    setLevel,
    stop() {
      clearInterval(timer);
      const now = ac.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.2);
      setTimeout(() => {
        stopBed?.();
        gain.disconnect();
      }, 1200);
    },
  };
}
