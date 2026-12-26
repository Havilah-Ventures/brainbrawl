import { lockedSettings } from './account';
import 'server-only';
import {
  PickTeamInput,
  RemovePlayerInput,
  RoomInput,
  UpdateSettingsInput,
  type CommandResult,
  type GameSettings,
  type TeamName,
} from '@quizcrown/contracts';
import { drawTeamNames } from '@quizcrown/game-engine';
import { randomInt } from 'node:crypto';
import { overLimit } from '../rate-limit';
import {
  badInput,
  dbFailure,
  fail,
  ok,
  settingsAllowed,
  storableSettings,
  type CommandContext,
} from './context';

// The lobby's commands (docs/tech/05#commands). Each is limited by the general command limit;
// the database checks who may do what.

/** Host only, in the lobby or the final results. */
export async function updateSettings(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<null>> {
  const input = UpdateSettingsInput.safeParse(raw);
  if (!input.success || !settingsAllowed(input.data.settings)) return badInput('updateSettings');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const { error } = await ctx.db.rpc('update_settings', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
    p_settings: await lockedSettings(ctx, storableSettings(input.data.settings)),
    // Used only when the room needs names: Teams just turned on, or another number of teams.
    ...teamNames(input.data.settings),
  });
  return error ? dbFailure('update_settings', error) : ok(null);
}

/**
 * Names for a room's teams (ADR-0037, design guide §22 R7): drawn from our own list by the
 * engine, with a seed of the server's. The room takes the first, as many as it has teams: the
 * same as a draw of that many. None when Teams is off.
 */
export function teamNames(settings: GameSettings): { p_team_names?: TeamName[] } {
  return settings.teams ? { p_team_names: drawFour() } : {};
}

function drawFour(): TeamName[] {
  return drawTeamNames(randomInt(0, 2 ** 32), 4);
}

/** Host only, in the lobby or the results, with Teams on: "New names" draws again. */
export async function newTeamNames(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<null>> {
  const input = RoomInput.safeParse(raw);
  if (!input.success) return badInput('newTeamNames');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const { error } = await ctx.db.rpc('set_team_names', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
    p_names: drawFour(),
    p_redraw: true,
  });
  return error ? dbFailure('set_team_names', error) : ok(null);
}

/** A player picks a team, in the lobby or the results, when the host lets players pick. */
export async function pickTeam(ctx: CommandContext, raw: unknown): Promise<CommandResult<null>> {
  const input = PickTeamInput.safeParse(raw);
  if (!input.success) return badInput('pickTeam');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const { error } = await ctx.db.rpc('pick_team', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
    p_slot: input.data.slot,
  });
  return error ? dbFailure('pick_team', error) : ok(null);
}

/** Host only, never themselves. */
export async function removePlayer(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<null>> {
  const input = RemovePlayerInput.safeParse(raw);
  if (!input.success) return badInput('removePlayer');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const { error } = await ctx.db.rpc('remove_player', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
    p_player_id: input.data.playerId,
  });
  return error ? dbFailure('remove_player', error) : ok(null);
}

/** Leaving passes the host on if needed. */
export async function leaveRoom(ctx: CommandContext, raw: unknown): Promise<CommandResult<null>> {
  const input = RoomInput.safeParse(raw);
  if (!input.success) return badInput('leaveRoom');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const { error } = await ctx.db.rpc('leave_room', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
  });
  return error ? dbFailure('leave_room', error) : ok(null);
}

/** "I want a rematch" (design guide §13.13): the Phase 1 success metric, logged by the database. */
export async function voteRematch(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ votes: number }>> {
  const input = RoomInput.safeParse(raw);
  if (!input.success) return badInput('voteRematch');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const { data, error } = await ctx.db.rpc('vote_rematch', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
  });
  return error ? dbFailure('vote_rematch', error) : ok({ votes: data });
}

/** A member's phone has seen the host absent for 30 s; the server's heartbeat decides. */
export async function checkHost(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ transferred: boolean }>> {
  const input = RoomInput.safeParse(raw);
  if (!input.success) return badInput('checkHost');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const { data, error } = await ctx.db.rpc('transfer_host_if_absent', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
  });
  return error ? dbFailure('transfer_host_if_absent', error) : ok({ transferred: data });
}
