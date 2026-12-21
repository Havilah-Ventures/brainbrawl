import type { NextConfig } from 'next';

const config: NextConfig = {
  // The internal packages ship TypeScript source (docs/tech/01-repo-structure.md#packages).
  transpilePackages: ['@brainbrawl/contracts', '@brainbrawl/game-engine'],
  poweredByHeader: false,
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
