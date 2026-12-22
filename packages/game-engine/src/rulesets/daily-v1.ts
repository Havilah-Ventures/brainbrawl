import type { DailyRuleset } from '@quizcrown/contracts';
import { deepFreeze } from '../freeze';

/**
 * `daily@v1`: the Daily's rules from ADR-0024, with the thresholds of the design guide (§16) and
 * ADR-0025. Points come from `classic@v1`, so a Daily answer scores exactly as a room answer.
 *
 * Once the Daily ships, this object is frozen forever. Any change is a new version (`daily@v2`).
 */
export const dailyV1: Readonly<DailyRuleset> = deepFreeze({
  id: 'daily',
  version: 1,
  scoring: { id: 'classic', version: 1 },
  questionCount: 7,
  curve: { easy: 2, medium: 3, hard: 2 },
  timeLimitMs: 20_000,
  fastMs: 5_000,
  freezesPerWeek: 1,
  catchUpDays: 1,
  statsMinAnswers: 50,
  onlyMaxShare: 0.35,
  playerCountMin: 500,
  learnedCount: 3,
  mixCategoryMax: 2,
  scheduleAheadDays: 14,
} satisfies DailyRuleset);
