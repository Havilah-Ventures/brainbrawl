import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/ui/page-shell';
import { tc } from '@/copy/crew';
import { crewsEnabled } from '@/env';
import { CrewHomeScreen } from '@/features/crew/crew-home';
import { loadCrew } from '@/server/commands/crew';
import { requestOrigin } from '@/server/sign-in';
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
  const crew = userId ? await loadCrew(adminClient(), userId, id) : null;
  if (!crew) notFound();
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
