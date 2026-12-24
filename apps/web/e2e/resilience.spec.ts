import { expect, test, type Page } from '@playwright/test';
import { localDb } from './db';
import { createRoom, joinRoom, phone } from './phones';
import { answer, correctSlot, revealedAnswer } from './rounds';

// The reconnect scenario (docs/tech/07#e2e) and its neighbours: an answer that never reaches the
// server says so and can be tapped again; a player whose page closes mid-question comes back on
// the same phone into the same round with their score; a player who joins mid-game waits for the
// next question, then plays and makes the final standings.

const QUESTIONS = 5;

const sql = localDb();
test.afterAll(async () => {
  await sql.end();
});

async function seeQuestion(pages: Page[], no: number) {
  for (const page of pages) {
    await expect(page.getByText(`Question ${String(no)}`, { exact: true })).toBeVisible({
      timeout: 15_000,
    });
  }
}

test('players drop out, come back and join late, and the game still finishes', async ({
  browser,
}) => {
  test.setTimeout(180_000);

  const host = await phone(browser);
  const code = await createRoom(host, 'Ada', async (page) => {
    await page.getByRole('button', { name: 'Select all' }).click();
    await page.getByText('5', { exact: true }).click();
  });
  let sam = await phone(browser);
  await joinRoom(sam, code, 'Sam', 'link');
  await host.getByRole('button', { name: 'Start game' }).click();

  // Round 1: Sam's first tap never reaches the server. The phone says so; the second tap counts.
  await seeQuestion([host, sam], 1);
  const first = await correctSlot(sql, code, 1);
  await answer(host, first).click();
  await expect(host.getByText('Locked', { exact: true })).toBeVisible();
  let dropped = false;
  await sam.route('**/*', async (route) => {
    const request = route.request();
    if (!dropped && request.method() === 'POST' && request.headers()['next-action']) {
      dropped = true;
      await route.abort('internetdisconnected');
    } else {
      await route.fallback();
    }
  });
  await answer(sam, first).click();
  await expect(sam.getByText("Your answer didn't send. Tap it again.")).toBeVisible();
  await sam.unrouteAll();
  await answer(sam, first).click();
  await expect(revealedAnswer(sam, first)).toBeVisible();
  await expect(sam.getByRole('heading', { name: "That's right." })).toBeVisible();

  // Round 2: Sam's page closes mid-question.
  await seeQuestion([host, sam], 2);
  const samPhone = sam.context();
  await sam.close();

  // Kim joins while round 2 runs, and waits for round 3.
  const kim = await phone(browser);
  await kim.goto(`/join/${code}`);
  await kim.getByLabel('Your name').fill('Kim');
  await kim.getByRole('button', { name: 'Join the room' }).click();
  await expect(kim.getByRole('heading', { name: "The game's already on!" })).toBeVisible();
  await expect(
    kim.getByText(`You'll jump in at question 3 of ${String(QUESTIONS)}.`),
  ).toBeVisible();

  // Sam comes back on the same phone, straight into round 2, and answers.
  sam = await samPhone.newPage();
  await sam.goto(`/r/${code}`);
  await seeQuestion([sam], 2);
  const second = await correctSlot(sql, code, 2);
  await answer(host, second).click();
  await expect(host.getByText('Locked', { exact: true })).toBeVisible();
  await answer(sam, second).click();
  await expect(revealedAnswer(sam, second)).toBeVisible();

  // Rounds 3 to 5: all three play.
  const phones = [host, sam, kim];
  for (let no = 3; no <= QUESTIONS; no++) {
    await seeQuestion(phones, no);
    const right = await correctSlot(sql, code, no);
    for (const page of [host, sam]) {
      await answer(page, right).click();
      await expect(page.getByText('Locked', { exact: true })).toBeVisible();
    }
    await answer(kim, right).click();
    for (const page of phones) await expect(revealedAnswer(page, right)).toBeVisible();
  }

  // Everyone reaches the final standings. Kim, who missed two questions, is last; Sam kept the
  // points from before the page closed.
  for (const page of phones) {
    const rows = page.getByRole('list', { name: 'Final standings' }).getByRole('listitem');
    await expect(rows).toHaveCount(3, { timeout: 30_000 });
    await expect(rows.nth(2)).toContainText('Kim');
  }
  const players = await sql<{ nickname: string; first_round_no: number; right: number }[]>`
    select p.nickname, gp.first_round_no, gp.correct_count as right
    from public.game_players gp
    join public.games g on g.id = gp.game_id
    join public.rooms m on m.id = g.room_id
    join public.room_players p on p.id = gp.player_id
    where m.code = ${code}
    order by p.joined_at`;
  expect(players).toEqual([
    { nickname: 'Ada', first_round_no: 1, right: 5 },
    { nickname: 'Sam', first_round_no: 1, right: 5 },
    { nickname: 'Kim', first_round_no: 3, right: 3 },
  ]);
});
