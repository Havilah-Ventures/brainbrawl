import { describe, expect, it } from 'vitest';
import { SeedDaily, SeedQuestion, seedQuestionFile, trueFalseBalance } from '../src/bank';
import { CATEGORY_IDS, QUESTION_REF_PREFIX } from '../src';

const valid = {
  ref: 'gk-0001',
  text: 'How many sides does a hexagon have?',
  options: ['Five', 'Six', 'Seven', 'Eight'],
  correct: 1,
  explanation: 'A hexagon is a six-sided polygon.',
  source: {
    url: 'https://en.wikipedia.org/wiki/Hexagon',
    quote: 'a hexagon is a six-sided polygon',
  },
  difficulty: 'easy',
  ageRating: 'all',
  regions: ['global'],
};

describe('categories', () => {
  it('has the eleven categories, each with its own ref prefix', () => {
    expect(CATEGORY_IDS).toHaveLength(11);
    expect(new Set(Object.values(QUESTION_REF_PREFIX)).size).toBe(11);
  });
});

describe('SeedQuestion', () => {
  it('accepts a valid question and fills the defaults', () => {
    const q = SeedQuestion.parse(valid);
    expect(q.tags).toEqual([]);
    expect(q.status).toBe('approved');
  });

  it.each<[string, Record<string, unknown>]>([
    ['three options', { options: ['a', 'b', 'c'] }],
    ['five options', { options: ['a', 'b', 'c', 'd', 'e'] }],
    ['duplicate options, ignoring case', { options: ['Six', 'six', 'Seven', 'Eight'] }],
    ['a blank option', { options: ['Five', ' ', 'Seven', 'Eight'] }],
    ['correct out of range', { correct: 4 }],
    ['a fractional correct index', { correct: 1.5 }],
    ['a question shorter than 10 characters', { text: 'Too short' }],
    ['a question longer than 140 characters', { text: 'x'.repeat(141) }],
    ['an explanation over 200 characters', { explanation: 'x'.repeat(201) }],
    ['an http source', { source: { url: 'http://example.org', quote: 'q' } }],
    ['a source without a quote', { source: { url: 'https://example.org', quote: '' } }],
    ['an unknown difficulty', { difficulty: 'extreme' }],
    ['a draft status (drafts are not seeded)', { status: 'draft' }],
    ['a malformed ref', { ref: 'GK-1' }],
    ['an unknown field', { answer: 'Six' }],
  ])('rejects %s', (_name, change) => {
    expect(SeedQuestion.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});

describe('seedQuestionFile', () => {
  it('accepts a file of questions with the right prefix', () => {
    expect(seedQuestionFile('general').safeParse([valid]).success).toBe(true);
  });

  it('rejects a ref from another category', () => {
    expect(seedQuestionFile('sports').safeParse([valid]).success).toBe(false);
  });

  it('rejects a duplicate ref', () => {
    expect(seedQuestionFile('general').safeParse([valid, valid]).success).toBe(false);
  });

  it('rejects an empty file', () => {
    expect(seedQuestionFile('general').safeParse([]).success).toBe(false);
  });
});

const shared = {
  text: 'Mount Kilimanjaro is the highest mountain in Africa.',
  explanation: 'It rises 5,895 m above sea level.',
  source: {
    url: 'https://en.wikipedia.org/wiki/Mount_Kilimanjaro',
    quote: 'highest mountain in Africa',
  },
  difficulty: 'easy',
  ageRating: 'all',
  regions: ['africa'],
};
const file = (folder: string, ext: string) => `${folder}/${'0123456789abcdef'.repeat(2)}.${ext}`;

describe('question types (ADR-0037)', () => {
  it('reads a question without a type as four answers', () => {
    expect(SeedQuestion.parse(valid).type).toBe('choice');
  });

  it('accepts true or false', () => {
    const q = SeedQuestion.parse({ ...shared, ref: 'geo-0001', type: 'trueFalse', answer: true });
    expect(q.type).toBe('trueFalse');
  });

  it('accepts closest number, whole by default', () => {
    const q = SeedQuestion.parse({
      ...shared,
      ref: 'geo-0002',
      text: 'How tall is Mount Kilimanjaro, in metres?',
      type: 'closest',
      answer: 5895,
      unit: 'm',
      altAnswer: '19,341 ft',
    });
    expect(q.type === 'closest' && q.decimals).toBe(0);
  });

  it('accepts a picture and a sound with their files', () => {
    const asset = { alt: 'A tall snow-capped peak above a plain.', licence: 'Our own' };
    expect(
      SeedQuestion.safeParse({
        ...valid,
        type: 'picture',
        picture: { ...asset, file: file('pictures', 'webp') },
      }).success,
    ).toBe(true);
    expect(
      SeedQuestion.safeParse({
        ...valid,
        type: 'sound',
        sound: { ...asset, file: file('sounds', 'mp3'), clipMs: 6000 },
      }).success,
    ).toBe(true);
  });

  it.each<[string, Record<string, unknown>]>([
    [
      'true or false with options',
      { ...shared, ref: 'geo-0001', type: 'trueFalse', answer: true, options: ['a', 'b'] },
    ],
    ['true or false without its answer', { ...shared, ref: 'geo-0001', type: 'trueFalse' }],
    ['closest without a unit', { ...shared, ref: 'geo-0002', type: 'closest', answer: 5895 }],
    [
      'closest with more places than allowed',
      { ...shared, ref: 'geo-0002', type: 'closest', answer: 3.14, unit: 'x', decimals: 1 },
    ],
    [
      'closest with an option key',
      { ...shared, ref: 'geo-0002', type: 'closest', answer: 1, unit: 'm', correct: 0 },
    ],
    ['a picture without its file', { ...valid, type: 'picture' }],
    [
      'a picture whose file name gives the answer away',
      {
        ...valid,
        type: 'picture',
        picture: {
          file: 'pictures/hexagon.webp',
          alt: 'A six-sided shape, flat.',
          licence: 'Our own',
        },
      },
    ],
    [
      'a picture without alt text',
      {
        ...valid,
        type: 'picture',
        picture: { file: file('pictures', 'webp'), licence: 'Our own' },
      },
    ],
    [
      'a sound clip over 10 seconds',
      {
        ...valid,
        type: 'sound',
        sound: {
          file: file('sounds', 'mp3'),
          alt: 'A plucked string, bright.',
          licence: 'Our own',
          clipMs: 12_000,
        },
      },
    ],
    ['an unknown type', { ...valid, type: 'essay' }],
  ])('rejects %s', (_name, question) => {
    expect(SeedQuestion.safeParse(question).success).toBe(false);
  });

  it('keeps a Daily to four answers (ADR-0024)', () => {
    const day = (extra: Record<string, unknown>) => ({
      date: '2027-02-01',
      theme: 'Mountains',
      questions: ['easy', 'easy', 'medium', 'medium', 'medium', 'hard', 'hard'].map(
        (difficulty, i) => ({
          ...valid,
          ref: `gk-000${String(i + 1)}`,
          category: 'general',
          difficulty,
          regions: ['global'],
          deeper: 'x'.repeat(40),
          ...extra,
        }),
      ),
    });
    expect(SeedDaily.safeParse(day({})).success).toBe(true);
    expect(SeedDaily.safeParse(day({ type: 'trueFalse' })).success).toBe(false);
  });
});

describe('trueFalseBalance', () => {
  const answers = (t: number, f: number) => [
    ...Array<boolean>(t).fill(true),
    ...Array<boolean>(f).fill(false),
  ];

  it('passes 40–60% true, and anything under 10 questions', () => {
    expect(trueFalseBalance('general', answers(5, 5))).toEqual([]);
    expect(trueFalseBalance('general', answers(6, 4))).toEqual([]);
    expect(trueFalseBalance('general', answers(9, 0))).toEqual([]);
  });

  it('names a category that leans one way', () => {
    expect(trueFalseBalance('science', answers(8, 2))).toEqual([
      'science: 80% of live true-or-false questions are true (40–60%)',
    ]);
  });
});
