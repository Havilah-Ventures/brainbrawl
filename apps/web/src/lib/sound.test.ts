import { afterEach, describe, expect, it, vi } from 'vitest';
import { SOUND_STYLES, setSoundStyle, soundStyle } from './sound';

function stubStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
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
