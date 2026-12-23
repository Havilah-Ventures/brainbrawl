import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { SoloFlow } from '@/features/solo/solo-flow';
import { settingsOptions } from '@/server/ruleset';

export const metadata: Metadata = { title: t('solo.card.title') };

/** Play solo (ADR-0031, design guide §17): Quick game straight to a question, or Choose first. */
export default function SoloPage() {
  return (
    <PageShell>
      <SoloFlow options={settingsOptions()} />
    </PageShell>
  );
}
