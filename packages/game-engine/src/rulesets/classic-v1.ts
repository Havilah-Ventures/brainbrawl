import type { Ruleset } from '@brainbrawl/contracts';
import { deepFreeze } from '../freeze';

/**
 * `classic@v1`: scoring from ADR-0005; pacing, awards and moments from the design guide (§13, §14),
 * completed in docs/tech/05-game-flow.md#classicv1-completed.
 *
 * Once Phase 1 ships, this object is frozen forever. Any change is a new version (`classic@v2`).
 */
export const classicV1: Readonly<Ruleset> = deepFreeze({
  id: 'classic',
  version: 1,
  game: {
    questionCounts: [5, 10, 15, 20],
    defaultQuestionCount: 10,
    timeLimitsMs: [10_000, 15_000, 20_000, 30_000],
    defaultTimeLimitMs: 20_000,
  },
  scoring: {
    basePoints: 1000,
    speedBonusMax: 500,
    speedGraceMs: 250,
    acceptanceGraceMs: 500,
    streakStep: 100,
    streakCap: 500,
  },
  pacing: {
    introMs: 3_000,
    revealMs: 5_000,
    boardMs: 5_000,
    podiumMs: 6_000,
    awardMs: 1_500,
    closeFallbackMs: 1_500,
  },
  awards: {
    speedDemonMinCorrect: 3,
    comebackMinGain: 2,
    unluckyMinPlayers: 4,
  },
  moments: {
    climbMinPlaces: 2,
    streakMin: 3,
  },
} satisfies Ruleset);
