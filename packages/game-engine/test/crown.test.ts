import { CrownRuleset, CrownState } from '@quizcrown/contracts';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  canStartCrownMatch,
  crownAfterLeaving,
  crownV1,
  getCrownRuleset,
  isUpForGrabs,
  rankPlayers,
  settleCrown,
  vacantCrown,
  viewCrown,
  type CrownMatch,
  type CrownPlayer,
} from '../src';

// Each `describe` follows a row of ADR-0033's crown@v1 table.
const DAY = 86_400_000;
const T0 = Date.UTC(2027, 0, 4, 19); // Monday 4 January 2027, 19:00 UTC: Dad won the crown.

/** A member or guest with a score; ranks come from the real ranking, as on the server. */
interface Entry {
  id: string;
  score: number;
  guest?: boolean;
  firstRound?: number;
  joined?: number;
  /** Tie-break time on correct answers; equal by default, so equal scores tie fully. */
  t?: number;
}

function match(entries: Entry[], change: Partial<Omit<CrownMatch, 'players'>> = {}): CrownMatch {
  const ranks = rankPlayers(
    entries.map((e) => ({ playerId: e.id, score: e.score, correctTMs: e.t ?? 0 })),
  );
  const players: CrownPlayer[] = entries.map((e, i) => ({
    memberId: e.guest ? null : e.id,
    firstRound: e.firstRound ?? 1,
    rank: ranks.find((r) => r.playerId === e.id)?.rank ?? 0,
    score: e.score,
    joinedCrewAt: e.joined ?? i,
  }));
  return {
    questionCount: 10,
    finished: true,
    startedAt: T0 + 2 * DAY,
    finishedAt: T0 + 2 * DAY + 600_000,
    players,
    ...change,
  };
}

/** Dad holds the crown since T0, with a 7-day reign. */
const dadHolds = (change: Partial<CrownState> = {}): CrownState => ({
  holder: 'dad',
  heldSince: T0,
  defendBy: T0 + 7 * DAY,
  defences: 3,
  reignDays: 7,
  ...change,
});

describe('crown@v1', () => {
  it('matches the CrownRuleset contract and is frozen', () => {
    expect(CrownRuleset.safeParse(crownV1).success).toBe(true);
    expect(Object.isFrozen(crownV1.deadlineDays)).toBe(true);
    expect(crownV1).toMatchObject({
      minQuestions: 5,
      minEligible: 2,
      deadlineDays: [7, 14],
      matchesPerDay: 5,
    });
  });

  it('is found by version', () => {
    expect(getCrownRuleset(1)).toBe(crownV1);
    expect(() => getCrownRuleset(2)).toThrow(RangeError);
  });

  it('starts vacant, a valid stored crown', () => {
    expect(CrownState.safeParse(vacantCrown()).success).toBe(true);
    expect(vacantCrown().holder).toBeNull();
  });
});

describe('qualifying match', () => {
  it('is void under 5 questions', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match(
        [
          { id: 'maya', score: 900 },
          { id: 'dad', score: 100 },
        ],
        { questionCount: 4 },
      ),
      7,
    );
    expect(r).toMatchObject({ kind: 'void', voidReason: 'questions', winner: null });
    expect(r.state).toEqual(dadHolds());
  });

  it('counts at exactly 5 questions', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match(
        [
          { id: 'maya', score: 900 },
          { id: 'dad', score: 100 },
        ],
        { questionCount: 5 },
      ),
      7,
    );
    expect(r.kind).toBe('stolen');
  });

  it('is void with fewer than 2 eligible members', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'dad', score: 900 },
        { id: 'ana', score: 5000, guest: true },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'void', voidReason: 'members' });
  });

  it('is void when the game did not finish normally', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match(
        [
          { id: 'maya', score: 900 },
          { id: 'dad', score: 100 },
        ],
        { finished: false },
      ),
      7,
    );
    expect(r).toMatchObject({ kind: 'void', voidReason: 'unfinished' });
  });

  it('is void when no eligible member scored', () => {
    const r = settleCrown(
      crownV1,
      vacantCrown(),
      match([
        { id: 'maya', score: 0 },
        { id: 'dad', score: 0 },
        { id: 'ana', score: 3000, guest: true },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'void', voidReason: 'noScore' });
    expect(r.state).toEqual(vacantCrown());
  });
});

