'use server';

import {
  createCrew,
  deleteCrew,
  joinCrew,
  joinFromRoom,
  leaveCrew,
  makeRejoinLink,
  previewCrew,
  redeemRejoin,
  removeMember,
  renameCrew,
  renameMember,
  resetCode,
  setDeadline,
} from '@/server/commands/crew';
import { runCommand } from '@/server/request';

// Server actions for crews (ADR-0033). Input is untrusted: each command parses it, and the
// database checks membership and ownership again.

export async function createCrewAction(input: unknown) {
  return runCommand(createCrew, input);
}
export async function previewCrewAction(input: unknown) {
  return runCommand(previewCrew, input);
}
export async function joinCrewAction(input: unknown) {
  return runCommand(joinCrew, input);
}
export async function leaveCrewAction(input: unknown) {
  return runCommand(leaveCrew, input);
}
export async function renameCrewAction(input: unknown) {
  return runCommand(renameCrew, input);
}
export async function setDeadlineAction(input: unknown) {
  return runCommand(setDeadline, input);
}
export async function resetCodeAction(input: unknown) {
  return runCommand(resetCode, input);
}
export async function deleteCrewAction(input: unknown) {
  return runCommand(deleteCrew, input);
}
export async function renameMemberAction(input: unknown) {
  return runCommand(renameMember, input);
}
export async function removeMemberAction(input: unknown) {
  return runCommand(removeMember, input);
}
export async function makeRejoinLinkAction(input: unknown) {
  return runCommand(makeRejoinLink, input);
}
export async function redeemRejoinAction(input: unknown) {
  return runCommand(redeemRejoin, input);
}
export async function joinFromRoomAction(input: unknown) {
  return runCommand(joinFromRoom, input);
}
