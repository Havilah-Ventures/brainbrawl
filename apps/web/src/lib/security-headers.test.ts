import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, newNonce, SECURITY_HEADERS, usesNonce } from './security-headers';

const SUPABASE = 'https://abcd.supabase.co';
const directive = (policy: string, name: string) =>
  policy
    .split('; ')
    .find((d) => d.startsWith(`${name} `))
    ?.slice(name.length + 1)
    .split(' ');

describe('content security policy (ADR-0034)', () => {
  it('gives a nonce to pages that show what other people typed', () => {
    for (const path of [
      '/r/K7RX4M',
      '/join',
      '/join/K7RX4M',
      '/daily',
      '/news',
      '/account',
      '/move',
      '/c/new',
      '/c/join/K7RX4MZP',
      '/c/2d1c9a3e-0000-4000-8000-000000000000/history',
      '/s/AbCdEfGhIjKlMnOpQrStUvWxYz012345',
      '/tv',
      '/tv/pair/4827',
    ])
      expect(usesNonce(path), path).toBe(true);
    for (const path of [
      '/',
      '/host',
      '/solo',
      '/how-to-play',
      '/privacy',
      '/terms',
      '/rules',
      '/crown',
    ])
      expect(usesNonce(path), path).toBe(false);
  });

  it('runs only scripts Next.js marked on a nonce page', () => {
    const policy = contentSecurityPolicy({
      supabaseUrl: SUPABASE,
      nonce: 'abc123',
      dev: false,
      preview: false,
    });
    expect(directive(policy, 'script-src')).toEqual(["'nonce-abc123'", "'strict-dynamic'"]);
    expect(policy).not.toContain('unsafe-eval');
  });

  it('keeps scripts to our own address on a static page', () => {
    const policy = contentSecurityPolicy({
      supabaseUrl: SUPABASE,
      nonce: null,
      dev: false,
      preview: false,
    });
    expect(directive(policy, 'script-src')).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it('connects only to us and our Supabase project, and is never framed', () => {
    const policy = contentSecurityPolicy({
      supabaseUrl: SUPABASE,
      nonce: null,
      dev: false,
      preview: false,
    });
    expect(directive(policy, 'connect-src')).toEqual([
      "'self'",
      SUPABASE,
      'wss://abcd.supabase.co',
    ]);
    expect(directive(policy, 'frame-ancestors')).toEqual(["'none'"]);
    expect(directive(policy, 'object-src')).toEqual(["'none'"]);
    expect(policy).toContain('upgrade-insecure-requests');
    expect(policy).not.toContain('vercel.live');
  });

  it('lets the dev server and the preview toolbar work', () => {
    const dev = contentSecurityPolicy({
      supabaseUrl: 'http://127.0.0.1:54321',
      nonce: 'n',
      dev: true,
      preview: false,
    });
    expect(directive(dev, 'script-src')).toContain("'unsafe-eval'");
    expect(directive(dev, 'connect-src')).toEqual([
      "'self'",
      'http://127.0.0.1:54321',
      'ws://127.0.0.1:54321',
      'ws:',
    ]);
    expect(dev).not.toContain('upgrade-insecure-requests');
    const preview = contentSecurityPolicy({
      supabaseUrl: SUPABASE,
      nonce: null,
      dev: false,
      preview: true,
    });
    expect(directive(preview, 'script-src')).toContain('https://vercel.live');
    expect(directive(preview, 'frame-src')).toEqual(['https://vercel.live']);
  });

  it('makes a fresh 128-bit nonce each time', () => {
    const a = newNonce();
    expect(atob(a)).toHaveLength(16);
    expect(newNonce()).not.toBe(a);
  });

  it('sends the usual headers', () => {
    expect(SECURITY_HEADERS.map((h) => h.key)).toEqual([
      'X-Content-Type-Options',
      'Referrer-Policy',
      'X-Frame-Options',
      'Permissions-Policy',
    ]);
  });
});
