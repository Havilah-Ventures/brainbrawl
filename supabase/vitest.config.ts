import { defineConfig } from 'vitest/config';

// Integration tests against the local database (pnpm db:start). Run by `pnpm db:test`.
export default defineConfig({
  test: { include: ['integration/**/*.test.ts'], testTimeout: 30_000 },
});
