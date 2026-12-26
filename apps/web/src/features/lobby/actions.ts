'use server';

import { crownMoment, shareSteal } from '@/server/commands/crown';
import { advanceRound, closeRound, startGame, submitAnswer } from '@/server/commands/game';
import {
  checkHost,
  leaveRoom,
  newTeamNames,
  pickTeam,
  removePlayer,
  updateSettings,
  voteRematch,
} from '@/server/commands/lobby';
import { recordMusicToggled } from '@/server/commands/music';
import { startSolo } from '@/server/commands/solo';
import { runCommand } from '@/server/request';

// Server actions for the lobby (docs/tech/05#commands). Input is untrusted: each command parses
// it with its contracts schema, and the database checks who may do what.

export async function updateSettingsAction(input: unknown) {
  return runCommand(updateSettings, input);
}

/** Teams (ADR-0037, design guide §22 R7): a player picks a team; the host draws new names. */
export async function pickTeamAction(input: unknown) {
  return runCommand(pickTeam, input);
}

export async function newTeamNamesAction(input: unknown) {
  return runCommand(newTeamNames, input);
}

export async function removePlayerAction(input: unknown) {
  return runCommand(removePlayer, input);
}

export async function leaveRoomAction(input: unknown) {
  return runCommand(leaveRoom, input);
}

export async function checkHostAction(input: unknown) {
  return runCommand(checkHost, input);
}

export async function startGameAction(input: unknown) {
  return runCommand(startGame, input);
}

export async function submitAnswerAction(input: unknown) {
  return runCommand(submitAnswer, input);
}

export async function closeRoundAction(input: unknown) {
  return runCommand(closeRound, input);
}

export async function advanceRoundAction(input: unknown) {
  return runCommand(advanceRound, input);
}

export async function voteRematchAction(input: unknown) {
  return runCommand(voteRematch, input);
}

export async function startSoloAction(input: unknown) {
  return runCommand(startSolo, input);
}

/** The crown moment of a finished crown match (ADR-0033, design guide §20 C9). */
export async function crownMomentAction(input: unknown) {
  return runCommand(crownMoment, input);
}

/** Share the steal (ADR-0033, design guide §20 C9): a public link, names only if ticked. */
export async function shareStealAction(input: unknown) {
  return runCommand(shareSteal, input);
}

/** Music on or off on this phone or screen (ADR-0044): recorded for analytics only. */
export async function musicToggledAction(input: unknown) {
  return runCommand(recordMusicToggled, input);
}
