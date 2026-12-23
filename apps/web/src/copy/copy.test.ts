import { describe, expect, it } from 'vitest';
import { t } from '.';
import { en } from './en';
import { pages } from './pages';

const ALL = { ...en, ...pages };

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
