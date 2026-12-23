import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { AccountScreen } from '@/features/account/account-screen';
import { streakOf } from '@/server/commands/daily';
import { adminClient, sessionClient } from '@/server/supabase';

export const metadata: Metadata = {
  title: t('account.title'),
  robots: { index: false, follow: false },
};

/** Your progress (design guide §19, A2): read per request, from this phone's own session. */
export default async function AccountPage() {
  const { data } = await (await sessionClient()).auth.getClaims();
  const userId = data?.claims.sub;
  const streak = userId ? await streakOf(adminClient(), userId) : null;
  return (
    <PageShell>
      <AccountScreen streak={streak} />
    </PageShell>
  );
}
