import type { GameSettings, Ruleset } from '@brainbrawl/contracts';

/** The settings must be ones the ruleset offers (contracts checks the shape, this checks the values). */
export function assertSettings(ruleset: Readonly<Ruleset>, settings: GameSettings): void {
  if (!ruleset.game.questionCounts.includes(settings.questionCount)) {
    throw new RangeError(
      `${String(settings.questionCount)} questions isn't offered by ${ruleset.id}@v${String(ruleset.version)}`,
    );
  }
  if (!ruleset.game.timeLimitsMs.includes(settings.timeLimitMs)) {
    throw new RangeError(
      `A ${String(settings.timeLimitMs)} ms time limit isn't offered by ${ruleset.id}@v${String(ruleset.version)}`,
    );
  }
}
