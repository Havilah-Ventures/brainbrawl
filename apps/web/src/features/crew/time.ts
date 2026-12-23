import { tc } from '@/copy/crew';

// Clocks and reigns as words (design guide §20): the clock is always text, never a ring alone.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const days = (n: number) => (n === 1 ? tc('crew.time.day') : tc('crew.time.days', { n }));
const hours = (n: number) => (n === 1 ? tc('crew.time.hour') : tc('crew.time.hours', { n }));
const minutes = (n: number) => (n === 1 ? tc('crew.time.minute') : tc('crew.time.minutes', { n }));

/** Time left on a clock, to two units: "2 days 4 hours", "5 hours 10 minutes", "1 minute". */
export function clockText(ms: number): string {
  const left = Math.max(ms, MINUTE);
  const d = Math.floor(left / DAY);
  const h = Math.floor((left % DAY) / HOUR);
  const m = Math.floor((left % HOUR) / MINUTE);
  if (d > 0) return h > 0 ? `${days(d)} ${hours(h)}` : days(d);
  if (h > 0) return m > 0 ? `${hours(h)} ${minutes(m)}` : hours(h);
  return minutes(m);
}

/** How long a reign has lasted: whole days, or hours in its first day. */
export function reignText(ms: number): string {
  if (ms >= DAY) return days(Math.floor(ms / DAY));
  return ms >= HOUR ? hours(Math.floor(ms / HOUR)) : minutes(Math.max(1, Math.floor(ms / MINUTE)));
}

export const defencesText = (n: number) =>
  n === 1 ? tc('crew.time.defence') : tc('crew.time.defences', { n });

/** Under a day left: the clock reads as a time of day ("Defend by 9 pm today"). */
export const UNDER_A_DAY = DAY;
