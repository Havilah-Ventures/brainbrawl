import type { GamePace, GameSettings, Pacing, RoundType, Ruleset } from '@quizcrown/contracts';
import { assertTeams } from './teams';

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
  const name = `${ruleset.id}@v${String(ruleset.version)}`;
  if (settings.roundTypes?.some((t) => t !== 'choice') && !ruleset.rounds) {
    throw new RangeError(`${name} offers four answers only`);
  }
  if (settings.surprises && !ruleset.surprises) throw new RangeError(`${name} has no surprises`);
  if (settings.teams) assertTeams(ruleset, settings.teams);
}

/**
 * A round's time limit (ADR-0037): the host's, plus the ruleset's extra time for a picture, or
 * the clip's length for a sound, so a slow network or listening never costs the answer.
 */
export function timeLimitFor(
  ruleset: Readonly<Ruleset>,
  baseMs: number,
  question: { type?: RoundType; clipMs?: number },
): number {
  if (!(baseMs > 0)) throw new RangeError('baseMs must be positive');
  const type = question.type ?? 'choice';
  if (type === 'picture') return baseMs + (ruleset.rounds?.pictureExtraMs ?? 0);
  if (type === 'sound') {
    const clip = question.clipMs ?? 0;
    if (!Number.isInteger(clip) || clip < 0) throw new RangeError('clipMs must be a whole number');
    return baseMs + clip;
  }
  return baseMs;
}

/** The pace a game plays at: the host's pick, or the ruleset's default (ADR-0034). */
export function pacingFor(
  ruleset: Readonly<Ruleset>,
  pace: GamePace | undefined,
): Readonly<Pacing> {
  if (pace === undefined || !ruleset.paces) return ruleset.pacing;
  return ruleset.paces[pace];
}
