import type { DailyRuleset } from '@quizcrown/contracts';

// The world card's rounding (ADR-0025): pure and free of the scoring engine, so the browser may
// run it on a solo reveal (ADR-0031). The Daily's results re-export it.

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
  rules: Readonly<Pick<DailyRuleset, 'statsMinAnswers' | 'onlyMaxShare'>>,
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
