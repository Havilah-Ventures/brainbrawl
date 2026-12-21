'use server';

import { joinNews } from '@/server/commands/join-news';
import { runCommand } from '@/server/request';

// The mailing list (ADR-0019). Input is untrusted: the command parses it with its contracts schema.

export async function joinNewsAction(input: unknown) {
  return runCommand(joinNews, input);
}
