import { fill, type Vars } from './fill';

// Copy for Your progress, moving phones and signing in (design guide §19, ADR-0036). Kept apart
// from en.ts, which every page carries, so Home stays light: only these screens load it. Their
// error messages stay in en.ts, where any screen can show them.

export const accountCopy = {
  'account.title': 'Your progress',
  'account.guest': 'Playing as a guest on this phone',
  'account.lives': 'Your progress lives on this phone. Getting a new one? Take it with you.',
  'account.fact.streak': '{n}-day streak',
  'account.fact.best': 'Best streak {n}',
  'account.fact.solo': 'Best solo {points}',
  'account.fact.none': "No streak yet: play today's Daily to start one.",
  'account.guestNote': "Guests' progress is deleted after 30 days without a game.",
  'account.you': 'You',
  'account.keep.title': 'Keep it with an account',
  'account.keep.body':
    'Optional. Sign in to keep your progress safe on any phone, and to start a crew or make quizzes. Playing never needs it.',
  'account.google': 'Sign in with Google',
  'account.signedIn': 'Signed in with Google · {email}',
  'account.signedInPlain': 'Signed in with Google',
  'account.rename': 'Change display name',
  'account.rename.save': 'Save',
  'account.rename.cancel': 'Cancel',
  'account.signOut': 'Sign out of this phone',
  'account.anywhere': 'Signing in on another phone brings all of this with you.',
  'account.delete': 'Delete my account',
  'account.delete.title': 'Delete your account?',
  'account.delete.body': 'Your streak, history and the crews you started go for good.',
  'account.delete.keep': 'Keep it',
  'account.delete.go': 'Delete',
  'age.title': 'Before you sign in',
  'age.lead': 'Two quick questions, asked once.',
  'age.country': 'Your country',
  'age.country.choose': 'Choose your country',
  'age.year': 'The year you were born',
  'age.year.choose': 'Choose a year',
  'age.continue': 'Continue',
  'age.going': 'Opening Google',
  'age.young.crew':
    'Crews are started by adults. Ask a parent or another adult to start one; you can still join theirs.',
  'age.young.pass': 'Ask a parent or another adult to get the pass for your games.',
  'age.young.account':
    'You can keep playing as a guest, and move your progress to a new phone with a move code.',
  'age.young.home': 'Back to Home',
  'name.title': 'Your display name',
  'name.lead': 'What should your crew call you?',
  'name.label': 'Display name',
  'name.hint': '2 to 16 characters.',
  'name.done': 'Done',
  'google.taken.title': 'This Google account belongs to another Quiz Crown account.',
  'google.taken.body': "Sign in to that one? This phone's guest progress stays behind.",
  'google.taken.go': 'Sign in to it',
  'google.taken.cancel': 'Cancel',
  'move.start': 'Move to a new phone',
  'move.confirm.title': 'Move to a new phone?',
  'move.confirm.body': 'Your streak, history and crews go with you. This phone steps aside.',
  'move.confirm.go': 'Show my move code',
  'move.confirm.later': 'Not now',
  'move.code.title': 'Your move code',
  'move.code.label': 'Move code {code}',
  'move.code.qr': 'QR code that opens the move on your new phone',
  'move.code.valid': 'Valid for {time}',
  'move.code.announce': 'The code runs out in {minutes} minutes',
  'move.code.how':
    'On your new phone, open Quiz Crown, tap Your progress, then I have a move code. Or scan this.',
  'move.code.aside':
    "This phone has stepped aside: it's no longer you until you take it back. Nothing is lost if the code runs out.",
  'move.code.keep': 'Keep it on this phone',
  'move.code.used': "Done: you're now playing on your other phone.",
  'move.code.fresh': 'Start fresh here',
  'move.code.expired': 'This code has run out. Nothing was lost.',
  'move.code.takeBack': 'Take it back',
  'move.code.new': 'New code',
  'move.have': 'I have a move code',
  'move.here.title': 'Move here',
  'move.here.label': 'Move code',
  'move.here.hint': "It's on your old phone, under Your progress.",
  'move.here.replace':
    'This phone has its own progress (a {n}-day streak). Moving here replaces it.',
  'move.here.go': 'Move here',
  'move.here.moving': 'Moving your progress',
  'move.here.welcome': 'Welcome back, {name}. Your {n}-day streak is here.',
  'move.here.welcomeNoStreak': 'Welcome back, {name}. Your progress is here.',
  'move.here.welcomePlain': 'Welcome back. Your progress is here.',
  'move.here.welcomeStreak': 'Welcome back. Your {n}-day streak is here.',
  'move.here.home': 'Go to Home',
} as const;

export type AccountKey = keyof typeof accountCopy;

export function ta(key: AccountKey, vars: Vars = {}): string {
  return fill(accountCopy[key], key, vars);
}
