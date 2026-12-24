import { describe, expect, it } from 'vitest';
import { RoomSnapshot, RoundResult, RoundView } from '../src';

const id = '9f1c2c55-3d2a-4c1e-8a57-0b6f6d3f9e11';
const round = {
  id,
  no: 1,
  introAt: 1000,
  revealedAt: 4000,
  endsAt: 24_000,
  closedAt: null,
  timeLimitMs: 20_000,
  question: {
    text: 'What is the largest ocean?',
    options: ['A', 'B', 'C', 'D'],
    categoryId: 'geography',
    difficulty: 'easy',
  },
  answered: 1,
  eligible: 3,
  myChoice: null,
};

describe('RoundView', () => {
  it('accepts an open round', () => {
    expect(RoundView.safeParse(round).success).toBe(true);
  });

  it('rejects an open round that carries the answer key', () => {
    expect(RoundView.safeParse({ ...round, correctChoice: 2 }).success).toBe(false);
    expect(
      RoundView.safeParse({ ...round, question: { ...round.question, correctIndex: 0 } }).success,
    ).toBe(false);
  });

  it('rejects a fifth option', () => {
    expect(
      RoundView.safeParse({
        ...round,
        question: { ...round.question, options: ['A', 'B', 'C', 'D', 'E'] },
      }).success,
    ).toBe(false);
  });
});

describe('RoundResult', () => {
  const result = {
    roundId: id,
    no: 1,
    correctChoice: 2,
    explanation: 'The Pacific.',
    counts: [0, 1, 2, 0],
    gotIt: 2,
    players: [
      { playerId: id, correct: true, points: 1500, speedPoints: 500, streakPoints: 0, streak: 1 },
    ],
    moment: null,
    next: { introAt: 30_000 },
  };

  it('accepts a closed round', () => {
    expect(RoundResult.safeParse(result).success).toBe(true);
  });

  it("never carries another player's choice", () => {
    expect(
      RoundResult.safeParse({ ...result, players: [{ ...result.players[0], choice: 1 }] }).success,
    ).toBe(false);
  });
});

describe('RoomSnapshot room', () => {
  const room = {
    id,
    code: 'TVR2MN',
    status: 'lobby',
    hostPlayerId: id,
    settings: {
      categories: ['general'],
      difficulty: 'mixed',
      questionCount: 5,
      timeLimitMs: 20_000,
      familyFriendly: true,
    },
    solo: false,
  };
  const Room = RoomSnapshot.shape.room;

  it('carries a paired screen (ADR-0035)', () => {
    expect(Room.safeParse({ ...room, screen: { ids: [id], buttonsOnly: true } }).success).toBe(
      true,
    );
  });

  it('never more than 2 screens, nor an empty list', () => {
    expect(
      Room.safeParse({ ...room, screen: { ids: [id, id, id], buttonsOnly: false } }).success,
    ).toBe(false);
    expect(Room.safeParse({ ...room, screen: { ids: [], buttonsOnly: false } }).success).toBe(
      false,
    );
  });
});
