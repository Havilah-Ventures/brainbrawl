import { fill, type Vars } from './fill';

// Copy for TV and big screen (design guide §21, ADR-0035). Kept apart from en.ts, which every page
// carries: only the TV and the host's screen sheet load it. Error messages stay in en.ts.

export const tvCopy = {
  'tv.title': 'Quiz Crown on the big screen',
  'tv.pair.title': 'Show a game on this screen',
  'tv.pair.how': "On the host's phone, tap Show on a big screen, then type this code or scan it.",
  'tv.pair.code': 'Pairing code {code}',
  'tv.pair.qr': 'QR code to pair this screen',
  'tv.pair.done': "Connected to {host}'s room",
  'tv.pair.ended': 'That game has ended. Pair this screen for the next one.',
  'tv.pair.wait': 'Getting a code',
  'tv.pair.linking': 'Connecting this screen',
  'tv.scan.title': 'Open your room first',
  'tv.scan.none':
    'Create a game on this phone, then tap Show on a big screen and type the code on the TV.',
  'tv.lobby.join': 'Join at {site}',
  'tv.lobby.qr': 'QR code to join room {code}',
  'tv.lobby.players': '{n} players',
  'tv.lobby.playerOne': '1 player',
  'tv.lobby.waiting': 'Waiting for {host} to start',
  'tv.lobby.settings': '{questions} questions · {difficulty} · {seconds} seconds',
  'tv.question.of': 'Question {n} of {total}',
  'tv.question.ofTotal': 'of {total}',
  'tv.question.answered': '{n} of {total} answered',
  'tv.question.timesUp': "Time's up",
  'tv.reveal.right': '{n} of {total} got it right',
  'tv.reveal.correct': 'Correct',
  'tv.reveal.picked': '{n} picked this',
  'tv.reveal.world': 'The world: {pct}%',
  'tv.standings.after': 'After question {n} of {total}',
  'tv.standings.more': '+{n} more players',
  'tv.standings.up': 'Up {n}',
  'tv.standings.down': 'Down {n}',
  'tv.results.rematch': '{n} players want a rematch',
  'tv.results.rematchOne': '1 player wants a rematch',
  'tv.results.rematchNone': 'Rematch?',
  'tv.results.host': 'Host your own game',
  'tv.results.hostQr': 'QR code to host your own game',
  'tv.mute': 'Mute',
  'tv.unmute': 'Unmute',
  'tv.fullscreen': 'Full screen',
  'tv.exitFullscreen': 'Leave full screen',
  'tv.disconnect': 'Disconnect this screen',
  'screen.show': 'Show on a big screen',
  'screen.title': 'Show on a big screen',
  'screen.open': 'On the TV or laptop, open {site}',
  'screen.enter': 'Enter the code on the screen',
  'screen.digit': 'Digit {n} of 4',
  'screen.pair': 'Connect the screen',
  'screen.copy': 'Copy pairing link',
  'screen.copied': 'Pairing link copied. It works once, for 10 minutes.',
  'screen.connected': 'Screen connected',
  'screen.connectedTwo': '2 screens connected',
  'screen.add': 'Add another screen',
  'screen.disconnect': 'Disconnect screen {n}',
  'screen.full': 'This room already has 2 screens.',
  'screen.buttonsOnly': 'Show the question only on the big screen',
  'screen.buttonsOnlyNote':
    "Players who can't see the screen well can still read it on their phone when this is off.",
  'screen.close': 'Close',
} as const;

export type TvKey = keyof typeof tvCopy;

/** Looks up a TV string and fills its {placeholders}; a missing variable throws. */
export function tv(key: TvKey, vars: Vars = {}): string {
  return fill(tvCopy[key], key, vars);
}
