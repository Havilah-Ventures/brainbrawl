import 'server-only';
import { RoomCode, StartSoloInput, type CommandResult } from '@quizcrown/contracts';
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
  storableSettings,
  type CommandContext,
} from './context';
import { startGameIn } from './game';

const Created = z.object({ roomId: z.uuid(), code: RoomCode });
interface Started {
  code: z.infer<typeof RoomCode>;
}

/**
 * Play solo (ADR-0031, design guide §17): a private room of one, started at once. A player's
 * open solo room is reused with the new settings, so playing all evening never runs into the
 * room-creation limit; a new one is made only when there is none.
 */
export async function startSolo(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<Started>> {
  const input = StartSoloInput.safeParse(raw);
  if (!input.success || !settingsAllowed(input.data.settings)) return badInput('startSolo');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const name = await checkName(ctx, input.data.nickname);
  if (!name.ok) return name;
  const player = {
    p_user_id: ctx.userId,
    p_nickname: name.nickname,
    p_nickname_key: name.key,
    p_avatar: input.data.avatar,
  };

  const open = await ctx.db
    .from('rooms')
    .select('id, code')
    .eq('created_by', ctx.userId)
    .eq('solo', true)
    .in('status', ['lobby', 'results'])
    .order('created_at', { ascending: false })
    .limit(1);
  if (open.error) return dbFailure('rooms', open.error);

  const last = open.data[0];
  let room = last ? Created.safeParse({ roomId: last.id, code: last.code }) : null;
  if (room?.success) {
    // Coming back marks the player present again, which the start needs.
    const back = await ctx.db.rpc('join_room', { ...player, p_code: room.data.code });
    if (back.error) return dbFailure('join_room', back.error);
    const { error } = await ctx.db.rpc('update_settings', {
      p_user_id: ctx.userId,
      p_room_id: room.data.roomId,
      p_settings: storableSettings(input.data.settings),
    });
    if (error) return dbFailure('update_settings', error);
  } else {
    if (await overLimit(ctx.db, 'create', ctx)) return fail('join.error.rateLimited');
    const { data, error } = await ctx.db.rpc('create_room', {
      ...player,
      p_settings: storableSettings(input.data.settings),
      p_solo: true,
    });
    if (error) return dbFailure('create_room', error);
    room = Created.safeParse(data);
    if (!room.success) return badReply('create_room');
  }

  const started = await startGameIn(ctx, room.data.roomId);
  return started.ok ? ok({ code: room.data.code }) : started;
}
