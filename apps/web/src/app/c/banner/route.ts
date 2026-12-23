import { crewsEnabled } from '@/env';
import { crewBanner } from '@/server/commands/crew';
import { runCommand } from '@/server/request';

/**
 * C1 · Home's banner for crew members (design guide §20), as JSON. A route rather than a server
 * action: Home is static and has no server actions, and their runtime would break its 15 KB budget.
 * Private to the caller's session, and never cached.
 */
export async function GET() {
  const banner = crewsEnabled() ? await runCommand(crewBanner, null) : null;
  return Response.json(banner?.ok ? banner.value : null, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
