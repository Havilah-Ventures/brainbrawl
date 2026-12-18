import { BRAWLER_IDS } from '@brainbrawl/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toggleCategory } from '@/features/host/categories';
import { errorText } from './error-text';
import { pickBrawler } from './pick-brawler';
import { forgetLastRoom, loadLastRoom, loadProfile, saveLastRoom, saveProfile } from './profile';

describe('pickBrawler', () => {
  it('keeps the Brawler this device used last when it is free', () => {
    expect(pickBrawler(['bolt'], 'hoot', () => 0)).toBe('hoot');
  });

  it('picks a free one at random when it is taken', () => {
    expect(pickBrawler(['hoot', 'bolt'], 'hoot', () => 0)).toBe(
      BRAWLER_IDS.find((id) => id !== 'bolt' && id !== 'hoot'),
    );
    expect(pickBrawler([], null, () => 0.9999)).toBe(BRAWLER_IDS.at(-1));
  });

  it('has nothing to offer when every Brawler is taken', () => {
    expect(pickBrawler(BRAWLER_IDS, null)).toBeNull();
  });
});

describe('toggleCategory', () => {
  it('adds in display order and removes', () => {
    expect(toggleCategory(['music'], 'general')).toEqual(['general', 'music']);
    expect(toggleCategory(['general', 'music'], 'general')).toEqual(['music']);
  });

  it('keeps the last category selected', () => {
    expect(toggleCategory(['music'], 'music')).toBeNull();
  });
});

describe('errorText', () => {
  it('fills the room size into "full"', () => {
    expect(errorText('join.error.full')).toBe(
      'This room is full (12 of 12). Ask the host to start a new one.',
    );
  });

  it('never shows "stale" as such', () => {
    expect(errorText('stale')).toBe('Something went wrong');
  });
});

describe('profile storage', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
  });
  afterEach(() => {
    store.clear();
  });

  it('remembers the last name, Brawler and room', () => {
    saveProfile({ nickname: 'Sam', avatar: 'hoot' });
    saveLastRoom(loadLastRoomCode('K7RX4M'));
    expect(loadProfile()).toEqual({ nickname: 'Sam', avatar: 'hoot' });
    expect(loadLastRoom()).toBe('K7RX4M');
    forgetLastRoom();
    expect(loadLastRoom()).toBeNull();
  });

  it('ignores anything else found in storage', () => {
    store.set('bb.profile', '{"nickname":"Sam","avatar":"dragon"}');
    store.set('bb.lastRoom', 'not json');
    expect(loadProfile()).toBeNull();
    expect(loadLastRoom()).toBeNull();
  });
});

function loadLastRoomCode(code: string) {
  return code as Parameters<typeof saveLastRoom>[0];
}
