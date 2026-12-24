import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/ui/page-shell';
import { tv } from '@/copy/tv';
import { tvEnabled } from '@/env';
import { ScannedScreen } from '@/features/tv/scanned-screen';

export const metadata: Metadata = {
  title: tv('screen.title'),
  robots: { index: false, follow: false },
};

/**
 * The TV's QR code, opened on the host's phone (design guide §21, P1): back to the host's room
 * with the screen's code filled in. The code alone pairs nothing: the host still taps Connect.
 */
export default async function ScannedScreenPage({ params }: { params: Promise<{ code: string }> }) {
  await connection();
  if (!tvEnabled()) notFound();
  const { code } = await params;
  if (!/^[0-9]{4}$/.test(code)) notFound();
  return (
    <PageShell>
      <ScannedScreen code={code} />
    </PageShell>
  );
}
