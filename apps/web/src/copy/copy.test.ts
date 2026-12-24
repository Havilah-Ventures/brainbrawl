import { describe, expect, it } from 'vitest';
import { t } from '.';
import { accountCopy, ta } from './account';
import { crewCopy, tc } from './crew';
import { dailyCopy, td } from './daily';
import { en } from './en';
import { pages } from './pages';
import { roomCopy, tr } from './room';
import { tv, tvCopy } from './tv';

const ALL = { ...en, ...pages, ...accountCopy, ...crewCopy, ...tvCopy, ...roomCopy, ...dailyCopy };

describe('t', () => {
  it('returns plain strings unchanged', () => {
    expect(t('home.create')).toBe('Create game');
  });

  it('fills placeholders', () => {
    expect(t('home.resume', { code: 'K7RX4M' })).toBe('Back to your game in K7RX4M');
    expect(t('timer.label', { seconds: 7 })).toBe('7 seconds left');
  });

  it('throws when a placeholder is missing', () => {
    expect(() => t('home.resume')).toThrow(/code/);
  });

  it('keeps server-page copy apart from the copy that ships to the browser', () => {
    for (const key of Object.keys(pages)) expect(Object.keys(en)).not.toContain(key);
  });

  it("keeps the account screens' copy in its own dictionary, filled the same way", () => {
    for (const key of Object.keys(accountCopy)) expect(Object.keys(en)).not.toContain(key);
    expect(ta('move.code.valid', { time: '14:52' })).toBe('Valid for 14:52');
    expect(() => ta('move.code.valid')).toThrow(/time/);
  });

  it("keeps the crew screens' copy in its own dictionary, apart from every other", () => {
    for (const key of Object.keys(crewCopy)) {
      expect(Object.keys(en)).not.toContain(key);
      expect(Object.keys(accountCopy)).not.toContain(key);
    }
    expect(tc('crew.home.defend', { time: '2 days' })).toBe('Defend within 2 days');
    expect(() => tc('crew.home.defend')).toThrow(/time/);
  });

  it("keeps the big screen's copy in its own dictionary, apart from every other", () => {
    for (const key of Object.keys(tvCopy)) {
      expect(Object.keys(en)).not.toContain(key);
      expect(Object.keys(crewCopy)).not.toContain(key);
    }
    expect(tv('tv.question.of', { n: 3, total: 10 })).toBe('Question 3 of 10');
    expect(() => tv('tv.question.of')).toThrow(/n/);
  });

  it("keeps the crown room's copy in its own dictionary, apart from every other", () => {
    for (const key of Object.keys(roomCopy)) {
      for (const other of [en, pages, accountCopy, crewCopy, tvCopy, dailyCopy]) {
        expect(Object.keys(other)).not.toContain(key);
      }
    }
    expect(tr('jewels.done', { right: 6, total: 7 })).toBe('6 of 7 right.');
    expect(() => tr('jewels.done')).toThrow(/right/);
  });

  it("keeps the Daily's crown room copy in its own dictionary, apart from every other", () => {
    for (const key of Object.keys(dailyCopy)) {
      for (const other of [en, pages, accountCopy, crewCopy, tvCopy]) {
        expect(Object.keys(other)).not.toContain(key);
      }
    }
    expect(td('result.days', { n: 4 })).toBe('4 days');
    expect(() => td('result.days')).toThrow(/n/);
  });

  // Copy never guesses who someone is (CLAUDE.md): no he, she, his or her in crew lines.
  it('keeps crew copy free of gendered pronouns', () => {
    for (const [key, text] of Object.entries(crewCopy)) {
      expect(text, key).not.toMatch(/\b(he|she|him|his|her|hers)\b/i);
    }
  });

  it('keeps keys in the dotted design-guide style', () => {
    for (const key of Object.keys(ALL)) expect(key).toMatch(/^[a-z]+(\.[a-zA-Z]+)+$/);
  });

  // ADR-0022, ADR-0029 and Phase A B10: the product is Quiz Crown, with no trace of the old brand.
  it('never shows the old name, its fighting words or the old tagline', () => {
    for (const [key, text] of Object.entries(ALL)) {
      expect(text, key).not.toMatch(/brain\s*brawl|brawl|beat your people/i);
    }
  });

  it('writes the name as two capitalised words', () => {
    for (const [key, text] of Object.entries(ALL)) {
      expect(text, key).not.toMatch(/quizcrown|quiz crown(?<!Quiz Crown)|QUIZ CROWN/);
    }
    expect(t('app.name')).toBe('Quiz Crown');
  });
});
