import type { DailyRuleset, LocalDate, StreakState } from '@quizcrown/contracts';
import { addDays, daysBetween, isoWeek } from './dates';

/** A player with no Daily played yet. */
export function newStreak(): StreakState {
  return { current: 0, best: 0, lastDate: null, freezeWeeks: [] };
}

/**
 * How many spent freezes to remember. Only the weeks of the next gap matter, and a gap can only be
 * bridged a few freezes at a time, so older entries are dropped.
 */
const KEEP_FREEZES = 8;

export interface StreakAfterPlay {
  state: StreakState;
  /** Missed dates a freeze covered, oldest first. Home says so once ("We used a streak freeze"). */
  frozen: LocalDate[];
  /** The streak had ended and starts again at 1. */
  restarted: boolean;
  /** This play set a new best. */
  newBest: boolean;
}

/**
 * Applies the first scored play of `date` to a streak (ADR-0024). Only today's Daily, on the
 * player's own date, comes here: catch-up plays never extend a streak.
 *
 * Each missed day since the last play needs a free freeze from its own ISO week (one a week in
 * `daily@v1`), used automatically. If any missed day can't be covered, the streak starts again.
 */
export function playStreak(
  rules: Readonly<DailyRuleset>,
  state: Readonly<StreakState>,
  date: LocalDate,
): StreakAfterPlay {
  if (state.lastDate !== null && daysBetween(state.lastDate, date) <= 0) {
    throw new RangeError(`${date} is not after the last Daily played, ${state.lastDate}`);
  }
  const gap = gapCover(rules, state, date);
  const restarted = state.current > 0 && !gap.covered;
  const current = gap.covered ? state.current + 1 : 1;
  const best = Math.max(state.best, current);
  // One entry per freeze spent, so a week's count is how many times it appears.
  const weeks = gap.covered ? [...state.freezeWeeks, ...gap.weeks] : [...state.freezeWeeks];

  return {
    state: {
      current,
      best,
      lastDate: date,
      freezeWeeks: weeks.sort().slice(-KEEP_FREEZES),
    },
    frozen: gap.covered ? gap.dates : [],
    restarted,
    newBest: current > state.best,
  };
}

export interface StreakView {
  /** The streak to show today: 0 once it can no longer be saved. */
  current: number;
  best: number;
  playedToday: boolean;
  /** Not played today, and today is needed to keep a live streak. */
  atRisk: boolean;
  /** Missed days a freeze will cover when the player plays today. */
  freezing: LocalDate[];
}

/** The streak as Home shows it on `today`, before or after today's play (design guide §16). */
export function viewStreak(
  rules: Readonly<DailyRuleset>,
  state: Readonly<StreakState>,
  today: LocalDate,
): StreakView {
  const base = { best: state.best, playedToday: false, atRisk: false, freezing: [] };
  if (state.lastDate === null || state.current === 0) return { ...base, current: 0 };

  const since = daysBetween(state.lastDate, today);
  if (since <= 0) return { ...base, current: state.current, playedToday: true };

  const gap = gapCover(rules, state, today);
  if (!gap.covered) return { ...base, current: 0 };
  return { ...base, current: state.current, atRisk: true, freezing: gap.dates };
}

/** True when `date` can be played as a catch-up: a recent Daily the player hasn't attempted. */
export function canCatchUp(
  rules: Readonly<DailyRuleset>,
  input: { today: LocalDate; date: LocalDate; attempted: boolean },
): boolean {
  const back = daysBetween(input.date, input.today);
  return !input.attempted && back >= 1 && back <= rules.catchUpDays;
}

/** Whether every day missed before `date` can be covered by a freeze from its ISO week. */
function gapCover(
  rules: Readonly<DailyRuleset>,
  state: Readonly<StreakState>,
  date: LocalDate,
): { covered: boolean; dates: LocalDate[]; weeks: string[] } {
  if (state.lastDate === null) return { covered: false, dates: [], weeks: [] };
  const missed = daysBetween(state.lastDate, date) - 1;
  const dates: LocalDate[] = [];
  const perWeek = new Map<string, number>();
  for (const week of state.freezeWeeks) perWeek.set(week, (perWeek.get(week) ?? 0) + 1);

  for (let i = 1; i <= missed; i++) {
    const day = addDays(state.lastDate, i);
    const week = isoWeek(day);
    const spent = perWeek.get(week) ?? 0;
    if (spent >= rules.freezesPerWeek) return { covered: false, dates: [], weeks: [] };
    perWeek.set(week, spent + 1);
    dates.push(day);
  }
  return { covered: true, dates, weeks: dates.map(isoWeek) };
}
