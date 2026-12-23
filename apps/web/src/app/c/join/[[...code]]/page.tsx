import { normaliseCrewCodeInput } from '@quizcrown/contracts/crew-code';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/ui/page-shell';
import { tc } from '@/copy/crew';
import { crewsEnabled } from '@/env';
import { JoinCrew } from '@/features/crew/join-crew';

export const metadata: Metadata = {
  title: tc('crew.join.title'),
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ code?: string[] }>;
}

/** C4 · Join a crew (design guide §20): from an invite link, or a code typed here. */
export default async function JoinCrewPage({ params }: PageProps) {
  await connection();
  if (!crewsEnabled()) notFound();
  const { code } = await params;
  return (
    <PageShell>
      <JoinCrew initialCode={normaliseCrewCodeInput(code?.[0] ?? '')} />
    </PageShell>
  );
}
