import { t } from '@/copy';
import { OG_SIZE, siteCard } from '@/lib/og-card';

/** The site-wide link preview (Phase A B1). */
export const alt = t('og.alt');
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return siteCard();
}
