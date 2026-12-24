import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SOUND_STYLES,
  endQuiet,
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
