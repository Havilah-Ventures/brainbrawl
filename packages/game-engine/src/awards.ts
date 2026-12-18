import type { Award, Ruleset } from '@brainbrawl/contracts';
import { compareIds } from './compare';
import type { PlayerState } from './player-state';

/**
 * End-of-game awards (design guide §12 and §14), in display order. An award whose rule nobody
 * meets is left out; one player can win several. When an award's own measure ties, it goes to
 * the better final rank, then the lower player id.
 *
 * - Brainiac: the winner (rank 1), with more than 0 points.
 * - Speed Demon: lowest mean `t` on correct answers, with at least `speedDemonMinCorrect` correct.
 * - Comeback King: biggest rank gain from halftime to the end, at least `comebackMinGain` places.
 * - Unlucky Genius: most correct answers outside the top 3, in games of at least
 *   `unluckyMinPlayers`; tie-break lower total `t` on correct answers. Needs at least 1 correct.
 */
export function computeAwards(
  ruleset: Readonly<Ruleset>,
  players: readonly PlayerState[],
): Award[] {
  const rules = ruleset.awards;
  const awards: Award[] = [];

  const brainiac = pick(
    players.filter((p) => p.rank === 1 && p.score > 0),
    () => 0,
  );
  if (brainiac)
    awards.push({ kind: 'brainiac', playerId: brainiac.playerId, score: brainiac.score });

  const speed = pick(
    players.filter((p) => p.correctCount >= rules.speedDemonMinCorrect),
    (a, b) => a.correctTMs / a.correctCount - b.correctTMs / b.correctCount,
  );
  if (speed) {
    awards.push({
      kind: 'speed',
      playerId: speed.playerId,
      avgTMs: Math.round(speed.correctTMs / speed.correctCount),
    });
  }

  const comeback = players
    .flatMap((p) =>
      p.halftimeRank === null ? [] : [{ p, from: p.halftimeRank, gain: p.halftimeRank - p.rank }],
    )
    .filter((c) => c.gain >= rules.comebackMinGain)
    .sort(
      (a, b) => b.gain - a.gain || a.p.rank - b.p.rank || compareIds(a.p.playerId, b.p.playerId),
    )[0];
  if (comeback) {
    awards.push({
      kind: 'comeback',
      playerId: comeback.p.playerId,
      from: comeback.from,
      to: comeback.p.rank,
    });
  }

  if (players.length >= rules.unluckyMinPlayers) {
    const unlucky = pick(
      players.filter((p) => p.rank > 3 && p.correctCount > 0),
      (a, b) => b.correctCount - a.correctCount || a.correctTMs - b.correctTMs,
    );
    if (unlucky) {
      awards.push({
        kind: 'unlucky',
        playerId: unlucky.playerId,
        correct: unlucky.correctCount,
        place: unlucky.rank,
      });
    }
  }

  return awards;
}

function pick(
  players: PlayerState[],
  compare: (a: PlayerState, b: PlayerState) => number,
): PlayerState | undefined {
  return players.sort(
    (a, b) => compare(a, b) || a.rank - b.rank || compareIds(a.playerId, b.playerId),
  )[0];
}
