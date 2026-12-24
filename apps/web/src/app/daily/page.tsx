import type { Metadata } from 'next';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { td } from '@/copy/daily';
import { dailyEnabled } from '@/env';
import { DailyScreen } from '@/features/daily/daily-screen';
import { OG_SIZE } from '@/lib/og-size';
import { readChallengeToken } from '@/server/challenge';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** A friend's challenge (`?c=`), passed on only when it's well formed. */
async function challengeToken(searchParams: PageProps['searchParams']) {
  const { c } = await searchParams;
  return typeof c === 'string' && c.length <= 64 ? c : undefined;
}

/** A challenge link names the score in its title and preview (design guide §16, D5). */
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const token = await challengeToken(searchParams);
  const challenge = token ? readChallengeToken(token) : null;
  if (!token || !challenge) {
    return { title: td('daily.meta.title'), description: td('daily.meta.description') };
  }
  const title = td('daily.meta.challengeTitle', { score: challenge.score });
  const image = `/og/challenge/${encodeURIComponent(token)}`;
  return {
    title: { absolute: title },
    description: td('daily.meta.description'),
    // A challenge is for the friend it was sent to; /daily itself is in the sitemap (ADR-0034).
    robots: { index: false, follow: true },
    openGraph: {
      title,
      description: td('daily.meta.description'),
      images: [{ url: image, ...OG_SIZE, alt: t('og.challenge.alt', { score: challenge.score }) }],
    },
    twitter: { card: 'summary_large_image', title, images: [image] },
  };
}

/** The Daily (ADR-0024, design guide §16): Home, the seven questions and the result. */
export default async function DailyPage({ searchParams }: PageProps) {
  // Read the switch per request, so turning the Daily on or off needs no new build.
  await connection();
  if (!dailyEnabled()) notFound();
  // Only its shape is checked here; each command checks the signature.
  const challenge = await challengeToken(searchParams);
  return (
    // Wide from 1024 px for the question's two columns; the other Daily screens keep a phone column.
    <PageShell wide>
      <DailyScreen challenge={challenge} />
    </PageShell>
  );
}
