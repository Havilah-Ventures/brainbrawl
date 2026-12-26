'use client';

import type { SceneId } from '@quizcrown/contracts';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MusicPlayer } from '@/lib/music';
import { musicLevel, musicOn, STING_MS, type MusicMoment, type MusicRole } from '@/lib/music-state';
import {
  audioOut,
  audioReady,
  musicChoice,
  musicOverScreen,
  soundOn,
  subscribeSound,
} from '@/lib/sound';

export interface MusicWhere {
  roomId: string;
  role: MusicRole;
  screenPaired: boolean;
}

/** Whether music plays on this device in this room (ADR-0044), kept up to date. */
export function useMusicOn({ roomId, role, screenPaired }: MusicWhere): boolean {
  const choice = useSyncExternalStore(subscribeSound, musicChoice, () => null);
  const sound = useSyncExternalStore(subscribeSound, soundOn, () => true);
  const over = useSyncExternalStore(
    subscribeSound,
    () => musicOverScreen(roomId),
    () => false,
  );
  return musicOn({ role, choice, soundOn: sound, screenPaired, overriddenForScreen: over });
}

/** A moment's identity: the level is timed from when it began on this screen. */
function momentKey(m: MusicMoment | null): string {
  if (m === null) return 'none';
  return 'beat' in m ? `${m.kind}:${m.beat}` : m.kind;
}

/**
 * Plays the room's scene music while it should (ADR-0044): the player loads only once music is
 * on and the browser allows audio. Follows the game: full in the lobby and intro, low under a
 * question, paused for the reveal's sting, a swell for the podium, and silent while the page is
 * hidden. Marks the page with data-music="on" or "off", which the end-to-end tests read.
 */
export function useRoomMusic(
  where: MusicWhere & { scene: SceneId | undefined; moment: MusicMoment | null },
): void {
  const { scene, moment } = where;
  const on = useMusicOn(where) && scene !== undefined;
  const ready = useSyncExternalStore(subscribeSound, audioReady, () => false);
  const hidden = useSyncExternalStore(
    subscribeVisibility,
    () => document.hidden,
    () => false,
  );

  // The reveal's sting plays first: the music waits STING_MS, then comes back low.
  const key = momentKey(moment);
  const [stung, setStung] = useState<string | null>(null);
  const reveal = moment?.kind === 'result' && moment.beat === 'reveal';
  useEffect(() => {
    if (!reveal) return;
    const timer = setTimeout(() => {
      setStung(key);
    }, STING_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [reveal, key]);
  const level = hidden ? 'paused' : musicLevel(moment, stung === key ? STING_MS : 0);

  useEffect(() => {
    document.documentElement.dataset.music = on ? 'on' : 'off';
    return () => {
      delete document.documentElement.dataset.music;
    };
  }, [on]);

  const playerRef = useRef<MusicPlayer | null>(null);
  const levelRef = useRef(level);
  useEffect(() => {
    levelRef.current = level;
    playerRef.current?.setLevel(level);
  }, [level]);

  useEffect(() => {
    if (!on || !ready) return;
    let live = true;
    void import('@/lib/music').then(({ startMusic }) => {
      const audio = audioOut();
      if (!live || !audio) return;
      playerRef.current = startMusic(audio.ctx, audio.out, scene, levelRef.current);
    });
    return () => {
      live = false;
      playerRef.current?.stop();
      playerRef.current = null;
    };
  }, [on, ready, scene]);
}

function subscribeVisibility(listener: () => void): () => void {
  document.addEventListener('visibilitychange', listener);
  return () => {
    document.removeEventListener('visibilitychange', listener);
  };
}
