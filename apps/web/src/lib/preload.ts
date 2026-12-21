'use client';

/**
 * Fetches code the page will need soon once the browser is idle, so the page appears without it
 * and the tap that needs it doesn't wait (the bundle budget, CLAUDE.md). A failure is ignored: the
 * tap loads it again.
 */
export function preloadWhenIdle(load: () => Promise<unknown>): () => void {
  const run = () => {
    load().catch(() => undefined);
  };
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(run, { timeout: 3000 });
    return () => {
      window.cancelIdleCallback(id);
    };
  }
  const id = setTimeout(run, 1500);
  return () => {
    clearTimeout(id);
  };
}
