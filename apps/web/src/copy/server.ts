import 'server-only';
import { pages, type PageKey } from './pages';

export type { PageKey };

/** Copy for server-rendered pages only (see pages.ts); never imported by a client component. */
export function tp(key: PageKey): string {
  return pages[key];
}
