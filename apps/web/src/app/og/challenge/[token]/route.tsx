import { challengeCard } from '@/lib/og-card';
import { readChallengeToken } from '@/server/challenge';

/**
 * A challenge link's preview image (design guide §16, D5). Only a token this server signed is
 * drawn, so a link can't put any text in the image; the card shows the score and nothing else.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const challenge = readChallengeToken(decodeURIComponent((await params).token));
  if (!challenge) return new Response(null, { status: 404 });
  const image = await challengeCard(challenge.score);
  // The same token always draws the same card.
  image.headers.set('Cache-Control', 'public, max-age=86400, immutable');
  return image;
}
