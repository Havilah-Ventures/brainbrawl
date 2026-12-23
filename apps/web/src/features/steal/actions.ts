'use server';

import { answerSteal } from '@/server/commands/crown';
import { runWithoutSession } from '@/server/request';

// A shared steal's reader has no session and needs none: answering one question records only an
// event with no id (ADR-0033, design guide §20 C10).
export async function answerStealAction(input: unknown) {
  return runWithoutSession(answerSteal, input);
}
