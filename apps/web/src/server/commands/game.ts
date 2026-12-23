import 'server-only';
import {
  AgeRating,
  CategoryId,
  CloseRoundInput,
  Difficulty,
  GameSettings,
  Pacing,
  RoomInput,
  SubmitAnswerInput,
  type CommandResult,
} from '@quizcrown/contracts';
import { Regions } from '@quizcrown/contracts/regions';
import {
  NotEnoughQuestionsError,
  calibratedDifficulty,
  closeRound as scoreRound,
  getRuleset,
  pacingFor,
  planGame,
} from '@quizcrown/game-engine';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import type { Json } from '../database.types';
import { log } from '../log';
import { overLimit } from '../rate-limit';
import { crownMatchStarts, settleCrownMatch } from './crown';
import {
  CURRENT_RULESET,
  badInput,
  badReply,
  dbFailure,
  fail,
  ok,
  type CommandContext,
} from './context';

// The game's two server decisions (docs/tech/05#who-moves-the-game-forward): start a game and
// close a round. The engine decides; the database checks, stores and broadcasts.

const GameStart = z.object({
  settings: GameSettings,
  players: z.array(z.uuid()),
  candidates: z.array(
    z.object({
      id: z.uuid(),
      categoryId: CategoryId,
      difficulty: Difficulty,
      ageRating: AgeRating,
      regions: Regions,
      lastSeenAt: z.number().nullable(),
      /** First answers and right ones so far, all modes (ADR-0025). */
      answered: z.number().int().nonnegative(),
      correct: z.number().int().nonnegative(),
    }),
  ),
});

/** Host only: plan the game with the engine and store it. Round 1's intro starts now. */
export async function startGame(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ gameId: string }>> {
  const input = RoomInput.safeParse(raw);
  if (!input.success) return badInput('startGame');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  return startGameIn(ctx, input.data.roomId);
}

/** Plans and starts a game in a room the caller hosts; for rooms and solo (ADR-0031). */
export async function startGameIn(
  ctx: CommandContext,
  roomId: string,
): Promise<CommandResult<{ gameId: string }>> {
  const loaded = await ctx.db.rpc('load_game_start', {
    p_user_id: ctx.userId,
    p_room_id: roomId,
  });
  if (loaded.error) return dbFailure('load_game_start', loaded.error);
  const start = GameStart.safeParse(loaded.data);
  if (!start.success) return badReply('load_game_start');

  const ruleset = CURRENT_RULESET;
  const pacing = pacingFor(ruleset, start.data.settings.pace);
  // Chosen on the server, stored with the game: the same seed replays the same game.
  const seed = randomInt(0, 2 ** 32);
  let plan;
  try {
    plan = planGame({
      ruleset,
      settings: start.data.settings,
      seed,
      // Measured difficulty replaces the author's label once a question has enough answers.
      candidates: start.data.candidates.map((c) => ({
        ...c,
        difficulty: calibratedDifficulty({
          authored: c.difficulty,
          answered: c.answered,
          correct: c.correct,
        }),
      })),
      players: start.data.players,
    });
  } catch (error) {
    if (error instanceof NotEnoughQuestionsError) return fail('setup.host.notEnough');
    throw error;
  }

  const started = await ctx.db.rpc('start_game', {
    p_user_id: ctx.userId,
    p_room_id: roomId,
    p_plan: {
      rulesetId: ruleset.id,
      rulesetVersion: ruleset.version,
      pacing,
      answerGraceMs: ruleset.scoring.acceptanceGraceMs,
      seed,
      introMs: pacing.introMs,
      rounds: plan.rounds,
      players: start.data.players,
      // A crown room's game plays for the crown while the day's limit allows (ADR-0033).
      ...((await crownMatchStarts(ctx.db, roomId)) ? { crownMatch: true } : {}),
    } as unknown as Json,
  });
  if (started.error) return dbFailure('start_game', started.error);
  const reply = z.object({ gameId: z.uuid() }).safeParse(started.data);
  if (!reply.success) return badReply('start_game');
  return ok({ gameId: reply.data.gameId });
}

export interface AnswerReceipt {
  answered: number;
  eligible: number;
  /** This was the last answer, and the round closed with it. */
  closed: boolean;
}

