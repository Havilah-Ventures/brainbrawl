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
});
