// The JavaScript budget per page (CLAUDE.md: "measure bundle size on every PR, against a budget
// per route"). Run after `next build`: `pnpm --filter @quizcrown/web size`.
//
// For each page it adds up the gzipped JavaScript a modern browser loads on arrival: the files
// every page loads (React, Next's router, the root layout) plus what the page adds. `noModule`
// polyfills are left out, because modern browsers never run them. Chunks loaded later with
// `import()` aren't counted: they are what keeps a page small.
//
// Budgets live in bundle-budget.json, in KB gzipped. Raising one is a decision for the PR that
// needs it, with the reason in its description.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const next = join(app, '.next');
const KB = 1024;

interface Budget {
  shared: number;
  routes: Record<string, number>;
}

const budget = JSON.parse(readFileSync(join(app, 'bundle-budget.json'), 'utf8')) as Budget;
const buildManifest = JSON.parse(readFileSync(join(next, 'build-manifest.json'), 'utf8')) as {
  rootMainFiles: string[];
};

const isClientJs = (file: string) => /(^|\/)static\/chunks\/.+\.js$/.test(file);

const gzCache = new Map<string, number>();
function gzipped(file: string): number {
  const path = join(next, file.replace(/^\/_next\//, ''));
  let size = gzCache.get(path);
  if (size === undefined) {
    size = gzipSync(readFileSync(path), { level: 9 }).length;
    gzCache.set(path, size);
  }
  return size;
}
const kb = (files: Iterable<string>) => [...files].reduce((sum, f) => sum + gzipped(f), 0) / KB;

/** Every page's route and the client JavaScript in its manifest (layout, page, metadata). */
function pages(): { route: string; files: string[] }[] {
  const root = join(next, 'server', 'app');
  const found: { route: string; files: string[] }[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name === 'page_client-reference-manifest.js') {
        const route = `/${relative(root, dir).split(sep).join('/')}`.replace(/\/$/, '') || '/';
        if (route.startsWith('/_')) continue; // Next's own error pages
        const sandbox = { globalThis: {} as { __RSC_MANIFEST?: Record<string, unknown> } };
        runInNewContext(readFileSync(path, 'utf8'), sandbox);
        const manifest = Object.values(sandbox.globalThis.__RSC_MANIFEST ?? {})[0] as
          { entryJSFiles?: Record<string, string[]> } | undefined;
        found.push({ route, files: Object.values(manifest?.entryJSFiles ?? {}).flat() });
      }
    }
  };
  walk(root);
  return found.sort((a, b) => a.route.localeCompare(b.route));
}

const main = buildManifest.rootMainFiles.filter(isClientJs);
const loads = pages().map(({ route, files }) => ({
  route,
  files: new Set([...main, ...files.filter(isClientJs)]),
}));
if (loads.length === 0) throw new Error('No pages found: run `next build` first.');

// Shared: what every page loads. Own: the rest, which the page's budget covers.
const shared = new Set(main);
for (const file of loads[0]?.files ?? [])
  if (loads.every((l) => l.files.has(file))) shared.add(file);

const sharedKb = kb(shared);
const rows = loads.map(({ route, files }) => ({
  route,
  own: kb([...files].filter((f) => !shared.has(f))),
  limit: budget.routes[route],
}));

const problems: string[] = [];
if (sharedKb > budget.shared)
  problems.push(`shared: ${sharedKb.toFixed(1)} KB, budget ${String(budget.shared)} KB`);
for (const { route, own, limit } of rows) {
  if (limit === undefined) problems.push(`${route}: no budget in bundle-budget.json`);
  else if (own > limit) problems.push(`${route}: ${own.toFixed(1)} KB, budget ${String(limit)} KB`);
}
for (const route of Object.keys(budget.routes))
  if (!rows.some((r) => r.route === route)) problems.push(`${route}: in the budget but not built`);

const pad = (n: number) => n.toFixed(1).padStart(6);
console.log('JavaScript on arrival, gzipped, for modern browsers\n');
console.log(`  ${'shared'.padEnd(18)} ${pad(sharedKb)} KB   budget ${String(budget.shared)} KB`);
for (const { route, own, limit } of rows) {
  const limitText = String(limit ?? '?').padStart(3);
  console.log(
    `  ${route.padEnd(18)} ${pad(own)} KB   budget ${limitText} KB   first load ${pad(sharedKb + own)} KB`,
  );
}

if (problems.length > 0) {
  console.error(`\nOver budget:\n${problems.map((p) => `  ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('\nEvery page is within its budget.');
