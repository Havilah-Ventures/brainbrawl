import { RoomSnapshot } from '@brainbrawl/contracts';
import { describe, expect, it } from 'vitest';
import { shareCardContent } from './share-card';

const ROOM = '0b5b8d8e-8b1e-4c5e-9a43-3f1b8d4c2a10';
const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const BRAWLERS = ['mango', 'hoot', 'taro', 'blip', 'fizz', 'bolt'] as const;
const NAMES = ['Zara', 'Ama', 'Dad', 'Yaw', 'Kofi', 'Esi'];

interface Options {
  me?: number;
  ranks?: number[];
  scores?: number[];
  categories?: string[];
  status?: 'playing' | 'finished';
}

/** Players 1..n with the given ranks and scores; player `me` is the sharer. */
function snapshot({
  me = 2,
  ranks = [1, 2, 3, 4, 5, 6],
  scores = [14_210, 12_480, 11_905, 10_330, 9000, 8000],
  categories = ['general', 'music', 'geography'],
  status = 'finished',
}: Options = {}) {
  const players = ranks.map((_, i) => ({
    id: id(i + 1),
    nickname: NAMES[i],
    avatar: { kind: 'preset', presetId: BRAWLERS[i] },
    status: 'active',
    connected: true,
  }));
  return RoomSnapshot.parse({
    v: 1,
    stateVersion: 9,
    serverNow: 0,
    room: {
      id: ROOM,
      code: 'K7RX4M',
      status: 'results',
      hostPlayerId: id(1),
      // The room's settings have moved on (a rematch was set up); the card follows the game.
      settings: {
        categories: ['sports'],
        difficulty: 'mixed',
        questionCount: 15,
        timeLimitMs: 20_000,
        familyFriendly: true,
      },
    },
    me: { playerId: id(me), isHost: me === 1, inGame: true, firstRoundNo: 1 },
    players,
    game: {
      id: ROOM,
      seq: 1,
      questionCount: 10,
      categories,
      pacing: {
        introMs: 3000,
        revealMs: 5000,
        boardMs: 5000,
        podiumMs: 6000,
        awardMs: 1500,
        closeFallbackMs: 1500,
      },
      status,
      round: null,
      result: null,
      standings: ranks.map((rank, i) => ({
        playerId: id(i + 1),
        rank,
        prevRank: rank,
        score: scores[i],
        streak: 0,
        rightAnswers: 0,
        bestStreak: 0,
      })),
      final: status === 'finished' ? { awards: [] } : null,
      rematchVotes: [],
    },
  });
}

describe('shareCardContent', () => {
  it('shows the champion, the top 4 with the sharer ringed, and what was played', () => {
    const card = shareCardContent(snapshot());
    expect(card?.championLabel).toBe('Champion');
    expect(card?.champions).toEqual([{ nickname: 'Zara', brawler: 'mango' }]);
    expect(card?.championPoints).toBe('14,210 pts');
    expect(card?.rows.map((r) => [r.rank, r.nickname, r.score, r.isMe])).toEqual([
      [1, 'Zara', '14,210', false],
      [2, 'Ama', '12,480', true],
      [3, 'Dad', '11,905', false],
      [4, 'Yaw', '10,330', false],
    ]);
    expect(card?.details).toEqual({
      full: '10 questions · General Knowledge, Music, Geography',
      short: '10 questions · 3 categories',
    });
    expect(card?.tagline).toBe('KNOW MORE. WIN THE CROWN.');
    expect(card?.fileName).toBe('quiz-crown-results.png');
  });

  it("adds the sharer's own row after the top 4 when they placed lower", () => {
    const card = shareCardContent(snapshot({ me: 6 }));
    expect(card?.rows.map((r) => [r.rank, r.isMe])).toEqual([
      [1, false],
      [2, false],
      [3, false],
      [4, false],
      [6, true],
    ]);
  });

  it('names every champion in a tie', () => {
    const card = shareCardContent(
      snapshot({ ranks: [1, 1, 3], scores: [9000, 9000, 4000], me: 3 }),
    );
    expect(card?.championLabel).toBe('Champions');
    expect(card?.champions.map((c) => c.nickname)).toEqual(['Zara', 'Ama']);
    expect(card?.rows).toHaveLength(3);
  });

  it('names a single category in the short form too', () => {
    const card = shareCardContent(snapshot({ categories: ['fun-weird'] }));
    expect(card?.details).toEqual({
      full: '10 questions · Fun & Weird',
      short: '10 questions · Fun & Weird',
    });
  });

  it('describes the card for screen readers', () => {
    const card = shareCardContent(snapshot({ ranks: [1, 2], scores: [900, 800] }));
    expect(card?.alt).toBe('Result card. 1st: Zara, 900 points; 2nd: Ama, 800 points');
  });

  it('has nothing to share before the game finishes', () => {
    expect(shareCardContent(snapshot({ status: 'playing' }))).toBeNull();
  });
});
