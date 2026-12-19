import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { Privacy } from '@/features/entry/privacy';

export const metadata: Metadata = { title: t('privacy.title') };

/** Privacy in plain words, linked from the home screen's fine print and the feedback card. */
export default function PrivacyPage() {
  return (
    <PageShell>
      <Privacy />
    </PageShell>
  );
}
