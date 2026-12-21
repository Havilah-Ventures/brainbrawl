import type { Metadata } from 'next';
import { t } from '@/copy';
import { siteBaseUrl } from '@/env';

/** Site-wide metadata: the name, link-preview tags and installed-app title (Phase A, B1 and B10). */
export const siteMetadata: Metadata = {
  // Absolute URLs for link previews (src/env.ts decides the address).
  metadataBase: siteBaseUrl(),
  title: { default: t('app.name'), template: `%s · ${t('app.name')}` },
  description: t('app.description'),
  applicationName: t('app.name'),
  appleWebApp: { title: t('app.name'), statusBarStyle: 'black-translucent' },
  openGraph: {
    type: 'website',
    siteName: t('app.name'),
    title: t('app.name'),
    description: t('app.description'),
  },
  twitter: { card: 'summary_large_image', title: t('app.name'), description: t('app.description') },
};
