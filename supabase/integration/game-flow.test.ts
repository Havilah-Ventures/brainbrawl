// A whole game through the real write functions and the real engine, as the server will run it:
// create, join, plan, start, answer, close (early and at the deadline), finish, vote and rematch.
// Checks that what the engine produces fits what the database stores and broadcasts, and that
// every snapshot and round.closed message parses with contracts. Runs in one rolled-back
// transaction, so time is moved by shifting the round's times back rather than by waiting.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import {
  GameSettings,
  RoomSnapshot,
  RoundResult,
  StandingEntry,
} from '../../packages/contracts/src/index.ts';
import {
  closeRound,
  getRuleset,
  planGame,
  type CandidateQuestion,
  type PlayerState,
  type SubmittedAnswer,
} from '../../packages/game-engine/src/index.ts';

const sql = postgres(
  process.env['DB_URL'] ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  {
    max: 1,
    onnotice: () => undefined,
  },
);
afterAll(() => sql.end());

const fixtures = await readFile(
  join(import.meta.dirname, '..', 'tests', 'fixtures', 'game.psql'),
  'utf8',
);
type Tx = postgres.TransactionSql;
class Rollback extends Error {}

const settings = {
  categories: [
    'general',
    'science',
    'geography',
    'history',
    'music',
    'sports',
    'movies-tv',
    'fun-weird',
  ],
  difficulty: 'mixed',
  questionCount: 5,
  timeLimitMs: 20_000,
  familyFriendly: true,
};

/** Calls a server-only function as the server does: as service_role. */
async function server<T>(
  tx: Tx,
  query: (tx: Tx) => postgres.PendingQuery<postgres.Row[]>,
): Promise<T> {
  await tx`set local role service_role`;
  try {
    const [row] = await query(tx);
    return row?.['r'] as T;
  } finally {
    await tx`reset role`;
  }
}

/** Expects a server function to fail, inside a savepoint so the transaction carries on. */
async function serverRefuses(
  tx: Tx,
  query: (tx: Tx) => postgres.PendingQuery<postgres.Row[]>,
  message: string,
) {
  await expect(
    tx.savepoint(async (sp) => {
      await sp`set local role service_role`;
      await query(sp);
    }),
  ).rejects.toThrow(message);
}

async function snapshotAs(tx: Tx, userId: string, code: string) {
  await tx`select pg_temp.act_as(${userId})`;
  const [row] = await tx`select public.get_room_snapshot(${code}) as snap`;
  await tx`reset role`;
  return RoomSnapshot.parse(row?.['snap']);
}

interface CloseLoad {
  status: string;
  closable: boolean;
  rulesetId: string;
  rulesetVersion: number;
  questionCount: number;
  round: {
    roundNo: number;
    revealedAt: number;
    endsAt: number;
    timeLimitMs: number;
    correctChoice: number;
  };
  players: PlayerState[];
  answers: SubmittedAnswer[];
  eligible: string[];
  answerCount: number;
  latestReceivedAt: number | null;
}

/** The closeRound command: load, score with the engine, apply. */
async function close(tx: Tx, userId: string, roundId: string) {
  const load = await server<CloseLoad>(
    tx,
    (t) => t`select public.load_round_for_close(${userId}, ${roundId}) as r`,
  );
  if (!load.closable) return { status: 'too_early' as const, load };
  const outcome = closeRound({
    ruleset: getRuleset({ id: load.rulesetId, version: load.rulesetVersion }),
    questionCount: load.questionCount,
    round: load.round,
    players: load.players,
    answers: load.answers,
    eligible: load.eligible,
  });
  const applied = await server<{ status: string }>(
    tx,
    (t) => t`select public.apply_round_result(${userId}, ${roundId}, ${load.answerCount},
                ${load.latestReceivedAt}, ${t.json(JSON.parse(JSON.stringify(outcome)) as postgres.JSONValue)}) as r`,
  );
  return { status: applied.status, load, outcome };
}

