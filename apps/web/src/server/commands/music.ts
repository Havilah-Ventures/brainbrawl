import 'server-only';
import { type CommandResult, MusicToggledInput } from '@quizcrown/contracts';
import { badInput, dbFailure, ok, type CommandContext } from './context';

/**
 * A phone in the room, or its big screen, switched its music (ADR-0044). Only recorded: the choice
 * itself stays on the device (qc.music). The database works out who switched and whether a screen
 * is paired, and refuses anyone outside the room.
 */
export async function recordMusicToggled(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<null>> {
  const input = MusicToggledInput.safeParse(raw);
  if (!input.success) return badInput('recordMusicToggled');
  const { error } = await ctx.db.rpc('music_toggled', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
    p_on: input.data.on,
  });
  return error ? dbFailure('music_toggled', error) : ok(null);
}
