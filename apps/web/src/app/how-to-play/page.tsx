import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { HowToPlay } from '@/features/entry/how-to-play';

export const metadata: Metadata = { title: t('howto.title') };

/** How to play, linked from the home screen's fine print. */
export default function HowToPlayPage() {
  return (
    <PageShell>
      <HowToPlay />
    </PageShell>
  );
}
