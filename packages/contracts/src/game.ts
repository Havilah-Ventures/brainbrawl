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
]);
export type Award = z.infer<typeof Award>;
