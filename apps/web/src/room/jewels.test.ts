import type { RoundResult } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import { markFor, roomJewels } from './jewels';

const ME = '00000000-0000-4000-8000-000000000001';

function result(no: number, mine?: { correct: boolean; speedPoints: number }): RoundResult {
  return {
    roundId: '00000000-0000-4000-8000-0000000000aa',
    no,
    correctChoice: 0,
    explanation: '',
    counts: [1, 0, 0, 0],
    gotIt: 1,
    players: mine ? [{ playerId: ME, points: 0, streakPoints: 0, streak: 0, ...mine }] : [],
    moment: null,
    next: { introAt: 0 },
  };
}

describe('markFor', () => {
  it('reads right, fast and wrong from this player’s result', () => {
    expect(markFor(result(1, { correct: true, speedPoints: 500 }), ME, 20_000, 1)).toBe('fast');
    expect(markFor(result(1, { correct: true, speedPoints: 100 }), ME, 20_000, 1)).toBe('right');
    expect(markFor(result(1, { correct: false, speedPoints: 0 }), ME, 20_000, 1)).toBe('wrong');
  });

  it('crosses out a round played but not answered, and skips one before joining', () => {
    expect(markFor(result(3), ME, 20_000, 2)).toBe('wrong');
    expect(markFor(result(1), ME, 20_000, 2)).toBeNull();
    expect(markFor(result(1), ME, 20_000, null)).toBeNull();
  });
});

describe('roomJewels', () => {
  it('shows the seen rounds, the current one, and empty ones after', () => {
    expect(roomJewels({ 1: 'fast', 2: 'wrong' }, 5, 3)).toEqual([
      'fast',
      'wrong',
      'current',
      'empty',
      'empty',
    ]);
  });

  it('leaves a round it never saw empty rather than guess', () => {
    expect(roomJewels({ 2: 'right' }, 3, null)).toEqual(['empty', 'right', 'empty']);
  });
});
