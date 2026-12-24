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
  'row.locked': 'Locked',
  'row.yours': 'Your answer',
  'row.correct': 'Correct',
  'timer.urgent': '{seconds} seconds left',
  'play.leave': 'Leave',
  'play.question': 'Question {n}',
  'play.points': 'Your score: {points}',
  'play.hint': 'Faster answers earn more.',
  'reveal.right': "That's right.",
  'reveal.notThisTime': 'Not this time.',
  'reveal.timeUp': "Time's up.",
  'reveal.pointsIn': '{points} points in {seconds} seconds',
  'reveal.itWas': 'It was {answer}',
  'reveal.split.answer': '{points} for the answer',
  'reveal.split.speed': '{points} for speed',
  'reveal.split.streak': '{points} for a streak of {n}',
  'reveal.streakEnded': 'Your streak of {n} right answers ended.',
  'reveal.nextQuestion': 'Next question',
  'reveal.share': '{pct}% chose this',
  'play.next': 'Next',
  'reveal.pointsWon': '{points} points',
  'reveal.chose': '{n} chose this',
  'reveal.roomGot': '{count} of {total} got it right.',
  'count.standings': 'Standings in {s} s',
  'count.podium': 'The podium in {s} s',
  'count.crown': 'The crown in {s} s',
  'count.question': 'Question {n} in {s} s',
  'count.result': 'Your result in {s} s',
  'count.results': 'Final results in {s} s',
  'board.afterOf': 'After question {n} of {total}',
  'board.leader': 'In the lead',
  'board.youMark': 'You',
  'moment.climbs': '{name} climbs {n} places.',
  'moment.onStreak': '{name} is on a streak of {n}.',
  'moment.everyone': 'Everyone got it right.',
  // How the world answered: the Daily's reveal and solo's.
  'world.first': "You're one of the first to answer this today.",
  'world.firstAnnounce': "The world's split shows from 50 answers.",
  'world.only': 'Only {pct}% got this.',
  'world.pct': '{pct}% got this.',
  'world.most': 'Most guessed {option}.',
} as const;

export type RoomKey = keyof typeof roomCopy;

/** Looks up a crown room string and fills its {placeholders}; a missing variable throws. */
export function tr(key: RoomKey, vars: Vars = {}): string {
  return fill(roomCopy[key], key, vars);
}
