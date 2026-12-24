'use server';

import {
  createScreenLink,
  leaveScreen,
  pairScreen,
  redeemScreenLink,
  screenCode,
  screenCrownMoment,
  screenStatus,
  setButtonsOnly,
  unpairScreen,
} from '@/server/commands/screen';
import { runCommand } from '@/server/request';

// Server actions for TV and big screen (ADR-0035). Input is untrusted: each command parses it, and
// the database checks the host and the screen again.

/** The screen's own: its code, what it watches, opening a link, leaving, the crown moment. */
export async function screenCodeAction() {
  return runCommand((ctx) => screenCode(ctx), null);
}

export async function screenStatusAction() {
  return runCommand((ctx) => screenStatus(ctx), null);
}

export async function redeemScreenLinkAction(input: unknown) {
  return runCommand(redeemScreenLink, input);
}

export async function leaveScreenAction() {
  return runCommand((ctx) => leaveScreen(ctx), null);
}

export async function screenCrownMomentAction(input: unknown) {
  return runCommand(screenCrownMoment, input);
}

/** The host's: pair, make a link, disconnect, Buttons only. */
export async function pairScreenAction(input: unknown) {
  return runCommand(pairScreen, input);
}

export async function createScreenLinkAction(input: unknown) {
  return runCommand(createScreenLink, input);
}

export async function unpairScreenAction(input: unknown) {
  return runCommand(unpairScreen, input);
}

export async function setButtonsOnlyAction(input: unknown) {
  return runCommand(setButtonsOnly, input);
}
