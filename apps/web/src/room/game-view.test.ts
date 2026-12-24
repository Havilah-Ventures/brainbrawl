import { ROOM_EVENTS, RoomSnapshot } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import { applyRoundClosed } from './decide';
import { boardRows, stageAt } from './game-view';

const ROOM = '0b5b8d8e-8b1e-4c5e-9a43-3f1b8d4c2a10';
const ADA = '11111111-1111-4111-8111-111111111111';
const R1 = 'aaaaaaaa-1111-4111-8111-111111111111';
const R2 = 'aaaaaaaa-2222-4222-8222-222222222222';
const pacing = {
  introMs: 3000,
  revealMs: 5000,
  boardMs: 5000,
  podiumMs: 6000,
  awardMs: 1500,
  closeFallbackMs: 1500,
};

function round(id: string, no: number, introAt: number, closedAt: number | null = null) {
  return {
    id,
    no,
    introAt,
    revealedAt: introAt + 3000,
    endsAt: introAt + 23_000,
    closedAt,
    timeLimitMs: 20_000,
    question: null,
    answered: 0,
    eligible: 2,
    myChoice: null,
  };
}

function result(no: number, next: { introAt: number } | { finishedAt: number }) {
  return {
    roundId: R1,
    no,
    correctChoice: 2,
    explanation: 'Because.',
    counts: [0, 0, 2, 0],
    gotIt: 2,
    players: [
      { playerId: ADA, correct: true, points: 1300, speedPoints: 300, streakPoints: 0, streak: 1 },
    ],
    moment: null,
    next,
  };
}

function snapshot(
  game: {
    round: ReturnType<typeof round> | null;
    result: ReturnType<typeof result> | null;
    status?: string;
  },
  me: { inGame?: boolean; firstRoundNo?: number | null } = {},
  roomStatus = 'playing',
) {
  return RoomSnapshot.parse({
    v: 1,
    stateVersion: 5,
    serverNow: 0,
    room: {
      id: ROOM,
      code: 'K7RX4M',
      status: roomStatus,
      hostPlayerId: ADA,
      settings: {
        categories: ['general'],
        difficulty: 'mixed',
        questionCount: 2,
        timeLimitMs: 20_000,
        familyFriendly: true,
      },
    },
    me: {
      playerId: ADA,
      isHost: true,
      inGame: me.inGame ?? true,
      firstRoundNo: me.firstRoundNo ?? 1,
    },
    players: [
      {
        id: ADA,
        nickname: 'Ada',
        avatar: { kind: 'preset', presetId: 'bolt' },
        status: 'active',
        connected: true,
      },
    ],
    game: {
      id: ROOM,
      seq: 1,
      questionCount: 2,
      categories: ['general'],
      pacing,
      status: game.status ?? 'playing',
      round: game.round,
      result: game.result,
      standings: [],
      final: game.status === 'finished' ? { awards: [] } : null,
      rematchVotes: [],
    },
  });
}

