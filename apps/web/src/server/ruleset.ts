import 'server-only';
import type { GamePace, GameSettings, Pacing, SceneId } from '@quizcrown/contracts';
import { dailyV1 } from '@quizcrown/game-engine';
import { scenesEnabled } from '@/env';
import { READY_SCENES } from '@/lib/scenes';
import { currentRuleset } from './commands/context';

/** What Host setup may offer, from the current ruleset (presets only, ADR-0005). */
export interface SettingsOptions {
  questionCounts: number[];
  timeLimitsMs: number[];
  defaults: GameSettings;
  pacing: Pacing;
  /** The paces a host may pick (ADR-0034), each with its timings for the estimate. */
  paces: Record<GamePace, Pacing>;
  /** The world card's thresholds, for a solo reveal (ADR-0025, ADR-0031). */
  world: { statsMinAnswers: number; onlyMaxShare: number };
  /** The scenes a host may pick (ADR-0044): none while the SCENES switch is off. */
  scenes: SceneId[];
}

/**
 * Plain data for the screens, so the engine itself stays on the server. Defaults follow the
 * design guide §13.4: General Knowledge, Mixed, the ruleset's count and time, family-friendly on.
 */
export function settingsOptions(): SettingsOptions {
  const { game, pacing, paces } = currentRuleset();
  const scenes = scenesEnabled() ? [...READY_SCENES] : [];
  return {
    questionCounts: [...game.questionCounts],
    timeLimitsMs: [...game.timeLimitsMs],
    defaults: {
      categories: ['general'],
      difficulty: 'mixed',
      questionCount: game.defaultQuestionCount,
      timeLimitMs: game.defaultTimeLimitMs,
      familyFriendly: true,
      pace: 'quick',
      ...(scenes.length > 0 ? { scene: 'crownRoom' as const } : {}),
    },
    pacing: { ...pacing },
    paces: { quick: { ...(paces?.quick ?? pacing) }, relaxed: { ...(paces?.relaxed ?? pacing) } },
    world: { statsMinAnswers: dailyV1.statsMinAnswers, onlyMaxShare: dailyV1.onlyMaxShare },
    scenes,
  };
}
