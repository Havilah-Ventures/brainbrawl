import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { tp } from '@/copy/server';
import { Terms } from '@/features/entry/terms';

export const metadata: Metadata = { title: tp('terms.title') };

/** The terms in plain words (ADR-0034), linked from the home screen's fine print and Privacy. */
export default function TermsPage() {
  return (
    <PageShell>
      <Terms />
    </PageShell>
  );
}
