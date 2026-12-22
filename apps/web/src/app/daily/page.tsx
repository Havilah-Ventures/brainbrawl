import type { Metadata } from 'next';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { dailyEnabled } from '@/env';
import { DailyScreen } from '@/features/daily/daily-screen';

export const metadata: Metadata = { title: t('daily.meta.title') };

/** The Daily (ADR-0024, design guide §16): Home, the seven questions and the result. */
export default async function DailyPage() {
  // Read the switch per request, so turning the Daily on or off needs no new build.
  await connection();
  if (!dailyEnabled()) notFound();
  return (
    <PageShell>
      <DailyScreen />
    </PageShell>
  );
}
