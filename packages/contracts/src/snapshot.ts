import { z } from 'zod';
import { Avatar } from './avatar.ts';
import { Award, GameSettings, Moment } from './game.ts';
import { RoomCode } from './ids.ts';
import { CategoryId, Difficulty } from './question.ts';
import { Pacing } from './ruleset.ts';

// The shapes the database sends to phones (docs/tech/05#contracts). Built in SQL by
// get_room_snapshot; a CI test checks the real output against these schemas.

const id = z.uuid();
const epochMs = z.int().nonnegative();
const count = z.int().nonnegative();
const slot = z.int().min(0).max(3);

/** A question as a player sees it: options in display order, never the key. */
export const QuestionView = z.strictObject({
  text: z.string().min(1),
  options: z.tuple([z.string(), z.string(), z.string(), z.string()]),
  categoryId: CategoryId,
  difficulty: Difficulty,
});
export type QuestionView = z.infer<typeof QuestionView>;

/** One row of the leaderboard. */
export const StandingEntry = z.strictObject({
  playerId: id,
  rank: z.int().positive(),
  prevRank: z.int().positive().nullable(),
  score: count,
  streak: count,
  /** Correct answers and the best streak this game, for the final results card. */
  rightAnswers: count,
  bestStreak: count,
});
export type StandingEntry = z.infer<typeof StandingEntry>;

/** A closed round. Each player's own result, and never anyone else's choice. */
export const RoundResult = z.strictObject({
  roundId: id,
  no: z.int().positive(),
  correctChoice: slot,
  explanation: z.string(),
  counts: z.tuple([count, count, count, count]),
  gotIt: count,
  players: z.array(
    z.strictObject({
      playerId: id,
      correct: z.boolean(),
      points: count,
      speedPoints: count,
      streakPoints: count,
      streak: count,
    }),
  ),
  moment: Moment.nullable(),
  next: z.union([z.strictObject({ introAt: epochMs }), z.strictObject({ finishedAt: epochMs })]),
  /**
   * Solo only (ADR-0031): the world's first answers in this display order, all modes, or null
   * under 50. The phone rounds them with the engine's worldSplit.
   */
  world: z
    .strictObject({ picks: z.tuple([count, count, count, count]), missed: count, correct: slot })
    .nullable()
    .optional(),
});
export type RoundResult = z.infer<typeof RoundResult>;

/** The current (latest scheduled) round. `question` is null until it appears. */
export const RoundView = z.strictObject({
  id,
  no: z.int().positive(),
  introAt: epochMs,
  revealedAt: epochMs,
  endsAt: epochMs,
  closedAt: epochMs.nullable(),
  timeLimitMs: z.int().positive(),
  question: QuestionView.nullable(),
  answered: count,
  eligible: count,
  myChoice: slot.nullable(),
});
export type RoundView = z.infer<typeof RoundView>;

export const RoomStatus = z.enum(['lobby', 'playing', 'results', 'closed']);
export const PlayerStatus = z.enum(['active', 'left', 'removed']);

/** The one thing every screen renders from. */
export const RoomSnapshot = z.strictObject({
  v: z.literal(1),
  stateVersion: count,
  serverNow: epochMs,
  room: z.strictObject({
    id,
    code: RoomCode,
    status: RoomStatus,
    hostPlayerId: id.nullable(),
    settings: GameSettings,
    /** A private room of one (ADR-0031). */
    solo: z.boolean().default(false),
    /** A crown match (ADR-0033, design guide §20 C8): there only for a crew's crown room. */
    crown: z
      .strictObject({
        crewName: z.string(),
        /** Room players with a seat in the crew; everyone else plays as a guest. */
        members: z.array(id),
        /** The room player who holds the crown, if they are here. */
        holderPlayerId: id.nullable(),
        /** The current game plays for the crown (a rematch past the day's limit doesn't). */
        counts: z.boolean(),
      })
      .optional(),
    /** Keep this group? (design guide §20, C3): there only once the host made a crew from it. */
    crew: z
      .strictObject({
        crewName: z.string(),
        ownerName: z.string().nullable(),
        /** This phone already has a seat in the crew. */
        joined: z.boolean(),
      })
      .optional(),
    /** A big screen is paired (ADR-0035, design guide §21): there only then. */
    screen: z
      .strictObject({
        /** The paired screens, at most 2, for the host to disconnect. */
        ids: z.array(id).min(1).max(2),
        /** The host chose Buttons only: the question shows only on the big screen. */
        buttonsOnly: z.boolean(),
      })
      .optional(),
  }),
  me: z
    .strictObject({
      playerId: id,
      isHost: z.boolean(),
      inGame: z.boolean(),
      firstRoundNo: z.int().positive().nullable(),
    })
    .nullable(),
  players: z.array(
    z.strictObject({
      id,
      nickname: z.string().min(2).max(16),
      avatar: Avatar,
      status: PlayerStatus,
      connected: z.boolean(),
    }),
  ),
  game: z
    .strictObject({
      id,
      seq: z.int().positive(),
      questionCount: z.int().positive(),
      /** The categories this game was played with (the room's settings may since have changed). */
      categories: GameSettings.shape.categories,
      pacing: Pacing,
      status: z.enum(['playing', 'finished', 'abandoned']),
      round: RoundView.nullable(),
      result: RoundResult.nullable(),
      standings: z.array(StandingEntry),
      final: z
        .strictObject({
          awards: z.array(Award),
          /** The rounds this player was shown, for reporting a question after the game (ADR-0030). */
          questions: z
            .array(
              z.strictObject({
                roundId: id,
                no: z.int().positive(),
                text: z.string(),
                /** The right answer and why, and whether this player got it: for solo results. */
                answer: z.string().optional(),
                explanation: z.string().optional(),
                correct: z.boolean().optional(),
              }),
            )
            .default([]),
        })
        .nullable(),
      rematchVotes: z.array(id),
    })
    .nullable(),
});
export type RoomSnapshot = z.infer<typeof RoomSnapshot>;
