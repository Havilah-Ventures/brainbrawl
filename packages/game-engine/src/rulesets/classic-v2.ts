import type { Pacing, Ruleset } from '@quizcrown/contracts';
import { deepFreeze } from '../freeze';
import { classicV1 } from './classic-v1';

/** Quick: about 7 s of fixed screens a question, down from 13 s (ADR-0034). */
const quick: Pacing = {
  introMs: 1_500,
  revealMs: 3_500,
  boardMs: 2_000,
  podiumMs: 6_000,
  awardMs: 1_500,
  closeFallbackMs: 1_500,
  nextMinMs: 1_000,
};

/** Relaxed: `classic@v1`'s pace, for young readers and anyone who reads every explanation. */
const relaxed: Pacing = { ...classicV1.pacing, nextMinMs: 1_000 };

/**
 * `classic@v2` (ADR-0034): exactly `classic@v1`'s points, ranking, awards and moments, with a
 * pace the host picks and a host Next button. Frozen forever; a change is a new version.
 */
export const classicV2: Readonly<Ruleset> = deepFreeze({
  id: 'classic',
  version: 2,
  game: {
    questionCounts: [...classicV1.game.questionCounts],
    defaultQuestionCount: classicV1.game.defaultQuestionCount,
    timeLimitsMs: [...classicV1.game.timeLimitsMs],
    defaultTimeLimitMs: classicV1.game.defaultTimeLimitMs,
  },
  scoring: { ...classicV1.scoring },
  pacing: quick,
  paces: { quick, relaxed },
  awards: { ...classicV1.awards },
  moments: { ...classicV1.moments },
} satisfies Ruleset);
