import type { NextConfig } from 'next';

const config: NextConfig = {
  // The internal packages ship TypeScript source (docs/tech/01-repo-structure.md#packages).
  transpilePackages: ['@brainbrawl/contracts', '@brainbrawl/game-engine'],
  poweredByHeader: false,
  // Next 16.5 writes an AGENTS.md on `next dev`; this repo's agent instructions live in CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
