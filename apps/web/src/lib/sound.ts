// Game-show sounds (design guide §14), synthesised in the browser with the Web Audio API: no
// audio files, so they are original by construction (ADR-0010) and add nothing to download.
// Sound is an extra, never the only signal (design guide §9.10). Browsers only allow audio after
// a tap, so nothing plays until the player has touched the page.

export type SoundName =
  'intro' | 'tick' | 'tickUrgent' | 'lock' | 'correct' | 'wrong' | 'fanfare' | 'champion';

const STORAGE_KEY = 'bb.sound';
const VOLUME = 0.5;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const listeners = new Set<() => void>();

/** On unless the player turned it off on this device. */
export function soundOn(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Not remembered; the choice still holds until the page reloads.
  }
  for (const listener of listeners) listener();
  if (on) {
    unlock();
    play('lock'); // a quiet confirmation that sound is back
  }
}

export function subscribeSound(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Browsers start audio only inside a real gesture. On a touch screen that is the finger lifting
 * (pointerup, touchend, click), not touching down; with a mouse or keyboard it is mousedown or
 * keydown. Listening to all of them covers every phone. They stay on, because a phone that locks
 * or takes a call suspends audio, and the next tap has to start it again. Returns a cleanup.
 */
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;

export function installSoundUnlock(): () => void {
  const onGesture = () => {
    unlock();
  };
  for (const type of GESTURES) window.addEventListener(type, onGesture, { capture: true });
  return () => {
    for (const type of GESTURES) window.removeEventListener(type, onGesture, { capture: true });
  };
}

/** A short buzz where the phone supports it (Android), with the same on/off as sound. */
export function buzz(ms = 15): void {
  if (!soundOn()) return;
  try {
    navigator.vibrate(ms);
  } catch {
    // Not supported (iPhone, desktop): sound and the screen carry the moment.
  }
}

export function play(name: SoundName): void {
  if (!ctx || !master || ctx.state !== 'running' || document.hidden || !soundOn()) return;
  RECIPES[name](ctx, master, ctx.currentTime + 0.01);
}

function unlock(): void {
  if (typeof window === 'undefined') return;
  if (!ctx) {
    // Older Safari has only the prefixed name, and some browsers have neither.
    const audio = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = audio.AudioContext ?? audio.webkitAudioContext;
    if (!Ctor) return;
    // iPhone: "ambient" audio follows the silent switch instead of ignoring it.
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = 'ambient';
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);
  }
  // "suspended" before the first gesture; "interrupted" on iPhone after a lock or a call.
  if ((ctx.state as string) !== 'running') {
    void ctx.resume().catch(() => undefined);
    // Older iPhones also need a sound to start inside the gesture: one silent sample.
    const blank = ctx.createBufferSource();
    blank.buffer = ctx.createBuffer(1, 1, 22050);
    blank.connect(ctx.destination);
    blank.start(0);
  }
}

interface Tone {
  freq: number;
  /** Seconds after the sound starts. */
  at: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  /** Glide to this frequency over the tone. */
  to?: number;
  /** Soften bright waves (sawtooth, square) with a low-pass filter at this frequency. */
  cutoff?: number;
}

function tone(ac: AudioContext, out: AudioNode, start: number, spec: Tone): void {
  const { freq, at, dur, type = 'sine', vol = 0.3, to, cutoff } = spec;
  const t0 = start + at;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node: AudioNode = osc;
  if (cutoff) {
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    osc.connect(filter);
    node = filter;
  }
  node.connect(gain);
  gain.connect(out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// Notes in Hz.
const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;
const E6 = 1318.51;
const G6 = 1567.98;
const G4 = 392;

type Recipe = (ac: AudioContext, out: AudioNode, start: number) => void;

const RECIPES: Record<SoundName, Recipe> = {
  // A rising whoosh: the question is coming.
  intro: (ac, out, s) => {
    tone(ac, out, s, { freq: 240, to: 960, at: 0, dur: 0.45, vol: 0.12 });
  },
  tick: (ac, out, s) => {
    tone(ac, out, s, { freq: 1100, at: 0, dur: 0.05, vol: 0.18 });
  },
  tickUrgent: (ac, out, s) => {
    tone(ac, out, s, { freq: 1480, at: 0, dur: 0.07, type: 'triangle', vol: 0.28 });
  },
  // Two quick notes: locked in.
  lock: (ac, out, s) => {
    tone(ac, out, s, { freq: 520, at: 0, dur: 0.07, type: 'triangle', vol: 0.3 });
    tone(ac, out, s, { freq: 780, at: 0.06, dur: 0.1, type: 'triangle', vol: 0.26 });
  },
  // A bright rising chime.
  correct: (ac, out, s) => {
    [C5, E5, G5].forEach((freq, i) => {
      tone(ac, out, s, { freq, at: i * 0.08, dur: 0.22, type: 'triangle', vol: 0.3 });
    });
    tone(ac, out, s, { freq: C6, at: 0.24, dur: 0.5, type: 'triangle', vol: 0.3 });
  },
  // Two falling notes: not this time. Soft, never harsh.
  wrong: (ac, out, s) => {
    tone(ac, out, s, {
      freq: 311,
      to: 262,
      at: 0,
      dur: 0.2,
      type: 'sawtooth',
      vol: 0.18,
      cutoff: 900,
    });
    tone(ac, out, s, {
      freq: 233,
      to: 175,
      at: 0.18,
      dur: 0.38,
      type: 'sawtooth',
      vol: 0.18,
      cutoff: 700,
    });
  },
  // Brass-like call, then a held chord as the champion's pedestal rises.
  fanfare: (ac, out, s) => {
    [G4, C5, E5].forEach((freq, i) => {
      tone(ac, out, s, { freq, at: i * 0.14, dur: 0.16, type: 'sawtooth', vol: 0.2, cutoff: 2200 });
    });
    [C5, E5, G5, C6].forEach((freq) => {
      tone(ac, out, s, { freq, at: 0.44, dur: 1.3, type: 'sawtooth', vol: 0.12, cutoff: 2400 });
    });
  },
  // Sparkles on the winner's own phone.
  champion: (ac, out, s) => {
    [C6, E6, G6, C6 * 2, G6, C6 * 2].forEach((freq, i) => {
      tone(ac, out, s, { freq, at: i * 0.07, dur: 0.18, type: 'triangle', vol: 0.16 });
    });
  },
};
