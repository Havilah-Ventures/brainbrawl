import type { WorldSplit } from '@quizcrown/game-engine';
import { describe, expect, it } from 'vitest';
import {
  challengeLink,
  challengeShareText,
  formatDuration,
  gridShareText,
  gridLabel,
  progressLabel,
  readFacts,
  standingText,
  toggleFact,
  versusLine,
  worldAnnouncement,
  worldHeadline,
} from './view';

describe('formatDuration', () => {
  it('shows hours and minutes, then minutes only under an hour', () => {
    expect(formatDuration(3 * 3_600_000 + 12 * 60_000)).toBe('3 h 12 min');
    expect(formatDuration(59 * 60_000)).toBe('59 min');
  });

  it('rounds up and never says 0 min', () => {
    expect(formatDuration(61_000)).toBe('2 min');
    expect(formatDuration(0)).toBe('1 min');
    expect(formatDuration(-5)).toBe('1 min');
  });
});

describe('progress and grid sentences', () => {
  it('reads the progress row as a sentence', () => {
    expect(progressLabel(['fast', 'wrong', 'right', null, null, null, null], 4)).toBe(
      'Question 4 of 7. So far: right and fast, not this time, right.',
    );
    expect(progressLabel([null, null, null, null, null, null, null], 1)).toBe('Question 1 of 7.');
  });

  it('reads the grid', () => {
    expect(gridLabel(['right', 'missed'])).toBe('Your Daily: right, missed.');
  });
});

describe('world card', () => {
  const options = ['Mercury', 'Venus', 'Mars', 'Jupiter'];

  it('says when nobody has answered enough yet', () => {
    expect(worldHeadline({ kind: 'first' }, options)).toBe(
      "You're one of the first to answer this today.",
    );
    expect(worldAnnouncement({ kind: 'first' })).toBe("The world's split shows from 50 answers.");
  });

  it('names the most guessed wrong answer on a stumper', () => {
    const world: WorldSplit = {
      kind: 'split',
      percent: 18,
      only: true,
      options: [18, 60, 12, 10],
      mostGuessed: 1,
    };
    expect(worldHeadline(world, options)).toBe('Only 18% got this. Most guessed Venus.');
    expect(worldAnnouncement(world)).toBe('Only 18% got this.');
  });

  it('is plain when most people got it', () => {
    const world: WorldSplit = {
      kind: 'split',
      percent: 62,
      only: false,
      options: [62, 20, 10, 8],
      mostGuessed: null,
    };
    expect(worldHeadline(world, options)).toBe('62% got this.');
  });
});

describe('standingText', () => {
  it('reads each standing, and nothing for a catch-up or 0%', () => {
    expect(standingText({ kind: 'top', percent: 9 })).toBe('Top 9% worldwide today');
    expect(standingText({ kind: 'better', percent: 38 })).toBe('Better than 38% of players today');
    expect(standingText({ kind: 'first' })).toBe("You're one of the first 50 to play today");
    expect(standingText({ kind: 'none' })).toBeNull();
    expect(standingText(null)).toBeNull();
  });
});

describe('saved facts', () => {
  function memory() {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
  }
  const fact = { text: 'Which planet?', answer: 'Venus', fact: 'Venus spins backwards.' };

  it('saves, then forgets, a fact', () => {
    const storage = memory();
    expect(toggleFact(storage, fact)).toBe(true);
    expect(readFacts(storage)).toEqual([fact]);
    expect(toggleFact(storage, fact)).toBe(false);
    expect(readFacts(storage)).toEqual([]);
  });

  it('ignores anything else stored under the key', () => {
    const storage = memory();
    storage.setItem('qc.facts', '{broken');
    expect(readFacts(storage)).toEqual([]);
    storage.setItem('qc.facts', JSON.stringify([fact, { text: 3 }]));
    expect(readFacts(storage)).toEqual([fact]);
  });
});

describe('sharing', () => {
  it('builds the grid text, with the streak from 2 days', () => {
    expect(
      gridShareText({
        number: 142,
        score: 6,
        squares: ['fast', 'fast', 'wrong', 'right', 'fast', 'right', 'right'],
        streak: 13,
        link: 'https://quizcrown.vercel.app/daily?c=x',
      }),
    ).toBe(
      'Quiz Crown Daily #142 · 6/7\n⚡⚡🟥🟩⚡🟩🟩\n🔥 13\nhttps://quizcrown.vercel.app/daily?c=x',
    );
    expect(
      gridShareText({ number: null, score: 0, squares: ['missed'], streak: 1, link: 'L' }),
    ).toBe('Quiz Crown Daily · 0/7\n⬛\nL');
  });

  it('builds the challenge text and link', () => {
    const link = challengeLink('https://quizcrown.vercel.app', '20261222-6-ab+/cd');
    expect(link).toBe('https://quizcrown.vercel.app/daily?c=20261222-6-ab%2B%2Fcd');
    expect(challengeShareText(6, link)).toBe(`Can you beat 6/7?\n${link}`);
  });

  it('compares scores kindly', () => {
    expect(versusLine({ yours: 6, theirs: 5 })).toBe('You beat their score!');
    expect(versusLine({ yours: 5, theirs: 5 })).toBe("It's a tie!");
    expect(versusLine({ yours: 2, theirs: 5 })).toBe("They win this one. Tomorrow's yours.");
  });
});
