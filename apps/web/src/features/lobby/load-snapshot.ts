import { RoomSnapshot } from '@brainbrawl/contracts';
import { browserClient } from '@/lib/supabase-browser';

export type SnapshotResult =
  | { kind: 'ok'; snapshot: RoomSnapshot; sentAt: number; receivedAt: number }
  | { kind: 'notMember' }
  | { kind: 'error' };

/**
 * The authoritative room state (ADR-0004), as this player may see it. `notMember` covers a wrong
 * code, a closed room and not having joined: the database answers all three the same way.
 */
export async function loadSnapshot(code: string): Promise<SnapshotResult> {
  const supabase = browserClient();
  const { data: session } = await supabase.auth.getSession();
  if (!session.session) return { kind: 'notMember' };
  // Timed for the clock estimate (docs/tech/05#clock).
  const sentAt = Date.now();
  const { data, error } = await supabase.rpc('get_room_snapshot', { p_code: code });
  const receivedAt = Date.now();
  if (error) return error.code === '42501' ? { kind: 'notMember' } : { kind: 'error' };
  const parsed = RoomSnapshot.safeParse(data);
  return parsed.success
    ? { kind: 'ok', snapshot: parsed.data, sentAt, receivedAt }
    : { kind: 'error' };
}
