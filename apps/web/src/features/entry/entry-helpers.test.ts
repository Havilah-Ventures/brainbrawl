import { AVATAR_IDS } from '@quizcrown/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toggleCategory } from '@/features/host/categories';
import { errorText } from './error-text';
import { pickAvatar } from './pick-avatar';
import { forgetLastRoom, loadLastRoom, saveLastRoom } from './last-room';
import { loadProfile, saveProfile } from './profile';

describe('pickAvatar', () => {
  it('keeps the avatar this device used last when it is free', () => {
    expect(pickAvatar(['bolt'], 'hoot', () => 0)).toBe('hoot');
  });

  it('picks a free one at random when it is taken', () => {
    expect(pickAvatar(['hoot', 'bolt'], 'hoot', () => 0)).toBe(
      AVATAR_IDS.find((id) => id !== 'bolt' && id !== 'hoot'),
    );
    expect(pickAvatar([], null, () => 0.9999)).toBe(AVATAR_IDS.at(-1));
  });

  it('has nothing to offer when every avatar is taken', () => {
    expect(pickAvatar(AVATAR_IDS, null)).toBeNull();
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
      'This room is full (30 of 30). Ask the host to start a new one.',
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

  it('remembers the last name, avatar and room', () => {
    saveProfile({ nickname: 'Sam', avatar: 'hoot' });
    saveLastRoom(loadLastRoomCode('K7RX4M'));
    expect(loadProfile()).toEqual({ nickname: 'Sam', avatar: 'hoot' });
    expect(loadLastRoom()).toBe('K7RX4M');
    forgetLastRoom();
    expect(loadLastRoom()).toBeNull();
  });

  it('ignores anything else found in storage', () => {
    store.set('qc.profile', '{"nickname":"Sam","avatar":"dragon"}');
    store.set('qc.lastRoom', 'not json');
    expect(loadProfile()).toBeNull();
    expect(loadLastRoom()).toBeNull();
    store.set('qc.lastRoom', '"K0RX4M"'); // a look-alike 0
    expect(loadLastRoom()).toBeNull();
    store.set('qc.lastRoom', '{"code":"K7RX4M"}');
    expect(loadLastRoom()).toBeNull();
  });
});

function loadLastRoomCode(code: string) {
  return code as Parameters<typeof saveLastRoom>[0];
}
