import { RoomCode } from '@brainbrawl/contracts';
import { inviteCard } from '@/lib/og-card';

/**
 * The invite link's preview image (Phase A B1): "Join my game" and the room code, nothing more.
 * Only a well-formed code is drawn, so a link can't put arbitrary text in the image. The room
 * isn't looked up: the preview says nothing about whether it exists or who is in it.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const parsed = RoomCode.safeParse((await params).code.toUpperCase());
  if (!parsed.success) return new Response(null, { status: 404 });
  const image = await inviteCard(parsed.data);
  // The same code always draws the same card.
  image.headers.set('Cache-Control', 'public, max-age=86400, immutable');
  return image;
}
