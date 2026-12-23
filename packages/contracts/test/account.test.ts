import { describe, expect, it } from 'vitest';
import { ageNeeded, DisplayName, oldEnough } from '../src/index.ts';

describe('the account age (ADR-0015, ADR-0036)', () => {
  it('is 13, or the country’s higher age of digital consent', () => {
    expect(ageNeeded('keep', 'GB')).toBe(13);
    expect(ageNeeded('quiz', 'US')).toBe(13);
    expect(ageNeeded('keep', 'DE')).toBe(16);
    expect(ageNeeded('quiz', 'FR')).toBe(15);
    expect(ageNeeded('keep', 'NG')).toBe(18);
  });

  it('is 18 for a crew or the pass, everywhere', () => {
    expect(ageNeeded('crew', 'GB')).toBe(18);
    expect(ageNeeded('pass', 'DE')).toBe(18);
  });

  it('takes the birthday as still to come, so nobody passes early', () => {
    // Born 2013: 12 or 13 in 2026, so not yet; certainly 13 in 2027.
    expect(oldEnough('keep', 'GB', 2013, 2026)).toBe(false);
    expect(oldEnough('keep', 'GB', 2013, 2027)).toBe(true);
    expect(oldEnough('crew', 'GB', 2008, 2026)).toBe(false);
    expect(oldEnough('crew', 'GB', 2007, 2026)).toBe(true);
    expect(oldEnough('keep', 'DE', 2010, 2026)).toBe(false);
    expect(oldEnough('keep', 'DE', 2009, 2026)).toBe(true);
  });

  it('checks display names like the database does', () => {
    expect(DisplayName.safeParse(' Ada ').data).toBe('Ada');
    expect(DisplayName.safeParse('A').success).toBe(false);
    expect(DisplayName.safeParse('A'.repeat(17)).success).toBe(false);
  });
});
