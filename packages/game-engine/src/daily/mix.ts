import type {
  AgeRating,
  CategoryId,
  DailyRuleset,
  Difficulty,
  LocalDate,
} from '@quizcrown/contracts';
import { capKeys, regionCap } from '@quizcrown/contracts/regions';
import { calibratedDifficulty, calibrationV1 } from '../calibration';
import { NotEnoughQuestionsError, type OptionOrder } from '../plan';
import { seededRandom, shuffle } from '../rng';
import { addDays } from './dates';

export interface MixCandidate {
  id: string;
  categoryId: CategoryId;
  /** The author's label. */
  difficulty: Difficulty;
  ageRating: AgeRating;
  regions: readonly string[];
  /** First answers so far, and how many were right (ADR-0025). */
  answered: number;
  correct: number;
}

export interface DailyRound {
  /** Play order, 1 to 7. */
  position: number;
  questionId: string;
  /** `optionOrder[slot]` is the authored option in slot A–D: the same for everyone that day. */
  optionOrder: OptionOrder;
}

const LEVELS: readonly Difficulty[] = ['easy', 'medium', 'hard'];

/**
 * The classic mix (ADR-0024): when no written Daily is scheduled for a date, one is assembled from
 * the pool, so there's never a day without a Daily.
 *
 * - Family-safe only, on the `daily@v1` curve: 2 easy, 3 medium, 2 hard, easiest first.
 * - Calibrated questions first at each level (labels from measured answer rates); the author's
 *   label is used until a question has enough answers.
 * - World-fair: at most 1 in 10 from one country or region, so 1 in a 7-question mix; and at most
 *   `rules.mixCategoryMax` from one category (2 in `daily@v1`, 1 in `daily@v2`).
 * - Question 7, the world stumper, is the hard question the fewest people get right.
 * - If a level runs short, the nearest level fills in, so the mix still has 7 questions.
 * - Same candidates and seed, same mix: the server seeds it with the date.
 */
export function planDailyMix(input: {
  rules: Readonly<DailyRuleset>;
  candidates: readonly MixCandidate[];
  seed: number;
}): DailyRound[] {
  const { rules, candidates, seed } = input;
  if (new Set(candidates.map((c) => c.id)).size !== candidates.length) {
    throw new RangeError('Duplicate candidate question');
  }
  const random = seededRandom(seed);
  const pool = shuffle(
    candidates.filter((c) => c.ageRating === 'all'),
    random,
  ).map((c) => ({
    c,
    level: calibratedDifficulty({
      authored: c.difficulty,
      answered: c.answered,
      correct: c.correct,
    }),
    calibrated: c.answered >= calibrationV1.minAnswers,
    rate: c.answered > 0 ? c.correct / c.answered : null,
  }));
  type Entry = (typeof pool)[number];

  const cap = regionCap(rules.questionCount);
  const regionsUsed = new Map<string, number>();
  const categoriesUsed = new Map<CategoryId, number>();
  const taken = new Set<string>();
  const fits = (e: Entry) =>
    !taken.has(e.c.id) &&
    (categoriesUsed.get(e.c.categoryId) ?? 0) < rules.mixCategoryMax &&
    capKeys(e.c.regions).every((k) => (regionsUsed.get(k) ?? 0) < cap);
  const take = (e: Entry) => {
    taken.add(e.c.id);
    categoriesUsed.set(e.c.categoryId, (categoriesUsed.get(e.c.categoryId) ?? 0) + 1);
    for (const k of capKeys(e.c.regions)) regionsUsed.set(k, (regionsUsed.get(k) ?? 0) + 1);
  };
  // Calibrated first; Array.prototype.sort is stable, so the shuffle breaks ties.
  const byPreference = (level: Difficulty) =>
    pool
      .filter((e) => e.level === level)
      .sort((a, b) => Number(b.calibrated) - Number(a.calibrated));

  const slots: Record<Difficulty, Entry[]> = { easy: [], medium: [], hard: [] };
  for (const level of LEVELS) {
    for (const e of byPreference(level)) {
      if (slots[level].length >= rules.curve[level]) break;
      if (fits(e)) {
        take(e);
        slots[level].push(e);
      }
    }
  }
  // A short level borrows from the nearest one: medium first, then the far end.
  const nearest: Record<Difficulty, Difficulty[]> = {
    easy: ['medium', 'hard'],
    medium: ['easy', 'hard'],
    hard: ['medium', 'easy'],
  };
  for (const level of LEVELS) {
    for (const other of nearest[level]) {
      for (const e of byPreference(other)) {
        if (slots[level].length >= rules.curve[level]) break;
        if (fits(e)) {
          take(e);
          slots[level].push(e);
        }
      }
    }
  }

  const count = slots.easy.length + slots.medium.length + slots.hard.length;
  if (count < rules.questionCount) throw new NotEnoughQuestionsError(count, rules.questionCount);

  // The stumper goes last: the lowest measured rate, with unmeasured questions before measured.
  const hardness = (e: Entry) => (e.rate === null ? -1 : 1 - e.rate);
  const hard = [...slots.hard].sort((a, b) => hardness(a) - hardness(b));
  return [...slots.easy, ...slots.medium, ...hard].map((e, i) => ({
    position: i + 1,
    questionId: e.c.id,
    optionOrder: shuffle([0, 1, 2, 3], random) as OptionOrder,
  }));
}

/**
 * The option order for each question of a written Daily: shuffled once from the date's seed, so
 * every player sees the same slots, as a shared puzzle should.
 */
export function dailyOptionOrders(seed: number, count: number): OptionOrder[] {
  if (!Number.isInteger(count) || count < 0) throw new RangeError('count must be a count');
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => shuffle([0, 1, 2, 3], random) as OptionOrder);
}

/** A whole-number seed from a date, so each day's mix and option order replay exactly. */
export function dateSeed(date: LocalDate): number {
  return Number(date.replaceAll('-', ''));
}

/**
 * The schedule guard (ADR-0024): how many days from `today` on have a written Daily, without a
 * gap, and whether that's below the `daily@v1` minimum of 14.
 */
export function scheduleCover(
  rules: Readonly<DailyRuleset>,
  today: LocalDate,
  scheduled: readonly LocalDate[],
): { daysAhead: number; alert: boolean } {
  const dates = new Set(scheduled);
  let daysAhead = 0;
  while (dates.has(addDays(today, daysAhead))) daysAhead++;
  return { daysAhead, alert: daysAhead < rules.scheduleAheadDays };
}
