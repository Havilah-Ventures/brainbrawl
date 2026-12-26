import type {
  AgeRating,
  CategoryId,
  Difficulty,
  GameSettings,
  RoundType,
  Ruleset,
} from '@quizcrown/contracts';
import { capKeys, regionCap } from '@quizcrown/contracts/regions';
import { newPlayerState, type PlayerState } from './player-state';
import { seededRandom, shuffle } from './rng';
import { assertSettings } from './settings';

export interface CandidateQuestion {
  id: string;
  categoryId: CategoryId;
  difficulty: Difficulty;
  ageRating: AgeRating;
  /** `["global"]`, or the countries and regions the question needs knowledge of (ADR-0026). */
  regions: readonly string[];
  /** When this room last saw the question (epoch ms), or null if it never has. */
  lastSeenAt: number | null;
  /** The question's format (ADR-0037). Absent: four answers. */
  type?: RoundType;
}

/** `optionOrder[slot]` is the authored option shown in display slot `slot` (A–D). */
export type OptionOrder = [number, number, number, number];

export interface PlannedRound {
  roundNo: number;
  questionId: string;
  optionOrder: OptionOrder;
  /** From `classic@v3` (ADR-0037): the round's format. */
  type?: RoundType;
}

export interface GamePlan {
  rounds: PlannedRound[];
  players: PlayerState[];
}

/** Thrown when the chosen categories can't fill the game, even after relaxing the difficulty. */
export class NotEnoughQuestionsError extends Error {
  readonly available: number;
  readonly needed: number;
  constructor(available: number, needed: number) {
    super(`Only ${String(available)} questions match; the game needs ${String(needed)}`);
    this.name = 'NotEnoughQuestionsError';
    this.available = available;
    this.needed = needed;
  }
}

/** Difficulty preference: the host's choice first, then the nearest levels as a top-up. */
const PREFERENCE: Record<GameSettings['difficulty'], Difficulty[][]> = {
  easy: [['easy'], ['medium'], ['hard']],
  mixed: [['easy', 'medium', 'hard']],
  hard: [['hard'], ['medium'], ['easy']],
};

/**
 * Chooses and orders a game's questions and shuffles each question's options (docs/tech/05).
 *
 * - Only the host's categories; family-friendly draws only `all`-rated questions.
 * - At most 1 in 10 questions from any one country or world region (ADR-0026).
 * - Questions the players have never seen come first, spread across the chosen categories, at
 *   every level before any repeat (the host's level first, then the nearest): a rematch repeats
 *   nothing while the categories hold an unseen question. Then the least recently seen. So a game
 *   always starts while the bank has enough questions.
 * - `classic@v3` with other round types on (ADR-0037): each type fills its share first, while the
 *   bank has them, so a host who turns one on sees it; four answers fill the rest, and the rounds
 *   are then shuffled so the formats spread through the game.
 * - Same input and seed → same plan, so a game can be replayed exactly.
 */
