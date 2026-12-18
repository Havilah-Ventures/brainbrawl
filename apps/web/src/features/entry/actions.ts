'use server';

import { createRoom } from '@/server/commands/create-room';
import { joinRoom } from '@/server/commands/join-room';
import { runCommand } from '@/server/request';

// Server actions for creating and joining (docs/tech/05#commands). Input is untrusted: each
// command parses it with its contracts schema.

export async function createRoomAction(input: unknown) {
  return runCommand(createRoom, input);
}

export async function joinRoomAction(input: unknown) {
  return runCommand(joinRoom, input);
}
