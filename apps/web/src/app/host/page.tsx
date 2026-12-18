import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { HostFlow } from '@/features/host/host-flow';
import { settingsOptions } from '@/server/ruleset';

export const metadata: Metadata = { title: t('setup.host.title') };

/** Create a game: Player setup, then Host setup (screens 3–4). */
export default function HostPage() {
  return (
    <PageShell>
      <HostFlow options={settingsOptions()} />
    </PageShell>
  );
}
