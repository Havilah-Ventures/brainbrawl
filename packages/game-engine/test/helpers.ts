import type { GameSettings } from '@brainbrawl/contracts';
import { newPlayerState, type PlayerState } from '../src';

export const settings = (change: Partial<GameSettings> = {}): GameSettings => ({
  categories: ['general'],
  difficulty: 'mixed',
  questionCount: 10,
  timeLimitMs: 20_000,
  familyFriendly: true,
  ...change,
});

/** Players p1…pN in join order, at the start of a game. */
export const players = (n: number): PlayerState[] =>
  Array.from({ length: n }, (_, i) => newPlayerState(`p${String(i + 1)}`));

export const state = (playerId: string, change: Partial<PlayerState> = {}): PlayerState => ({
  ...newPlayerState(playerId),
  ...change,
});

/** Round n of a 20 s game, revealed at a fixed time. Right answer in slot 2 (C). */
export const round = (roundNo = 1, timeLimitMs = 20_000) => ({
  roundNo,
  revealedAt: 1_000_000,
  endsAt: 1_000_000 + timeLimitMs,
  timeLimitMs,
  correctChoice: 2,
});
