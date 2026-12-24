import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { localDb } from './db';
import { createRoom, joinRoom, phone } from './phones';
import { answer, correctSlot, revealedAnswer } from './rounds';

// A whole game with a host and two players (docs/tech/07#e2e): everyone sees the same question,
// the reveal marks the right answer, the leaderboard follows the scores, the podium, awards and
// final standings agree with the server, the result card downloads as a PNG, a rating is saved,
// and a voted rematch starts with new questions; the analytics events are recorded (ADR-0025). Every round closes early because everyone answers, so the test
// doesn't wait out the timer.

const QUESTIONS = 5;

const sql = localDb();
test.afterAll(async () => {
  await sql.end();
});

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

test('a host and two players play a whole game', async ({ browser }) => {
  test.setTimeout(180_000);

  const host = await phone(browser);
  const code = await createRoom(host, 'Ada', async (page) => {
    // Every category, so the game mixes them; five quick questions.
    await page.getByRole('button', { name: 'Select all' }).click();
    await page.getByText('5', { exact: true }).click();
    await page.getByText('10 s', { exact: true }).click();
    // Relaxed (5 s reveal, 5 s standings), so the host's Next is plainly faster than waiting.
    await page.getByText('Relaxed', { exact: true }).click();
  });
  const sam = await phone(browser);
  await joinRoom(sam, code, 'Sam', 'qr');
  const kim = await phone(browser);
  await joinRoom(kim, code, 'Kim', 'code');
  const phones = [host, sam, kim];

  await host.getByRole('button', { name: 'Start game' }).click();

  for (let no = 1; no <= QUESTIONS; no++) {
    // Everyone gets the same question number, after the intro.
    for (const page of phones) {
      await expect(page.getByText(`Question ${String(no)}`, { exact: true })).toBeVisible({
        timeout: 15_000,
      });
    }
    const right = await correctSlot(sql, code, no);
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
      await expect(revealedAnswer(page, right)).toBeVisible();
    }
    await expect(
      kim.getByRole('heading', { name: no === 2 ? 'Not this time.' : "That's right." }),
    ).toBeVisible();
    if (no === 2) await expect(kim.getByText('2 of 3 got it right')).toBeVisible();

    if (no === 1) {
      // ADR-0034: the host's Next moves every phone on, long before the 5 s beats run out.
      const next = host.getByRole('button', { name: 'Next: move everyone on now' });
      await host.waitForTimeout(1_200); // Next works once a screen has shown for 1 s
      await next.click();
      await expect(sam.getByRole('heading', { name: 'Standings' })).toBeVisible({
        timeout: 2_500,
      });
      await host.waitForTimeout(1_200);
      await next.click();
      for (const page of phones) {
        await expect(page.getByRole('heading', { name: 'Standings' })).toBeHidden({
          timeout: 2_500,
        });
      }
      await expect(sam.getByRole('button', { name: 'Next: move everyone on now' })).toHaveCount(0);
    } else if (no < QUESTIONS) {
      await expect(host.getByRole('heading', { name: 'Standings' })).toBeVisible({
        timeout: 10_000,
      });
    } else {
      // The last reveal leads to the podium: no standings to spoil it.
      await expect(host.getByText(/The podium in/)).toBeVisible();
    }
  }

  // The finale follows the scores the server computed; Kim's miss puts Kim last.
  const expected = await scores(code);
  expect(expected.at(-1)?.nickname).toBe('Kim');
  const champion = expected[0]?.nickname ?? '';

  // Podium, then the awards: Brainiac always goes to the top score.
  for (const page of phones) {
    await expect(page.getByText('Crown winner')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Standings' })).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: new RegExp(`${champion} wins!|It's a tie!`) }),
    ).toBeVisible();
  }
  // Only the champion's own phone gets the splash; everyone gets the confetti.
  const top = expected.filter((e) => e.score === expected[0]?.score).map((e) => e.nickname);
  for (const [name, page] of [
    ['Ada', host],
    ['Sam', sam],
    ['Kim', kim],
  ] as const) {
    const splash = page.getByText(/You're the champion!|You share the crown!/);
    if (top.includes(name)) await expect(splash).toBeAttached();
    else await expect(splash).toHaveCount(0);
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
  expect(card.suggestedFilename()).toBe('quiz-crown-results.png');
  const png = await readFile(await card.path());
  expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);

  // Kim rates the game (Playtest 1) with a comment: once the comment is open, Send waits for
  // both answers, then the card says thanks. (Without a comment, the two taps send it.)
  await expect(kim.getByRole('button', { name: 'Send' })).toHaveCount(0);
  await kim.getByRole('button', { name: 'Add a comment' }).click();
  const send = kim.getByRole('button', { name: 'Send' });
  await expect(send).toBeDisabled();
  await kim
    .getByRole('group', { name: 'How fun was that?' })
    .getByText('5', { exact: true })
    .click();
  await kim
    .getByRole('group', { name: 'Would you play again with this group?' })
    .getByText('Yes', { exact: true })
    .click();
  await kim.getByLabel('What was the best or worst moment?').fill('The photo finish');
  await send.click();
  await expect(kim.getByText('Thanks! That helps us make Quiz Crown better.')).toBeVisible();
  const [rating] = await sql<{ fun: number; play_again: boolean; moment: string }[]>`
    select f.fun, f.play_again, f.moment
    from public.game_feedback f
    join public.games g on g.id = f.game_id
    join public.rooms m on m.id = g.room_id
    where m.code = ${code}`;
  expect(rating).toEqual({ fun: 5, play_again: true, moment: 'The photo finish' });

  // After the game, not on the reveal: "Was any question wrong or unclear?" (ADR-0030).
  await kim.getByRole('button', { name: 'Was any question wrong or unclear?' }).click();
  const report = kim.getByRole('dialog', { name: 'Tell us about a question' });
  await expect(report.getByRole('button', { name: /^Question \d/ })).toHaveCount(QUESTIONS);
  await report.getByRole('button', { name: /^Question 2/ }).click();
  await report.getByRole('button', { name: "It's out of date" }).click();
  await expect(report.getByText("Thanks. We'll take a look.")).toBeVisible();
  await report.getByRole('button', { name: 'Done' }).click();
  const [reported] = await sql<{ reason: string; mode: string }[]>`
    select qr.reason, qr.mode from public.question_reports qr
    join public.rounds r on r.question_id = qr.question_id
    join public.games g on g.id = r.game_id
    join public.rooms m on m.id = g.room_id
    where m.code = ${code} and r.round_no = 2`;
  expect(reported).toEqual({ reason: 'outdated', mode: 'room' });

  // Both players ask for a rematch; the host sees them and starts it.
  for (const page of [sam, kim]) {
    await page.getByRole('button', { name: 'I want a rematch!' }).click();
    await expect(page.getByText("You're in for a rematch")).toBeVisible();
  }
  await expect(host.getByText('2 players want a rematch')).toBeVisible();
  await host.getByRole('button', { name: 'Start rematch (2 ready)' }).click();

  for (const page of phones) {
    await expect(page.getByText('Question 1', { exact: true })).toBeVisible({ timeout: 15_000 });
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

  // Analytics (ADR-0025): each event once, from the right player, with how they arrived.
  const counted = await sql<{ type: string; n: number }[]>`
    select e.type, count(*)::int as n
    from public.game_events e join public.rooms m on m.id = e.room_id
    where m.code = ${code} and e.mode = 'room'
    group by e.type`;
  expect(Object.fromEntries(counted.map((e) => [e.type, e.n]))).toEqual({
    room_created: 1,
    room_joined: 2,
    game_started: 2,
    question_answered: phones.length * QUESTIONS,
    game_finished: 1,
    rematch_voted: 2,
  });
  const joins = await sql<{ nickname: string; referral: string | null; lang: string | null }[]>`
    select p.nickname, e.referral, e.lang
    from public.game_events e
    join public.room_players p on p.id = e.player_id
    join public.rooms m on m.id = e.room_id
    where m.code = ${code} and e.type = 'room_joined'
    order by p.nickname`;
  expect(joins).toEqual([
    { nickname: 'Kim', referral: null, lang: 'en-US' },
    { nickname: 'Sam', referral: 'qr', lang: 'en-US' },
  ]);
});
