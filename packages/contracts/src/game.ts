import { z } from 'zod';
import { CategoryId } from './question.ts';

/**
 * What the host chooses (design guide §13.4). Which counts and time limits are allowed is the
 * ruleset's business: the engine checks those against `ruleset.game`.
 */
export const GameDifficulty = z.enum(['easy', 'mixed', 'hard']);
export type GameDifficulty = z.infer<typeof GameDifficulty>;

/** How long the screens between questions stay (ADR-0034). */
export const GamePace = z.enum(['quick', 'relaxed']);
export type GamePace = z.infer<typeof GamePace>;

/**
 * Where the room is set (ADR-0044): the crown on its stand in a room the host picks. Decoration
 * only: the engine never reads it. Absent means the Crown Room.
 */
export const SceneId = z.enum(['crownRoom', 'library', 'observatory', 'nightGarden']);
export type SceneId = z.infer<typeof SceneId>;

/** A phone or big screen switched its music (ADR-0044): recorded as music_toggled. */
export const MusicToggledInput = z.strictObject({ roomId: z.uuid(), on: z.boolean() });
export type MusicToggledInput = z.infer<typeof MusicToggledInput>;

/** The kinds of question a game can mix (ADR-0037). `choice` is four answers, always on. */
export const RoundType = z.enum(['choice', 'trueFalse', 'closest', 'picture', 'sound']);
export type RoundType = z.infer<typeof RoundType>;

/** Our own team names (ADR-0037, design guide §22 R7): chosen, never typed, so nothing to filter. */
export const TeamName = z.enum([
  'comets',
  'owls',
  'foxes',
  'lanterns',
  'rockets',
  'waves',
  'pines',
  'sparks',
]);
export type TeamName = z.infer<typeof TeamName>;

export const TeamSettings = z.strictObject({
  count: z.int().min(2).max(4),
  /** Players pick a team in the lobby, or the server balances them when the game starts. */
  mode: z.enum(['pick', 'balance']),
});
export type TeamSettings = z.infer<typeof TeamSettings>;

export const GameSettings = z.strictObject({
  categories: z
    .array(CategoryId)
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, { error: 'Each category once' }),
  difficulty: GameDifficulty,
  questionCount: z.int().positive(),
  timeLimitMs: z.int().positive(),
  familyFriendly: z.boolean(),
  /** Absent in rooms made before `classic@v2`: those play at the ruleset's default pace. */
  pace: GamePace.optional(),
  /**
   * From `classic@v3` (ADR-0037). Absent: four answers only, no surprises, no teams. `choice`
   * is always in the list.
   */
  roundTypes: z
    .array(RoundType)
    .refine((types) => types.includes('choice'), { error: 'Four answers is always on' })
    .refine((types) => new Set(types).size === types.length, { error: 'Each type once' })
    .optional(),
  surprises: z.boolean().optional(),
  teams: TeamSettings.optional(),
  /** With the SCENES switch (ADR-0044). Absent: the Crown Room. */
  scene: SceneId.optional(),
});
export type GameSettings = z.infer<typeof GameSettings>;

/** Player ids inside the engine and its outputs. The database issues them as uuids. */
const playerId = z.string().min(1);

/** One banner per round on the leaderboard, picked by the engine (design guide §10). */
export const Moment = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('allCorrect') }),
  z.strictObject({ kind: z.literal('climb'), playerId, places: z.int().positive() }),
  z.strictObject({ kind: z.literal('streak'), playerId, streak: z.int().positive() }),
]);
export type Moment = z.infer<typeof Moment>;

/** End-of-game awards (design guide §12), in display order. One player can win several. */
export const Award = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('brainiac'), playerId, score: z.int().nonnegative() }),
  /** Mean response time on correct answers, in ms. */
  z.strictObject({ kind: z.literal('speed'), playerId, avgTMs: z.int().nonnegative() }),
  /** Rank at halftime and at the end. */
  z.strictObject({
    kind: z.literal('comeback'),
    playerId,
    from: z.int().positive(),
    to: z.int().positive(),
  }),
  /** Correct answers, and the final place outside the top 3. */
  z.strictObject({
    kind: z.literal('unlucky'),
    playerId,
    correct: z.int().positive(),
    place: z.int().min(4),
  }),
  /** From `classic@v3` (ADR-0037). Second place, and how far behind first. */
  z.strictObject({ kind: z.literal('photo'), playerId, gap: z.int().nonnegative() }),
  /** The fastest single correct answer: its response time and its question. */
  z.strictObject({
    kind: z.literal('lightning'),
    playerId,
    tMs: z.int().nonnegative(),
    roundNo: z.int().positive(),
  }),
  /** Answered every question they played. */
  z.strictObject({ kind: z.literal('steady'), playerId, answered: z.int().positive() }),
  /** The most points after halftime. */
  z.strictObject({ kind: z.literal('bloomer'), playerId, points: z.int().positive() }),
  /** Right answers on questions most of the room got wrong. */
  z.strictObject({ kind: z.literal('bold'), playerId, correct: z.int().positive() }),
]);
export type Award = z.infer<typeof Award>;
