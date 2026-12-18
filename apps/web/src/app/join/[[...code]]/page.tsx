import { ROOM_CODE_LENGTH, normaliseRoomCodeInput } from '@brainbrawl/contracts';
import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { JoinFlow } from '@/features/entry/join-flow';

export const metadata: Metadata = { title: t('join.title') };

/** Screens 2–3. An invite link or QR code (/join/K7RX4M) arrives with the code filled in. */
export default async function JoinPage({ params }: { params: Promise<{ code?: string[] }> }) {
  const { code } = await params;
  const initialCode = normaliseRoomCodeInput(code?.[0] ?? '').slice(0, ROOM_CODE_LENGTH);
  return (
    <PageShell>
      <JoinFlow initialCode={initialCode} />
    </PageShell>
  );
}
