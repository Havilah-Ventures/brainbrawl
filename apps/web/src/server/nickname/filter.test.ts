import { describe, expect, it } from 'vitest';
import { checkCrewName, checkNickname } from './filter';

const allowed = (name: string) => checkNickname(name).ok;

describe('checkNickname', () => {
  it.each([
    'Sam',
    'Zoë',
    'José',
    '李雷',
    'Mo-Salah 11',
    "O'Brien",
    // Scunthorpe-style: blocklist words inside innocent words
    'Scunthorpe',
    'Class Clown',
    'Bass Player',
    'Cocktail',
    'Peacock',
    'Hancock',
    'Dickens',
    'Assistant',
    'Grape',
    'Therapist',
    'Sussex',
    'Titan',
    'Spice Girl',
    'Cucumber',
    'Niger',
    'Montenegro',
    'Among Us',
    'Hostess',
    'Model',
    'Shuttlecock',
    // Everyday phrases left out of the blocklist
    'Girl On Fire',
    'Big Black Cat',
    'Jelly Donut',
  ])('allows %s', (name) => {
    expect(allowed(name)).toBe(true);
  });

  it.each([
    'fuck',
    'Fucker',
    'f.u.c.k',
    'fuuuck',
    'F U C K',
    '5hit',
    'B1tch',
    'Big Ass',
    'BigAss',
    'ASS',
    'Asss',
    'T.I.T',
    'n1gg3r',
    'Kill Your Self',
    'Tw4t',
    'Blow Job',
    'BlowJob',
    'Admin',
    'The Host',
    'QuizCrown',
    'Quiz Crown',
    'Quiz Crown',
    'Mod',
  ])('rejects %s', (name) => {
    expect(allowed(name)).toBe(false);
  });

  it.each([
    ['A', 'too short'],
    ['Seventeen letters', 'too long'],
    ['Sam😀', 'emoji'],
    ['<script>', 'symbols'],
    ['Saaaam', 'four of a letter in a row'],
    ['   ', 'blank'],
  ])('rejects %s (%s)', (name) => {
    expect(allowed(name)).toBe(false);
  });

  it('tidies the name and keys it with case and spacing ignored', () => {
    expect(checkNickname('  Sam   Lee ')).toEqual({ ok: true, nickname: 'Sam Lee', key: 'samlee' });
    expect(checkNickname('SAM LEE')).toMatchObject({ key: 'samlee' });
  });
});

describe('checkCrewName', () => {
  it('keeps an ordinary crew name, tidied', () => {
    expect(checkCrewName('  Sunday   Quiz Club ')).toBe('Sunday Quiz Club');
    expect(checkCrewName('The Okafors & Co.')).toBe('The Okafors & Co.');
    expect(checkCrewName('Équipe Étoile')).toBe('Équipe Étoile');
  });

  it('refuses names that are too short, too long or oddly made', () => {
    expect(checkCrewName('A')).toBeNull();
    expect(checkCrewName('A crew name far too long to fit')).toBeNull();
    expect(checkCrewName('Crew <script>')).toBeNull();
    expect(checkCrewName('Crewwwww')).toBeNull();
  });

  it('runs the same blocklist as nicknames', () => {
    expect(checkCrewName('Nazi Quiz Club')).toBeNull();
    expect(checkCrewName('Hitler Fans')).toBeNull();
  });
});
