import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  dailyNumber,
  dayNumber,
  daysBetween,
  isLiveSomewhere,
  isoWeek,
  isTimeZone,
  localDate,
  msUntilNextDay,
  resolveDay,
} from '../src';

const at = (iso: string) => Date.parse(iso);
const H = 3_600_000;

/** Zones that test the edges: the date line, half and quarter hours, and daylight saving. */
const ZONES = [
  'Etc/GMT+12', // UTC−12, the last place on Earth to reach a date
  'Pacific/Pago_Pago',
  'America/Los_Angeles',
  'America/New_York',
  'America/Santiago', // daylight saving starts at midnight
  'America/St_Johns', // UTC−3:30, with daylight saving
  'Europe/London',
  'Africa/Lagos',
  'Asia/Kolkata', // UTC+5:30
  'Asia/Kathmandu', // UTC+5:45
  'Australia/Adelaide', // UTC+9:30, with daylight saving
  'Australia/Lord_Howe', // a half-hour daylight-saving shift
  'Pacific/Chatham', // UTC+12:45, with daylight saving
  'Pacific/Apia',
  'Pacific/Kiritimati', // UTC+14, the first place on Earth to reach a date
];

describe('localDate', () => {
  it('gives the calendar date in the zone', () => {
    expect(localDate(at('2026-12-22T10:00:00Z'), 'Africa/Lagos')).toBe('2026-12-22');
    expect(localDate(at('2026-12-22T18:29:00Z'), 'Asia/Kolkata')).toBe('2026-12-22');
    expect(localDate(at('2026-12-22T18:30:00Z'), 'Asia/Kolkata')).toBe('2026-12-23');
  });

  it('spans the date line: the same instant is three dates on Earth', () => {
    const now = at('2026-12-22T11:30:00Z');
    expect(localDate(now, 'Etc/GMT+12')).toBe('2026-12-21');
    expect(localDate(now, 'Europe/London')).toBe('2026-12-22');
    expect(localDate(now, 'Pacific/Kiritimati')).toBe('2026-12-23');
  });

  it('rejects an unknown zone and a non-finite instant', () => {
    expect(() => localDate(0, 'Mars/Olympus_Mons')).toThrow(RangeError);
    expect(() => localDate(Number.NaN, 'UTC')).toThrow(RangeError);
    expect(isTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(isTimeZone('Africa/Lagos')).toBe(true);
  });
});

describe('calendar arithmetic', () => {
  it('counts days from 1970 and back', () => {
    expect(dayNumber('1970-01-01')).toBe(0);
    expect(addDays('1970-01-01', -1)).toBe('1969-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-12-22', '2027-01-01')).toBe(10);
  });

  it('rejects dates that do not exist', () => {
    expect(() => dayNumber('2026-02-30')).toThrow(RangeError);
    expect(() => dayNumber('22/12/2026')).toThrow(RangeError);
    expect(() => addDays('2026-12-22', 0.5)).toThrow(RangeError);
  });

  it('round-trips any day', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -200_000, max: 200_000 }), (n) => {
        expect(dayNumber(addDays('1970-01-01', n))).toBe(n);
      }),
    );
  });

  it('names ISO weeks, which run Monday to Sunday', () => {
    expect(isoWeek('2026-01-01')).toBe('2026-W01');
    expect(isoWeek('2026-12-27')).toBe('2026-W52'); // Sunday
    expect(isoWeek('2026-12-28')).toBe('2026-W53'); // Monday: 2026 has 53 weeks
    expect(isoWeek('2027-01-03')).toBe('2026-W53');
    expect(isoWeek('2027-01-04')).toBe('2027-W01');
    expect(isoWeek('2024-12-30')).toBe('2025-W01');
    expect(isoWeek('2021-01-03')).toBe('2020-W53');
  });
});

describe('isLiveSomewhere (UTC−12 to UTC+14)', () => {
  it('accepts only dates that are today somewhere', () => {
    const now = at('2026-12-22T10:00:00Z');
    expect(isLiveSomewhere('2026-12-20', now)).toBe(false);
    expect(isLiveSomewhere('2026-12-21', now)).toBe(true);
    expect(isLiveSomewhere('2026-12-22', now)).toBe(true);
    expect(isLiveSomewhere('2026-12-23', now)).toBe(true);
    expect(isLiveSomewhere('2026-12-24', now)).toBe(false);
  });

  it('agrees with every real zone, at any instant', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: at('2026-01-01T00:00:00Z'), max: at('2028-12-31T00:00:00Z') }),
        fc.constantFrom(...ZONES),
        (now, zone) => {
          expect(isLiveSomewhere(localDate(now, zone), now)).toBe(true);
        },
      ),
    );
  });
});

