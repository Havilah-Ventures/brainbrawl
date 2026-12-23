import { isRoomCode } from '@quizcrown/contracts/room-code';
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** C2 · Start a crew (design guide §20). Owners are signed in and 18 or over (ADR-0033). */
export default async function NewCrewPage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string; code?: string }>;
}) {
  // Read the switch per request, so turning crews on or off needs no new build.
  await connection();
  if (!crewsEnabled()) notFound();
  const { data } = await (await sessionClient()).auth.getClaims();
  const userId = data?.claims.sub;
  const db = adminClient();
  // Keep this group? (C3): from a quick game's results. The database checks the caller hosts it.
  const { room, code } = await searchParams;
  const fromRoom =
    room && UUID.test(room) && code && isRoomCode(code) ? { roomId: room, code } : null;
  const check = userId ? await canStartCrew(db, userId, new Date().getUTCFullYear()) : 'signIn';
  if (check !== 'ok' || !userId) {
    return (
      <PageShell>
        <NewCrewBlocked
          reason={check === 'young' ? 'young' : googleSignInEnabled() ? 'signIn' : 'unavailable'}
          fromRoom={fromRoom}
        />
      </PageShell>
    );
  }
  const account = await loadAccount(db, userId);
  return (
    <PageShell>
      <NewCrew displayName={account?.displayName ?? ''} fromRoom={fromRoom} />
    </PageShell>
  );
}
