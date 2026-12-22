import type { DailyRuleset, DailySquare } from '@quizcrown/contracts';
import type { AnswerOutcome } from '../scoring';

/** One scored Daily answer, as the result rules need it. */
export interface DailyAnswer {
  questionId: string;
  /** Play order, 1 to 7. */
  position: number;
  outcome: AnswerOutcome;
  /** Response time from `scoreAnswer`, or null when missed or late. */
  tMs: number | null;
  /** The world's correct rate for this question (0–1), or null below the stats threshold. */
  worldRate: number | null;
}

/** The result square for one answer: right, right and fast, not this time, or missed. */
export function squareFor(
  rules: Readonly<DailyRuleset>,
  answer: Pick<DailyAnswer, 'outcome' | 'tMs'>,
): DailySquare {
  switch (answer.outcome) {
    case 'correct':
      return answer.tMs !== null && answer.tMs <= rules.fastMs ? 'fast' : 'right';
    case 'wrong':
      return 'wrong';
    default:
      return 'missed';
  }
}

/** The result grid in play order. */
export function resultGrid(
  rules: Readonly<DailyRuleset>,
  answers: readonly DailyAnswer[],
): DailySquare[] {
  return [...answers].sort((a, b) => a.position - b.position).map((a) => squareFor(rules, a));
}

/**
 * "3 things you learned today" (ADR-0024): the facts the player was least likely to know.
 * Wrong and missed answers first, then right ones; within each, the lowest world rate first
 * (questions without a rate after those with one), then the later question.
 */
export function pickLearned(
  rules: Readonly<DailyRuleset>,
  answers: readonly DailyAnswer[],
): string[] {
  const missedFirst = (a: DailyAnswer) => (a.outcome === 'correct' ? 1 : 0);
  const rate = (a: DailyAnswer) => a.worldRate ?? Number.POSITIVE_INFINITY;
  return [...answers]
    .sort((a, b) => missedFirst(a) - missedFirst(b) || rate(a) - rate(b) || b.position - a.position)
    .slice(0, rules.learnedCount)
    .map((a) => a.questionId);
}

export type WorldStanding =
  | { kind: 'first' }
  | { kind: 'top'; percent: number }
  | { kind: 'better'; percent: number }
  | { kind: 'none' };

/**
 * World standing on the result screen (design guide §16), from first attempts at this Daily:
 * "Top 9% worldwide today" in the top half, "Better than 38% of players today" below it, and
 * nothing at all rather than "better than 0%". Hidden under the stats threshold.
 */
export function worldStanding(
  rules: Readonly<DailyRuleset>,
  input: {
    /** Players with more points than this one. */
    above: number;
    /** Players with fewer points. */
    below: number;
    /** Every player, this one included. */
    players: number;
  },
): WorldStanding {
  const { above, below, players } = input;
  for (const n of [above, below, players]) {
    if (!Number.isInteger(n) || n < 0) throw new RangeError('Counts must be whole numbers');
  }
  if (above + below >= players) throw new RangeError('above + below must leave this player');
  if (players < rules.statsMinAnswers) return { kind: 'first' };

  const top = Math.max(1, Math.ceil(((above + 1) * 100) / players));
  if (top <= 50) return { kind: 'top', percent: top };
  const better = Math.floor((below * 100) / players);
  return better > 0 ? { kind: 'better', percent: better } : { kind: 'none' };
}

export type WorldSplit =
  | { kind: 'first' }
  | {
      kind: 'split';
      /** Whole percent who got it right. */
      percent: number;
      /** "Only 18% got this" rather than "62% got this". */
      only: boolean;
      /** Whole percent per authored option, in authored order. */
      options: number[];
      /** The wrong option most people picked, when it beat the right one. */
      mostGuessed: number | null;
    };

/**
 * The world card on a reveal (ADR-0025, design guide §16), from first answers only. Nothing is
 * shown under the threshold: "100% got this" from one player would mislead.
 */
export function worldSplit(
  rules: Readonly<DailyRuleset>,
  input: { picks: readonly number[]; missed: number; correct: number },
): WorldSplit {
  const { picks, missed, correct } = input;
  if (!Number.isInteger(correct) || correct < 0 || correct >= picks.length) {
    throw new RangeError('correct must be an option index');
  }
  for (const n of [...picks, missed]) {
    if (!Number.isInteger(n) || n < 0) throw new RangeError('Counts must be whole numbers');
  }
  const answered = picks.reduce((sum, n) => sum + n, 0) + missed;
  if (answered < rules.statsMinAnswers) return { kind: 'first' };

  const pct = (n: number) => Math.round((n * 100) / answered);
  const right = picks[correct] ?? 0;
  let mostGuessed: number | null = null;
  let most = right;
  for (const [i, n] of picks.entries()) {
    if (i !== correct && n > most) {
      mostGuessed = i;
      most = n;
    }
  }
  return {
    kind: 'split',
    percent: pct(right),
    only: right / answered <= rules.onlyMaxShare,
    options: picks.map(pct),
    mostGuessed,
  };
}

/** "{n} players have played today": the number to show, or null while it's too small to. */
export function playerCount(rules: Readonly<DailyRuleset>, players: number): number | null {
  if (!Number.isInteger(players) || players < 0) throw new RangeError('players must be a count');
  if (players < rules.playerCountMin) return null;
  return players > 10_000 ? Math.floor(players / 100) * 100 : players;
}
