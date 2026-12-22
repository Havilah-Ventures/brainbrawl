import type { LocalDate } from '@quizcrown/contracts';

/**
 * Calendar rules for the Daily (ADR-0024). Every function takes the instant as epoch ms from the
 * database clock; nothing here reads a clock. Time zones are IANA names (`Africa/Lagos`), resolved
 * by the runtime's own time-zone data through `Intl`, so daylight-saving changes are handled.
 */

const DAY_MS = 86_400_000;
/** The earliest and latest offsets in use on Earth: UTC−12 and UTC+14 (ADR-0024). */
const EARLIEST_OFFSET_MS = -12 * 3_600_000;
const LATEST_OFFSET_MS = 14 * 3_600_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

/** True for a time zone name the runtime knows. */
export function isTimeZone(timeZone: string): boolean {
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** The calendar date at `atMs` in `timeZone`. Throws a RangeError for an unknown zone. */
export function localDate(atMs: number, timeZone: string): LocalDate {
  assertInstant(atMs);
  const parts = formatter(timeZone).formatToParts(atMs);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return `${get('year') ?? ''}-${get('month') ?? ''}-${get('day') ?? ''}`;
}

/** Days from 1970-01-01 to `date`, counted on the calendar alone. */
export function dayNumber(date: LocalDate): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new RangeError(`Not a date: ${date}`);
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  const ms = Date.UTC(y, m - 1, d);
  if (fromDayNumber(ms / DAY_MS) !== date) throw new RangeError(`Not a real date: ${date}`);
  return ms / DAY_MS;
}

/** The date `days` after `date` (negative goes back). */
export function addDays(date: LocalDate, days: number): LocalDate {
  if (!Number.isInteger(days)) throw new RangeError('days must be an integer');
  return fromDayNumber(dayNumber(date) + days);
}

/** Whole days from `from` to `to`: positive when `to` is later. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return dayNumber(to) - dayNumber(from);
}

/** The ISO week a date falls in, as `2026-W53`. Weeks run Monday to Sunday. */
export function isoWeek(date: LocalDate): string {
  const day = dayNumber(date);
  // 1970-01-01 was a Thursday. ISO weekday: Monday 1 … Sunday 7.
  const weekday = ((((day + 3) % 7) + 7) % 7) + 1;
  // The week belongs to the year of its Thursday.
  const thursday = day + 4 - weekday;
  const year = Number(fromDayNumber(thursday).slice(0, 4));
  const firstThursday = dayNumber(`${String(year)}-01-04`);
  const firstWeekday = ((((firstThursday + 3) % 7) + 7) % 7) + 1;
  const week = Math.floor((thursday - (firstThursday + 4 - firstWeekday)) / 7) + 1;
  return `${String(year)}-W${String(week).padStart(2, '0')}`;
}

/**
 * True when `date` is today somewhere on Earth at `atMs`, from UTC−12 to UTC+14. The server
 * accepts a phone's date only if this holds (ADR-0024).
 */
export function isLiveSomewhere(date: LocalDate, atMs: number): boolean {
  assertInstant(atMs);
  const day = dayNumber(date);
  const earliest = Math.floor((atMs + EARLIEST_OFFSET_MS) / DAY_MS);
  const latest = Math.floor((atMs + LATEST_OFFSET_MS) / DAY_MS);
  return day >= earliest && day <= latest;
}

/** The Daily number of `date`: launch day is #1 (ADR-0024). Null before launch. */
export function dailyNumber(date: LocalDate, launch: LocalDate): number | null {
  const n = daysBetween(launch, date) + 1;
  return n >= 1 ? n : null;
}

/** Milliseconds from `atMs` to the next midnight in `timeZone`: the "Resets in" countdown. */
export function msUntilNextDay(atMs: number, timeZone: string): number {
  const today = localDate(atMs, timeZone);
  // Midnight can move with daylight saving, so search for the first instant of tomorrow. Offsets
  // change by at most a few hours, so tomorrow starts within 26 hours.
  const minute = 60_000;
  let low = atMs;
  let high = atMs + 26 * 3_600_000;
  while (high - low > minute) {
    const mid = Math.floor((low + high) / 2);
    if (localDate(mid, timeZone) === today) low = mid;
    else high = mid;
  }
  // A new day starts on a whole minute in every zone, and it lies in (low, high], less than a
  // minute after low: so it is the first whole minute after low.
  return Math.floor(low / minute) * minute + minute - atMs;
}

/** Where a player's Daily day comes from: the zone, and the date it was first used on. */
export interface DayZone {
  timeZone: string;
  date: LocalDate;
}

export interface ResolvedDay {
  /** The player's Daily date now. */
  date: LocalDate;
  /** The zone to record against the player for this date. */
  zone: DayZone;
}

/**
 * Which Daily date a player is on (ADR-0024):
 * - The phone reports its time zone. The first zone used on a day is kept for that whole day, so
 *   changing zone, or the phone's setting, can't unlock tomorrow early.
 * - When the kept zone's day has ended, the reported zone takes over: travel works day to day.
 * - A player's date never goes back. A jump west after playing keeps the later date until the new
 *   zone catches up, so no Daily is ever offered twice.
 *
 * Throws a RangeError for an unknown reported zone.
 */
export function resolveDay(input: {
  atMs: number;
  timeZone: string;
  recorded: DayZone | null;
}): ResolvedDay {
  const { atMs, timeZone, recorded } = input;
  const reportedDate = localDate(atMs, timeZone);

  if (recorded && isTimeZone(recorded.timeZone)) {
    const keptDate = localDate(atMs, recorded.timeZone);
    if (keptDate === recorded.date) return { date: keptDate, zone: recorded };
    if (dayNumber(reportedDate) < dayNumber(recorded.date)) {
      return { date: recorded.date, zone: recorded };
    }
  }
  return { date: reportedDate, zone: { timeZone, date: reportedDate } };
}

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      calendar: 'gregory',
      numberingSystem: 'latn',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

function fromDayNumber(day: number): LocalDate {
  // Date.UTC's inverse without constructing a Date: civil-from-days (Howard Hinnant).
  const z = day + 719_468;
  const era = Math.floor(z / 146_097);
  const doe = z - era * 146_097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function assertInstant(atMs: number): void {
  if (!Number.isFinite(atMs)) throw new RangeError('atMs must be a finite epoch time in ms');
}
