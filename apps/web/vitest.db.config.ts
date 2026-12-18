import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Tests against the local database (pnpm db:start). Run by `pnpm db:test` at the repo root.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'server-only': fileURLToPath(new URL('./test/server-only.ts', import.meta.url)),
    },
  },
  test: { include: ['src/**/*.db.test.ts'], testTimeout: 30_000 },
});
