import { NewsSource } from '@quizcrown/contracts';
import { COUNTRY_REGION } from '@quizcrown/contracts/regions';
import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { t } from '@/copy';
import { NewsForm, type CountryOption } from '@/features/news/news-form';

export const metadata: Metadata = { title: t('news.title') };

/** Every country, named in the page's language and sorted by name: built here, not in the bundle. */
function countries(): CountryOption[] {
  const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  return Object.keys(COUNTRY_REGION)
    .map((code) => ({ code, name: names.of(code) ?? '' }))
    .filter((c) => c.name !== '')
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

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
      <NewsForm source={from.success ? from.data : 'home'} countries={countries()} />
    </PageShell>
  );
}
