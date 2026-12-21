import { describe, expect, it } from 'vitest';
import { t } from '.';
import { en } from './en';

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

  it('keeps keys in the dotted design-guide style', () => {
    for (const key of Object.keys(en)) expect(key).toMatch(/^[a-z]+(\.[a-zA-Z]+)+$/);
  });

  // ADR-0022 and Phase A B10: the product is Quiz Crown. The privacy page names the old name once,
  // so returning testers know it's the same game.
  it('never shows the old name or the old tagline', () => {
    const allowed = new Set(['privacy.intro']);
    for (const [key, text] of Object.entries(en)) {
      if (allowed.has(key)) continue;
      expect(text, key).not.toMatch(/brain\s*brawl|beat your people/i);
    }
  });

  it('writes the name as two capitalised words', () => {
    for (const [key, text] of Object.entries(en)) {
      expect(text, key).not.toMatch(/quizcrown|quiz crown(?<!Quiz Crown)|QUIZ CROWN/);
    }
    expect(t('app.name')).toBe('Quiz Crown');
  });
});
