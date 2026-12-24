import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { crewsEnabled } from '@/env';
import { firstCrew } from '@/server/commands/crew';
import { runCommand } from '@/server/request';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * "Your crews" on Home (ADR-0043): the most urgent crew, as on the plaque, or Start a crew with
 * none. Home is static, so it links here and the session decides.
 */
export default async function YourCrewsPage() {
  await connection();
  if (!crewsEnabled()) notFound();
  const found = await runCommand(firstCrew, null);
  redirect(found.ok && found.value ? `/c/${found.value}` : '/c/new');
}
