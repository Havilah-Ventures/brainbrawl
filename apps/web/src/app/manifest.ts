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
    background_color: '#0a0712',
    theme_color: '#0a0712',
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
