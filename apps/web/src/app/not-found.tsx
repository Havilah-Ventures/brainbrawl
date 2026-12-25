import { Compass } from 'lucide-react';
import type { Metadata } from 'next';
import { buttonVariants } from '@/components/ui/button';
import { PageShell } from '@/components/ui/page-shell';
import { StateScreen } from '@/components/ui/state-screen';
import { t } from '@/copy';

export const metadata: Metadata = { title: t('state.notFound.title') };

/**
 * A link that leads nowhere (design guide §14), in the crown room: what happened, and home. Plain
 * links styled as buttons: next/link or Button's Slot here would join every page's shared code
 * (about 4 KB), and leaving a missing page loads afresh anyway.
 */
export default function NotFound() {
  return (
    <PageShell>
      <StateScreen icon={Compass} title={t('state.notFound.title')} body={t('state.notFound.body')}>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a plain link keeps next/link out of every page's shared code */}
        <a href="/" className={buttonVariants({ size: 'lg', block: true })}>
          {t('state.home')}
        </a>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a plain link keeps next/link out of every page's shared code */}
        <a href="/join" className={buttonVariants({ variant: 'ghost', size: 'lg', block: true })}>
          {t('home.join')}
        </a>
      </StateScreen>
    </PageShell>
  );
}
