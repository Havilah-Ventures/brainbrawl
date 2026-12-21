import { describe, expect, it } from 'vitest';
import { SeedQuestion, seedQuestionFile } from '../src/bank';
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
