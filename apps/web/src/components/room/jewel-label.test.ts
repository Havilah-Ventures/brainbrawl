import { describe, expect, it } from 'vitest';
import { jewelColumns, jewelRowLabel } from './jewel-label';

describe('jewelRowLabel', () => {
  it('names the question on screen and the count so far', () => {
    expect(jewelRowLabel(['right', 'fast', 'wrong', 'right', 'fast', 'current', 'empty'])).toBe(
      'Question 6 of 7. 4 right, 1 missed so far.',
    );
  });

  it('counts the first question as nothing yet', () => {
    expect(jewelRowLabel(['current', 'empty', 'empty'])).toBe(
      'Question 1 of 3. 0 right, 0 missed so far.',
    );
  });

  it('gives the total on a result, with no question on screen', () => {
    expect(jewelRowLabel(['right', 'fast', 'wrong', 'right', 'fast', 'fast', 'right'])).toBe(
      '6 of 7 right.',
    );
  });
});

describe('jewelColumns', () => {
  it('keeps up to 10 on one row and splits more over two', () => {
    expect(jewelColumns(5)).toBe(5);
    expect(jewelColumns(7)).toBe(7);
    expect(jewelColumns(10)).toBe(10);
    expect(jewelColumns(15)).toBe(8);
    expect(jewelColumns(20)).toBe(10);
  });
});
