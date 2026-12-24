'use client';

import type { RoomSnapshot } from '@quizcrown/contracts';
import { useEffect, useState } from 'react';
import { loadMarks, markFor, saveMarks, type RoomMarks } from './jewels';

/**
 * This phone's jewels for the game in play. The snapshot holds only the latest round's result,
 * so each one is noted as it arrives, and kept for this tab so a reload keeps them.
 */
export function useRoomJewels(snapshot: RoomSnapshot): RoomMarks {
  const game = snapshot.game;
  const gameId = game?.id ?? null;
  const [kept, setKept] = useState<{ gameId: string | null; marks: RoomMarks }>({
    gameId: null,
    marks: {},
  });

  // Adjust state while rendering: a new game starts from what this tab saved for it.
  let current = kept;
  if (kept.gameId !== gameId) {
    current = { gameId, marks: gameId ? loadMarks(gameId) : {} };
    setKept(current);
  }

  const result = game?.result ?? null;
  const meId = snapshot.me?.playerId ?? '';
  if (gameId && result && current.marks[result.no] === undefined) {
    const mark = markFor(
      result,
      meId,
      snapshot.room.settings.timeLimitMs,
      snapshot.me?.firstRoundNo ?? null,
    );
    if (mark) {
      current = { gameId, marks: { ...current.marks, [result.no]: mark } };
      setKept(current);
    }
  }

  useEffect(() => {
    if (kept.gameId) saveMarks(kept.gameId, kept.marks);
  }, [kept]);

  return current.marks;
}
