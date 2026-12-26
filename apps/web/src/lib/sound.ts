// Game-show sounds (design guide §14), synthesised in the browser with the Web Audio API: no
// audio files, so they are original by construction (ADR-0010) and add nothing to download.
// Sound is an extra, never the only signal (design guide §9.10). Browsers only allow audio after
// a tap, so nothing plays until the player has touched the page.

export type SoundName =
  'intro' | 'tick' | 'tickUrgent' | 'lock' | 'correct' | 'wrong' | 'fanfare' | 'champion';

/** How the sounds are voiced, chosen per device (design guide §14). */
export const SOUND_STYLES = ['classic', 'arcade', 'soft'] as const;
export type SoundStyle = (typeof SOUND_STYLES)[number];

const STORAGE_KEY = 'qc.sound';
const STYLE_KEY = 'qc.soundStyle';
const VOLUME = 0.5;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const listeners = new Set<() => void>();

// A big screen plays the sound for the room (design guide §21): pairing quiets the phones, for
// this tab only, and only once per room, so a player who turns theirs back on keeps it on. The
// device's own choice is never changed by it.
const QUIET_KEY = 'qc.quiet';
const QUIETED_KEY = 'qc.quieted';

function session(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function setSession(key: string, value: string | null): void {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // Not remembered: the quiet lasts until the page reloads at most.
  }
}

