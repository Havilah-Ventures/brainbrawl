'use server';

import { reportQuestion } from '@/server/commands/report';
import { runCommand } from '@/server/request';

// A question report after a game or a Daily (ADR-0025, ADR-0030). Input is untrusted: the
// command parses it with its contracts schema, and the database checks the caller saw the reveal.

export async function reportQuestionAction(input: unknown) {
  return runCommand(reportQuestion, input);
}
