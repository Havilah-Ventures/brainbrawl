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
  'play.stumper': 'World stumper',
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
  'reveal.last': 'Last question',
  'reveal.result': 'See my result',
  'reveal.waits': 'The clock waits while you read.',
  'reveal.deeper': 'Go deeper',
  'reveal.share': '{pct}% chose this',
  'score.zero': 'None of seven',
  'score.one': 'One of seven',
  'score.two': 'Two of seven',
  'score.three': 'Three of seven',
  'score.four': 'Four of seven',
  'score.five': 'Five of seven',
  'score.six': 'Six of seven',
  'score.seven': 'Seven of seven',
  'result.points': 'points',
  'result.streak': 'streak',
  'result.days': '{n} days',
  'result.day': '1 day',
  'result.missedOne': 'The one you missed',
  'result.missedMany': 'One you missed',
  'result.more': 'More from today',
  'result.fromToday': 'From today',
  'result.answer': 'The answer: {answer}.',
  'result.shareJewels': 'Share my jewels',
  'result.midnight': 'New questions at midnight.',
  'result.home': 'Home',
  'daily.streak': '{n} day streak',
  'links.host': 'Host a game',
  'links.join': 'Join with a code',
  'links.solo': 'Play solo',
} as const;

export type RoomKey = keyof typeof roomCopy;

/** Looks up a crown room string and fills its {placeholders}; a missing variable throws. */
export function tr(key: RoomKey, vars: Vars = {}): string {
  return fill(roomCopy[key], key, vars);
}
