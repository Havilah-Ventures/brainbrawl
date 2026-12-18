// One ESLint config for the whole repo, run once from the root (`pnpm lint`).
// The architecture rules below are the machine-checked part of CLAUDE.md:
// see docs/tech/02-tooling-and-ci.md#enforcing-the-architecture.
// React, Next and accessibility rules join when apps/web is created (Phase 0 milestone 0.4).

import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { flatConfigs as importX } from 'eslint-plugin-import-x';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const TS = ['**/*.{ts,tsx,mts,cts}'];
const ENGINE = ['packages/game-engine/src/**'];
const CONTRACTS = ['packages/contracts/src/**'];
const PACKAGES = ['packages/*/src/**'];

/** Banned inside the engine: anything that reads a clock, randomness or the outside world. */
const impureGlobals = [
  'crypto',
  'performance',
  'console',
  'fetch',
  'setTimeout',
  'setInterval',
  'queueMicrotask',
  'process',
  'window',
  'document',
  'globalThis',
].map((name) => ({
  name,
  message: 'The engine is pure: no I/O, clocks or randomness. Pass values in instead (CLAUDE.md).',
}));

const frameworkImports = [
  {
    group: ['react', 'react/*', 'react-dom', 'react-dom/*'],
    message: 'Packages are framework-free (ADR-0002).',
  },
  { group: ['next', 'next/*'], message: 'Packages are framework-free (ADR-0002).' },
  {
    group: ['@supabase/*'],
    message: 'Packages do no I/O; the web app talks to Supabase (ADR-0004).',
  },
  {
    group: ['@brainbrawl/web', '@brainbrawl/web/*', '**/apps/**'],
    message: 'Packages never import from apps (ADR-0002).',
  },
];

export default defineConfig([
  globalIgnores([
    '**/node_modules/',
    '**/.next/',
    '**/.turbo/',
    '**/dist/',
    '**/coverage/',
    '**/playwright-report/',
    '**/test-results/',
    '**/database.types.ts',
    'docs/',
  ]),

  // Baseline for all code
  js.configs.recommended,
  importX.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver({ alwaysTryTypes: true })],
    },
    rules: {
      'import-x/no-extraneous-dependencies': 'error',
      'import-x/no-default-export': 'off',
      eqeqeq: ['error', 'smart'],
    },
  },

  // TypeScript: strict, type-aware
  {
    files: TS,
    extends: [
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      importX.typescript,
    ],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },

  // Architecture: packages are framework-free and never reach into apps
  {
    files: PACKAGES,
    rules: {
      'import-x/no-nodejs-modules': 'error',
      'no-restricted-imports': ['error', { patterns: frameworkImports }],
    },
  },

  // Architecture: contracts depend only on Zod
  {
    files: CONTRACTS,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...frameworkImports,
            { group: ['@brainbrawl/*'], message: 'contracts depends only on zod (ADR-0002).' },
          ],
        },
      ],
    },
  },

  // Architecture: the engine is pure and depends only on contracts
  {
    files: ENGINE,
    rules: {
      'no-restricted-globals': ['error', ...impureGlobals],
      'no-restricted-properties': [
        'error',
        {
          object: 'Date',
          property: 'now',
          message: 'Pass `now` in; the database clock is the only clock (ADR-0004).',
        },
        {
          object: 'Math',
          property: 'random',
          message: 'Pass a seed in; the engine is deterministic (ADR-0002).',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date']",
          message:
            'Pass times in as epoch milliseconds; the engine never reads a clock (ADR-0004).',
        },
        {
          selector: "CallExpression[callee.name='Date']",
          message:
            'Pass times in as epoch milliseconds; the engine never reads a clock (ADR-0004).',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...frameworkImports,
            {
              group: ['zod', 'zod/*'],
              message: 'Inputs arrive validated; the engine uses contracts types only.',
            },
            {
              group: ['@brainbrawl/*', '!@brainbrawl/contracts', '!@brainbrawl/contracts/*'],
              message: 'The engine depends only on contracts (ADR-0002).',
            },
          ],
        },
      ],
    },
  },

  // Formatting is Prettier's job; this turns off rules that would fight it
  prettier,
]);
