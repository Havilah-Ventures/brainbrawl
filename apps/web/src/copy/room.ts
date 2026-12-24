import { fill, type Vars } from './fill';

// Copy for the crown room's shared parts (ADR-0043): the jewels and the plaque. Kept apart from
// en.ts, which every page carries, so only the screens that show them load it.

export const roomCopy = {
  'jewels.progress': 'Question {n} of {total}. {right} right, {missed} missed so far.',
  'jewels.done': '{right} of {total} right.',
  'jewels.key.right': 'Right',
  'jewels.key.fast': 'Right and fast',
  'jewels.key.missed': 'Missed',
  'plaque.belongsTo': 'This crown belongs to',
  'plaque.blank': 'No one yet',
} as const;

export type RoomKey = keyof typeof roomCopy;

/** Looks up a crown room string and fills its {placeholders}; a missing variable throws. */
export function tr(key: RoomKey, vars: Vars = {}): string {
  return fill(roomCopy[key], key, vars);
}