/** Moves the current round so its question appeared `ago` ms before the database's now(). */
async function reveal(tx: Tx, roundId: string, agoMs: number) {
  await tx`update public.rounds set
             intro_at = now() - make_interval(secs => (${agoMs} + 3000) / 1000.0),
             revealed_at = now() - make_interval(secs => ${agoMs} / 1000.0),
             ends_at = now() - make_interval(secs => ${agoMs} / 1000.0) + make_interval(secs => time_limit_ms / 1000.0)
           where id = ${roundId}`;
}

async function currentRound(tx: Tx, gameId: string) {
  const [r] = await tx`select id, round_no from public.rounds
                       where game_id = ${gameId} and status = 'scheduled' order by round_no limit 1`;
  return { id: String(r?.['id']), no: Number(r?.['round_no']) };
}

async function startGame(tx: Tx, hostUser: string, roomId: string, seed: number) {
  const start = await server<{
    settings: unknown;
    players: string[];
    candidates: CandidateQuestion[];
  }>(tx, (t) => t`select public.load_game_start(${hostUser}, ${roomId}) as r`);
  const ruleset = getRuleset({ id: 'classic', version: 1 });
  const plan = planGame({
    ruleset,
    settings: GameSettings.parse(start.settings),
    seed,
    candidates: start.candidates,
    players: start.players,
  });
  const started = await server<{ gameId: string }>(
    tx,
    (t) =>
      t`select public.start_game(${hostUser}, ${roomId}, ${t.json({
        rulesetId: ruleset.id,
        rulesetVersion: ruleset.version,
        pacing: ruleset.pacing,
        answerGraceMs: ruleset.scoring.acceptanceGraceMs,
        seed,
        introMs: ruleset.pacing.introMs,
        rounds: plan.rounds,
        players: start.players,
      })}) as r`,
  );
  return { gameId: started.gameId, plan };
}

