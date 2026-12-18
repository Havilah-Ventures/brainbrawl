import 'server-only';
import type { GameSettings, Pacing } from '@brainbrawl/contracts';
import { CURRENT_RULESET } from './commands/context';

/** What Host setup may offer, from the current ruleset (presets only, ADR-0005). */
export interface SettingsOptions {
  questionCounts: number[];
  timeLimitsMs: number[];
  defaults: GameSettings;
  pacing: Pacing;
}

/**
 * Plain data for the screens, so the engine itself stays on the server. Defaults follow the
 * design guide §13.4: General Knowledge, Mixed, the ruleset's count and time, family-friendly on.
 */
export function settingsOptions(): SettingsOptions {
  const { game, pacing } = CURRENT_RULESET;
  return {
    questionCounts: [...game.questionCounts],
    timeLimitsMs: [...game.timeLimitsMs],
    defaults: {
      categories: ['general'],
      difficulty: 'mixed',
      questionCount: game.defaultQuestionCount,
      timeLimitMs: game.defaultTimeLimitMs,
      familyFriendly: true,
    },
    pacing: { ...pacing },
  };
}
