import type { NextConfig } from 'next';

const config: NextConfig = {
  // The internal packages ship TypeScript source (docs/tech/01-repo-structure.md#packages).
  transpilePackages: ['@brainbrawl/contracts', '@brainbrawl/game-engine'],
  poweredByHeader: false,
};

export default config;
