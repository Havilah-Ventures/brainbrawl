import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { cache } from 'react';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { tc } from '@/copy/crew';
import { crewsEnabled, dailyEnabled } from '@/env';
import { StealScreen, StealExpired } from '@/features/steal/steal-screen';
import { OG_SIZE } from '@/lib/og-size';
import { loadSteal } from '@/server/commands/crown';
import { adminClient } from '@/server/supabase';

interface PageProps {
  params: Promise<{ token: string }>;
}

// Read once per request: the page and its metadata share it, and it counts one opening.
const steal = cache((token: string) => loadSteal(adminClient(), token));

function titleOf(found: NonNullable<Awaited<ReturnType<typeof loadSteal>>>): string {
  const winner = found.winnerName;
  if (found.kind === 'stolen') {
    return winner ? tc('steal.title', { winner }) : tc('steal.titleAnon');
  }
  return winner ? tc('steal.claimTitle', { winner }) : tc('steal.claimAnon');
}

/** Shared with friends, never with search engines (ADR-0033). */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await connection();
  if (!crewsEnabled()) return {};
  const { token } = await params;
  const found = await steal(token);
  const robots = { index: false, follow: false };
  if (!found) return { title: tc('steal.pageTitle'), robots };
  const title = titleOf(found);
  const image = `/og/steal/${encodeURIComponent(token)}`;
  return {
    title: { absolute: title },
    robots,
    openGraph: { title, images: [{ url: image, ...OG_SIZE, alt: t('og.steal.alt') }] },
    twitter: { card: 'summary_large_image', title, images: [image] },
  };
}

/**
 * C10 · A shared steal (design guide §20): public for 30 days. What happened, one real question
 * from that match to play at once with no name first, then the way to a crew of one's own.
 */
export default async function StealPage({ params }: PageProps) {
  await connection();
  if (!crewsEnabled()) notFound();
  const { token } = await params;
  const found = await steal(token);
  return (
    <PageShell>
      {found ? (
        <StealScreen
          token={token}
          title={titleOf(found)}
          winner={found.winnerName}
          question={found.question}
          daily={dailyEnabled()}
        />
      ) : (
        <StealExpired />
      )}
    </PageShell>
  );
}
