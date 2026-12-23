import { describe, expect, it } from 'vitest';
import {
  CreateCrewInput,
  CrewCode,
  CrewName,
  isCrewCode,
  normaliseCrewCodeInput,
  RejoinToken,
} from '../src/index.ts';

describe('crew codes (ADR-0033)', () => {
  it('are 8 symbols of the room-code alphabet', () => {
    expect(isCrewCode('K7RX4MZP')).toBe(true);
    expect(CrewCode.safeParse('K7RX4MZP').success).toBe(true);
    for (const bad of ['K7RX4MZ', 'K7RX4MZPQ', 'K7RX4M0P', 'k7rx4mzp', 'K7RX4MIP']) {
      expect(isCrewCode(bad), bad).toBe(false);
    }
  });

  it('tidy what was typed, dropping look-alikes rather than guessing', () => {
    expect(normaliseCrewCodeInput('k7rx-4mzp')).toBe('K7RX4MZP');
    expect(normaliseCrewCodeInput(' k7rx 4mzp ')).toBe('K7RX4MZP');
    expect(normaliseCrewCodeInput('K7OX4MZP')).toBe('K7X4MZP');
    expect(normaliseCrewCodeInput('K7RX4MZPABC')).toBe('K7RX4MZP');
  });
});

describe('crew inputs', () => {
  it('tidy a crew name to 2–24 characters', () => {
    expect(CrewName.parse('  Sunday   Quiz Club ')).toBe('Sunday Quiz Club');
    expect(CrewName.safeParse('A').success).toBe(false);
    expect(CrewName.safeParse('A crew name far too long to fit').success).toBe(false);
  });

  it('offer only the crown@v1 deadlines', () => {
    const base = { name: 'Club', nickname: 'Ada', avatar: { kind: 'preset', presetId: 'bolt' } };
    expect(CreateCrewInput.safeParse({ ...base, deadlineDays: 7 }).success).toBe(true);
    expect(CreateCrewInput.safeParse({ ...base, deadlineDays: 14 }).success).toBe(true);
    expect(CreateCrewInput.safeParse({ ...base, deadlineDays: 30 }).success).toBe(false);
    expect(CreateCrewInput.safeParse({ ...base, deadlineDays: 7, extra: 1 }).success).toBe(false);
  });

  it('take a rejoin secret only in its own shape', () => {
    expect(RejoinToken.safeParse('A'.repeat(32)).success).toBe(true);
    expect(RejoinToken.safeParse('A'.repeat(31)).success).toBe(false);
    expect(RejoinToken.safeParse(`${'A'.repeat(31)}=`).success).toBe(false);
  });
});