describe('a full game through the write functions and the engine', () => {
  it('plays, finishes and rematches with fresh questions', async () => {
    await sql
      .begin(async (tx) => {
        await tx.unsafe(fixtures);
        const users: string[] = [];
        for (let i = 0; i < 3; i++) {
          const [u] = await tx`select pg_temp.new_user() as id`;
          users.push(String(u?.['id']));
        }
        const [hostUser, samUser, kimUser] = users as [string, string, string];

        const created = await server<{ roomId: string; code: string; playerId: string }>(
          tx,
          (t) => t`select public.create_room(${hostUser}, ${t.json(settings)}, 'Ada', 'ada',
                    ${t.json({ kind: 'preset', presetId: 'bolt' })}) as r`,
        );
        const { roomId, code } = created;
        const players = [created.playerId];
        for (const [user, name, preset] of [
          [samUser, 'Sam', 'hoot'],
          [kimUser, 'Kim', 'pip'],
        ] as const) {
          const joined = await server<{ playerId: string }>(
            tx,
            (t) => t`select public.join_room(${user}, ${code}, ${name}, ${name.toLowerCase()},
                      ${t.json({ kind: 'preset', presetId: preset })}) as r`,
          );
          players.push(joined.playerId);
        }
        const userOf = new Map(players.map((p, i) => [p, users[i] ?? '']));

        // ── Game 1 ──
        const game1 = await startGame(tx, hostUser, roomId, 42);
        let snap = await snapshotAs(tx, samUser, code);
        expect(snap.room.status).toBe('playing');
        expect(snap.game?.round?.no).toBe(1);

        let finalScores: PlayerState[] = [];
        for (let n = 1; n <= 5; n++) {
          const round = await currentRound(tx, game1.gameId);
          expect(round.no).toBe(n);

          // Too early: the question hasn't appeared
          if (n === 1) {
            await serverRefuses(
              tx,
              (t) => t`select public.submit_answer(${samUser}, ${round.id}, 0)`,
              'question.tooLate',
            );
          }
          await reveal(tx, round.id, 2000);

          // Everyone answers, except Kim in round 3 (that round closes at the deadline instead)
          const answering = n === 3 ? players.slice(0, 2) : players;
          let last: { allAnswered: boolean } = { allAnswered: false };
          for (const [i, p] of answering.entries()) {
            last = await server(
              tx,
              (t) =>
                t`select public.submit_answer(${userOf.get(p) ?? ''}, ${round.id}, ${(i + n) % 4}) as r`,
            );
          }
          if (n === 3) {
            expect(last.allAnswered).toBe(false);
            expect((await close(tx, samUser, round.id)).status).toBe('too_early');
            await reveal(tx, round.id, 21_000); // past ends_at + grace
          } else {
            expect(last.allAnswered).toBe(true);
          }

          const closed = await close(tx, samUser, round.id);
          expect(closed.status).toBe('applied');
          // A second phone arriving late is a harmless no-op
          expect((await close(tx, kimUser, round.id)).status).toBe('too_early');
          finalScores = closed.outcome?.players ?? [];

          // What phones receive parses with contracts
          const [msg] = await tx`select payload from realtime.messages
                                 where topic = ${'room:' + roomId} and event = 'round.closed'
                                 order by inserted_at desc, id desc limit 1`;
          const payload = msg?.['payload'] as { result: unknown; standings: unknown[] };
          const result = RoundResult.parse(payload.result);
          expect(result.no).toBe(n);
          expect(result.correctChoice).toBe(closed.load.round.correctChoice);
          payload.standings.forEach((s) => StandingEntry.parse(s));

          snap = await snapshotAs(tx, kimUser, code);
          expect(snap.game?.result?.no).toBe(n);
          if (n < 5) expect(snap.game?.round?.no).toBe(n + 1);
        }

        // ── Finished ──
        snap = await snapshotAs(tx, hostUser, code);
        expect(snap.room.status).toBe('results');
        expect(snap.game?.status).toBe('finished');
        expect(snap.game?.final?.awards.length).toBeGreaterThan(0);
        expect(snap.game?.result?.next).toHaveProperty('finishedAt');
        // The stored standings are exactly the engine's
        const stored =
          await tx`select player_id, score, rank from public.game_players where game_id = ${game1.gameId}`;
        for (const p of finalScores) {
          const row = stored.find((s) => s['player_id'] === p.playerId);
          expect([row?.['score'], row?.['rank']]).toEqual([p.score, p.rank]);
        }
        const kimAnswers =
          await tx`select count(*)::int as n from public.answers a join public.rounds r on r.id = a.round_id
                                    where r.game_id = ${game1.gameId} and a.player_id = ${players[2] ?? ''}`;
        expect(kimAnswers[0]?.['n']).toBe(4);

        // ── Rematch ──
        expect(
          await server(tx, (t) => t`select public.vote_rematch(${samUser}, ${roomId}) as r`),
        ).toBe(1);
        expect(
          await server(tx, (t) => t`select public.vote_rematch(${samUser}, ${roomId}) as r`),
        ).toBe(1);
        expect(
          await server(tx, (t) => t`select public.vote_rematch(${kimUser}, ${roomId}) as r`),
        ).toBe(2);
        const game2 = await startGame(tx, hostUser, roomId, 7);
        const firstQuestions = new Set(game1.plan.rounds.map((r) => r.questionId));
        expect(game2.plan.rounds.some((r) => firstQuestions.has(r.questionId))).toBe(false);
        snap = await snapshotAs(tx, samUser, code);
        expect([snap.game?.seq, snap.game?.round?.no, snap.game?.rematchVotes]).toEqual([2, 1, []]);
        const [events] =
          await tx`select array_agg(type order by id) as types from public.game_events
                                   where room_id = ${roomId} and type in ('game.started', 'game.finished', 'rematch.started')`;
        expect(events?.['types']).toEqual([
          'game.started',
          'game.finished',
          'rematch.started',
          'game.started',
        ]);

        throw new Rollback();
      })
      .catch((error: unknown) => {
        if (!(error instanceof Rollback)) throw error;
      });
  });
});
