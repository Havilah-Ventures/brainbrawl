import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/ui/page-shell';
import { tc } from '@/copy/crew';
import { crewsEnabled } from '@/env';
import { CrownHistory } from '@/features/crew/history';
import { crewHistory, loadCrew } from '@/server/commands/crew';
import { settlePendingCrowns } from '@/server/commands/crown';
import { adminClient, sessionClient } from '@/server/supabase';

export const metadata: Metadata = {
  title: tc('history.title'),
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ id: string }>;
}

/** C10 · Crown history (design guide §20): members only, read per request. */
export default async function CrownHistoryPage({ params }: PageProps) {
  await connection();
  if (!crewsEnabled()) notFound();
  const { data } = await (await sessionClient()).auth.getClaims();
  const userId = data?.claims.sub;
  const { id } = await params;
  const db = adminClient();
  if (userId) await settlePendingCrowns(db);
  const crew = userId ? await loadCrew(db, userId, id) : null;
  const reigns = crew && userId ? await crewHistory(db, userId, id) : null;
  if (!crew || !reigns) notFound();
  return (
    <PageShell>
      <CrownHistory crewId={crew.crewId} crewName={crew.name} reigns={reigns} now={crew.now} />
    </PageShell>
  );
}
