import type { MetadataRoute } from 'next';
import { t } from '@/copy';

/** Installable PWA (ADR-0003). Offline play isn't a goal: the game needs the server. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: t('app.name'),
    short_name: t('app.name'),
    description: t('app.description'),
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#060918',
    theme_color: '#060918',
    icons: [{ src: '/brand/mark.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
