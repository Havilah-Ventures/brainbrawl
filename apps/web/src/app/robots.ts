import type { MetadataRoute } from 'next';
import { siteBaseUrl } from '@/env';

/**
 * Search engines may read the public pages (ADR-0034), never a room, an invite with its code, a
 * crew, a shared steal, a link-preview image or a server action. Room and invite pages also say noindex themselves.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/r/', '/join/', '/og/', '/c/', '/s/', '/tv'] },
    sitemap: new URL('/sitemap.xml', siteBaseUrl()).toString(),
  };
}
