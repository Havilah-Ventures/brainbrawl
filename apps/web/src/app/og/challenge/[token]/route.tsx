import { challengeCard } from '@/lib/og-card';
import { readChallengeToken } from '@/server/challenge';
import { log } from '@/server/log';
import { adminClient } from '@/server/supabase';

/**
 * A challenge link's preview image (ADR-0024, design guide §16, D5). Only a token this server
 * signed is drawn, so a link can't put any text in the image: the day's theme, from our own
 * schedule, and the score. Never a question.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const challenge = readChallengeToken(decodeURIComponent((await params).token));
  if (!challenge) return new Response(null, { status: 404 });
  const { data: theme, error } = await adminClient().rpc('daily_theme', { p_date: challenge.date });
  // Without the theme the card still works: the score alone.
  if (error) log.warn('og.challenge.theme', { message: error.message });
  const image = await challengeCard(challenge.score, error ? null : theme);
  // The same token always draws the same card.
  image.headers.set('Cache-Control', 'public, max-age=86400, immutable');
  return image;
}
