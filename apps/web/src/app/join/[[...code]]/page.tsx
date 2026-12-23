import { ROOM_CODE_LENGTH, Referral, RoomCode, normaliseRoomCodeInput } from '@quizcrown/contracts';
import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { OG_SIZE } from '@/lib/og-size';
import { JoinFlow } from '@/features/entry/join-flow';

interface Params {
  params: Promise<{ code?: string[] }>;
}

interface PageProps extends Params {
  searchParams: Promise<{ via?: string | string[] }>;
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
    // An invite is for the people it was sent to: never in search results (ADR-0034).
    robots: { index: false, follow: false },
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

/**
 * Screens 2–3. An invite link or QR code (/join/K7RX4M?via=qr) arrives with the code filled in,
 * and says how it was passed on (ADR-0025); anything else in `via` is ignored.
 */
export default async function JoinPage({ params, searchParams }: PageProps) {
  const { code } = await params;
  const initialCode = normaliseRoomCodeInput(code?.[0] ?? '').slice(0, ROOM_CODE_LENGTH);
  const via = Referral.safeParse((await searchParams).via);
  return (
    <PageShell>
      <JoinFlow initialCode={initialCode} via={via.success ? via.data : undefined} />
    </PageShell>
  );
}
