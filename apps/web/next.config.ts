import type { NextConfig } from 'next';
import { SECURITY_HEADERS } from './src/lib/security-headers';

const config: NextConfig = {
  // The internal packages ship TypeScript source (docs/tech/01-repo-structure.md#packages).
  transpilePackages: ['@quizcrown/contracts', '@quizcrown/game-engine'],
  poweredByHeader: false,
  // ADR-0034; the content security policy is set per request in src/proxy.ts.
  headers: () => Promise.resolve([{ source: '/:path*', headers: [...SECURITY_HEADERS] }]),
  // Link-preview images read the font and the mark from disk at request time (src/lib/og-card.tsx).
  outputFileTracingIncludes: {
    '/**': ['./assets/fonts/**', './public/brand/mark.svg'],
  },
  // Next 16.5 writes an AGENTS.md on `next dev`; this repo's agent instructions live in CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Phones on the Wi-Fi load the dev server by the computer's address (DEV_ORIGIN in a local env file).
  ...(process.env.DEV_ORIGIN ? { allowedDevOrigins: [process.env.DEV_ORIGIN] } : {}),
};

export default config;
