import { describe, expect, it } from 'vitest';
import { DAILY_CURVE, SeedDaily, answerPositionBalance } from '../src/bank.ts';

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

const question = (i: number, over: Record<string, unknown> = {}) => ({
  ref: `sc-${String(5000 + i)}`,
  category: 'science',
  text: `A science question, number ${String(i)}?`,
  options: ['One', 'Two', 'Three', 'Four'],
  correct: i % 4,
  explanation: 'Because of science.',
  deeper: 'A longer fact behind the answer, worth reading after the reveal.',
  source: { url: 'https://en.wikipedia.org/wiki/Science', quote: 'Science is a system.' },
  difficulty: DAILY_CURVE[i],
  ageRating: 'all',
  regions: ['global'],
  ...over,
});
const daily = (questions: unknown[]) => ({ date: '2027-01-06', theme: 'Science', questions });
const fine = () => [0, 1, 2, 3, 4, 5, 6].map((i) => question(i));
const messages = (input: unknown) =>
  SeedDaily.safeParse(input).error?.issues.map((issue) => issue.message) ?? [];

describe('SeedDaily (ADR-0024, ADR-0026)', () => {
  it('accepts seven questions on the 2/3/2 curve', () => {
    expect(messages(daily(fine()))).toEqual([]);
  });

  it('holds to the curve, the deeper fact and family safety', () => {
    const qs = fine();
    qs[0] = question(0, { difficulty: 'hard' });
    qs[1] = question(1, { deeper: 'Too short.' });
    qs[2] = question(2, { ageRating: 'adult' });
    expect(messages(daily(qs))).toEqual(
      expect.arrayContaining([
        'Question 1 is easy (2 easy, 3 medium, 2 hard)',
        'Every Daily question is family-safe',
      ]),
    );
    expect(messages(daily(qs))).toHaveLength(3);
    expect(messages(daily(fine().slice(0, 6)))).toHaveLength(1);
  });

  it('never quizzes one faith, and lets no country or region in twice', () => {
    const qs = fine();
    qs[3] = question(3, { category: 'faith', ref: 'fb-5003' });
    qs[4] = question(4, { regions: ['JP'] });
    qs[5] = question(5, { regions: ['east-asia'] });
    qs[6] = question(6, { ref: 'gk-5006' });
    expect(messages(daily(qs))).toEqual([
      'A Daily never quizzes one faith',
      'Questions 5 and 6 both lean on east-asia (1 at most)',
      'Refs in science start with "sc-"',
    ]);
  });
});
