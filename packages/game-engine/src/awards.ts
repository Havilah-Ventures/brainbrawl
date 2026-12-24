import type { Award, Ruleset } from '@quizcrown/contracts';
import { compareIds } from './compare';
import type { PlayerState } from './player-state';

/**
 * End-of-game awards (design guide §12 and §14), in display order. From `classic@v3` the rules
 * of ADR-0037 apply instead (`awardsV3`). An award whose rule nobody
 * meets is left out; one player can win several. When an award's own measure ties, it goes to
 * the better final rank, then the lower player id.
 *
 * - Brainiac: the winner (rank 1), with more than 0 points.
 * - Speed Demon: lowest mean `t` on correct answers, with at least `speedDemonMinCorrect` correct.
 * - Comeback (Comeback King before §22): biggest rank gain from halftime to the end, at least `comebackMinGain` places.
 * - Unlucky Genius: most correct answers outside the top 3, in games of at least
 *   `unluckyMinPlayers`; tie-break lower total `t` on correct answers. Needs at least 1 correct.
 */
export function computeAwards(
  ruleset: Readonly<Ruleset>,
  players: readonly PlayerState[],
  /** The game's question count: `classic@v3` needs it for Steady Hand. */
  questionCount = 0,
): Award[] {
  if (ruleset.awards.minAwards !== undefined) return awardsV3(ruleset, players, questionCount);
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

/** One award and everyone who truly earns it, best first. */
interface Candidates {
  award: (p: PlayerState) => Award;
  players: PlayerState[];
}

/**
 * `classic@v3` awards (ADR-0037, design guide §22 R10). Every award has a rule, and only players
 * who meet it are candidates; a superlative's candidates are the players tied for it.
 *
 * - At least `minAwards` in a game of 2 or more, up to `maxAwards`, in this order of priority:
 *   Brainiac, Speed Demon, Comeback, Photo Finish, Lightning, Bold Guess, Late Bloomer, Unlucky
 *   Genius, Steady Hand.
 * - First pass: each award goes to its best candidate who has no award yet, so awards spread
 *   across the room. Second pass, only while there are fewer than `minAwards`: awards still
 *   ungiven go to their best candidate, even one who already has an award.
 * - Shown in priority order. A tie goes to the better final rank, then the lower player id.
 */
function awardsV3(
  ruleset: Readonly<Ruleset>,
  players: readonly PlayerState[],
  questionCount: number,
): Award[] {
  const rules = ruleset.awards;
  const ranked = (list: PlayerState[], compare: (a: PlayerState, b: PlayerState) => number) =>
    list.sort((a, b) => compare(a, b) || a.rank - b.rank || compareIds(a.playerId, b.playerId));
  /** The players tied for best under `measure` (lower is better), best rank first. */
  const tiedBest = (list: PlayerState[], measure: (p: PlayerState) => number) => {
    if (list.length === 0) return [];
    const best = Math.min(...list.map(measure));
    return ranked(
      list.filter((p) => measure(p) === best),
      () => 0,
    );
  };
  const first = players.filter((p) => p.rank === 1);
  const topScore = Math.max(0, ...first.map((p) => p.score));
  const played = (p: PlayerState, n: number) => n - p.firstRoundNo + 1;

  const all: Candidates[] = [
    {
      players: tiedBest(
        first.filter((p) => p.score > 0),
        () => 0,
      ),
      award: (p) => ({ kind: 'brainiac', playerId: p.playerId, score: p.score }),
    },
    {
      players: tiedBest(
        players.filter((p) => p.correctCount >= rules.speedDemonMinCorrect),
        (p) => p.correctTMs / p.correctCount,
      ),
      award: (p) => ({
        kind: 'speed',
        playerId: p.playerId,
        avgTMs: Math.round(p.correctTMs / p.correctCount),
      }),
    },
    {
      players: tiedBest(
        players.filter(
          (p) => p.halftimeRank !== null && p.halftimeRank - p.rank >= rules.comebackMinGain,
        ),
        (p) => p.rank - Number(p.halftimeRank),
      ),
      award: (p) => ({
        kind: 'comeback',
        playerId: p.playerId,
        from: Number(p.halftimeRank),
        to: p.rank,
      }),
    },
    {
      players: tiedBest(
        players.filter(
          (p) =>
            p.rank === 2 &&
            players.length >= 2 &&
            topScore - p.score <= (rules.photoFinishMaxGap ?? 0),
        ),
        () => 0,
      ),
      award: (p) => ({ kind: 'photo', playerId: p.playerId, gap: topScore - p.score }),
    },
    {
      players: tiedBest(
        players.filter((p) => (p.fastestTMs ?? null) !== null),
        (p) => Number(p.fastestTMs),
      ),
      award: (p) => ({
        kind: 'lightning',
        playerId: p.playerId,
        tMs: Number(p.fastestTMs),
        roundNo: Number(p.fastestRoundNo),
      }),
    },
    {
      players: tiedBest(
        players.filter((p) => (p.boldCount ?? 0) > 0),
        (p) => -(p.boldCount ?? 0),
      ),
      award: (p) => ({ kind: 'bold', playerId: p.playerId, correct: p.boldCount ?? 0 }),
    },
    {
      players: tiedBest(
        players.filter(
          (p) => (p.halftimeScore ?? null) !== null && p.score - Number(p.halftimeScore) > 0,
        ),
        (p) => -(p.score - Number(p.halftimeScore)),
      ),
      award: (p) => ({
        kind: 'bloomer',
        playerId: p.playerId,
        points: p.score - Number(p.halftimeScore),
      }),
    },
    {
      players:
        players.length >= rules.unluckyMinPlayers
          ? tiedBest(
              players.filter((p) => p.rank > 3 && p.correctCount > 0),
              (p) => -p.correctCount * 1e9 + p.correctTMs,
            )
          : [],
      award: (p) => ({
        kind: 'unlucky',
        playerId: p.playerId,
        correct: p.correctCount,
        place: p.rank,
      }),
    },
    {
      // Everyone who answered every question they played earns it equally: best rank first.
      players: ranked(
        players.filter(
          (p) => questionCount > 0 && (p.answeredCount ?? 0) === played(p, questionCount),
        ),
        () => 0,
      ),
      award: (p) => ({ kind: 'steady', playerId: p.playerId, answered: p.answeredCount ?? 0 }),
    },
  ];

  const max = rules.maxAwards ?? all.length;
  const min = players.length >= 2 ? (rules.minAwards ?? 0) : 0;
  const given = new Map<number, Award>();
  const winners = new Set<string>();

  for (const [i, c] of all.entries()) {
    if (given.size >= max) break;
    const p = c.players.find((q) => !winners.has(q.playerId));
    if (!p) continue;
    given.set(i, c.award(p));
    winners.add(p.playerId);
  }
  for (const [i, c] of all.entries()) {
    if (given.size >= Math.min(min, max)) break;
    const p = c.players[0];
    if (given.has(i) || !p) continue;
    given.set(i, c.award(p));
  }
  return [...given.entries()].sort(([a], [b]) => a - b).map(([, award]) => award);
}
