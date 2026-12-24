import type { Ruleset } from '@quizcrown/contracts';
import { deepFreeze } from '../freeze';
import { classicV2 } from './classic-v2';

/**
 * `classic@v3` (ADR-0037): exactly `classic@v2`'s points and pace for four-answer questions,
 * plus new round types, surprises, teams and more awards. Frozen forever; a change is a new
 * version.
 *
 * - True or false, picture and sound score as four answers; closest number by `closest@v1`.
 * - Per 10 questions: up to 2 true or false, 1 closest number, 1 picture and 1 sound.
 * - Double points: one in games of up to 10 questions, two in 15 or 20; the Crown Round is the
 *   last question. Each worth double.
 * - At least 3 awards in a game of 2 or more, up to 5. Photo Finish needs second place within
 *   1,000 points of first (less than one right answer); Bold Guess needs 3 players in the round.
 */
export const classicV3: Readonly<Ruleset> = deepFreeze({
  id: 'classic',
  version: 3,
  game: {
    questionCounts: [...classicV2.game.questionCounts],
    defaultQuestionCount: classicV2.game.defaultQuestionCount,
    timeLimitsMs: [...classicV2.game.timeLimitsMs],
    defaultTimeLimitMs: classicV2.game.defaultTimeLimitMs,
  },
  scoring: { ...classicV2.scoring },
  pacing: { ...classicV2.pacing },
  paces: {
    quick: { ...classicV2.pacing },
    relaxed: { ...(classicV2.paces?.relaxed ?? classicV2.pacing) },
  },
  awards: {
    ...classicV2.awards,
    minAwards: 3,
    maxAwards: 5,
    photoFinishMaxGap: 1_000,
    boldMinPlayers: 3,
  },
  moments: { ...classicV2.moments },
  rounds: {
    perTen: { trueFalse: 2, closest: 1, picture: 1, sound: 1 },
    pictureExtraMs: 5_000,
  },
  closest: { basePoints: 1_000, exactBonus: 500, zeroAtPercent: 50 },
  surprises: {
    multiplier: 2,
    doubles: [
      { maxQuestions: 10, count: 1 },
      { maxQuestions: 20, count: 2 },
    ],
  },
  teams: { min: 2, max: 4 },
} satisfies Ruleset);
