import { TeamName, type Ruleset, type TeamSettings } from '@quizcrown/contracts';
import { compareIds } from './compare';
import type { PlayerRoundResult } from './round';
import { seededRandom, shuffle } from './rng';

/** One team's running total in a game (ADR-0037). */
export interface TeamState {
  teamId: string;
  score: number;
  /** Rank after the last closed round: 1 + the number of teams strictly ahead. */
  rank: number;
  prevRank: number | null;
}

/** The team names a room gets: `count` of our own, drawn from the seed (design guide §22 R7). */
export function drawTeamNames(seed: number, count: number): TeamName[] {
  if (!Number.isInteger(count) || count < 1 || count > TeamName.options.length) {
    throw new RangeError(`count must be 1–${String(TeamName.options.length)}`);
  }
  return shuffle(TeamName.options, seededRandom(seed)).slice(0, count);
}

/** The host's team settings must be ones the ruleset offers. */
export function assertTeams(ruleset: Readonly<Ruleset>, teams: TeamSettings): void {
  const t = ruleset.teams;
  if (!t) throw new RangeError(`${ruleset.id}@v${String(ruleset.version)} has no teams`);
  if (teams.count < t.min || teams.count > t.max) {
    throw new RangeError(`${String(teams.count)} teams isn't offered`);
  }
}

/**
 * "Balance for me" (ADR-0037): the players, in join order, shuffled by the seed and dealt to the
 * teams in turn, so team sizes differ by at most one.
 */
export function balanceTeams(
  playerIds: readonly string[],
  teamIds: readonly string[],
  seed: number,
): Map<string, string> {
  if (teamIds.length < 2) throw new RangeError('At least 2 teams');
  if (new Set(playerIds).size !== playerIds.length) throw new RangeError('Duplicate player');
  const out = new Map<string, string>();
  shuffle(playerIds, seededRandom(seed)).forEach((id, i) => {
    const team = teamIds[i % teamIds.length];
    if (team !== undefined) out.set(id, team);
  });
  return out;
}

/** A late joiner goes to the smallest team; between equals, the first in the room's order. */
export function teamForLateJoiner(sizes: ReadonlyMap<string, number>): string {
  let best: [string, number] | null = null;
  for (const entry of sizes) if (best === null || entry[1] < best[1]) best = entry;
  if (best === null) throw new RangeError('No teams');
  return best[0];
}

/** "Start" needs a player on every team (design guide §22 R7). Returns the empty teams. */
export function emptyTeams(sizes: ReadonlyMap<string, number>): string[] {
  return [...sizes].filter(([, n]) => n === 0).map(([id]) => id);
}

/**
 * Adds one round to the teams (ADR-0037): a team scores the average of its members' points in
 * the round, rounded to a whole point, so a team of 3 can beat a team of 5. Only members who
 * were in the round count; a team with none in it scores 0. Then the teams are ranked.
 */
export function scoreTeams(input: {
  teams: readonly TeamState[];
  /** Each player's team. */
  teamOf: ReadonlyMap<string, string>;
  results: readonly PlayerRoundResult[];
}): TeamState[] {
  const { teams, teamOf, results } = input;
  const ids = new Set(teams.map((t) => t.teamId));
  if (ids.size !== teams.length) throw new RangeError('Duplicate team');

  const sums = new Map<string, { points: number; members: number }>();
  for (const r of results) {
    const teamId = teamOf.get(r.playerId);
    if (teamId === undefined) continue;
    if (!ids.has(teamId)) throw new RangeError(`Unknown team ${teamId}`);
    const sum = sums.get(teamId) ?? { points: 0, members: 0 };
    sums.set(teamId, { points: sum.points + r.points, members: sum.members + 1 });
  }

  const scored = teams.map((t) => {
    const sum = sums.get(t.teamId);
    return { ...t, score: t.score + (sum ? Math.round(sum.points / sum.members) : 0) };
  });
  return scored.map((t) => ({
    ...t,
    prevRank: t.rank,
    rank: 1 + scored.filter((o) => o.score > t.score).length,
  }));
}

/** Teams best first: by score, then by id, the same on every phone. */
export function rankTeams(teams: readonly TeamState[]): TeamState[] {
  return [...teams].sort((a, b) => b.score - a.score || compareIds(a.teamId, b.teamId));
}
