import { describe, expect, it } from 'vitest';
import { formatPlace, formatPoints } from './format';

describe('format', () => {
  it('writes points with separators', () => {
    expect(formatPoints(14210)).toBe('14,210');
  });

  it('writes places as English ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map(formatPlace)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
    ]);
  });
});
