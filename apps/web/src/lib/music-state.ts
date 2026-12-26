// When a room's music plays, and how loud (ADR-0044). Pure: the player in music.ts follows it.

/** Who is listening: the host's phone, a player's phone, or a big screen paired with the room. */
export type MusicRole = 'host' | 'player' | 'screen';

/**
 * Whether music plays here. The device's own choice (qc.music) wins; without one, the host's phone
 * and a big screen play it and players' phones stay silent, since thirty phones playing music in
 * one room is noise. While a big screen is paired it plays for the room and the host's phone goes
 * quiet, unless the host turned music back on since the screen arrived (`overriddenForScreen`).
 * Music never plays while the device's sound is off.
 */
export function musicOn(input: {
  role: MusicRole;
  choice: 'on' | 'off' | null;
  soundOn: boolean;
  screenPaired: boolean;
  overriddenForScreen: boolean;
}): boolean {
  const { role, choice, soundOn, screenPaired, overriddenForScreen } = input;
  if (!soundOn) return false;
  if (role === 'screen') return choice !== 'off';
  if (role === 'host' && screenPaired && !overriddenForScreen) return false;
  return choice === null ? role === 'host' : choice === 'on';
}

/** How loud: full, low under a question, paused for the reveal's sting, or the podium's swell. */
export type MusicLevel = 'full' | 'low' | 'paused' | 'swell';

/** The reveal's sting plays at once; the music comes back, low, after it. */
export const STING_MS = 1600;

/** The part of the game on screen, as much of it as music needs. */
export type MusicMoment =
  | { kind: 'lobby' | 'nextGame' | 'late' }
  | { kind: 'round'; beat: string }
  | { kind: 'result'; beat: string }
  | { kind: 'finale'; beat: string };

/** The level for a moment, `msIn` after it began on this screen. */
export function musicLevel(moment: MusicMoment | null, msIn: number): MusicLevel {
  if (moment === null) return 'full';
  switch (moment.kind) {
    case 'lobby':
    case 'nextGame':
    case 'late':
      return 'full';
    case 'round':
      return moment.beat === 'waiting' || moment.beat === 'intro' ? 'full' : 'low';
    case 'result':
      return moment.beat === 'reveal' && msIn < STING_MS ? 'paused' : 'low';
    case 'finale':
      if (moment.beat === 'podium') return 'swell';
      // The crown moment and the awards have their own sounds; the results page stays.
      return moment.beat === 'results' ? 'full' : 'low';
  }
}