/** On unless the player turned it off on this device, or a big screen quieted this room. */
export function soundOn(): boolean {
  if (session(QUIET_KEY) !== null) return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** A screen was paired with this room: quiet this phone, the first time only. */
export function quietForScreen(roomId: string): void {
  if (session(QUIETED_KEY) === roomId) return;
  setSession(QUIETED_KEY, roomId);
  setSession(QUIET_KEY, roomId);
  for (const listener of listeners) listener();
}

/** The screen went, or the player left the room: the device's own choice again. */
export function endQuiet(): void {
  if (session(QUIET_KEY) === null) return;
  setSession(QUIET_KEY, null);
  for (const listener of listeners) listener();
}

export function setSoundOn(on: boolean): void {
  // The player's own choice wins over a screen's quiet.
  setSession(QUIET_KEY, null);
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

/** Classic unless the player chose another style on this device. */
export function soundStyle(): SoundStyle {
  try {
    const stored = window.localStorage.getItem(STYLE_KEY);
    return SOUND_STYLES.find((style) => style === stored) ?? 'classic';
  } catch {
    return 'classic';
  }
}

/** Remembers the style and plays a short sample of it, so the player hears what they picked. */
export function setSoundStyle(style: SoundStyle): void {
  try {
    window.localStorage.setItem(STYLE_KEY, style);
  } catch {
    // Not remembered; the choice still holds until the page reloads.
  }
  for (const listener of listeners) listener();
  unlock();
  play('correct');
}

// ── Music (ADR-0044) ─────────────────────────────────────────────────────────
// The device's own Music choice, remembered per device; none means the role decides (see
// music-state.ts). While a screen is paired the host's phone goes quiet, unless the host turns
// music on again in that room: remembered for this tab, like the screen's quiet above.
const MUSIC_KEY = 'qc.music';
const MUSIC_OVER_SCREEN_KEY = 'qc.musicOverScreen';

export function musicChoice(): 'on' | 'off' | null {
  try {
    const stored = window.localStorage.getItem(MUSIC_KEY);
    return stored === 'on' || stored === 'off' ? stored : null;
  } catch {
    return null;
  }
}

/** The host turned music back on in this room while its screen was paired. */
export function musicOverScreen(roomId: string): boolean {
  return session(MUSIC_OVER_SCREEN_KEY) === roomId;
}

/** Remembers the choice; `pairedRoomId` when the switch was used while a screen is paired. */
export function setMusicChoice(on: boolean, pairedRoomId?: string): void {
  try {
    window.localStorage.setItem(MUSIC_KEY, on ? 'on' : 'off');
  } catch {
    // Not remembered; the choice still holds until the page reloads.
  }
  if (pairedRoomId) setSession(MUSIC_OVER_SCREEN_KEY, on ? pairedRoomId : null);
  if (on) {
    if (!soundOn()) setSoundOn(true);
    unlock();
  }
  for (const listener of listeners) listener();
}

/** True once the browser lets this page play audio (after the first tap). */
export function audioReady(): boolean {
  return ctx?.state === 'running';
}

/** Where music connects, once audio is ready: the same context and volume as the sounds. */
export function audioOut(): { ctx: AudioContext; out: AudioNode } | null {
  return ctx && master && ctx.state === 'running' ? { ctx, out: master } : null;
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
  STYLES[soundStyle()][name](ctx, master, ctx.currentTime + 0.01);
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
    // Music waits for audio to start (audioReady), so say when it does.
    void ctx
      .resume()
      .then(() => {
        for (const listener of listeners) listener();
      })
      .catch(() => undefined);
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
const A4 = 440;
const D5 = 587.33;
const A5 = 880;

type Recipe = (ac: AudioContext, out: AudioNode, start: number) => void;

/** A soft mallet: a sine with a quiet octave on top that dies away quickly, like a marimba. */
function mallet(
  ac: AudioContext,
  out: AudioNode,
  s: number,
  freq: number,
  at: number,
  vol = 0.22,
): void {
  tone(ac, out, s, { freq, at, dur: 0.35, vol });
  tone(ac, out, s, { freq: freq * 4, at, dur: 0.08, vol: vol * 0.25 });
}

// Classic: the original game-show set.
const CLASSIC: Record<SoundName, Recipe> = {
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

// Arcade: square-wave bleeps and quick runs, like an old games console. Filtered so they never
// get shrill.
const ARCADE: Record<SoundName, Recipe> = {
  intro: (ac, out, s) => {
    [C5, E5, G5, C6].forEach((freq, i) => {
      tone(ac, out, s, { freq, at: i * 0.06, dur: 0.07, type: 'square', vol: 0.1, cutoff: 3000 });
    });
  },
  tick: (ac, out, s) => {
    tone(ac, out, s, { freq: 880, at: 0, dur: 0.04, type: 'square', vol: 0.08, cutoff: 2500 });
  },
  tickUrgent: (ac, out, s) => {
    tone(ac, out, s, { freq: 1320, at: 0, dur: 0.06, type: 'square', vol: 0.12, cutoff: 3000 });
  },
  lock: (ac, out, s) => {
    tone(ac, out, s, { freq: 660, at: 0, dur: 0.05, type: 'square', vol: 0.12, cutoff: 2800 });
    tone(ac, out, s, { freq: 990, at: 0.05, dur: 0.08, type: 'square', vol: 0.12, cutoff: 2800 });
  },
  correct: (ac, out, s) => {
    [C5, E5, G5, C6, G5, C6].forEach((freq, i) => {
      tone(ac, out, s, { freq, at: i * 0.05, dur: 0.07, type: 'square', vol: 0.11, cutoff: 3200 });
    });
  },
  wrong: (ac, out, s) => {
    tone(ac, out, s, {
      freq: 300,
      to: 120,
      at: 0,
      dur: 0.45,
      type: 'square',
      vol: 0.1,
      cutoff: 1200,
    });
  },
  fanfare: (ac, out, s) => {
    [G4, C5, E5, G5, E5, G5].forEach((freq, i) => {
      tone(ac, out, s, { freq, at: i * 0.1, dur: 0.11, type: 'square', vol: 0.1, cutoff: 3000 });
    });
    tone(ac, out, s, { freq: C6, at: 0.62, dur: 0.8, type: 'square', vol: 0.1, cutoff: 3000 });
  },
  champion: (ac, out, s) => {
    [C6, G6, E6, C6 * 2].forEach((freq, i) => {
      tone(ac, out, s, { freq, at: i * 0.06, dur: 0.08, type: 'square', vol: 0.07, cutoff: 4000 });
    });
  },
};

// Soft: gentle mallet notes, quieter and rounder, for a calm room.
const SOFT: Record<SoundName, Recipe> = {
  intro: (ac, out, s) => {
    mallet(ac, out, s, G4, 0, 0.16);
    mallet(ac, out, s, D5, 0.12, 0.16);
  },
  tick: (ac, out, s) => {
    tone(ac, out, s, { freq: 900, at: 0, dur: 0.04, vol: 0.08 });
  },
  tickUrgent: (ac, out, s) => {
    tone(ac, out, s, { freq: 1200, at: 0, dur: 0.05, vol: 0.12 });
  },
  lock: (ac, out, s) => {
    mallet(ac, out, s, A4, 0, 0.18);
  },
  correct: (ac, out, s) => {
    [C5, E5, A5].forEach((freq, i) => {
      mallet(ac, out, s, freq, i * 0.1, 0.18);
    });
  },
  wrong: (ac, out, s) => {
    mallet(ac, out, s, E5, 0, 0.14);
    mallet(ac, out, s, C5, 0.16, 0.14);
  },
  fanfare: (ac, out, s) => {
    [C5, E5, G5, C6].forEach((freq, i) => {
      mallet(ac, out, s, freq, i * 0.14, 0.18);
    });
    [C5, G5].forEach((freq) => {
      tone(ac, out, s, { freq, at: 0.6, dur: 1.2, vol: 0.08 });
    });
  },
  champion: (ac, out, s) => {
    [G5, C6, E6, G6].forEach((freq, i) => {
      mallet(ac, out, s, freq, i * 0.08, 0.1);
    });
  },
};

const STYLES: Record<SoundStyle, Record<SoundName, Recipe>> = {
  classic: CLASSIC,
  arcade: ARCADE,
  soft: SOFT,
};
