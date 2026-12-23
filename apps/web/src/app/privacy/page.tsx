import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { tp } from '@/copy/server';
import { Privacy } from '@/features/entry/privacy';

export const metadata: Metadata = { title: tp('privacy.title') };

/** Privacy in plain words, linked from the home screen's fine print and the feedback card. */
export default function PrivacyPage() {
  return (
    <PageShell>
      <Privacy />
    </PageShell>
  );
}
