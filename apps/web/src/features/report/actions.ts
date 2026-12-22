'use server';

import { reportQuestion } from '@/server/commands/report';
import { runCommand } from '@/server/request';

// "Report this question" from a room's reveal or the Daily's (ADR-0025). Input is untrusted: the
// command parses it with its contracts schema, and the database checks the caller saw the reveal.

export async function reportQuestionAction(input: unknown) {
  return runCommand(reportQuestion, input);
}
