import { describe, expect, it } from 'vitest';
import {
  analyticsContextFrom,
  analyticsHeaders,
  parseCountry,
  parseLanguage,
  withAnalytics,
} from './analytics';

describe('parseLanguage', () => {
  it.each([
    ['pt-BR,pt;q=0.9,en;q=0.8', 'pt-BR'],
    ['en', 'en'],
    ['EN-gb', 'en-GB'],
    ['zh-hant-TW', 'zh-Hant'],
    ['es-419', 'es-419'],
    ['fil;q=0.9', 'fil'],
  ])('reads %s as %s', (header, tag) => {
    expect(parseLanguage(header)).toBe(tag);
  });

  it.each([null, '', '*', 'english', '<script>', 'e1-GB'])('drops %s', (header) => {
    expect(parseLanguage(header)).toBeUndefined();
  });
});

describe('parseCountry', () => {
  it('keeps two letters, capitalised', () => {
    expect(parseCountry('ng')).toBe('NG');
    expect(parseCountry('GB')).toBe('GB');
  });

  it.each([null, '', 'GBR', 'G1', 'Kenya'])('drops %s', (value) => {
    expect(parseCountry(value)).toBeUndefined();
  });
});

describe('analytics context', () => {
  it('comes from the request, never the IP address', () => {
    const headers = new Headers({
      'accept-language': 'fr-FR,fr;q=0.9',
      'x-vercel-ip-country': 'FR',
      'x-forwarded-for': '203.0.113.9',
    });
    expect(analyticsContextFrom(headers)).toEqual({ lang: 'fr-FR', country: 'FR' });
  });

  it('reaches the database calls made during a command, and only then', async () => {
    expect(analyticsHeaders()).toEqual({});
    const inside = await withAnalytics({ lang: 'sw', country: 'TZ' }, async () => {
      await Promise.resolve();
      return analyticsHeaders();
    });
    expect(inside).toEqual({ 'x-qc-lang': 'sw', 'x-qc-country': 'TZ' });
    expect(await withAnalytics({}, () => Promise.resolve(analyticsHeaders()))).toEqual({});
  });
});