describe('eligible', () => {
  it('ignores a guest who tops the scoreboard', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'ana', score: 9000, guest: true },
        { id: 'dad', score: 800 },
        { id: 'maya', score: 500 },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'defended', winner: 'dad', margin: 300 });
  });

  it('ignores a member who joined after question 1', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'kenji', score: 9000, firstRound: 2 },
        { id: 'dad', score: 800 },
        { id: 'maya', score: 500 },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'defended', winner: 'dad' });
  });

  it('refuses a member listed twice', () => {
    const m = match([
      { id: 'dad', score: 800 },
      { id: 'maya', score: 500 },
    ]);
    const [dad] = m.players;
    if (dad === undefined) throw new Error('no players');
    const twice = { ...m, players: [...m.players, { ...dad, rank: 3 }] };
    expect(() => settleCrown(crownV1, dadHolds(), twice, 7)).toThrow(RangeError);
  });
});

describe('first crown', () => {
  it('goes to the top eligible member of the first qualifying match', () => {
    const r = settleCrown(
      crownV1,
      vacantCrown(),
      match([
        { id: 'dad', score: 1200 },
        { id: 'maya', score: 1000 },
      ]),
      7,
    );
    const end = T0 + 2 * DAY + 600_000;
    expect(r).toEqual({
      kind: 'claimed',
      voidReason: null,
      state: { holder: 'dad', heldSince: end, defendBy: end + 7 * DAY, defences: 0, reignDays: 7 },
      winner: 'dad',
      previousHolder: null,
      upForGrabs: false,
      margin: 200,
      endedReignMs: null,
    });
  });

  it('uses the crew deadline chosen for the reign', () => {
    const r = settleCrown(
      crownV1,
      vacantCrown(),
      match([
        { id: 'dad', score: 1200 },
        { id: 'maya', score: 1000 },
      ]),
      14,
    );
    expect(r.state).toMatchObject({ reignDays: 14, defendBy: (r.state.heldSince ?? 0) + 14 * DAY });
  });

  it('refuses a deadline the ruleset does not offer', () => {
    expect(() =>
      settleCrown(
        crownV1,
        vacantCrown(),
        match([
          { id: 'dad', score: 1 },
          { id: 'maya', score: 0 },
        ]),
        10,
      ),
    ).toThrow(RangeError);
  });
});

describe('steal', () => {
  it('goes to the member who finishes ahead of every eligible player, the holder included', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'maya', score: 4040 },
        { id: 'dad', score: 4000 },
        { id: 'kenji', score: 3000 },
      ]),
      7,
    );
    const end = T0 + 2 * DAY + 600_000;
    expect(r).toEqual({
      kind: 'stolen',
      voidReason: null,
      state: { holder: 'maya', heldSince: end, defendBy: end + 7 * DAY, defences: 0, reignDays: 7 },
      winner: 'maya',
      previousHolder: 'dad',
      upForGrabs: false,
      margin: 40,
      endedReignMs: end - T0,
    });
  });

  it('starts the new reign with the crew current deadline', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'maya', score: 900 },
        { id: 'dad', score: 100 },
      ]),
      14,
    );
    expect(r.state.reignDays).toBe(14);
  });

  it('goes to the top challenger even when the holder came third', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'kenji', score: 5000 },
        { id: 'maya', score: 4000 },
        { id: 'dad', score: 3000 },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'stolen', winner: 'kenji', margin: 2000 });
  });

  it('happens when the holder quit mid-match: they were in at question 1', () => {
    // A holder who left keeps the low score they had; the server still lists them.
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'maya', score: 3000 },
        { id: 'dad', score: 1100 },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'stolen', previousHolder: 'dad' });
  });
});

