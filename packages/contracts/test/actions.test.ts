import { describe, expect, it } from 'vitest';
import {
  CloseRoundInput,
  CommandError,
  CreateRoomInput,
  JoinRoomInput,
  RemovePlayerInput,
  SubmitAnswerInput,
  SubmitFeedbackInput,
} from '../src';

const settings = {
  categories: ['general'],
  difficulty: 'mixed',
  questionCount: 10,
  timeLimitMs: 20_000,
  familyFriendly: true,
};
const avatar = { kind: 'preset', presetId: 'bolt' };

describe('command inputs', () => {
  it('accepts what the screens send', () => {
    expect(CreateRoomInput.safeParse({ settings, nickname: 'Sam', avatar }).success).toBe(true);
    expect(JoinRoomInput.safeParse({ code: 'k7r x4m', nickname: 'Sam', avatar }).success).toBe(
      true,
    );
  });

  it('rejects extra fields, so a caller cannot slip in a user id', () => {
    expect(
      JoinRoomInput.safeParse({ code: 'K7RX4M', nickname: 'Sam', avatar, userId: 'x' }).success,
    ).toBe(false);
  });

  it('rejects oversized text and unknown avatars', () => {
    expect(
      JoinRoomInput.safeParse({ code: 'K7RX4M', nickname: 'x'.repeat(65), avatar }).success,
    ).toBe(false);
    expect(
      JoinRoomInput.safeParse({
        code: 'K7RX4M',
        nickname: 'Sam',
        avatar: { kind: 'upload', url: 'x' },
      }).success,
    ).toBe(false);
  });

  it('needs real ids', () => {
    expect(RemovePlayerInput.safeParse({ roomId: 'room', playerId: 'player' }).success).toBe(false);
  });
});

describe('CommandError', () => {
  it('is a copy key or stale, nothing else', () => {
    expect(CommandError.options.every((code) => code === 'stale' || code.includes('.'))).toBe(true);
    expect(CommandError.safeParse('not_host').success).toBe(false);
  });
});

describe('game inputs', () => {
  const roundId = '9f1c2c55-3d2a-4c1e-8a57-0b6f6d3f9e11';

  it('accepts an answer slot from 0 to 3, and nothing else', () => {
    expect(SubmitAnswerInput.safeParse({ roundId, choice: 0 }).success).toBe(true);
    expect(SubmitAnswerInput.safeParse({ roundId, choice: 3 }).success).toBe(true);
    expect(SubmitAnswerInput.safeParse({ roundId, choice: 4 }).success).toBe(false);
    expect(SubmitAnswerInput.safeParse({ roundId, choice: 1.5 }).success).toBe(false);
    // No client time, ever: the server stamps the answer (ADR-0004).
    expect(SubmitAnswerInput.safeParse({ roundId, choice: 1, at: 123 }).success).toBe(false);
  });

  it('takes only a round id to close a round', () => {
    expect(CloseRoundInput.safeParse({ roundId }).success).toBe(true);
    expect(CloseRoundInput.safeParse({ roundId: 'r1' }).success).toBe(false);
  });

  it('takes a rating from 1 to 5, a yes or no, and an optional moment', () => {
    const gameId = roundId;
    const parse = (input: object) => SubmitFeedbackInput.safeParse({ gameId, ...input });
    expect(parse({ fun: 5, playAgain: true }).data).toEqual({
      gameId,
      fun: 5,
      playAgain: true,
      moment: null,
    });
    expect(parse({ fun: 1, playAgain: false, moment: '  The tie!  ' }).data?.moment).toBe(
      'The tie!',
    );
    expect(parse({ fun: 3, playAgain: true, moment: '   ' }).data?.moment).toBeNull();
    expect(parse({ fun: 3, playAgain: true, moment: 'x'.repeat(281) }).success).toBe(false);
    expect(parse({ fun: 0, playAgain: true }).success).toBe(false);
    expect(parse({ fun: 6, playAgain: true }).success).toBe(false);
    expect(parse({ fun: 4 }).success).toBe(false);
    expect(parse({ fun: 4, playAgain: true, playerId: gameId }).success).toBe(false);
  });
});
