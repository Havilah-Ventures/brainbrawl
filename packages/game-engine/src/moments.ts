import type { Moment, Ruleset } from '@brainbrawl/contracts';
import { compareIds } from './compare';
import type { PlayerState } from './player-state';

/**
 * The one leaderboard banner for a round (design guide §10), in priority order:
 * everyone correct → biggest climb (≥ climbMinPlaces) → longest active streak (≥ streakMin) → none.
 * Ties go to the better-ranked player, then the lower player id, so the pick is deterministic.
 *
 * `players` are the states after the round, with `prevRank` set to the rank before it.
 */
export function pickMoment(
  ruleset: Readonly<Ruleset>,
  input: { allCorrect: boolean; players: readonly PlayerState[] },
): Moment | null {
  if (input.allCorrect) return { kind: 'allCorrect' };

  const climber = best(
    input.players
      .flatMap((p) => (p.prevRank === null ? [] : [{ p, value: p.prevRank - p.rank }]))
      .filter(({ value }) => value >= ruleset.moments.climbMinPlaces),
  );
  if (climber) return { kind: 'climb', playerId: climber.p.playerId, places: climber.value };

  const streaker = best(
    input.players
      .map((p) => ({ p, value: p.streak }))
      .filter(({ value }) => value >= ruleset.moments.streakMin),
  );
  if (streaker) return { kind: 'streak', playerId: streaker.p.playerId, streak: streaker.value };

  return null;
}

function best<T extends { p: PlayerState; value: number }>(entries: T[]): T | undefined {
  return entries.sort(
    (a, b) => b.value - a.value || a.p.rank - b.p.rank || compareIds(a.p.playerId, b.p.playerId),
  )[0];
}
