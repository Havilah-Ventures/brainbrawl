import type { StandingEntry } from '@brainbrawl/contracts';

// The finale's rules for what to show (design guide §13.11–13): pure, so they're tested alone.

/** Podium pedestals, 1st to 3rd. Tied players share one; an empty pedestal is left out. */
export function podiumPlaces(standings: readonly StandingEntry[]): StandingEntry[][] {
  return [1, 2, 3]
    .map((rank) => standings.filter((s) => s.rank === rank))
    .filter((place) => place.length > 0);
}

export type Reaction =
  { kind: 'win' } | { kind: 'close'; gap: number; leaderId: string } | { kind: 'other' };

/** The one-line reaction on your final card: champion, a near miss in 2nd, or a good game. */
export function reactionFor(standings: readonly StandingEntry[], meId: string): Reaction {
  const me = standings.find((s) => s.playerId === meId);
  const leader = standings.find((s) => s.rank === 1);
  if (!me || !leader) return { kind: 'other' };
  if (me.rank === 1) return { kind: 'win' };
  if (me.rank === 2)
    return { kind: 'close', gap: leader.score - me.score, leaderId: leader.playerId };
  return { kind: 'other' };
}

/** Rows shown before "See all": the top 4, as the share card shows (design guide §13.13). */
export const RESULTS_TOP = 4;
