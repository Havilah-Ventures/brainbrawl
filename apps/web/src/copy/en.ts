/**
 * Every string the UI shows, keyed as in the design guide (docs/design/design-guide.md).
 * Components never contain text literals; lint enforces it. Placeholders use {name}.
 * Keys are added screen by screen as each one is built.
 */
export const en = {
  'app.name': 'BrainBrawl',
  'app.description':
    'A multiplayer trivia party game. One host, everyone on their phone, a fast game-show match.',

  'logo.brain': 'BRAIN',
  'logo.brawl': 'BRAWL',

  'home.tagline': 'Think fast. Play smart. Beat your people.',
  'home.create': 'Create game',
  'home.join': 'Join game',
  'home.fine': '2–12 players · no app, no sign-up',
  'home.howTo': 'How to play',
  'home.privacy': 'Privacy',
  'home.resume': 'Back to your game in {code}',

  'answer.slot': 'Answer {letter}',
  'answer.yours': 'Your answer',
  'answer.correct': 'Correct answer',
  'timer.seconds': 'sec',
  'timer.label': '{seconds} seconds left',
} as const;

export type CopyKey = keyof typeof en;
