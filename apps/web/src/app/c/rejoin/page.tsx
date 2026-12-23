import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/ui/page-shell';
import { tc } from '@/copy/crew';
import { crewsEnabled } from '@/env';
import { Rejoin } from '@/features/crew/rejoin';

export const metadata: Metadata = {
  title: tc('crew.rejoin.title'),
  robots: { index: false, follow: false },
};

/** A rejoin link from the crew's owner (design guide §20, C6). */
export default async function RejoinPage() {
  await connection();
  if (!crewsEnabled()) notFound();
  return (
    <PageShell>
      <Rejoin />
    </PageShell>
  );
}