export function planGame(input: {
  ruleset: Readonly<Ruleset>;
  settings: GameSettings;
  seed: number;
  candidates: readonly CandidateQuestion[];
  /** Connected players, in join order. */
  players: readonly string[];
}): GamePlan {
  const { ruleset, settings, seed, candidates, players } = input;
  assertSettings(ruleset, settings);
  if (players.length === 0) throw new RangeError('A game needs at least one player');
  if (new Set(players).size !== players.length) throw new RangeError('Duplicate player');
  if (new Set(candidates.map((c) => c.id)).size !== candidates.length) {
    throw new RangeError('Duplicate candidate question');
  }

  const random = seededRandom(seed);
  const pool = candidates.filter(
    (c) =>
      settings.categories.includes(c.categoryId) &&
      (!settings.familyFriendly || c.ageRating === 'all'),
  );

  // Fair for the world (ADR-0026): at most 1 in 10 questions from one country or region. Global
  // questions count against nothing. A question that would break the cap is skipped, never
  // squeezed in; seed:build checks that every category can fill a game within it.
  const cap = regionCap(settings.questionCount);
  const used = new Map<string, number>();
  const fits = (q: CandidateQuestion) => capKeys(q.regions).every((k) => (used.get(k) ?? 0) < cap);

  // The round-type mix (ADR-0037): each other format up to its share; four answers fill the rest.
  const typeCap = (type: RoundType) =>
    type === 'choice'
      ? Infinity
      : (settings.roundTypes ?? ['choice']).includes(type) && ruleset.rounds
        ? Math.floor((ruleset.rounds.perTen[type] * settings.questionCount) / 10)
        : 0;
  const typeUsed = new Map<RoundType, number>();
  const typeFits = (q: CandidateQuestion) => {
    const type = q.type ?? 'choice';
    return (typeUsed.get(type) ?? 0) < typeCap(type);
  };

  // The other types' shares come first; with none on, one pass draws as every ruleset always has.
  const mixing = (settings.roundTypes ?? []).some((type) => type !== 'choice' && typeCap(type) > 0);
  const passes: ((q: CandidateQuestion) => boolean)[] = mixing
    ? [(q) => (q.type ?? 'choice') !== 'choice', (q) => (q.type ?? 'choice') === 'choice']
    : [() => true];

  // No repeats while anything is unseen: every level's unseen questions (the host's level first)
  // come before any question the players have seen, so a rematch never repeats a question while
  // the chosen categories still hold one they haven't had. Then repeats, least recently seen first.
  const phases: ((q: CandidateQuestion) => boolean)[] = [
    (q) => q.lastSeenAt === null,
    (q) => q.lastSeenAt !== null,
  ];
  const picked: CandidateQuestion[] = [];
  for (const pass of passes) {
    for (const phase of phases) {
      for (const levels of PREFERENCE[settings.difficulty]) {
        if (picked.length >= settings.questionCount) break;
        const group = pool.filter(
          (c) =>
            levels.includes(c.difficulty) && typeCap(c.type ?? 'choice') > 0 && pass(c) && phase(c),
        );
        for (const q of order(group, random)) {
          if (picked.length >= settings.questionCount) break;
          if (!fits(q) || !typeFits(q)) continue;
          picked.push(q);
          for (const key of capKeys(q.regions)) used.set(key, (used.get(key) ?? 0) + 1);
          typeUsed.set(q.type ?? 'choice', (typeUsed.get(q.type ?? 'choice') ?? 0) + 1);
        }
      }
    }
  }
  if (picked.length < settings.questionCount) {
    throw new NotEnoughQuestionsError(picked.length, settings.questionCount);
  }
  const played = mixing ? shuffle(picked, random) : picked;

  return {
    rounds: played.map((q, i) => {
      const type = q.type ?? 'choice';
      // True or false keeps True as A and False as B; a number has no options to shuffle.
      const optionOrder =
        type === 'trueFalse' || type === 'closest'
          ? ([0, 1, 2, 3] as OptionOrder)
          : (shuffle([0, 1, 2, 3], random) as OptionOrder);
      return {
        roundNo: i + 1,
        questionId: q.id,
        optionOrder,
        ...(ruleset.rounds ? { type } : {}),
      };
    }),
    players: players.map((id) => newPlayerState(id)),
  };
}

/** Unseen first, taking categories in turn; then seen, least recently seen first. */
function order(group: readonly CandidateQuestion[], random: () => number): CandidateQuestion[] {
  const shuffled = shuffle(group, random);

  const byCategory = new Map<CategoryId, CandidateQuestion[]>();
  for (const q of shuffled) {
    if (q.lastSeenAt !== null) continue;
    const list = byCategory.get(q.categoryId) ?? [];
    list.push(q);
    byCategory.set(q.categoryId, list);
  }
  const unseen: CandidateQuestion[] = [];
  const queues = [...byCategory.values()];
  for (let i = 0; queues.some((q) => i < q.length); i++) {
    for (const queue of queues) {
      const q = queue[i];
      if (q) unseen.push(q);
    }
  }

  // Array.prototype.sort is stable, so ties keep their shuffled order.
  const seen = shuffled
    .flatMap((q) => (q.lastSeenAt === null ? [] : [{ q, at: q.lastSeenAt }]))
    .sort((a, b) => a.at - b.at)
    .map(({ q }) => q);

  return [...unseen, ...seen];
}
