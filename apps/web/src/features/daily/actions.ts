'use server';

import type { CommandResult } from '@quizcrown/contracts';
import { dailyEnabled } from '@/env';
import type { CommandContext } from '@/server/commands/context';
import {
  answerDaily,
  closeDailyQuestion,
  finishDaily,
  loadDaily,
  noteDaily,
  openDailyQuestion,
  shareDaily,
  startDaily,
} from '@/server/commands/daily';
import { runCommand } from '@/server/request';

// Server actions for the Daily (docs/tech/04#the-daily). Input is untrusted: each command parses
// it with its contracts schema, and the database checks who may do what. Off with the Daily's
// switch: nothing runs unless DAILY_ENABLED is on.

function gated<T>(
  command: (ctx: CommandContext, input: unknown) => Promise<CommandResult<T>>,
  input: unknown,
): Promise<CommandResult<T>> {
  if (!dailyEnabled()) return Promise.resolve({ ok: false, error: 'state.error.title' });
  return runCommand(command, input);
}

export async function loadDailyAction(input: unknown) {
  return gated(loadDaily, input);
}

export async function startDailyAction(input: unknown) {
  return gated(startDaily, input);
}

export async function openDailyQuestionAction(input: unknown) {
  return gated(openDailyQuestion, input);
}

export async function answerDailyAction(input: unknown) {
  return gated(answerDaily, input);
}

export async function closeDailyQuestionAction(input: unknown) {
  return gated(closeDailyQuestion, input);
}

export async function finishDailyAction(input: unknown) {
  return gated(finishDaily, input);
}

export async function noteDailyAction(input: unknown) {
  return gated(noteDaily, input);
}

export async function shareDailyAction(input: unknown) {
  return gated(shareDaily, input);
}