describe('defence', () => {
  it('when no eligible member finishes ahead of the holder', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'dad', score: 5000 },
        { id: 'maya', score: 4000 },
      ]),
      7,
    );
    const end = T0 + 2 * DAY + 600_000;
    expect(r).toEqual({
      kind: 'defended',
      voidReason: null,
      state: { holder: 'dad', heldSince: T0, defendBy: end + 7 * DAY, defences: 4, reignDays: 7 },
      winner: 'dad',
      previousHolder: null,
      upForGrabs: false,
      margin: 1000,
      endedReignMs: null,
    });
  });

  it('keeps the reign own deadline even if the owner chose another since', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'dad', score: 5000 },
        { id: 'maya', score: 4000 },
      ]),
      14,
    );
    expect(r.state).toMatchObject({ reignDays: 7, defendBy: r.state.defendBy });
    expect(r.state.defendBy).toBe(T0 + 2 * DAY + 600_000 + 7 * DAY);
  });

  it('falls back to the crew deadline for an old crown without one', () => {
    const r = settleCrown(
      crownV1,
      dadHolds({ reignDays: null }),
      match([
        { id: 'dad', score: 5000 },
        { id: 'maya', score: 4000 },
      ]),
      14,
    );
    expect(r.state.reignDays).toBe(14);
  });

  it('heals a crown missing its start, starting the reign now', () => {
    const r = settleCrown(
      crownV1,
      dadHolds({ heldSince: null }),
      match([
        { id: 'dad', score: 5000 },
        { id: 'maya', score: 4000 },
      ]),
      7,
    );
    expect(r.state.heldSince).toBe(T0 + 2 * DAY + 600_000);
  });
});

describe('tie for first', () => {
  it('the holder keeps it on a full tie', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'maya', score: 4000 },
        { id: 'dad', score: 4000 },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'defended', winner: 'dad', margin: 0 });
  });

  it('the holder keeps it even when a challenger joined the crew earlier', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'maya', score: 4000, joined: 0 },
        { id: 'dad', score: 4000, joined: 9 },
      ]),
      7,
    );
    expect(r.winner).toBe('dad');
  });

  it('a faster challenger on equal points finishes ahead and steals (ADR-0005 tie-break)', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'maya', score: 4000, t: 30_000 },
        { id: 'dad', score: 4000, t: 31_000 },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'stolen', winner: 'maya', margin: 0 });
  });

  it('without the holder, a full tie goes to who joined the crew first', () => {
    const r = settleCrown(
      crownV1,
      vacantCrown(),
      match([
        { id: 'kenji', score: 4000, joined: 50 },
        { id: 'maya', score: 4000, joined: 20 },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'claimed', winner: 'maya' });
  });

  it('two challengers tied above the holder: who joined first steals it', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'kenji', score: 5000, joined: 50 },
        { id: 'maya', score: 5000, joined: 20 },
        { id: 'dad', score: 1000, joined: 0 },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'stolen', winner: 'maya', margin: 4000 });
  });

  it('a full tie on everything is settled by member id, whatever the input order', () => {
    const a = match([
      { id: 'zed', score: 10, joined: 1 },
      { id: 'amy', score: 10, joined: 1 },
    ]);
    const b = { ...a, players: [...a.players].reverse() };
    expect(settleCrown(crownV1, vacantCrown(), a, 7).winner).toBe('amy');
    expect(settleCrown(crownV1, vacantCrown(), b, 7).winner).toBe('amy');
  });
});

describe('holder absent', () => {
  it('before the deadline, the crown stays put', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'maya', score: 5000 },
        { id: 'kenji', score: 4000 },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'absent', winner: null, upForGrabs: false });
    expect(r.state).toEqual(dadHolds());
  });

  it('a match starting exactly at the deadline still counts as before it', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match(
        [
          { id: 'maya', score: 5000 },
          { id: 'kenji', score: 4000 },
        ],
        { startedAt: T0 + 7 * DAY, finishedAt: T0 + 7 * DAY + 1 },
      ),
      7,
    );
    expect(r.kind).toBe('absent');
  });
});

