import { AccountPurpose } from '@quizcrown/contracts';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/ui/page-shell';
import { ta } from '@/copy/account';
import { googleSignInEnabled } from '@/env';
import { AgeStep } from '@/features/account/age-step';
import { GoogleTaken } from '@/features/account/google-taken';
import { loadAccount } from '@/server/commands/account';
import { countryOptions } from '@/server/countries';
import { afterSignIn } from '@/server/sign-in';
import { adminClient, sessionClient } from '@/server/supabase';

export const metadata: Metadata = {
  title: ta('age.title'),
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * A5 · Before you sign in (design guide §19): country and birth year, then Google. `?for=` names
 * what asked (keep, quiz, crew or pass); `?taken=1` is the way back when the Google account
 * belongs to another Quiz Crown account; `?again=1` when the answers ran out on the way.
 */
export default async function SignInPage({ searchParams }: PageProps) {
  // Read the switch per request, so turning sign-in on or off needs no new build.
  await connection();
  if (!googleSignInEnabled()) notFound();
  const params = await searchParams;
  const purpose = AccountPurpose.catch('keep').parse(params.for);

  const { data } = await (await sessionClient()).auth.getClaims();
  const userId = data?.claims.sub;
  if (userId && (await loadAccount(adminClient(), userId))) redirect(afterSignIn(purpose));

  if (params.taken === '1') {
    return (
      <PageShell>
        <GoogleTaken />
      </PageShell>
    );
  }
  const thisYear = new Date().getUTCFullYear();
  return (
    <PageShell>
      <AgeStep
        purpose={purpose}
        countries={countryOptions()}
        years={Array.from({ length: 101 }, (_, i) => thisYear - i)}
        again={params.again === '1'}
        // Signed in with Google already, without a name yet: the answers lead to the name step.
        signedIn={data?.claims.is_anonymous === false}
      />
    </PageShell>
  );
}
