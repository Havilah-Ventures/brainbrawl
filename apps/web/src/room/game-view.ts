import type { Pacing, RoomSnapshot, RoundResult } from '@quizcrown/contracts';
import { beatAt } from '@quizcrown/game-engine/display';

// Which game screen a phone shows at a moment (docs/tech/05#timeline). Every beat is a time in
// the snapshot, so this is a pure function of the snapshot and the estimated database time.

type Game = NonNullable<RoomSnapshot['game']>;
type Round = NonNullable<Game['round']>;

export type Stage =
  | { kind: 'lobby' }
  /** In the room, but this game started without you and is too far along: play the next one. */
  | { kind: 'nextGame' }
  /** A late joiner, before their first round. */
  | { kind: 'late'; firstRoundNo: number; total: number }
  | {
      kind: 'round';
      beat: 'waiting' | 'intro' | 'question' | 'timesUp';
      round: Round;
      endsAt: number | null;
    }
  | {
      kind: 'result';
      beat: 'reveal' | 'board';
      result: RoundResult;
      endsAt: number;
      nextNo: number | null;
    }
  /** After the last leaderboard: the podium, the awards, then the final results, which stay. */
  | { kind: 'finale'; beat: FinaleBeat; endsAt: number | null };

export type FinaleBeat = 'podium' | 'crown' | 'awards' | 'results';

const RESULTS: Stage = { kind: 'finale', beat: 'results', endsAt: null };

/** When a closed round closed: its reveal and leaderboard run from then. */
export function closedAt(result: RoundResult, pacing: Pacing): number {
  return 'introAt' in result.next
    ? result.next.introAt - pacing.revealMs - pacing.boardMs
    : result.next.finishedAt;
}

export function stageAt(snapshot: RoomSnapshot, now: number): Stage {
  const game = snapshot.game;
  if (!game || game.status === 'abandoned' || snapshot.room.status === 'lobby')
    return { kind: 'lobby' };
  const me = snapshot.me;
  // A big screen has no seat (ADR-0035): it watches every round from the first.
  const watching = me === null;
  if (!watching && !me.inGame) return game.status === 'playing' ? { kind: 'nextGame' } : RESULTS;

  const total = game.questionCount;
  const firstRoundNo = watching ? 1 : (me.firstRoundNo ?? 1);
  const timing = {
    questionCount: total,
    awardCount: game.final?.awards.length ?? 0,
    // A crown match shows the crown moment after the podium (design guide §20, C9).
    crownMoment: snapshot.room.crown?.counts === true,
  };

  // The last closed round's reveal and leaderboard, until the next round's intro.
  const result = game.result;
  if (result) {
    const at = beatAt(
      game.pacing,
      timing,
      {
        roundNo: result.no,
        introAt: 0,
        revealedAt: 0,
        endsAt: 0,
        closedAt: closedAt(result, game.pacing),
      },
      now,
    );
    if (at.beat === 'reveal' || at.beat === 'board') {
      if (result.no < firstRoundNo) return { kind: 'late', firstRoundNo, total };
      return {
        kind: 'result',
        beat: at.beat,
        result,
        endsAt: at.endsAt ?? now,
        nextNo: result.no < total ? result.no + 1 : null,
      };
    }
    if (
      at.beat === 'podium' ||
      at.beat === 'crown' ||
      at.beat === 'awards' ||
      at.beat === 'results'
    ) {
      return { kind: 'finale', beat: at.beat, endsAt: at.endsAt };
    }
  }

  const round = game.round;
  if (round?.closedAt === null) {
    if (round.no < firstRoundNo) return { kind: 'late', firstRoundNo, total };
    const at = beatAt(game.pacing, timing, { ...round, roundNo: round.no }, now);
    if (
      at.beat === 'waiting' ||
      at.beat === 'intro' ||
      at.beat === 'question' ||
      at.beat === 'timesUp'
    ) {
      return { kind: 'round', beat: at.beat, round, endsAt: at.endsAt };
    }
  }
  // Between a close and the snapshot that follows it: hold the last screen's place.
  return game.status === 'playing' && round
    ? { kind: 'round', beat: 'timesUp', round, endsAt: null }
    : RESULTS;
}

/** Rows shown before the leaderboard pins your row under the top 5 (design guide §13.10). */
export const BOARD_FULL_UP_TO = 8;
const BOARD_TOP = 5;

export type BoardRow<T> = { kind: 'row'; entry: T } | { kind: 'gap' };

/** Everyone up to 8 players; past that the top 5, a gap, then your row. */
export function boardRows<T extends { playerId: string }>(
  standings: readonly T[],
  meId: string,
): BoardRow<T>[] {
  const rows = standings.map((entry): BoardRow<T> => ({ kind: 'row', entry }));
  if (standings.length <= BOARD_FULL_UP_TO) return rows;
  const top = rows.slice(0, BOARD_TOP);
  const mine = standings.findIndex((s) => s.playerId === meId);
  if (mine < BOARD_TOP) return top;
  const entry = standings[mine];
  return entry ? [...top, { kind: 'gap' }, { kind: 'row', entry }] : top;
}
