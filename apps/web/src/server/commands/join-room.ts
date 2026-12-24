import 'server-only';
import {
  JoinRoomInput,
  RoomCode,
  normaliseRoomCodeInput,
  type CommandResult,
} from '@quizcrown/contracts';
import {
  firstEligibleRound,
  latePlayerState,
  teamForLateJoiner,
  type PlayerState,
} from '@quizcrown/game-engine';
import { z } from 'zod';
import { ANALYTICS_HEADERS } from '../analytics';
import { overLimit } from '../rate-limit';
import { badInput, badReply, checkName, dbFailure, fail, ok, type CommandContext } from './context';

const Reply = z.object({
  roomId: z.uuid(),
  code: RoomCode,
  playerId: z.uuid(),
  rejoined: z.boolean(),
  serverNow: z.number(),
  game: z
    .object({
      id: z.uuid(),
      inGame: z.boolean(),
      rounds: z.array(z.object({ roundNo: z.int(), introAt: z.number().nullable() })),
    })
    .nullable(),
});

/** Joining while a game runs: from which round, or only from the next game. */
export type LateJoin = { firstRoundNo: number } | 'nextGame' | null;
export interface JoinedRoom {
  roomId: string;
  code: RoomCode;
  playerId: string;
  rejoined: boolean;
  late: LateJoin;
}

/**
 * Join, or come back to, a room. If a game is running, the engine picks the first round whose
 * intro hasn't started (docs/tech/05#who-plays-a-round), and the player joins the game from there.
 */
export async function joinRoom(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<JoinedRoom>> {
  const input = JoinRoomInput.safeParse(raw);
  if (!input.success) return badInput('joinRoom');
  // Counted before the code is checked: wrong codes are what this limit is for.
  if (await overLimit(ctx.db, 'join', ctx)) return fail('join.error.rateLimited');
  const code = RoomCode.safeParse(normaliseRoomCodeInput(input.data.code));
  if (!code.success) return fail('join.error.notFound');
  const name = await checkName(ctx, input.data.nickname);
  if (!name.ok) return name;

  const join = ctx.db.rpc('join_room', {
    p_user_id: ctx.userId,
    p_code: code.data,
    p_nickname: name.nickname,
    p_nickname_key: name.key,
    p_avatar: input.data.avatar,
  });
  // How they arrived, for room_joined (ADR-0025): the invite link, its QR code or the share sheet.
  const { data, error } = await (input.data.via
    ? join.setHeader(ANALYTICS_HEADERS.referral, input.data.via)
    : join);
  if (error) return dbFailure('join_room', error);
  const reply = Reply.safeParse(data);
  if (!reply.success) return badReply('join_room');
  const { roomId, playerId, rejoined, game, serverNow } = reply.data;

  // In the room but not in the running game: a new player, or one who was offline at the start.
  let late: LateJoin = null;
  if (game && !game.inGame) {
    const firstRoundNo = firstEligibleRound(game.rounds, serverNow);
    if (firstRoundNo === null) {
      late = 'nextGame';
    } else {
      const added = await addLatePlayer(ctx, game.id, playerId, firstRoundNo);
      if (!added.ok) return added;
      late = added.value;
    }
  }
  return ok({ roomId, code: reply.data.code, playerId, rejoined, late });
}

const GamePlayerRow = z.object({
  player_id: z.uuid(),
  first_round_no: z.int(),
  score: z.int(),
  streak: z.int(),
  best_streak: z.int(),
  correct_count: z.int(),
  correct_t_ms: z.int(),
  rank: z.int(),
  prev_rank: z.int().nullable(),
  halftime_rank: z.int().nullable(),
  team_slot: z.int().nullable(),
});

async function addLatePlayer(
  ctx: CommandContext,
  gameId: string,
  playerId: string,
  firstRoundNo: number,
): Promise<CommandResult<LateJoin>> {
  const { data, error } = await ctx.db
    .from('game_players')
    .select(
      'player_id, first_round_no, score, streak, best_streak, correct_count, correct_t_ms, rank, prev_rank, halftime_rank, team_slot',
    )
    .eq('game_id', gameId);
  if (error) return dbFailure('game_players', error);
  const rows = z.array(GamePlayerRow).safeParse(data);
  if (!rows.success) return badReply('game_players');
  const players: PlayerState[] = rows.data.map((r) => ({
    playerId: r.player_id,
    firstRoundNo: r.first_round_no,
    score: r.score,
    streak: r.streak,
    bestStreak: r.best_streak,
    correctCount: r.correct_count,
    correctTMs: r.correct_t_ms,
    rank: r.rank,
    prevRank: r.prev_rank,
    halftimeRank: r.halftime_rank,
  }));
  const { rank } = latePlayerState(players, playerId, firstRoundNo);
  // A team game (ADR-0037): the smallest team, as the engine decides.
  const sizes = new Map<string, number>();
  for (const r of rows.data) {
    if (r.team_slot !== null)
      sizes.set(String(r.team_slot), (sizes.get(String(r.team_slot)) ?? 0) + 1);
  }
  const team =
    sizes.size > 0 ? { p_team_slot: Number(teamForLateJoiner(sortedBySlot(sizes))) } : {};

  const added = await ctx.db.rpc('add_late_player', {
    p_game_id: gameId,
    p_player_id: playerId,
    p_first_round_no: firstRoundNo,
    p_rank: rank,
    ...team,
  });
  // The round's intro started while we were working it out: they play from the next game.
  if (added.error?.message === 'state.late.nextGame') return ok('nextGame');
  if (added.error) return dbFailure('add_late_player', added.error);
  return ok({ firstRoundNo });
}

/** Teams in slot order, so a tie goes to the first team in the room's order. */
function sortedBySlot(sizes: ReadonlyMap<string, number>): Map<string, number> {
  return new Map([...sizes].sort(([a], [b]) => Number(a) - Number(b)));
}
