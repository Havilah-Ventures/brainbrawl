// @quizcrown/game-engine/display: the only engine entry point the browser may import.
// Pure helpers for showing the right screen at the right time. Nothing here scores.

import type { Pacing } from '@quizcrown/contracts';
export { type WorldSplit, worldSplit } from './world';
export { FAST_MS, roundJewel, SPEED_BONUS_MAX, type RoundJewel } from './jewel';
export { leadChanged, leaderOf, nearMiss, type NearMiss, type StandingRow } from './standings';

export type Beat =
  | 'waiting'
  | 'intro'
  | 'question'
  | 'timesUp'
  | 'reveal'
  | 'board'
  | 'next'
  | 'podium'
  | 'crown'
  | 'awards'
  | 'results';

export interface RoundTimes {
  roundNo: number;
  introAt: number;
  revealedAt: number;
  endsAt: number;
  closedAt: number | null;
}

/**
 * Which screen a phone shows at `now` (database time, estimated), and when that beat ends
 * (docs/tech/05#timeline). `next` means this round is done: render the next round's beats.
 * After the last round come the podium, the awards and the final results, which stay; the last
 * round has no leaderboard, so nothing spoils the podium (ADR-0034). A crown match shows the crown
 * moment first, before the podium names anyone (ADR-0043; design guide §20, C9).
 */
export function beatAt(
  pacing: Pacing,
  game: { questionCount: number; awardCount: number; crownMoment?: boolean },
  round: RoundTimes,
  now: number,
): { beat: Beat; endsAt: number | null } {
  if (round.closedAt === null) {
    if (now < round.introAt) return { beat: 'waiting', endsAt: round.introAt };
    if (now < round.revealedAt) return { beat: 'intro', endsAt: round.revealedAt };
    if (now < round.endsAt) return { beat: 'question', endsAt: round.endsAt };
    return { beat: 'timesUp', endsAt: null };
  }

  const steps: [Beat, number][] = [['reveal', pacing.revealMs]];
  if (round.roundNo < game.questionCount) {
    steps.push(['board', pacing.boardMs], ['next', Number.POSITIVE_INFINITY]);
  } else {
    // A crown match (ADR-0033): did the crown move? First, so no podium spoils it (ADR-0043).
    if (game.crownMoment === true) steps.push(['crown', CROWN_MOMENT_MS]);
    steps.push(['podium', pacing.podiumMs]);
    if (game.awardCount > 0) steps.push(['awards', pacing.awardMs * game.awardCount]);
    steps.push(['results', Number.POSITIVE_INFINITY]);
  }

  let start = round.closedAt;
  for (const [beat, length] of steps) {
    const end = start + length;
    if (now < end) return { beat, endsAt: Number.isFinite(end) ? end : null };
    start = end;
  }
  /* v8 ignore next -- the last step never ends */
  return { beat: 'results', endsAt: null };
}

/** The crown moment's length (design guide §20, C9): a 1.5 s hold, the flight, then the words. */
export const CROWN_MOMENT_MS = 8000;

/** Whole seconds left for a countdown, never below 0. */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** The host's "About {min} minutes" estimate, at full length (no early closes), with four awards. */
export function estimateMinutes(
  pacing: Pacing,
  settings: { questionCount: number; timeLimitMs: number },
): number {
  const perRound = pacing.introMs + settings.timeLimitMs + pacing.revealMs + pacing.boardMs;
  const finale = pacing.podiumMs + pacing.awardMs * 4 - pacing.boardMs; // no last leaderboard
  return Math.max(1, Math.round((settings.questionCount * perRound + finale) / 60_000));
}