describe('dailyNumber', () => {
  it('is 1 on launch day and counts up', () => {
    expect(dailyNumber('2027-01-01', '2027-01-01')).toBe(1);
    expect(dailyNumber('2027-01-15', '2027-01-01')).toBe(15);
    expect(dailyNumber('2026-12-31', '2027-01-01')).toBeNull();
  });
});

describe('msUntilNextDay', () => {
  it('counts to local midnight', () => {
    expect(msUntilNextDay(at('2026-12-22T18:00:00Z'), 'Asia/Kolkata')).toBe(0.5 * H);
    expect(msUntilNextDay(at('2026-12-22T22:59:30Z'), 'Africa/Lagos')).toBe(30_000);
  });

  it('handles daylight saving: a 23-hour and a 25-hour day', () => {
    // New York springs forward on 8 March 2026 and falls back on 1 November 2026.
    expect(msUntilNextDay(at('2026-03-08T05:00:00Z'), 'America/New_York')).toBe(23 * H);
    expect(msUntilNextDay(at('2026-11-01T04:00:00Z'), 'America/New_York')).toBe(25 * H);
    expect(msUntilNextDay(at('2026-03-07T05:00:00Z'), 'America/New_York')).toBe(24 * H);
  });

  it('always lands exactly on the start of the next local date', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: at('2026-01-01T00:00:00Z'), max: at('2028-12-31T00:00:00Z') }),
        fc.constantFrom(...ZONES),
        (now, zone) => {
          const ms = msUntilNextDay(now, zone);
          const today = localDate(now, zone);
          expect(ms).toBeGreaterThan(0);
          expect(ms).toBeLessThanOrEqual(25 * H);
          expect(localDate(now + ms - 1, zone)).toBe(today);
          expect(localDate(now + ms, zone)).toBe(addDays(today, 1));
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe('resolveDay', () => {
  it('records the zone on first use', () => {
    const day = resolveDay({
      atMs: at('2026-12-22T10:00:00Z'),
      timeZone: 'Africa/Lagos',
      recorded: null,
    });
    expect(day).toEqual({
      date: '2026-12-22',
      zone: { timeZone: 'Africa/Lagos', date: '2026-12-22' },
    });
  });

  it("keeps the day's first zone, so a zone change can't unlock tomorrow", () => {
    const recorded = { timeZone: 'Africa/Lagos', date: '2026-12-22' };
    const day = resolveDay({
      atMs: at('2026-12-22T12:00:00Z'),
      timeZone: 'Pacific/Kiritimati', // already 23 December there
      recorded,
    });
    expect(day).toEqual({ date: '2026-12-22', zone: recorded });
  });

  it('takes the reported zone once the kept day has ended: travel works day to day', () => {
    const day = resolveDay({
      atMs: at('2026-12-23T00:30:00Z'), // 01:30 on the 23rd in Lagos
      timeZone: 'Asia/Tokyo',
      recorded: { timeZone: 'Africa/Lagos', date: '2026-12-22' },
    });
    expect(day).toEqual({
      date: '2026-12-23',
      zone: { timeZone: 'Asia/Tokyo', date: '2026-12-23' },
    });
  });

  it('never goes back a date after flying west', () => {
    const recorded = { timeZone: 'Pacific/Kiritimati', date: '2026-12-24' };
    const day = resolveDay({
      atMs: at('2026-12-24T10:00:00Z'), // the 25th in Kiritimati, still the 23rd in Pago Pago
      timeZone: 'Pacific/Pago_Pago',
      recorded,
    });
    expect(day).toEqual({ date: '2026-12-24', zone: recorded });
  });

  it('replaces a recorded zone the runtime no longer knows', () => {
    const day = resolveDay({
      atMs: at('2026-12-22T10:00:00Z'),
      timeZone: 'Europe/London',
      recorded: { timeZone: 'Gone/Zone', date: '2026-12-22' },
    });
    expect(day.zone.timeZone).toBe('Europe/London');
  });

  it('stays on a date that is today somewhere, and never goes back', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: at('2026-01-01T00:00:00Z'), max: at('2028-12-31T00:00:00Z') }),
        fc.constantFrom(...ZONES),
        fc.constantFrom(...ZONES),
        fc.integer({ min: 0, max: 30 * H }),
        (first, zoneA, zoneB, later) => {
          const a = resolveDay({ atMs: first, timeZone: zoneA, recorded: null });
          const b = resolveDay({ atMs: first + later, timeZone: zoneB, recorded: a.zone });
          expect(isLiveSomewhere(b.date, first + later)).toBe(true);
          expect(daysBetween(a.date, b.date)).toBeGreaterThanOrEqual(0);
          expect(daysBetween(a.date, b.date)).toBeLessThanOrEqual(3);
        },
      ),
      { numRuns: 300 },
    );
  });
});
