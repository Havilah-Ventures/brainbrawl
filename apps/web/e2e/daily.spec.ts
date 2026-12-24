import { expect, test, type Page } from '@playwright/test';
import { localDb } from './db';
import { phone } from './phones';

// The Daily (ADR-0024, design guide §16): Home → seven questions → result, on one phone. The
// pace is the player's: each reveal waits for Next. Leaving keeps the attempt for later today.

async function answerNext(page: Page, key: string) {
  // Only a question has the timer: the reveal before it also has Leave.
  await expect(page.getByRole('timer')).toBeVisible();
  await page.keyboard.press(key);
  await expect(
    page.getByRole('button', { name: /Next question|Last question|See my result/ }),
  ).toBeVisible();
}

/** The result's plaque, "Six of seven", as the score the share text and challenge use. */
const WORDS = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
const PLAQUE = /^(None|One|Two|Three|Four|Five|Six|Seven) of seven$/;
async function plaqueScore(page: Page): Promise<string> {
  const text = (await page.getByRole('heading', { level: 1, name: PLAQUE }).textContent()) ?? '';
  return `${String(WORDS.indexOf(text.split(' ')[0] ?? ''))}/7`;
}

test('a player plays the Daily, leaves halfway, carries on and sees one result', async ({
  browser,
}) => {
  const page = await phone(browser);
  await page.goto('/daily');
  await expect(page.getByText("Today's theme", { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: "Play today's Daily" }).click();

  // Question 1: keys answer, the reveal shows the right answer and the world card, and waits.
  await expect(page.getByRole('img', { name: /^Question 1 of 7\./ })).toBeVisible();
  await answerNext(page, '1');
  await expect(page.getByRole('button', { name: /correct answer/ })).toBeVisible();
  await expect(page.getByText(/got this\.|one of the first to answer/).first()).toBeVisible();
  await expect(page.getByText('The clock waits while you read.')).toBeVisible();

  // The reveal stays clean: reports come after the game (ADR-0030).
  await expect(page.getByRole('button', { name: /wrong or unclear|Report/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Next question' }).click();
  await answerNext(page, '2');

  // Leave from question 3, then come back to it from Home.
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.getByRole('button', { name: 'Leave the Daily' }).click();
  await expect(page.getByRole('dialog', { name: 'Leave the Daily?' })).toBeVisible();
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByText('Question 3 of 7 next')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Carry on' }).click();
  await expect(
    page.getByRole('img', { name: /^Question 3 of 7\. \d right, \d missed so far\.$/ }),
  ).toBeVisible();

  await answerNext(page, '3');
  for (const key of ['4', '1', '2', '3']) {
    await page
      .getByRole('button', { name: key === '3' ? 'Last question' : 'Next question' })
      .click();
    if (key === '3') await expect(page.getByText('World stumper')).toBeVisible();
    await answerNext(page, key);
  }
  await page.getByRole('button', { name: 'See my result' }).click();

  // The result: the score on the plaque, the jewels read as a sentence, the streak and the facts.
  await expect(page.getByRole('heading', { level: 1, name: PLAQUE })).toBeVisible();
  await expect(page.getByRole('img', { name: /^[0-7] of 7 right\.$/ })).toBeVisible();
  await expect(page.getByText('1 day', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /^(The one you missed|One you missed|From today)$/ }),
  ).toBeVisible();
  const save = page.getByRole('button', { name: 'Save to your facts' }).first();
  await save.click();
  await expect(page.getByRole('button', { name: 'Saved to your facts' })).toHaveCount(1);

  // "Was any question wrong or unclear?" lists the day's seven questions (ADR-0030).
  await page.getByRole('button', { name: 'Was any question wrong or unclear?' }).click();
  const report = page.getByRole('dialog', { name: 'Tell us about a question' });
  await expect(report.getByRole('button', { name: /^Question \d/ })).toHaveCount(7);
  await report.getByRole('button', { name: /^Question 1/ }).click();
  await report.getByRole('button', { name: "It's unclear" }).click();
  await expect(report.getByText("Thanks. We'll take a look.")).toBeVisible();
  await report.getByRole('button', { name: 'Tell us about another' }).click();
  await expect(report.getByRole('button', { name: /^Question 1/ })).toBeDisabled();
  await report.getByRole('button', { name: 'Cancel' }).click();

  // Home shows the played grid; opening it again shows the same result, not a new attempt.
  await page.goto('/daily');
  await expect(page.getByRole('button', { name: 'See your result' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'See your result' }).click();
  await expect(page.getByRole('heading', { level: 1, name: PLAQUE })).toBeVisible();
});

/** Plays a whole Daily from its first question to the result. */
async function playThrough(page: Page) {
  for (let i = 1; i <= 7; i++) {
    if (i > 1) {
      await page.getByRole('button', { name: i === 7 ? 'Last question' : 'Next question' }).click();
    }
    await answerNext(page, String(((i + 1) % 4) + 1));
  }
  await page.getByRole('button', { name: 'See my result' }).click();
  await expect(page.getByRole('heading', { level: 1, name: PLAQUE })).toBeVisible();
}

test('Home leads with the Daily, and a challenge reaches a friend with both scores', async ({
  browser,
}) => {
  const page = await phone(browser);
  // Catch what the share sheet would send, so the link can be followed.
  await page.addInitScript(() => {
    const sent: string[] = [];
    Object.assign(window, { sharedTexts: sent });
    Object.defineProperty(navigator, 'share', {
      value: (data: { text: string }) => {
        sent.push(data.text);
        return Promise.resolve();
      },
    });
  });
  await page.goto('/');
  await page.getByRole('link', { name: "Play today's Daily" }).click();
  await page.getByRole('button', { name: "Play today's Daily" }).click();
  await playThrough(page);
  const score = await plaqueScore(page);

  await page.getByRole('button', { name: 'Share my jewels' }).click();
  await page.getByRole('button', { name: 'Challenge a friend' }).click();
  const shared = () =>
    page.evaluate(() => (window as unknown as { sharedTexts: string[] }).sharedTexts);
  await expect.poll(async () => (await shared()).length).toBe(2);
  const [grid = '', challenge = ''] = await shared();
  expect(grid).toMatch(new RegExp(`^Quiz Crown Daily.* · ${score}\\n[🟣🔵⚪]{7}\\n`, 'u'));
  expect(challenge.startsWith(`Can you beat ${score}?\n`)).toBe(true);
  const link = new URL(challenge.split('\n')[1] ?? '');
  expect(link.pathname).toBe('/daily');
  // The link carries the date, the score and a signature: never a name or an id.
  expect(link.searchParams.get('c')).toMatch(/^\d{8}-[0-7]-[\w-]{16}$/);

  // The friend's phone: the challenge card, the Daily, then both scores side by side.
  const friend = await phone(browser);
  await friend.goto(`${link.pathname}${link.search}`);
  await expect(friend.getByText('A friend challenged you')).toBeVisible();
  await expect(friend.getByRole('heading', { name: `Can you beat ${score}?` })).toBeVisible();
  await friend.getByRole('button', { name: 'Play the Daily' }).click();
  await playThrough(friend);
  await expect(
    friend.getByText(/^(You beat their score\.|It's a tie\.|They win this one\.)/),
  ).toBeVisible();
  await expect(friend.getByText('Your friend')).toBeVisible();

  // A tampered link opens the plain Daily.
  const tampered = await phone(browser);
  await tampered.goto(
    `/daily?c=${encodeURIComponent((link.searchParams.get('c') ?? '').replace(/-\d-/, '-7-'))}`,
  );
  await expect(tampered.getByRole('button', { name: "Play today's Daily" })).toBeVisible();
  await expect(tampered.getByText('A friend challenged you')).toHaveCount(0);
});

test("Home shows yesterday's stumper once its day is over everywhere, and why", async ({
  browser,
}) => {
  // A Daily that has ended even at UTC−12, whose question 7 has 60 first answers.
  const sql = localDb();
  try {
    await sql`insert into public.daily_puzzles (date, source) values ((now() at time zone 'Etc/GMT+12')::date - 1, 'mix')
             on conflict do nothing`;
    await sql`
      insert into public.daily_questions (date, position, question_id, option_order)
      select (now() at time zone 'Etc/GMT+12')::date - 1, n::smallint, id, '{0,1,2,3}'
      from (select row_number() over (order by ref) as n, id from public.questions q
            where status = 'approved' and category_id = 'science'
              and not exists (select 1 from public.daily_questions dq where dq.question_id = q.id)
            order by ref limit 7) x
      on conflict do nothing`;
    await sql`
      insert into public.question_stats (question_id, mode, shown, answered, correct, picks)
      select question_id, 'daily', 60, 60, 6, '{15,15,15,15}'
      from public.daily_questions where date = (now() at time zone 'Etc/GMT+12')::date - 1 and position = 7
      on conflict (question_id, mode) do update set shown = 60, answered = 60, correct = 6,
        picks = '{15,15,15,15}'`;
  } finally {
    await sql.end();
  }

  const context = await browser.newContext({ timezoneId: 'UTC' });
  const page = await context.newPage();
  await page.goto('/daily');
  const stumper = page.getByRole('region', { name: /stumper/ });
  await expect(stumper).toBeVisible();
  await expect(stumper.getByText(/got this\.$/).first()).toBeVisible();
  const why = stumper.getByRole('button', { name: 'See why' });
  await expect(why).toHaveAttribute('aria-expanded', 'false');
  await why.click();
  await expect(why).toHaveAttribute('aria-expanded', 'true');
  await expect(stumper.getByText('How the world answered')).toBeVisible();
  await expect(stumper.getByRole('listitem')).toHaveCount(4);
  // Under 500 players today the count is left out, not faked.
  await expect(page.getByText(/players have played today/)).toHaveCount(0);
  await context.close();
});
