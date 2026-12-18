import 'server-only';
import { CreateRoomInput, RoomCode, type CommandResult } from '@brainbrawl/contracts';
import { z } from 'zod';
import { overLimit } from '../rate-limit';
import {
  badInput,
  badReply,
  checkName,
  dbFailure,
  fail,
  ok,
  settingsAllowed,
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

  const { data, error } = await ctx.db.rpc('create_room', {
    p_user_id: ctx.userId,
    p_settings: input.data.settings,
    p_nickname: name.nickname,
    p_nickname_key: name.key,
    p_avatar: input.data.avatar,
  });
  if (error) return dbFailure('create_room', error);
  const reply = Reply.safeParse(data);
  return reply.success ? ok(reply.data) : badReply('create_room');
}
