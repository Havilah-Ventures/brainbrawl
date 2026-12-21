import { ROOM_CODE_LENGTH, RoomCode, normaliseRoomCodeInput } from '@brainbrawl/contracts';
import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { OG_SIZE } from '@/lib/og-size';
import { JoinFlow } from '@/features/entry/join-flow';

interface Params {
  params: Promise<{ code?: string[] }>;
}

/** An invite link names its room in the title and preview (Phase A B1); the code only. */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const parsed = RoomCode.safeParse((await params).code?.[0]?.toUpperCase());
  if (!parsed.success) return { title: t('join.title') };
  const code = parsed.data;
  const description = t('join.meta.description', { code });
  return {
    title: t('join.meta.title', { code }),
    description,
    openGraph: {
      title: t('join.meta.ogTitle'),
      description,
      images: [{ url: `/og/invite/${code}`, ...OG_SIZE, alt: t('og.invite.alt', { code }) }],
    },
    twitter: {
      card: 'summary_large_image',
      title: t('join.meta.ogTitle'),
      description,
      images: [`/og/invite/${code}`],
    },
  };
}

/** Screens 2–3. An invite link or QR code (/join/K7RX4M) arrives with the code filled in. */
export default async function JoinPage({ params }: Params) {
  const { code } = await params;
  const initialCode = normaliseRoomCodeInput(code?.[0] ?? '').slice(0, ROOM_CODE_LENGTH);
  return (
    <PageShell>
      <JoinFlow initialCode={initialCode} />
    </PageShell>
  );
}
