import type { GamePace, GameSettings, Pacing, Ruleset } from '@quizcrown/contracts';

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
  if (settings.pace !== undefined && !ruleset.paces) {
    throw new RangeError(`${ruleset.id}@v${String(ruleset.version)} offers no choice of pace`);
  }
}

/** The pace a game plays at: the host's pick, or the ruleset's default (ADR-0034). */
export function pacingFor(
  ruleset: Readonly<Ruleset>,
  pace: GamePace | undefined,
): Readonly<Pacing> {
  if (pace === undefined || !ruleset.paces) return ruleset.pacing;
  return ruleset.paces[pace];
}
