import 'server-only';
import {
  AgeRating,
  CategoryId,
  CloseRoundInput,
  Difficulty,
  GameSettings,
  Pacing,
  RoomInput,
  RoundType,
  SubmitAnswerInput,
  TeamName,
  type CommandResult,
} from '@quizcrown/contracts';
import { Regions } from '@quizcrown/contracts/regions';
import {
  NotEnoughQuestionsError,
  balanceTeams,
  calibratedDifficulty,
  closeRound as scoreRound,
  emptyTeams,
  getRuleset,
  multiplierFor,
  pacingFor,
  planGame,
  planSurprises,
  scoreTeams,
  teamForLateJoiner,
  timeLimitFor,
  type RoundInput,
  type SubmittedAnswer,
} from '@quizcrown/game-engine';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import type { Json } from '../database.types';
import { log } from '../log';
import { overLimit } from '../rate-limit';
import { crownMatchStarts, settleCrownMatch } from './crown';
import {
  badInput,
  badReply,
  dbFailure,
  currentRuleset,
  fail,
  ok,
  playableSettings,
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
      /** ADR-0037: present when the question isn't four answers, and a sound's length. */
      type: RoundType.optional(),
      clipMs: z.int().positive().optional(),
    }),
  ),
  /** A team room (ADR-0037): its names in slot order, and the players' picks. */
  teams: z
    .object({
      names: z.array(TeamName).min(2).max(4),
      picks: z.record(z.uuid(), z.int().min(0).max(3)),
    })
    .nullable()
    .default(null),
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

  const ruleset = currentRuleset();
  // What this ruleset offers of the room's settings (ROUNDS may have been turned off since).
  const settings = playableSettings(start.data.settings);
  const pacing = pacingFor(ruleset, settings.pace);
  // Chosen on the server, stored with the game: the same seed replays the same game.
  const seed = randomInt(0, 2 ** 32);
  let plan;
  try {
    plan = planGame({
      ruleset,
      settings,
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

  // A crown room's game plays for the crown while the day's limit allows (ADR-0033), on standard
  // points: no surprises in a crown match.
  const crownMatch = await crownMatchStarts(ctx.db, roomId);
  const surprises = planSurprises({
    ruleset,
    questionCount: plan.rounds.length,
    seed,
    enabled: settings.surprises === true,
    crownMatch,
  });
  // Teams (ADR-0037): never in a crown match, and only when the ruleset offers them.
  let teams: { names: TeamName[]; teamOf: Record<string, number> } | null = null;
  if (ruleset.teams && settings.teams && start.data.teams && !crownMatch) {
    const teamOf = makeTeams({
      mode: settings.teams.mode,
      count: start.data.teams.names.length,
      players: start.data.players,
      picks: start.data.teams.picks,
      seed,
    });
    if (!teamOf) return fail('lobby.teamNeedsPlayer');
    teams = { names: start.data.teams.names, teamOf };
  }

  const clipOf = new Map(start.data.candidates.map((c) => [c.id, c.clipMs]));
  const rounds = plan.rounds.map((round) => {
    // classic@v1 and v2 send exactly what they always did.
    if (!ruleset.rounds) return round;
    const type = round.type ?? 'choice';
    const clipMs = clipOf.get(round.questionId);
    return {
      ...round,
      type,
      // True or false is shown True then False; closest number has no options.
      optionOrder: type === 'trueFalse' ? [0, 1] : type === 'closest' ? [] : round.optionOrder,
      multiplier: multiplierFor(surprises, round.roundNo),
      timeLimitMs: timeLimitFor(ruleset, settings.timeLimitMs, {
        type,
        ...(clipMs === undefined ? {} : { clipMs }),
      }),
    };
  });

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
      rounds,
      players: start.data.players,
      ...(crownMatch ? { crownMatch: true } : {}),
      ...(teams
        ? {
            teams: teams.names.map((name, slot) => ({ slot, name })),
            teamOf: teams.teamOf,
          }
        : {}),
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

  // A tap or, in a closest-number round, a number (ADR-0037); the database checks which fits.
  const { data, error } = await ctx.db.rpc('submit_answer', {
    p_user_id: ctx.userId,
    p_round_id: input.data.roundId,
    // The generated types can't express a nullable SQL argument.
    p_choice: (input.data.choice ?? null) as unknown as number,
    ...(input.data.value === undefined ? {} : { p_value: input.data.value }),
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

/**
 * Each player's team (ADR-0037, design guide §22 R7), or null when a team would have no one.
 * Pick mode keeps every pick and sends the rest, in join order, to the smallest team; balance
 * mode deals everyone out by the engine.
 */
function makeTeams(input: {
  mode: 'pick' | 'balance';
  count: number;
  players: readonly string[];
  picks: Readonly<Record<string, number>>;
  seed: number;
}): Record<string, number> | null {
  const slots = Array.from({ length: input.count }, (_, i) => String(i));
  const teamOf = new Map<string, string>();
  if (input.mode === 'balance') {
    if (input.players.length < input.count) return null;
    for (const [player, slot] of balanceTeams(input.players, slots, input.seed)) {
      teamOf.set(player, slot);
    }
  } else {
    const sizes = new Map(slots.map((slot) => [slot, 0]));
    const add = (player: string, slot: string) => {
      teamOf.set(player, slot);
      sizes.set(slot, (sizes.get(slot) ?? 0) + 1);
    };
    for (const player of input.players) {
      const pick = input.picks[player];
      if (pick !== undefined && pick < input.count) add(player, String(pick));
    }
    for (const player of input.players) {
      if (!teamOf.has(player)) add(player, teamForLateJoiner(sizes));
    }
    if (emptyTeams(sizes).length > 0) return null;
  }
  return Object.fromEntries([...teamOf].map(([player, slot]) => [player, Number(slot)]));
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
    correctChoice: z.int().optional(),
    // ADR-0037
    type: RoundType.default('choice'),
    multiplier: z.int().positive().default(1),
    optionCount: z.union([z.literal(2), z.literal(4)]).optional(),
    answer: z.number().optional(),
  }),
  nextTimeLimitMs: z.int().positive().nullable().default(null),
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
      // The new awards' running totals (classic@v3)
      answeredCount: z.int(),
      halftimeScore: z.int().nullable(),
      fastestTMs: z.int().nullable(),
      fastestRoundNo: z.int().nullable(),
      boldCount: z.int(),
    }),
  ),
  answers: z.array(
    z.object({
      playerId: z.uuid(),
      choice: z.int().optional(),
      value: z.number().optional(),
      receivedAt: z.number(),
    }),
  ),
  eligible: z.array(z.uuid()),
  answerCount: z.int(),
  latestReceivedAt: z.number().nullable(),
  // A team game (ADR-0037): the teams so far, and each player's team
  teams: z
    .array(
      z.object({
        teamId: z.string(),
        score: z.int(),
        rank: z.int(),
        prevRank: z.int().nullable(),
      }),
    )
    .optional(),
  teamOf: z.record(z.uuid(), z.string()).optional(),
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
      round: roundInput(load.data.round),
      players: load.data.players,
      answers: load.data.answers.map(submitted),
      eligible: load.data.eligible,
      pacing: load.data.pacing,
      ...(load.data.nextTimeLimitMs === null ? {} : { nextTimeLimitMs: load.data.nextTimeLimitMs }),
    });

    const applied = await ctx.db.rpc('apply_round_result', {
      p_user_id: ctx.userId,
      p_round_id: roundId,
      p_answer_count: load.data.answerCount,
      // Null when nobody answered. The generated types can't express a nullable SQL argument.
      p_latest_received_at: load.data.latestReceivedAt as unknown as number,
      p_outcome: (load.data.teams
        ? {
            ...outcome,
            teams: scoreTeams({
              teams: load.data.teams,
              teamOf: new Map(Object.entries(load.data.teamOf ?? {})),
              results: outcome.results,
            }),
          }
        : outcome) as unknown as Json,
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

/** The engine's round: a slot to match, or a closest number's answer (ADR-0037). */
function roundInput(round: z.infer<typeof CloseLoad>['round']): RoundInput {
  const { type, multiplier, optionCount, answer, correctChoice, ...timing } = round;
  const multiplied = multiplier > 1 ? { multiplier } : {};
  if (type === 'closest') return { ...timing, answer: Number(answer), ...multiplied };
  const options: 2 | 4 = optionCount === 2 ? 2 : 4;
  return { ...timing, correctChoice: Number(correctChoice), optionCount: options, ...multiplied };
}

function submitted(a: z.infer<typeof CloseLoad>['answers'][number]): SubmittedAnswer {
  return {
    playerId: a.playerId,
    receivedAt: a.receivedAt,
    ...(a.choice === undefined ? {} : { choice: a.choice }),
    ...(a.value === undefined ? {} : { value: a.value }),
  };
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