describe('defence deadline', () => {
  it('a match that starts before the deadline and ends after it counts as before', () => {
    const start = T0 + 7 * DAY - 60_000;
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match(
        [
          { id: 'dad', score: 5000 },
          { id: 'maya', score: 4000 },
        ],
        { startedAt: start, finishedAt: start + 600_000 },
      ),
      7,
    );
    expect(r).toMatchObject({ kind: 'defended', upForGrabs: false });
    expect(r.state.defendBy).toBe(start + 600_000 + 7 * DAY);
  });

  it('a 14-day reign is defended within 14 days', () => {
    const state = dadHolds({ defendBy: T0 + 14 * DAY, reignDays: 14 });
    const at = T0 + 10 * DAY;
    const r = settleCrown(
      crownV1,
      state,
      match(
        [
          { id: 'maya', score: 5000 },
          { id: 'kenji', score: 4000 },
        ],
        { startedAt: at, finishedAt: at + 1 },
      ),
      14,
    );
    expect(r.kind).toBe('absent');
  });
});

describe('after the deadline: up for grabs', () => {
  const late = { startedAt: T0 + 8 * DAY, finishedAt: T0 + 8 * DAY + 600_000 };

  it('the next qualifying match awards it without the holder', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match(
        [
          { id: 'maya', score: 5000 },
          { id: 'kenji', score: 4000 },
        ],
        late,
      ),
      7,
    );
    expect(r).toMatchObject({
      kind: 'claimed',
      winner: 'maya',
      previousHolder: 'dad',
      upForGrabs: true,
      margin: 1000,
      endedReignMs: late.finishedAt - T0,
    });
    expect(r.state.defences).toBe(0);
  });

  it('the holder can play and keep it by finishing first', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match(
        [
          { id: 'dad', score: 5000 },
          { id: 'maya', score: 4000 },
        ],
        late,
      ),
      7,
    );
    expect(r).toMatchObject({ kind: 'defended', winner: 'dad', upForGrabs: true });
    expect(r.state).toMatchObject({ defences: 4, defendBy: late.finishedAt + 7 * DAY });
  });

  it('the holder who plays and loses has it stolen', () => {
    const r = settleCrown(
      crownV1,
      dadHolds(),
      match(
        [
          { id: 'maya', score: 5000 },
          { id: 'dad', score: 4000 },
        ],
        late,
      ),
      7,
    );
    expect(r).toMatchObject({ kind: 'stolen', winner: 'maya', upForGrabs: true });
  });

  it('a void match still moves nothing', () => {
    const r = settleCrown(crownV1, dadHolds(), match([{ id: 'maya', score: 5000 }], late), 7);
    expect(r).toMatchObject({ kind: 'void', upForGrabs: true });
    expect(r.state).toEqual(dadHolds());
  });
});

describe('holder leaves or is removed', () => {
  it('leaves the crown vacant at once', () => {
    expect(crownAfterLeaving(dadHolds(), 'dad')).toEqual(vacantCrown());
  });

  it('changes nothing when someone else leaves', () => {
    expect(crownAfterLeaving(dadHolds(), 'maya')).toEqual(dadHolds());
  });

  it('the next qualifying match then claims it afresh', () => {
    const r = settleCrown(
      crownV1,
      crownAfterLeaving(dadHolds(), 'dad'),
      match([
        { id: 'maya', score: 5000 },
        { id: 'kenji', score: 4000 },
      ]),
      7,
    );
    expect(r).toMatchObject({ kind: 'claimed', previousHolder: null, endedReignMs: null });
  });
});

describe('rematches', () => {
  it('one live crown match at a time', () => {
    expect(canStartCrownMatch(crownV1, true, 0)).toBe('live');
  });

  it('up to 5 crown matches a day', () => {
    expect(canStartCrownMatch(crownV1, false, 4)).toBe('ok');
    expect(canStartCrownMatch(crownV1, false, 5)).toBe('daily');
  });

  it('each counts: a steal, then the old holder steals it back', () => {
    const first = settleCrown(
      crownV1,
      dadHolds(),
      match([
        { id: 'maya', score: 5000 },
        { id: 'dad', score: 4000 },
      ]),
      7,
    );
    const later = (first.state.heldSince ?? 0) + 60_000;
    const back = settleCrown(
      crownV1,
      first.state,
      match(
        [
          { id: 'dad', score: 6000 },
          { id: 'maya', score: 2000 },
        ],
        { startedAt: later, finishedAt: later + 600_000 },
      ),
      7,
    );
    expect(back).toMatchObject({
      kind: 'stolen',
      winner: 'dad',
      previousHolder: 'maya',
      endedReignMs: 660_000,
    });
  });

  it('refuses a match that finishes before it starts', () => {
    expect(() =>
      settleCrown(
        crownV1,
        dadHolds(),
        match(
          [
            { id: 'dad', score: 1 },
            { id: 'maya', score: 0 },
          ],
          { finishedAt: T0 },
        ),
        7,
      ),
    ).toThrow(RangeError);
  });
});

