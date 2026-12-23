import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/ui/page-shell';
import { ta } from '@/copy/account';
import { googleSignInEnabled } from '@/env';
import { NameStep } from '@/features/account/name-step';
import { loadAccount } from '@/server/commands/account';
import { afterSignIn, readAgePass } from '@/server/sign-in';
import { adminClient, sessionClient } from '@/server/supabase';

export const metadata: Metadata = {
  title: ta('name.title'),
  robots: { index: false, follow: false },
};

/** After Google (design guide §19): the display name that makes the account. */
export default async function NamePage() {
  // Read the switch per request, so turning sign-in on or off needs no new build.
  await connection();
  if (!googleSignInEnabled()) notFound();
  const { data } = await (await sessionClient()).auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect('/account');
  const db = adminClient();
  const pass = await readAgePass();
  if (await loadAccount(db, userId)) redirect(afterSignIn(pass?.purpose ?? 'keep'));
  // The answers ran out on the way, or never came: ask them again, then straight back here.
  if (!pass) redirect('/account/sign-in?again=1');
  const { data: user } = await db.auth.admin.getUserById(userId);
  if (!user.user || user.user.is_anonymous) redirect('/account');
  return (
    <PageShell>
      <NameStep suggestion={nameFrom(user.user.user_metadata)} />
    </PageShell>
  );
}

/** Google's first name, as a starting suggestion the person can change. */
function nameFrom(metadata: Record<string, unknown> | undefined): string {
  const full = metadata?.full_name ?? metadata?.name;
  if (typeof full !== 'string') return '';
  return (full.trim().split(/\s+/)[0] ?? '').slice(0, 16);
}
