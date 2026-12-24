import type { RoundResult } from '@quizcrown/contracts';
import { roundJewel, type RoundJewel } from '@quizcrown/game-engine/display';
import type { JewelState } from '@/components/room/jewel-label';

/** This phone's jewel for each round it has seen closed, by round number. */
export type RoomMarks = Readonly<Record<number, RoundJewel>>;

/**
 * The jewel a closed round gives this player (ADR-0043): right, right and fast by the Daily's
 * rule, or crossed out for wrong or missed. None for a round played before they joined.
 */
export function markFor(
  result: RoundResult,
  meId: string,
  timeLimitMs: number,
  firstRoundNo: number | null,
): RoundJewel | null {
  const mine = result.players.find((p) => p.playerId === meId);
  if (mine) return roundJewel(mine, timeLimitMs);
  return firstRoundNo !== null && result.no >= firstRoundNo ? 'wrong' : null;
}

/**
 * One jewel per question: those seen, the one on screen as `current`, the rest empty. A round
 * this phone never saw closed (it reloaded with nothing saved) stays empty rather than guess.
 */
export function roomJewels(marks: RoomMarks, total: number, current: number | null): JewelState[] {
  return Array.from({ length: total }, (_, i) => {
    const no = i + 1;
    return marks[no] ?? (no === current ? 'current' : 'empty');
  });
}

const STORAGE_KEY = 'qc.jewels';

/** The marks saved for this game, so a reload keeps them; one game is kept at a time. */
export function loadMarks(gameId: string): RoomMarks {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    if (
      saved !== null &&
      typeof saved === 'object' &&
      'gameId' in saved &&
      saved.gameId === gameId &&
      'marks' in saved &&
      saved.marks !== null &&
      typeof saved.marks === 'object'
    ) {
      const marks: Record<number, RoundJewel> = {};
      for (const [no, mark] of Object.entries(saved.marks as Record<string, unknown>)) {
        if (mark === 'right' || mark === 'fast' || mark === 'wrong') marks[Number(no)] = mark;
      }
      return marks;
    }
  } catch {
    // Storage off or unreadable: start empty.
  }
  return {};
}

export function saveMarks(gameId: string, marks: RoomMarks): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ gameId, marks }));
  } catch {
    // Storage off or full: the jewels last until a reload.
  }
}
