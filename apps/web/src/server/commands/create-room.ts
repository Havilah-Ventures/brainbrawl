import { lockedSettings } from './account';
import 'server-only';
import { CreateRoomInput, RoomCode, type CommandResult } from '@quizcrown/contracts';
import { z } from 'zod';
import { ANALYTICS_HEADERS } from '../analytics';
import { overLimit } from '../rate-limit';
import { crownRoomCheck } from './crown';
import { teamNames } from './lobby';
import {
  badInput,
  badReply,
  checkName,
  dbFailure,
  fail,
  ok,
  settingsAllowed,
  storableSettings,
  type CommandContext,
} from './context';

const Reply = z.object({ roomId: z.uuid(), code: RoomCode, playerId: z.uuid() });
export type CreatedRoom = z.infer<typeof Reply>;

/** Host taps "Open the room": a new room with them in it as host. */
export async function createRoom(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<CreatedRoom>> {
  const input = CreateRoomInput.safeParse(raw);
  if (!input.success || !settingsAllowed(input.data.settings)) return badInput('createRoom');
  if (await overLimit(ctx.db, 'create', ctx)) return fail('join.error.rateLimited');
  const name = await checkName(ctx, input.data.nickname);
  if (!name.ok) return name;
  // Play for the crown (ADR-0033, design guide §20 C7): a member of a crew with crowns on, one
  // crown room at a time, crown@v1's matches a day.
  const crewId = input.data.crewId;
  if (crewId) {
    const check = await crownRoomCheck(ctx.db, ctx.userId, crewId);
    if (check === 'live') return fail('setup.crown.open');
    if (check === 'daily') return fail('setup.crown.daily');
    if (check === 'off') return fail('crew.error.crownsOff');
    if (check === 'notMember') return fail('stale');
  }

  const create = ctx.db.rpc('create_room', {
    p_user_id: ctx.userId,
    p_settings: await lockedSettings(ctx, storableSettings(input.data.settings)),
    p_nickname: name.nickname,
    p_nickname_key: name.key,
    p_avatar: input.data.avatar,
    ...(crewId ? { p_crew_id: crewId } : {}),
  });
  // A guest recruited by a game's end screen (ADR-0028), for room_created (ADR-0025).
  const { data, error } = await (input.data.via
    ? create.setHeader(ANALYTICS_HEADERS.referral, input.data.via)
    : create);
  if (error) return dbFailure('create_room', error);
  const reply = Reply.safeParse(data);
  if (!reply.success) return badReply('create_room');
  // Teams on from the start (ADR-0037): the room gets its names now.
  const names = teamNames(input.data.settings);
  if (names.p_team_names) {
    const named = await ctx.db.rpc('set_team_names', {
      p_user_id: ctx.userId,
      p_room_id: reply.data.roomId,
      p_names: names.p_team_names,
      p_redraw: false,
    });
    if (named.error) return dbFailure('set_team_names', named.error);
  }
  return ok(reply.data);
}
