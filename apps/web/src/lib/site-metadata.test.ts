import { describe, expect, it, vi } from 'vitest';

// Phase A B1 and B10: a shared link shows the Quiz Crown title, a description and the preview
// image, not a bare URL.
describe('site metadata', () => {
  it('names the product and sets link-preview tags', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.test');
    const { siteMetadata } = await import('./site-metadata');

    expect(siteMetadata.applicationName).toBe('Quiz Crown');
    expect(siteMetadata.openGraph).toMatchObject({ siteName: 'Quiz Crown', type: 'website' });
    expect(siteMetadata.twitter).toMatchObject({ card: 'summary_large_image' });
    expect(String(siteMetadata.metadataBase)).toBe('https://example.test/');
    vi.unstubAllEnvs();
  });
});

describe('siteBaseUrl', () => {
  it('uses the Vercel preview address when no public address is set', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    vi.stubEnv('VERCEL_URL', 'preview-abc.vercel.app');
    const { siteBaseUrl } = await import('@/env');
    expect(String(siteBaseUrl())).toBe('https://preview-abc.vercel.app/');
    vi.unstubAllEnvs();
  });
});
