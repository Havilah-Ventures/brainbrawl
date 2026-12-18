import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      reporter: ['text-summary', 'html'],
      // The engine is the one place with a coverage gate (docs/tech/02-tooling-and-ci.md#tests).
      thresholds: { lines: 95, branches: 95, functions: 95, statements: 95 },
    },
  },
});
