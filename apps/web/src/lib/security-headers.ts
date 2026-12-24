/**
 * The security headers of ADR-0034. The content security policy keeps scripts to our own address
 * and connections to our own Supabase project.
 *
 * Two script rules, because static pages can't carry a per-request nonce:
 * - Pages rendered on each request that show other people's words or a player's own progress
 *   (rooms, joining, the Daily, the news form, your progress, moving, crews, shared steals) get a fresh nonce and 'strict-dynamic': only scripts Next.js marked run there.
 * - Static pages (home, host setup, solo, how to play, privacy, terms) show only our own text and
 *   stay on the CDN, fast on slow connections; there, scripts come from our own address, and
 *   inline scripts are allowed for Next.js's page data.
 */

/** Pages that render on each request and show what other people typed: these get a nonce. */
const NONCE_PAGES = /^\/(?:r|join|daily|news|account|move|c|s|tv)(?:\/|$)/;

export function usesNonce(pathname: string): boolean {
  return NONCE_PAGES.test(pathname);
}

export interface PolicyInput {
  /** NEXT_PUBLIC_SUPABASE_URL: the only place the browser connects to, besides us. */
  supabaseUrl: string;
  /** A fresh random nonce for this request, or null on a static page. */
  nonce: string | null;
  /** `next dev`: React needs eval for its debugging and the dev server's live reload. */
  dev: boolean;
  /** A Vercel preview, where the Vercel toolbar may load. */
  preview: boolean;
}

const VERCEL_TOOLBAR = 'https://vercel.live';

export function contentSecurityPolicy({ supabaseUrl, nonce, dev, preview }: PolicyInput): string {
  const supabase = new URL(supabaseUrl);
  const realtime = `${supabase.protocol === 'https:' ? 'wss:' : 'ws:'}//${supabase.host}`;
  const toolbar = preview ? [VERCEL_TOOLBAR] : [];

  const script = nonce
    ? [`'nonce-${nonce}'`, "'strict-dynamic'"]
    : ["'self'", "'unsafe-inline'", ...toolbar];
  if (dev) script.push("'unsafe-eval'");

  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': script,
    // React's style props and next/font need inline styles; styles can't run code.
    'style-src': ["'self'", "'unsafe-inline'", ...toolbar],
    // Avatars and brand art are ours; the share card is drawn to a blob, the QR as an SVG.
    'img-src': ["'self'", 'data:', 'blob:', ...toolbar],
    'font-src': ["'self'", ...toolbar],
    'connect-src': [
      "'self'",
      supabase.origin,
      realtime,
      ...(dev ? ['ws:'] : []),
      ...(preview ? [VERCEL_TOOLBAR, 'wss://ws-us3.pusher.com'] : []),
    ],
    'media-src': ["'self'"],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'frame-src': preview ? [VERCEL_TOOLBAR] : ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  const parts = Object.entries(directives).map(([name, values]) => `${name} ${values.join(' ')}`);
  if (!dev) parts.push('upgrade-insecure-requests');
  return parts.join('; ');
}

/** Sent with every response, pages and files alike (next.config.ts). */
export const SECURITY_HEADERS: readonly { key: string; value: string }[] = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  },
];

/** 128 random bits, base64: a nonce no page can guess. */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}
