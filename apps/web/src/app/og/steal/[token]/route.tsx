import { stealCard } from '@/lib/og-card';
import { stealPreview } from '@/server/commands/crown';
import { adminClient } from '@/server/supabase';

/**
 * A shared steal's preview image (ADR-0033, design guide §20 C10): the crown and what happened,
 * with the winner's name only when the sharer allowed it. Only a live share is drawn.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const steal = await stealPreview(adminClient(), decodeURIComponent((await params).token));
  if (!steal) return new Response(null, { status: 404 });
  const image = await stealCard(steal.kind, steal.winner);
  // A share never changes; it expires within 30 days.
  image.headers.set('Cache-Control', 'public, max-age=86400');
  return image;
}
