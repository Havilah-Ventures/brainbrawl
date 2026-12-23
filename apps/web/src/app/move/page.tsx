import type { Metadata } from 'next';
import { connection } from 'next/server';
import { PageShell } from '@/components/ui/page-shell';
import { ta } from '@/copy/account';
import { MoveHere } from '@/features/account/move-here';

export const metadata: Metadata = {
  title: ta('move.here.title'),
  robots: { index: false, follow: false },
};

/** I have a move code (design guide §19, A4). Per request, so its scripts carry the nonce. */
export default async function MovePage() {
  await connection();
  return (
    <PageShell>
      <MoveHere />
    </PageShell>
  );
}