describe('viewCrown', () => {
  it('no crown yet', () => {
    expect(viewCrown(vacantCrown(), T0)).toEqual({ kind: 'none' });
  });

  it('held, with the time left to defend', () => {
    expect(viewCrown(dadHolds(), T0 + 5 * DAY)).toEqual({
      kind: 'held',
      holder: 'dad',
      reignMs: 5 * DAY,
      defences: 3,
      msLeft: 2 * DAY,
    });
  });

  it('still held at the deadline itself, up for grabs just after', () => {
    expect(viewCrown(dadHolds(), T0 + 7 * DAY).kind).toBe('held');
    expect(viewCrown(dadHolds(), T0 + 7 * DAY + 1)).toMatchObject({
      kind: 'upForGrabs',
      holder: 'dad',
    });
    expect(isUpForGrabs(dadHolds(), T0 + 7 * DAY + 1)).toBe(true);
    expect(isUpForGrabs(vacantCrown(), T0 + 99 * DAY)).toBe(false);
  });

  it('never shows a negative reign on a clock that is behind', () => {
    expect(viewCrown(dadHolds(), T0 - 1000)).toMatchObject({ reignMs: 0 });
  });
});

describe('properties', () => {
  const entries = fc.uniqueArray(
    fc.record({
      id: fc.constantFrom('dad', 'maya', 'kenji', 'ana', 'lee', 'sam'),
      score: fc.integer({ min: 0, max: 20_000 }),
      guest: fc.boolean(),
      firstRound: fc.constantFrom(1, 1, 1, 3),
      joined: fc.integer({ min: 0, max: 100 }),
      t: fc.integer({ min: 0, max: 60_000 }),
    }),
    { selector: (e) => e.id, minLength: 0, maxLength: 6 },
  );
  const states = fc.constantFrom(vacantCrown(), dadHolds(), dadHolds({ defendBy: T0 + DAY }));

  it('only an eligible member ever wins, and only a claim or steal changes the holder', async () => {
    await fc.assert(
      fc.property(entries, states, (list, state) => {
        const m = match(list);
        const r = settleCrown(crownV1, state, m, 7);
        const eligible = m.players
          .filter((p) => p.memberId !== null && p.firstRound === 1)
          .map((p) => p.memberId);
        if (r.winner !== null) expect(eligible).toContain(r.winner);
        if (r.kind === 'claimed' || r.kind === 'stolen') expect(r.state.holder).toBe(r.winner);
        else expect(r.state.holder).toBe(state.holder);
        expect(CrownState.safeParse(r.state).success).toBe(true);
      }),
    );
  });

  it('never depends on the order players are listed in', async () => {
    await fc.assert(
      fc.property(entries, states, (list, state) => {
        const m = match(list);
        const reversed = { ...m, players: [...m.players].reverse() };
        expect(settleCrown(crownV1, state, reversed, 7)).toEqual(settleCrown(crownV1, state, m, 7));
      }),
    );
  });

  it('a holder who plays and keeps first place never loses the crown', async () => {
    await fc.assert(
      fc.property(entries, (list) => {
        const m = match(list);
        const dad = m.players.find((p) => p.memberId === 'dad' && p.firstRound === 1);
        const r = settleCrown(crownV1, dadHolds(), m, 7);
        if (
          dad &&
          r.kind !== 'void' &&
          m.players.every((p) => p.memberId === null || p.firstRound !== 1 || p.rank >= dad.rank)
        ) {
          expect(r).toMatchObject({ kind: 'defended', winner: 'dad' });
        }
      }),
    );
  });
});
