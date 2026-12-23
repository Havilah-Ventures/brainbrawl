import type { MetadataRoute } from 'next';
import { dailyEnabled, siteBaseUrl } from '@/env';

/**
 * The public pages only (ADR-0034). Rooms, invites and challenge links are private to the people
 * they were shared with, so they're never listed.
 */
export const PUBLIC_PAGES = [
  '/',
  '/daily',
  '/solo',
  '/host',
  '/join',
  '/how-to-play',
  '/news',
  '/privacy',
  '/terms',
] as const;

export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteBaseUrl();
  return PUBLIC_PAGES.filter((path) => path !== '/daily' || dailyEnabled()).map((path) => ({
    url: new URL(path, base).toString(),
    changeFrequency: path === '/' || path === '/daily' ? 'daily' : 'monthly',
    priority: path === '/' ? 1 : path === '/daily' ? 0.9 : 0.5,
  }));
}
