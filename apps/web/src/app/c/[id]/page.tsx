import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/ui/page-shell';
import { tc } from '@/copy/crew';
import { crewsEnabled } from '@/env';
import { CrewHomeScreen } from '@/features/crew/crew-home';
import { loadCrew } from '@/server/commands/crew';
import { requestOrigin } from '@/server/sign-in';
import { settlePendingCrowns } from '@/server/commands/crown';
import { adminClient, sessionClient } from '@/server/supabase';

export const metadata: Metadata = {
  title: tc('crew.home.title'),
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** C5 · Crew home (design guide §20): members only, read per request. */
export default async function CrewPage({ params, searchParams }: PageProps) {
  await connection();
  if (!crewsEnabled()) notFound();
  const { data } = await (await sessionClient()).auth.getClaims();
  const userId = data?.claims.sub;
  const { id } = await params;
  // Anyone else, or a crew that is gone, sees the same page as a wrong address.
  const db = adminClient();
  // Any crown match that ended unsettled settles now, so the crown shown is current.
  if (userId) await settlePendingCrowns(db);
  const crew = userId ? await loadCrew(db, userId, id) : null;
  if (!crew || !userId) notFound();
  // The crown seen up for grabs (ADR-0025, design guide §20 analytics): C5 here, C1 on Home.
  if (crew.crown.kind === 'upForGrabs') {
    await db.rpc('crew_track', { p_user_id: userId, p_type: 'crown_up_for_grabs_seen' });
  }
  return (
    <PageShell>
      <CrewHomeScreen
        crew={crew}
        origin={await requestOrigin()}
        inviteFirst={(await searchParams).invite === '1'}
      />
    </PageShell>
  );
}
