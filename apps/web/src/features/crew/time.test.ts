import { describe, expect, it } from 'vitest';
import { clockText, defencesText, reignText } from './time';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('clockText', () => {
  it('gives two units at most, in words', () => {
    expect(clockText(2 * DAY + 4 * HOUR + 30 * MIN)).toBe('2 days 4 hours');
    expect(clockText(2 * DAY)).toBe('2 days');
    expect(clockText(DAY + HOUR)).toBe('1 day 1 hour');
    expect(clockText(5 * HOUR + 10 * MIN)).toBe('5 hours 10 minutes');
    expect(clockText(3 * HOUR)).toBe('3 hours');
    expect(clockText(12 * MIN)).toBe('12 minutes');
  });

  it('never says zero: the last minute is "1 minute"', () => {
    expect(clockText(20_000)).toBe('1 minute');
    expect(clockText(-5)).toBe('1 minute');
  });
});

describe('reignText', () => {
  it('counts whole days, or hours and minutes on the first day', () => {
    expect(reignText(12 * DAY + 5 * HOUR)).toBe('12 days');
    expect(reignText(DAY)).toBe('1 day');
    expect(reignText(3 * HOUR + 59 * MIN)).toBe('3 hours');
    expect(reignText(30_000)).toBe('1 minute');
  });
});

describe('defencesText', () => {
  it('says one defense, or the number', () => {
    expect(defencesText(0)).toBe('0 defenses');
    expect(defencesText(1)).toBe('1 defense');
    expect(defencesText(3)).toBe('3 defenses');
  });
});
