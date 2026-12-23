import { NewsSource } from '@quizcrown/contracts';
import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { NewsForm } from '@/features/news/news-form';
import { countryOptions } from '@/server/countries';

export const metadata: Metadata = { title: t('news.title') };

/**
 * Get news (ADR-0019): the opt-in mailing list for adults, apart from play. Linked from the home
 * screen, the privacy page and the results screen; `?from=` says which.
 */
export default async function NewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const from = NewsSource.safeParse((await searchParams).from);
  return (
    <PageShell>
      <NewsForm source={from.success ? from.data : 'home'} countries={countryOptions()} />
    </PageShell>
  );
}
