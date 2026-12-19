'use server';

import { submitFeedback } from '@/server/commands/feedback';
import { runCommand } from '@/server/request';

// Server actions for the final results (docs/tech/05#commands). Input is untrusted: the command
// parses it with its contracts schema, and the database checks who may do what.

export async function submitFeedbackAction(input: unknown) {
  return runCommand(submitFeedback, input);
}