/** Lock in an answer. The last eligible answer closes the round in the same request. */
export async function submitAnswer(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<AnswerReceipt>> {
  const input = SubmitAnswerInput.safeParse(raw);
  if (!input.success) return badInput('submitAnswer');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');

  const { data, error } = await ctx.db.rpc('submit_answer', {
    p_user_id: ctx.userId,
    p_round_id: input.data.roundId,
    p_choice: input.data.choice,
  });
  if (error) return dbFailure('submit_answer', error);
  const reply = z
    .object({ answered: z.int(), eligible: z.int(), allAnswered: z.boolean() })
    .safeParse(data);
  if (!reply.success) return badReply('submit_answer');

  let closed = false;
  if (reply.data.allAnswered) {
    const result = await closeRoundFor(ctx, input.data.roundId);
    if (!result.ok) return result;
    closed = result.value.status === 'applied';
  }
  return ok({ answered: reply.data.answered, eligible: reply.data.eligible, closed });
}

export type CloseStatus = 'applied' | 'closed' | 'too_early';

/**
 * Close a round whose time is up. Any member may ask; only the first call does anything
 * (ADR-0004), and a call before the deadline is a quiet `too_early`.
 */
export async function closeRound(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ status: CloseStatus }>> {
  const input = CloseRoundInput.safeParse(raw);
  if (!input.success) return badInput('closeRound');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  return closeRoundFor(ctx, input.data.roundId);
}

const CloseLoad = z.object({
  status: z.string(),
  closable: z.boolean(),
  rulesetId: z.string(),
  rulesetVersion: z.int(),
  pacing: Pacing,
  questionCount: z.int(),
  round: z.object({
    roundNo: z.int(),
    revealedAt: z.number(),
    endsAt: z.number(),
    timeLimitMs: z.int(),
    correctChoice: z.int(),
  }),
  players: z.array(
    z.object({
      playerId: z.uuid(),
      firstRoundNo: z.int(),
      score: z.int(),
      streak: z.int(),
      bestStreak: z.int(),
      correctCount: z.int(),
      correctTMs: z.int(),
      rank: z.int(),
      prevRank: z.int().nullable(),
      halftimeRank: z.int().nullable(),
    }),
  ),
  answers: z.array(z.object({ playerId: z.uuid(), choice: z.int(), receivedAt: z.number() })),
  eligible: z.array(z.uuid()),
  answerCount: z.int(),
  latestReceivedAt: z.number().nullable(),
});

/** An answer can slip in between scoring and storing; then the round is scored again. */
const MAX_ATTEMPTS = 3;

async function closeRoundFor(
  ctx: CommandContext,
  roundId: string,
): Promise<CommandResult<{ status: CloseStatus }>> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const loaded = await ctx.db.rpc('load_round_for_close', {
      p_user_id: ctx.userId,
      p_round_id: roundId,
    });
    if (loaded.error) return dbFailure('load_round_for_close', loaded.error);
    const load = CloseLoad.safeParse(loaded.data);
    if (!load.success) return badReply('load_round_for_close');
    if (load.data.status !== 'scheduled') return ok({ status: 'closed' });
    if (!load.data.closable) return ok({ status: 'too_early' });

    const outcome = scoreRound({
      ruleset: getRuleset({ id: load.data.rulesetId, version: load.data.rulesetVersion }),
      questionCount: load.data.questionCount,
      round: load.data.round,
      players: load.data.players,
      answers: load.data.answers,
      eligible: load.data.eligible,
      pacing: load.data.pacing,
    });

    const applied = await ctx.db.rpc('apply_round_result', {
      p_user_id: ctx.userId,
      p_round_id: roundId,
      p_answer_count: load.data.answerCount,
      // Null when nobody answered. The generated types can't express a nullable SQL argument.
      p_latest_received_at: load.data.latestReceivedAt as unknown as number,
      p_outcome: outcome as unknown as Json,
    });
    if (applied.error) return dbFailure('apply_round_result', applied.error);
    const status = z
      .object({ status: z.enum(['applied', 'closed', 'too_early', 'stale']) })
      .safeParse(applied.data);
    if (!status.success) return badReply('apply_round_result');
    // The last round's close finishes the game: a crown match settles now, before the podium ends,
    // so the crown moment is ready (ADR-0033). The sweep catches any that fail here.
    if (status.data.status === 'applied' && load.data.round.roundNo === load.data.questionCount) {
      await settleFinishedGame(ctx, roundId);
    }
    if (status.data.status !== 'stale') return ok({ status: status.data.status });
  }
  log.warn('closeRound.stale', { roundId });
  return fail('stale');
}

async function settleFinishedGame(ctx: CommandContext, roundId: string): Promise<void> {
  const { data } = await ctx.db.from('rounds').select('game_id').eq('id', roundId).maybeSingle();
  if (data) await settleCrownMatch(ctx.db, data.game_id);
}

export type AdvanceStatus = 'advanced' | 'too_early' | 'none';

/**
 * Host only: Next, from a reveal or a leaderboard (ADR-0034). The database decides whether the
 * screen has shown long enough, by its own clock; a tap too soon or too late changes nothing.
 */
export async function advanceRound(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ status: AdvanceStatus }>> {
  const input = RoomInput.safeParse(raw);
  if (!input.success) return badInput('advanceRound');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const { data, error } = await ctx.db.rpc('advance_round', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
  });
  if (error) return dbFailure('advance_round', error);
  const reply = z.object({ status: z.enum(['advanced', 'too_early', 'none']) }).safeParse(data);
  if (!reply.success) return badReply('advance_round');
  return ok({ status: reply.data.status });
}
