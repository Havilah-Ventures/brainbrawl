// The snapshot is JSON built by hand in SQL (get_room_snapshot). This checks the real output, at each
// stage of a game, against the contracts schema the phones will parse, so the two can't drift apart.
// Runs against the local database: `pnpm db:start` first. CI runs it in the database job.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { RoomSnapshot } from '../../packages/contracts/src/index.ts';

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

class Rollback extends Error {}

/** Runs a scenario in a transaction that is always rolled back, so the database stays clean. */
async function scenario(build: (tx: postgres.TransactionSql) => Promise<void>) {
  await sql
    .begin(async (tx) => {
      await tx.unsafe(fixtures);
      await build(tx);
      throw new Rollback();
    })
    .catch((error: unknown) => {
      if (!(error instanceof Rollback)) throw error;
    });
}

/** The snapshot as the given user sees it. */
async function snapshotAs(
  tx: postgres.TransactionSql,
  userId: string,
  code: string,
): Promise<unknown> {
  await tx`select pg_temp.act_as(${userId})`;
  const [row] = await tx`select public.get_room_snapshot(${code}) as snap`;
  await tx`reset role`;
  return row?.['snap'];
}

function expectValid(snapshot: unknown) {
  const parsed = RoomSnapshot.safeParse(snapshot);
  if (!parsed.success) {
    throw new Error(
      `Snapshot doesn't match contracts:\n${JSON.stringify(parsed.error.issues, null, 2)}`,
    );
  }
  return parsed.data;
}

async function setUp(tx: postgres.TransactionSql) {
  const [host] = await tx`select pg_temp.new_user() as id`;
  const [player] = await tx`select pg_temp.new_user() as id`;
  const hostId = String(host?.['id']);
  const playerUserId = String(player?.['id']);
  const [room] = await tx`select pg_temp.new_room('K7RX4M', ${hostId}) as id`;
  const roomId = String(room?.['id']);
  const [p] = await tx`select pg_temp.add_player(${roomId}, ${playerUserId}, 'Sam', 'hoot') as id`;
  return { hostId, playerUserId, roomId, playerId: String(p?.['id']) };
}

describe('get_room_snapshot matches contracts RoomSnapshot', () => {
  it('in the lobby', async () => {
    await scenario(async (tx) => {
      const { playerUserId } = await setUp(tx);
      const snap = expectValid(await snapshotAs(tx, playerUserId, 'K7RX4M'));
      expect(snap.game).toBeNull();
      expect(snap.players).toHaveLength(2);
    });
  });

  it('before, during and after a round, then at the finish', async () => {
    await scenario(async (tx) => {
      const { hostId, playerUserId, roomId, playerId } = await setUp(tx);
      const [g] = await tx`select pg_temp.start_game(${roomId}) as id`;
      const gameId = String(g?.['id']);
      const [r1] = await tx`select pg_temp.schedule(${gameId}, 1, interval '10 seconds') as id`;
      const round1 = String(r1?.['id']);

      // Intro: no question yet
      let snap = expectValid(await snapshotAs(tx, playerUserId, 'K7RX4M'));
      expect(snap.game?.round?.question).toBeNull();

      // Question open, and I've answered
      await tx`update public.rounds set intro_at = now() - interval '4 s', revealed_at = now() - interval '1 s',
               ends_at = now() + interval '19 s' where id = ${round1}`;
      await tx`insert into public.answers (round_id, player_id, choice) values (${round1}, ${playerId}, 2)`;
      snap = expectValid(await snapshotAs(tx, playerUserId, 'K7RX4M'));
      expect(snap.game?.round?.question?.options).toHaveLength(4);
      expect(snap.game?.round?.myChoice).toBe(2);
      expect(snap.game?.round?.answered).toBe(1);

      // Closed, next round scheduled, with a full engine summary
      const summary = {
        counts: [0, 0, 1, 0],
        gotIt: 1,
        moment: { kind: 'streak', playerId, streak: 3 },
        players: [
          { playerId, correct: true, points: 1500, speedPoints: 500, streakPoints: 0, streak: 1 },
        ],
      };
      await tx`update public.rounds set status = 'closed', closed_at = now(), correct_choice = 2,
               summary = ${tx.json(summary)} where id = ${round1}`;
      await tx`update public.game_players set score = 1500, rank = 1, prev_rank = 1, streak = 1
               where game_id = ${gameId} and player_id = ${playerId}`;
      await tx`update public.game_players set rank = 2, prev_rank = 1 where game_id = ${gameId} and player_id <> ${playerId}`;
      await tx`select pg_temp.schedule(${gameId}, 2, interval '10 seconds')`;
      snap = expectValid(await snapshotAs(tx, playerUserId, 'K7RX4M'));
      expect(snap.game?.result?.correctChoice).toBe(2);
      expect(snap.game?.result?.next).toHaveProperty('introAt');
      expect(snap.game?.standings.map((s) => s.rank)).toEqual([1, 2]);

      // Finished, with awards and a rematch vote
      await tx`update public.games set status = 'finished', finished_at = now(),
               awards = ${tx.json([{ kind: 'brainiac', playerId, score: 1500 }])} where id = ${gameId}`;
      await tx`delete from public.rounds where game_id = ${gameId} and round_no > 1`;
      await tx`update public.rooms set status = 'results' where id = ${roomId}`;
      await tx`insert into public.rematch_votes (game_id, player_id) values (${gameId}, ${playerId})`;
      snap = expectValid(await snapshotAs(tx, hostId, 'K7RX4M'));
      expect(snap.me?.isHost).toBe(true);
      expect(snap.game?.final?.awards).toHaveLength(1);
      expect(snap.game?.result?.next).toHaveProperty('finishedAt');
      expect(snap.game?.rematchVotes).toEqual([playerId]);

      // The host changes the room's settings for a rematch: the finished game keeps its own
      await tx`update public.rooms set settings = jsonb_set(settings, '{categories}', '["music","sports"]')
               where id = ${roomId}`;
      snap = expectValid(await snapshotAs(tx, hostId, 'K7RX4M'));
      expect(snap.room.settings.categories).toEqual(['music', 'sports']);
      expect(snap.game?.categories).toEqual(['general']);
    });
  });
});
