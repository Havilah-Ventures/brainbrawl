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

  'common.back': 'Back',
  'common.tryAgain': 'Try again',
  'common.loading': 'Loading…',
  'common.on': 'ON',
  'common.off': 'OFF',

  'join.title': 'Join a game',
  'join.heading': 'Enter the room code',
  'join.lead': "It's the 6 characters on your host's screen.",
  'join.code.label': 'Room code',
  'join.qrHint': "Or point your camera at the host's QR code.",
  'join.submit': 'Join',
  'join.error.notFound': 'No room with that code. Check it with your host.',
  'join.error.full': 'This room is full ({n} of 12). Ask the host to start a new one.',
  'join.error.ended': 'That game has finished. Ask your host for a new code.',
  'join.error.rateLimited': 'Too many tries. Wait a minute and try again.',
  'join.nickname.label': 'Your name',
  'join.nickname.hint': 'This is what everyone sees. No real names needed.',
  'join.nickname.count': '{n}/{max}',
  'join.nickname.rejected': "Let's pick a different name.",
  'join.nickname.shape': 'Use 2 to 16 letters, numbers or spaces.',

  'setup.player.title': 'Room {code}',
  'setup.player.hostTitle': "You're hosting",
  'setup.player.pick': 'Pick your Brawler',
  'setup.player.taken': '{name}, taken',
  'setup.player.nameTaken': 'Someone here already has that name.',
  'setup.player.submit': 'Join the room',
  'setup.player.hostSubmit': 'Next',
  'setup.player.privacy': 'Only your name and Brawler are shared with the room.',

  'setup.host.title': 'Set up your brawl',
  'setup.host.categories': 'Categories',
  'setup.host.selected': '{n} selected',
  'setup.host.selectAll': 'Select all',
  'setup.host.minOne': 'Pick at least one category',
  'setup.host.difficulty': 'Difficulty',
  'setup.host.questions': 'Questions',
  'setup.host.time': 'Time per question',
  'setup.host.seconds': '{n} s',
  'setup.host.estimate': 'About {min} minutes · {n} questions',
  'setup.host.submit': 'Open the room',
  'setup.familyFriendly.label': 'Family-friendly',
  'setup.familyFriendly.on': 'Questions suitable for all ages',
  'setup.familyFriendly.off': 'Off: questions may suit adults only',

  'difficulty.easy': 'Easy',
  'difficulty.mixed': 'Mixed',
  'difficulty.hard': 'Hard',

  'category.general': 'General Knowledge',
  'category.sports': 'Sports',
  'category.music': 'Music',
  'category.moviesTv': 'Movies & TV',
  'category.science': 'Science',
  'category.geography': 'Geography',
  'category.history': 'History',
  'category.funWeird': 'Fun & Weird',

  'lobby.code.label': 'Room code',
  'lobby.title.player': "You're in, {name}!",
  'lobby.title.host': "You're hosting, {name}",
  'lobby.players': 'Players {n} / 12',
  'lobby.host': 'Host',
  'lobby.you': 'You',
  'lobby.soon': 'The full lobby arrives in the next update.',

  'state.removed.title': "You've been removed from this room",
  'state.removed.body':
    'The host removed you from this game. You can start your own game or join another one.',
  'state.late.nextGame': "This game's nearly over. You'll play in the next one.",
  'state.error.title': 'Something went wrong',
  'state.error.body': "We couldn't load the game. Check your connection and try again.",
  'lobby.needPlayers': 'Need {n} players',
  'question.tooLate': 'Too late',

  'answer.slot': 'Answer {letter}',
  'answer.yours': 'Your answer',
  'answer.correct': 'Correct answer',
  'timer.seconds': 'sec',
  'timer.label': '{seconds} seconds left',
} as const;

export type CopyKey = keyof typeof en;
