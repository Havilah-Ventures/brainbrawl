import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { localDb } from './db';
import { createRoom, joinRoom, phone } from './phones';

// A whole game with a host and two players (docs/tech/07#e2e): everyone sees the same question,
// the reveal marks the right answer, the leaderboard follows the scores, the podium, awards and
// final standings agree with the server, the result card downloads as a PNG, and a voted rematch
// starts with new questions. Every round closes early because everyone answers, so the test
// doesn't wait out the timer.

const LETTERS = ['A', 'B', 'C', 'D'] as const;
const QUESTIONS = 5;

const sql = localDb();
test.afterAll(async () => {
  await sql.end();
});

/** The slot (0–3) holding the right answer in round `no`, as the phones show it. */
async function correctSlot(code: string, no: number): Promise<number> {
  const [row] = await sql<{ slot: number }[]>`
    select array_position(r.option_order, q.correct_index) - 1 as slot
    from public.rounds r
    join public.games g on g.id = r.game_id
    join public.rooms m on m.id = g.room_id
    join public.questions q on q.id = r.question_id
    where m.code = ${code} and r.round_no = ${no}
    order by g.seq desc
    limit 1`;
  if (!row) throw new Error(`No round ${String(no)} in room ${code}`);
  return row.slot;
}

/** Final scores, best first, as the database has them. */
async function scores(code: string): Promise<{ nickname: string; score: number }[]> {
  return sql<{ nickname: string; score: number }[]>`
    select p.nickname, gp.score
    from public.game_players gp
    join public.games g on g.id = gp.game_id
    join public.rooms m on m.id = g.room_id
    join public.room_players p on p.id = gp.player_id
    where m.code = ${code}
    order by gp.score desc, gp.rank`;
}

const answer = (page: Page, slot: number) =>
  page.getByRole('button', { name: new RegExp(`^Answer ${LETTERS[slot] ?? 'A'}:`) });

test('a host and two players play a whole game', async ({ browser }) => {
  test.setTimeout(180_000);

  const host = await phone(browser);
  const code = await createRoom(host, 'Ada', async (page) => {
    // Every category, so the game mixes them; five quick questions.
    await page.getByRole('button', { name: 'Select all' }).click();
    await page.getByText('5', { exact: true }).click();
    await page.getByText('10 s', { exact: true }).click();
  });
  const sam = await phone(browser);
  await joinRoom(sam, code, 'Sam', 'link');
  const kim = await phone(browser);
  await joinRoom(kim, code, 'Kim', 'code');
  const phones = [host, sam, kim];

  await host.getByRole('button', { name: 'Start brawl' }).click();

  for (let no = 1; no <= QUESTIONS; no++) {
    // Everyone gets the same question number, after the intro.
    for (const page of phones) {
      await expect(page.getByText(`Q ${String(no)}/${String(QUESTIONS)}`)).toBeVisible({
        timeout: 15_000,
      });
    }
    const right = await correctSlot(code, no);
    const wrong = (right + 1) % 4;

    // Each answer locks before the next phone answers: the last one closes the round at once,
    // and a lost answer fails here, on the phone that lost it.
    for (const page of [host, sam]) {
      await answer(page, right).click();
      await expect(page.getByText('Locked', { exact: true })).toBeVisible();
    }
    // Kim gets question 2 wrong.
    await answer(kim, no === 2 ? wrong : right).click();

    // The reveal marks the right slot on every phone.
    for (const page of phones) {
      await expect(
        page.getByRole('button', {
          name: new RegExp(`^Answer ${LETTERS[right] ?? 'A'}:.*correct answer`),
        }),
      ).toBeVisible();
    }
    await expect(kim.getByText(no === 2 ? 'Not this time' : 'Correct!')).toBeVisible();
    if (no === 2) await expect(kim.getByText('2 of 3 got it right')).toBeVisible();

    await expect(host.getByRole('heading', { name: 'Standings' })).toBeVisible({
      timeout: 10_000,
    });
  }

  // The finale follows the scores the server computed; Kim's miss puts Kim last.
  const expected = await scores(code);
  expect(expected.at(-1)?.nickname).toBe('Kim');
  const champion = expected[0]?.nickname ?? '';

  // Podium, then the awards: Brainiac always goes to the top score.
  for (const page of phones) {
    await expect(page.getByText('Brawl champion')).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole('heading', { name: new RegExp(`${champion} wins!|It's a tie!`) }),
    ).toBeVisible();
  }
  for (const page of phones) {
    await expect(page.getByRole('heading', { name: 'Awards' })).toBeVisible({ timeout: 15_000 });
  }
  await expect(host.getByRole('listitem').filter({ hasText: 'Brainiac' })).toContainText(champion);

  // The final standings, in the server's order.
  for (const page of phones) {
    const table = page.getByRole('list', { name: 'Final standings' });
    await expect(table).toBeVisible({ timeout: 20_000 });
    const rows = table.getByRole('listitem');
    await expect(rows).toHaveCount(3);
    for (const [i, entry] of expected.entries()) {
      await expect(rows.nth(i)).toContainText(entry.nickname);
    }
  }
  await expect(kim.getByText('3rd')).toBeVisible();

  // Kim shares the result card. Without a share sheet (as in CI) it downloads; turning sharing
  // off makes that the path here on every machine.
  await kim.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
  const download = kim.waitForEvent('download');
  await kim.getByRole('button', { name: 'Share' }).click();
  const card = await download;
  expect(card.suggestedFilename()).toBe('brainbrawl-results.png');
  const png = await readFile(await card.path());
  expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);

  // Both players ask for a rematch; the host sees them and starts it.
  for (const page of [sam, kim]) {
    await page.getByRole('button', { name: 'I want a rematch!' }).click();
    await expect(page.getByText("You're in for a rematch")).toBeVisible();
  }
  await expect(host.getByText('2 players want a rematch')).toBeVisible();
  await host.getByRole('button', { name: 'Start rematch (2 ready)' }).click();

  for (const page of phones) {
    await expect(page.getByText(`Q 1/${String(QUESTIONS)}`)).toBeVisible({ timeout: 15_000 });
  }
  const [fresh] = await sql<{ repeats: number }[]>`
    select count(*)::int as repeats
    from public.rounds r
    join public.games g on g.id = r.game_id
    join public.rooms m on m.id = g.room_id
    where m.code = ${code} and g.seq = 2
      and r.question_id in (
        select r1.question_id from public.rounds r1 join public.games g1 on g1.id = r1.game_id
        where g1.room_id = m.id and g1.seq = 1)`;
  expect(fresh?.repeats).toBe(0);
});
