import { describe, expect, it } from 'vitest';
import { musicLevel, musicOn, STING_MS, type MusicRole } from './music-state';

const base = {
  choice: null,
  soundOn: true,
  screenPaired: false,
  overriddenForScreen: false,
} as const;
const on = (role: MusicRole, more: Partial<Parameters<typeof musicOn>[0]> = {}) =>
  musicOn({ ...base, role, ...more });

describe('music: on or off (ADR-0044)', () => {
  it("plays on the host's phone and a big screen, never on players' phones by default", () => {
    expect(on('host')).toBe(true);
    expect(on('screen')).toBe(true);
    expect(on('player')).toBe(false);
  });

  it("follows the device's own choice", () => {
    expect(on('player', { choice: 'on' })).toBe(true);
    expect(on('host', { choice: 'off' })).toBe(false);
    expect(on('screen', { choice: 'off' })).toBe(false);
  });

  it("goes quiet on the host's phone while a screen plays for the room", () => {
    expect(on('host', { screenPaired: true })).toBe(false);
    expect(on('host', { screenPaired: true, choice: 'on' })).toBe(false);
    // The host turned it back on after the screen arrived.
    expect(on('host', { screenPaired: true, choice: 'on', overriddenForScreen: true })).toBe(true);
    // A player who chose music keeps it.
    expect(on('player', { screenPaired: true, choice: 'on' })).toBe(true);
  });

  it('never plays while sound is off', () => {
    for (const role of ['host', 'player', 'screen'] as const) {
      expect(on(role, { soundOn: false, choice: 'on' })).toBe(false);
    }
  });
});

describe('music: how loud (ADR-0044)', () => {
  it('is full in the lobby and the round intro', () => {
    expect(musicLevel(null, 0)).toBe('full');
    expect(musicLevel({ kind: 'lobby' }, 0)).toBe('full');
    expect(musicLevel({ kind: 'late' }, 0)).toBe('full');
    expect(musicLevel({ kind: 'round', beat: 'intro' }, 0)).toBe('full');
    expect(musicLevel({ kind: 'round', beat: 'waiting' }, 0)).toBe('full');
  });

  it('drops low under a question', () => {
    expect(musicLevel({ kind: 'round', beat: 'question' }, 0)).toBe('low');
    expect(musicLevel({ kind: 'round', beat: 'timesUp' }, 0)).toBe('low');
  });

  it("pauses for the reveal's sting and comes back low", () => {
    expect(musicLevel({ kind: 'result', beat: 'reveal' }, 0)).toBe('paused');
    expect(musicLevel({ kind: 'result', beat: 'reveal' }, STING_MS - 1)).toBe('paused');
    expect(musicLevel({ kind: 'result', beat: 'reveal' }, STING_MS)).toBe('low');
    expect(musicLevel({ kind: 'result', beat: 'board' }, 0)).toBe('low');
  });

  it('swells for the podium', () => {
    expect(musicLevel({ kind: 'finale', beat: 'podium' }, 0)).toBe('swell');
    expect(musicLevel({ kind: 'finale', beat: 'crown' }, 0)).toBe('low');
    expect(musicLevel({ kind: 'finale', beat: 'awards' }, 0)).toBe('low');
    expect(musicLevel({ kind: 'finale', beat: 'results' }, 0)).toBe('full');
  });
});
