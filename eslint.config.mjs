// One ESLint config for the whole repo, run once from the root (`pnpm lint`).
// The architecture rules below are the machine-checked part of CLAUDE.md:
// see docs/tech/02-tooling-and-ci.md#enforcing-the-architecture.
import { fixupPluginRules } from '@eslint/compat';
import reactX from '@eslint-react/eslint-plugin';
import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import prettier from 'eslint-config-prettier';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { flatConfigs as importX } from 'eslint-plugin-import-x';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const TS = ['**/*.{ts,tsx,mts,cts}'];
const ENGINE = ['packages/game-engine/src/**'];
const CONTRACTS = ['packages/contracts/src/**'];
const PACKAGES = ['packages/*/src/**'];
const WEB = ['apps/web/**/*.{ts,tsx}'];
const WEB_UI = ['apps/web/src/**/*.tsx'];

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
    group: ['@quizcrown/web', '@quizcrown/web/*', '**/apps/**'],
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
    // Local, gitignored design kit (ADR-0043): reference code, not ours to lint
    'new-design/',
    'new design/',
  ]),

  // Baseline for all code
  js.configs.recommended,
  importX.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          alwaysTryTypes: true,
          project: ['apps/*/tsconfig.json', 'packages/*/tsconfig.json'],
          noWarnOnMultipleProjects: true,
        }),
      ],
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
            { group: ['@quizcrown/*'], message: 'contracts depends only on zod (ADR-0002).' },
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
              group: ['@quizcrown/*', '!@quizcrown/contracts', '!@quizcrown/contracts/*'],
              message: 'The engine depends only on contracts (ADR-0002).',
            },
          ],
        },
      ],
    },
  },

  // Architecture: the browser's entry point (game-engine/display) holds no scoring code
  {
    files: ['packages/game-engine/src/display/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...frameworkImports,
            {
              group: [
                'zod',
                'zod/*',
                '@quizcrown/*',
                '!@quizcrown/contracts',
                '!@quizcrown/contracts/*',
              ],
              message: 'The display helpers depend only on contracts types.',
            },
            {
              group: ['../*', '../**'],
              message:
                'Display helpers ship to the browser: they may not import the scoring engine (docs/tech/05).',
            },
          ],
        },
      ],
    },
  },

  // Web app: React, hooks, Next and accessibility
  {
    files: WEB,
    extends: [reactX.configs['recommended-typescript']],
    plugins: {
      'react-hooks': reactHooks,
      '@next/next': nextPlugin,
      // jsx-a11y declares ESLint ≤ 9; the compat layer adapts it for ESLint 10.
      'jsx-a11y': fixupPluginRules(jsxA11y),
    },
    languageOptions: { globals: { ...globals.browser } },
    settings: { 'react-x': { version: 'detect' }, next: { rootDir: 'apps/web/' } },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      ...jsxA11y.flatConfigs.recommended.rules,
    },
  },

  // Architecture: environment variables are read in one place (src/env.ts)
  {
    files: WEB,
    // Config files and the e2e harness run outside the app, in Node, and never ship.
    ignores: ['apps/web/src/env.ts', 'apps/web/*.config.ts', 'apps/web/e2e/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message:
            'Read environment variables through src/env.ts, which validates them (docs/tech/03).',
        },
      ],
    },
  },

  // Architecture: the secret key is read in one place (src/server/supabase.ts), and server code
  // stays out of the browser (docs/tech/03#rules)
  {
    files: WEB,
    ignores: ['apps/web/src/env.ts', 'apps/web/src/env.test.ts', 'apps/web/src/server/supabase.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='SUPABASE_SECRET_KEY']",
          message: 'Only src/server/supabase.ts uses the secret key (docs/tech/03).',
        },
      ],
    },
  },
  {
    files: ['apps/web/src/server/**/*.ts'],
    ignores: ['apps/web/src/server/database.types.ts', 'apps/web/src/server/**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Program:not(:has(ImportDeclaration[source.value="server-only"]))',
          message: "Server files start with import 'server-only' (docs/tech/01).",
        },
      ],
    },
  },

  // Architecture: UI renders snapshots and copy; it never scores or hard-codes text or colours
  {
    files: WEB_UI,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@quizcrown/game-engine',
              message:
                'Components render snapshots; only @quizcrown/game-engine/display is allowed here (docs/tech/02).',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXText[value=/[A-Za-z]/]',
          message: 'UI text comes from the copy module: t("key") (CLAUDE.md, docs/tech/02).',
        },
        {
          selector: 'JSXAttribute[name.name="className"] Literal[value=/#[0-9a-fA-F]{3,8}\\b/]',
          message: 'Colours come from tokens: use a theme class, not a hex value.',
        },
        {
          selector:
            'JSXAttribute[name.name="className"] TemplateElement[value.raw=/#[0-9a-fA-F]{3,8}\\b/]',
          message: 'Colours come from tokens: use a theme class, not a hex value.',
        },
      ],
    },
  },

  // Formatting is Prettier's job; this turns off rules that would fight it
  prettier,
]);
