import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageShell } from '@/components/ui/page-shell';
import { ta } from '@/copy/account';
import { crewsEnabled, googleSignInEnabled } from '@/env';
import { AccountScreen } from '@/features/account/account-screen';
import { SignedIn } from '@/features/account/signed-in';
import { CrewList } from '@/features/crew/crew-list';
import { loadAccount } from '@/server/commands/account';
import { listCrews } from '@/server/commands/crew';
import { streakOf } from '@/server/commands/daily';
import { adminClient, sessionClient } from '@/server/supabase';

export const metadata: Metadata = {
  title: ta('account.title'),
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Your progress (design guide §19, A2 and A6): read per request, from this phone's own session. */
export default async function AccountPage({ searchParams }: PageProps) {
  const { data } = await (await sessionClient()).auth.getClaims();
  const userId = data?.claims.sub;
  const db = adminClient();
  const crewsOn = crewsEnabled();
  const [streak, account, crews] = userId
    ? await Promise.all([
        streakOf(db, userId),
        loadAccount(db, userId),
        crewsOn ? listCrews(db, userId) : [],
      ])
    : [null, null, []];
  // Your crews (design guide §20): only while crews are switched on.
  const crewList = crewsOn ? <CrewList crews={crews} /> : null;

  if (userId && account) {
    // The email lives with the sign-in, not in our tables; only its owner sees it, here.
    const { data: user } = await db.auth.admin.getUserById(userId);
    return (
      <PageShell>
        <SignedIn
          displayName={account.displayName}
          email={user.user?.email ?? null}
          streak={streak}
          crews={crewList}
        />
      </PageShell>
    );
  }
  // Signed in with Google but no name yet (the tab was closed halfway): finish first.
  if (userId && data.claims.is_anonymous === false && googleSignInEnabled()) {
    redirect('/account/name');
  }

  return (
    <PageShell>
      <AccountScreen
        streak={streak}
        google={googleSignInEnabled()}
        signInFailed={(await searchParams).signIn === 'failed'}
        crews={crewList}
      />
    </PageShell>
  );
}
