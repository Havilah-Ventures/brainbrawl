import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/ui/page-shell';
import { tc } from '@/copy/crew';
import { crewsEnabled, googleSignInEnabled } from '@/env';
import { NewCrew, NewCrewBlocked } from '@/features/crew/new-crew';
import { loadAccount } from '@/server/commands/account';
import { canStartCrew } from '@/server/commands/crew';
import { adminClient, sessionClient } from '@/server/supabase';

export const metadata: Metadata = {
  title: tc('crew.new.title'),
  robots: { index: false, follow: false },
};

/** C2 · Start a crew (design guide §20). Owners are signed in and 18 or over (ADR-0033). */
export default async function NewCrewPage() {
  // Read the switch per request, so turning crews on or off needs no new build.
  await connection();
  if (!crewsEnabled()) notFound();
  const { data } = await (await sessionClient()).auth.getClaims();
  const userId = data?.claims.sub;
  const db = adminClient();
  const check = userId ? await canStartCrew(db, userId, new Date().getUTCFullYear()) : 'signIn';
  if (check !== 'ok' || !userId) {
    return (
      <PageShell>
        <NewCrewBlocked
          reason={check === 'young' ? 'young' : googleSignInEnabled() ? 'signIn' : 'unavailable'}
        />
      </PageShell>
    );
  }
  const account = await loadAccount(db, userId);
  return (
    <PageShell>
      <NewCrew displayName={account?.displayName ?? ''} />
    </PageShell>
  );
}