describe('stageAt', () => {
  it('shows the lobby when no game is running', () => {
    const lobby = RoomSnapshot.parse({ ...snapshot({ round: null, result: null }), game: null });
    expect(stageAt(lobby, 0).kind).toBe('lobby');
  });

  it('walks round 1 through intro, question and time up', () => {
    const s = snapshot({ round: round(R1, 1, 10_000), result: null });
    expect(stageAt(s, 9000)).toMatchObject({ kind: 'round', beat: 'waiting' });
    expect(stageAt(s, 11_000)).toMatchObject({ kind: 'round', beat: 'intro', endsAt: 13_000 });
    expect(stageAt(s, 14_000)).toMatchObject({ kind: 'round', beat: 'question', endsAt: 33_000 });
    expect(stageAt(s, 34_000)).toMatchObject({ kind: 'round', beat: 'timesUp' });
  });

  it('reveals and ranks a closed round, then moves on at the next intro', () => {
    // Round 1 closed at 30 s; round 2's intro is 30 + 5 + 5 = 40 s.
    const s = snapshot({ round: round(R2, 2, 40_000), result: result(1, { introAt: 40_000 }) });
    expect(stageAt(s, 31_000)).toMatchObject({
      kind: 'result',
      beat: 'reveal',
      endsAt: 35_000,
      nextNo: 2,
    });
    expect(stageAt(s, 36_000)).toMatchObject({ kind: 'result', beat: 'board', endsAt: 40_000 });
    expect(stageAt(s, 41_000)).toMatchObject({ kind: 'round', beat: 'intro' });
  });

  it('goes from the last reveal straight to the podium: no standings to spoil it (ADR-0034)', () => {
    const s = snapshot(
      {
        round: round(R2, 2, 40_000, 60_000),
        result: result(2, { finishedAt: 60_000 }),
        status: 'finished',
      },
      {},
      'results',
    );
    expect(stageAt(s, 61_000)).toMatchObject({ kind: 'result', beat: 'reveal', nextNo: null });
    // No awards: the podium (6 s) right after the reveal, then the results, which stay.
    expect(stageAt(s, 65_000)).toEqual({ kind: 'finale', beat: 'podium', endsAt: 71_000 });
    expect(stageAt(s, 72_000)).toEqual({ kind: 'finale', beat: 'results', endsAt: null });
  });

  it('shows the crown moment before the podium in a crown match that counts (ADR-0043, C9)', () => {
    const s = snapshot(
      {
        round: round(R2, 2, 40_000, 60_000),
        result: result(2, { finishedAt: 60_000 }),
        status: 'finished',
      },
      {},
      'results',
    );
    const crown = { crewName: 'Okafors', members: [], holderPlayerId: null, counts: true };
    const crowned = { ...s, room: { ...s.room, crown } };
    // The last reveal ends at 65 000: the crown first, then the podium, so nothing spoils it.
    expect(stageAt(crowned, 65_000)).toEqual({ kind: 'finale', beat: 'crown', endsAt: 73_000 });
    expect(stageAt(crowned, 73_000)).toEqual({ kind: 'finale', beat: 'podium', endsAt: 79_000 });
    expect(stageAt(crowned, 79_000)).toEqual({ kind: 'finale', beat: 'results', endsAt: null });
    // Past the day's limit, a crown room's game plays as an ordinary one.
    const resting = { ...s, room: { ...s.room, crown: { ...crown, counts: false } } };
    expect(stageAt(resting, 72_000)).toEqual({ kind: 'finale', beat: 'results', endsAt: null });
  });

  it('shows one award beat per award between the podium and the results', () => {
    const base = snapshot(
      {
        round: round(R2, 2, 40_000, 60_000),
        result: result(2, { finishedAt: 60_000 }),
        status: 'finished',
      },
      {},
      'results',
    );
    const game = base.game ?? expect.unreachable();
    const s = {
      ...base,
      game: {
        ...game,
        final: {
          awards: [
            { kind: 'brainiac' as const, playerId: ADA, score: 1300 },
            { kind: 'speed' as const, playerId: ADA, avgTMs: 2000 },
          ],
          questions: [],
        },
      },
    };
    // Reveal ends at 65 s, podium at 71 s, two awards at 1.5 s each until 74 s.
    expect(stageAt(s, 72_000)).toEqual({ kind: 'finale', beat: 'awards', endsAt: 74_000 });
    expect(stageAt(s, 74_500)).toEqual({ kind: 'finale', beat: 'results', endsAt: null });
  });

  it('shows the results to a room member who sat this game out', () => {
    const s = snapshot(
      { round: round(R2, 2, 40_000, 60_000), result: null, status: 'finished' },
      { inGame: false },
      'results',
    );
    expect(stageAt(s, 61_000)).toEqual({ kind: 'finale', beat: 'results', endsAt: null });
  });

  it('keeps a late joiner waiting until their first round', () => {
    const s = snapshot({ round: round(R1, 1, 10_000), result: null }, { firstRoundNo: 2 });
    expect(stageAt(s, 14_000)).toEqual({ kind: 'late', firstRoundNo: 2, total: 2 });
  });

  it('tells someone outside the running game they play the next one', () => {
    const s = snapshot(
      { round: round(R1, 1, 10_000), result: null },
      { inGame: false, firstRoundNo: null },
    );
    expect(stageAt(s, 14_000)).toEqual({ kind: 'nextGame' });
  });

  it('shows a big screen, which has no seat, every round of the game (ADR-0035)', () => {
    const s = { ...snapshot({ round: round(R1, 1, 10_000), result: null }), me: null };
    expect(stageAt(s, 14_000)).toMatchObject({ kind: 'round', beat: 'question' });
  });
});

describe('boardRows', () => {
  const standings = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ playerId: `p${String(i + 1)}` }));
  const ids = (rows: ReturnType<typeof boardRows<{ playerId: string }>>) =>
    rows.map((r) => (r.kind === 'gap' ? '…' : r.entry.playerId));

  it('shows everyone up to 8 players', () => {
    expect(ids(boardRows(standings(8), 'p8'))).toHaveLength(8);
  });

  it('pins your row under the top 5 past 8 players', () => {
    expect(ids(boardRows(standings(12), 'p9'))).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', '…', 'p9']);
  });

  it('needs no pinned row when you are in the top 5', () => {
    expect(ids(boardRows(standings(12), 'p3'))).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
  });
});

describe('applyRoundClosed', () => {
  const open = snapshot({ round: round(R1, 1, 10_000), result: null });
  const payload = (stateVersion: number, roundId = R1) =>
    ROOM_EVENTS['round.closed'].parse({
      stateVersion,
      closedAt: 30_000,
      result: { ...result(1, { introAt: 40_000 }), roundId },
      standings: [
        {
          playerId: ADA,
          rank: 1,
          prevRank: null,
          score: 1300,
          streak: 1,
          rightAnswers: 1,
          bestStreak: 1,
        },
      ],
    });

  it('shows the reveal straight from the next state', () => {
    const next = applyRoundClosed(open, payload(6));
    expect(next?.stateVersion).toBe(6);
    expect(next?.game?.standings[0]?.score).toBe(1300);
    if (!next) throw new Error('not applied');
    expect(stageAt(next, 31_000)).toMatchObject({ kind: 'result', beat: 'reveal' });
  });

  it('leaves gaps and other rounds to the snapshot fetch', () => {
    expect(applyRoundClosed(open, payload(7))).toBeNull();
    expect(applyRoundClosed(open, payload(6, R2))).toBeNull();
    expect(applyRoundClosed(null, payload(6))).toBeNull();
  });
});
