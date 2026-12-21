import { describe, expect, it } from 'vitest';
import { answerPositionBalance } from '../src/bank.ts';

const spread = (a: number, b: number, c: number, d: number) => [
  ...Array<number>(a).fill(0),
  ...Array<number>(b).fill(1),
  ...Array<number>(c).fill(2),
  ...Array<number>(d).fill(3),
];

describe('answerPositionBalance (ADR-0026 rule 8)', () => {
  it('accepts every slot between 20% and 30%, edges included', () => {
    expect(answerPositionBalance('general', spread(25, 25, 25, 25)).problems).toEqual([]);
    expect(answerPositionBalance('general', spread(30, 20, 30, 20)).problems).toEqual([]);
  });

  it('names each slot outside the band', () => {
    const { counts, problems } = answerPositionBalance('history', spread(23, 24, 34, 19));
    expect(counts).toEqual([23, 24, 34, 19]);
    expect(problems).toEqual([
      'history: C is the answer to 34% of live questions (ADR-0026: 20–30%)',
      'history: D is the answer to 19% of live questions (ADR-0026: 20–30%)',
    ]);
  });
});
