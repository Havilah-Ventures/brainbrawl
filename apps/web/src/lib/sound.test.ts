import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SOUND_STYLES,
  endQuiet,
  musicChoice,
  musicOverScreen,
  setMusicChoice,
  quietForScreen,
  setSoundOn,
  setSoundStyle,
  soundOn,
  soundStyle,
} from './sound';

function stubStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  const tab = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
    sessionStorage: {
      getItem: (key: string) => tab.get(key) ?? null,
      setItem: (key: string, value: string) => tab.set(key, value),
      removeItem: (key: string) => tab.delete(key),
    },
  });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sound style', () => {
  it('offers Classic, Arcade and Soft', () => {
    expect(SOUND_STYLES).toEqual(['classic', 'arcade', 'soft']);
  });

  it('is Classic until the player picks another', () => {
    stubStorage();
    expect(soundStyle()).toBe('classic');
  });

  it('remembers the choice on this device', () => {
    const store = stubStorage();
    setSoundStyle('arcade');
    expect(store.get('qc.soundStyle')).toBe('arcade');
    expect(soundStyle()).toBe('arcade');
  });

  it('falls back to Classic for an unknown stored value', () => {
    stubStorage({ 'qc.soundStyle': 'disco' });
    expect(soundStyle()).toBe('classic');
  });

  it('falls back to Classic when storage is unavailable', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('blocked');
        },
      },
    });
    expect(soundStyle()).toBe('classic');
  });
});

// Design guide §21: a paired screen quiets the phones of its room, without changing the device's
// own choice, and a player who turns sound back on keeps it on.
describe('quiet while a big screen plays', () => {
  it('quiets the phone and gives the device its choice back after', () => {
    const store = stubStorage();
    quietForScreen('room-1');
    expect(soundOn()).toBe(false);
    expect(store.get('qc.sound')).toBeUndefined();
    endQuiet();
    expect(soundOn()).toBe(true);
  });

  it("quiets a room once: turning sound back on isn't undone by the next snapshot", () => {
    stubStorage();
    vi.stubGlobal('AudioContext', undefined);
    quietForScreen('room-1');
    setSoundOn(true);
    quietForScreen('room-1');
    expect(soundOn()).toBe(true);
    // A new room's screen quiets again.
    quietForScreen('room-2');
    expect(soundOn()).toBe(false);
  });

  it('leaves a phone that was already off, off', () => {
    stubStorage({ 'qc.sound': 'off' });
    quietForScreen('room-1');
    endQuiet();
    expect(soundOn()).toBe(false);
  });
});

describe('music choice (ADR-0044)', () => {
  it('has no choice until the player makes one, so the role decides', () => {
    stubStorage();
    expect(musicChoice()).toBeNull();
  });

  it('remembers the choice on this device', () => {
    const store = stubStorage();
    setMusicChoice(true);
    expect(store.get('qc.music')).toBe('on');
    expect(musicChoice()).toBe('on');
    setMusicChoice(false);
    expect(musicChoice()).toBe('off');
  });

  it('ignores anything else stored', () => {
    stubStorage({ 'qc.music': 'loud' });
    expect(musicChoice()).toBeNull();
  });

  it('turns sound on when music is turned on', () => {
    stubStorage({ 'qc.sound': 'off' });
    setMusicChoice(true);
    expect(soundOn()).toBe(true);
  });

  it('remembers, for this tab, that the host chose music over the paired screen', () => {
    stubStorage();
    setMusicChoice(true, 'room-1');
    expect(musicOverScreen('room-1')).toBe(true);
    expect(musicOverScreen('room-2')).toBe(false);
    setMusicChoice(false, 'room-1');
    expect(musicOverScreen('room-1')).toBe(false);
  });
});
