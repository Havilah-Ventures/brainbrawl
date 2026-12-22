import 'server-only';
import {
  AvatarId,
  PeekRoomInput,
  RoomCode,
  normaliseRoomCodeInput,
  type CommandResult,
} from '@quizcrown/contracts';
import { MAX_PLAYERS } from '@/features/entry/limits';
import { overLimit } from '../rate-limit';
import { badInput, dbFailure, fail, ok, type CommandContext } from './context';

export interface RoomPeek {
  code: RoomCode;
  /** avatars held by other active players: greyed out in the picker. */
  taken: AvatarId[];
  /** Set when the caller is already in this room, so the phone can go straight back in. */
  you: { nickname: string; avatar: AvatarId } | null;
}

/**
 * What the Join and Player setup screens need before joining: whether the room can be joined and
 * which avatars are taken. Never names other players. Shares the join limit, so it can't be
 * used to search for codes (docs/tech/06#rate-limits).
 */
export async function peekRoom(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<RoomPeek>> {
  const input = PeekRoomInput.safeParse(raw);
  if (!input.success) return badInput('peekRoom');
  if (await overLimit(ctx.db, 'join', ctx)) return fail('join.error.rateLimited');
  const code = RoomCode.safeParse(normaliseRoomCodeInput(input.data.code));
  if (!code.success) return fail('join.error.notFound');

  const rooms = await ctx.db
    .from('rooms')
    .select('id, status, solo, created_by')
    .eq('code', code.data);
  if (rooms.error) return dbFailure('rooms', rooms.error);
  const room = rooms.data.find((r) => r.status !== 'closed');
  if (!room) return fail(rooms.data.length > 0 ? 'join.error.ended' : 'join.error.notFound');

  const players = await ctx.db
    .from('room_players')
    .select('user_id, nickname, avatar_preset_id, status')
    .eq('room_id', room.id)
    .in('status', ['active', 'left', 'removed']);
  if (players.error) return dbFailure('room_players', players.error);

  const mine = players.data.find((p) => p.user_id === ctx.userId);
  // A solo room has no way in for anyone else (ADR-0031): it answers as if there were none.
  if (room.solo && room.created_by !== ctx.userId) return fail('join.error.notFound');
  if (mine?.status === 'removed') return fail('state.removed.title');
  const active = players.data.filter((p) => p.status === 'active' && p.user_id !== ctx.userId);
  // A player coming back keeps their place even in a full room.
  if (!mine && active.length >= MAX_PLAYERS) return fail('join.error.full');

  const preset = (id: string | null) => AvatarId.safeParse(id);
  const yours = preset(mine?.avatar_preset_id ?? null);
  return ok({
    code: code.data,
    taken: active
      .map((p) => preset(p.avatar_preset_id))
      .flatMap((r) => (r.success ? [r.data] : [])),
    you: mine && yours.success ? { nickname: mine.nickname, avatar: yours.data } : null,
  });
}
