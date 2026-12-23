'use server';

import {
  moveStatus,
  ownProgress,
  redeemMove,
  startMove,
  takeBackMove,
} from '@/server/commands/move';
import { runCommand, runWithoutSession } from '@/server/request';
import { sessionClient } from '@/server/supabase';

// Server actions for moving to a new phone (ADR-0036). Input is untrusted: each command parses it,
// and the database decides what a code or take-back secret may do.

export async function startMoveAction() {
  return runCommand(startMove, null);
}

export async function moveStatusAction(input: unknown) {
  return runWithoutSession(moveStatus, input);
}

export async function takeBackMoveAction(input: unknown) {
  return runWithoutSession(takeBackMove, input);
}

export async function ownProgressAction() {
  const { data } = await (await sessionClient()).auth.getClaims();
  if (!data) return { ok: true as const, value: { streak: 0 } };
  return runCommand(ownProgress, null);
}

export async function redeemMoveAction(input: unknown) {
  return runCommand(redeemMove, input);
}
