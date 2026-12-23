import { describe, expect, it } from 'vitest';
import { bannerFor, type CrewSummary, type HistoryEntry, reignsFrom } from './crew';

const DAY = 86_400_000;
const seat = (memberId: string, nickname: string, former = false) => ({
  memberId,
  nickname,
  avatar: { kind: 'preset' as const, presetId: 'bolt' as const },
  former,
  joinedAt: 0,
  gamesPlayed: 0,
  wins: 0,
  totalPoints: 0,
  crownsWon: 0,
  steals: 0,
  defences: 0,
  longestReignMs: 0,
});
const ADA = seat('a', 'Ada');
const BEN = seat('b', 'Ben');
const CAL = seat('c', 'Cal', true);

const entry = (
  kind: HistoryEntry['kind'],
  at: number,
  winner: HistoryEntry['winner'],
  previous: HistoryEntry['previous'] = null,
  upForGrabs = false,
): HistoryEntry => ({ kind, upForGrabs, settledAt: at * DAY, winner, previous });

describe('reignsFrom', () => {
  it('has no reigns before the first crown', () => {
    expect(reignsFrom([], null, 0)).toEqual([]);
  });

  it('turns claims, defences and steals into reigns, newest first', () => {
    const reigns = reignsFrom(
      [
        // Newest first, as the database sends them.
        entry('stolen', 20, ADA, BEN),
        entry('defended', 8, BEN),
        entry('defended', 5, BEN),
        entry('stolen', 3, BEN, ADA),
        entry('claimed', 1, ADA),
      ],
      'a',
      22 * DAY,
    );
    expect(reigns).toEqual([
      expect.objectContaining({
        holder: { nickname: 'Ada', avatar: 'bolt', former: false },
        began: 'stole',
        from: 'Ben',
        startedAt: 20 * DAY,
        endedAt: null,
        holding: true,
        defences: 0,
        longest: false,
      }),
      expect.objectContaining({
        holder: { nickname: 'Ben', avatar: 'bolt', former: false },
        began: 'stole',
        from: 'Ada',
        startedAt: 3 * DAY,
        endedAt: 20 * DAY,
        holding: false,
        defences: 2,
        longest: true,
      }),
      expect.objectContaining({ began: 'first', startedAt: DAY, endedAt: 3 * DAY, longest: false }),
    ]);
  });

  it('tells a crown taken while up for grabs from a later claim, and keeps former members', () => {
    const reigns = reignsFrom(
      [entry('claimed', 30, ADA, null, true), entry('claimed', 1, CAL)],
      null,
      40 * DAY,
    );
    expect(reigns.map((r) => [r.began, r.holder.former, r.holding])).toEqual([
      ['grabs', false, false],
      ['first', true, false],
    ]);
  });

  it('counts the running reign up to now when picking the longest', () => {
    const reigns = reignsFrom(
      [entry('stolen', 10, BEN, ADA), entry('claimed', 9, ADA)],
      'b',
      60 * DAY,
    );
    expect(reigns.map((r) => r.longest)).toEqual([true, false]);
  });
});

describe('bannerFor (design guide §20, C1)', () => {
  const holder = (isMe: boolean) => ({
    memberId: null,
    nickname: 'Maya',
    avatar: 'fizz' as const,
    isMe,
  });
  const crew = (crown: CrewSummary['crown']): CrewSummary => ({
    crewId: 'c1',
    name: 'Sunday Quiz Club',
    isOwner: false,
    crown,
  });

  it('names the holder and the clock, in words', () => {
    expect(
      bannerFor(
        crew({
          kind: 'held',
          holder: holder(false),
          reignMs: 0,
          defences: 0,
          msLeft: 2 * DAY + 4 * 3_600_000,
        }),
      ),
    ).toEqual({
      crewId: 'c1',
      avatar: 'fizz',
      crowned: true,
      title: 'Maya holds the crown',
      sub: '2 days 4 hours left · Sunday Quiz Club',
    });
  });

  it('tells the holder to defend it', () => {
    expect(
      bannerFor(crew({ kind: 'held', holder: holder(true), reignMs: 0, defences: 0, msLeft: DAY }))
        .title,
    ).toBe('You hold the crown · defend within 1 day');
  });

  it('says when the crown is up for grabs, or not won yet', () => {
    expect(
      bannerFor(crew({ kind: 'upForGrabs', holder: holder(false), reignMs: 0, defences: 0 })),
    ).toMatchObject({ title: 'The crown is up for grabs · Sunday Quiz Club', crowned: false });
    expect(bannerFor(crew({ kind: 'none' }))).toMatchObject({
      title: 'No crown yet · Sunday Quiz Club',
      avatar: null,
    });
  });
});
