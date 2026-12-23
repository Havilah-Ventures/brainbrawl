import { expect, test } from '@playwright/test';
import { localDb } from './db';
import { phone } from './phones';
import { answer, correctSlot, revealedAnswer } from './rounds';

// Solo (ADR-0031, design guide §17): one phone plays a whole game alone from Home, sees how the
// world answered each question, gets its results with every answer explained and plays again; a
// second phone can't join; Leave asks first. Answering closes each round early, as in rooms.

const QUESTIONS = 5;

const sql = localDb();
test.afterAll(async () => {
  await sql.end();
});

const codeOf = (url: string) => /\/r\/([A-Z0-9]{6})/.exec(url)?.[1] ?? '';

test('one phone plays a whole solo game, then plays again', async ({ browser }) => {
  test.setTimeout(180_000);
  const me = await phone(browser);

  // S1 → S2: Home's solo card, then Choose.
  await me.goto('/');
  await expect(me.getByRole('heading', { name: 'Play solo' })).toBeVisible();
  await me.getByRole('link', { name: 'Choose topics and length' }).click();
  await expect(me.getByRole('heading', { name: 'Your solo game' })).toBeVisible();
  await me.getByText('5', { exact: true }).click();
  await me.getByText('10 s', { exact: true }).click();
  await me.getByRole('button', { name: 'Start', exact: true }).click();
  await me.waitForURL(/\/r\/[A-Z0-9]{6}$/);
  const code = codeOf(me.url());

  for (let no = 1; no <= QUESTIONS; no++) {
    await expect(me.getByText(`Solo · Q ${String(no)}/${String(QUESTIONS)}`)).toBeVisible({
      timeout: 15_000,
    });
    const right = await correctSlot(sql, code, no);
    // Question 2 is the one that got away.
    await answer(me, no === 2 ? (right + 1) % 4 : right).click();

    // S3: the reveal, then how the world answered in place of the room's counts.
    await expect(revealedAnswer(me, right)).toBeVisible();
    await expect(me.getByText(no === 2 ? 'Not this time' : 'Correct!')).toBeVisible();
    await expect(me.getByText('How the world answered')).toBeVisible();
    await expect(me.getByText(/got it right$/)).toHaveCount(0);
    await expect(
      me
        .getByText(no < QUESTIONS ? `Question ${String(no + 1)} in` : 'Your result in', {
          exact: false,
        })
        .first(),
    ).toBeVisible();
  }

  // S4: no podium or awards; the score, every answer and why, then the next steps.
  await expect(me.getByText(`Solo · ${String(QUESTIONS)} questions`)).toBeVisible({
    timeout: 20_000,
  });
  await expect(me.getByText(`4 of ${String(QUESTIONS)} right`, { exact: false })).toBeVisible();
  await expect(me.getByRole('region', { name: 'Your answers' }).getByRole('listitem')).toHaveCount(
    QUESTIONS,
  );
  // A first game has no best to compare with.
  await expect(me.getByText(/Your best|New best/)).toHaveCount(0);
  await expect(me.getByText('Would you play solo again?')).toBeVisible();

  const [row] = await sql<{ score: number }[]>`
    select gp.score from public.game_players gp join public.games g on g.id = gp.game_id
    join public.rooms r on r.id = g.room_id where r.code = ${code}`;
  await expect(me.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    `Your score: ${(row?.score ?? -1).toLocaleString('en')}`,
  );

  // Nobody else can find the room.
  const other = await phone(browser);
  await other.goto(`/join/${code}`);
  await expect(other.getByText('No room with that code', { exact: false })).toBeVisible();

  // The events stand in for the room's (ADR-0025, ADR-0031).
  const events = await sql<{ type: string; mode: string }[]>`
    select e.type, e.mode from public.game_events e join public.rooms r on r.id = e.room_id
    where r.code = ${code}
      and e.type in ('room_created', 'game_started', 'game_finished', 'solo_started', 'solo_finished')
    order by e.id`;
  expect(events).toEqual([
    { type: 'solo_started', mode: 'solo' },
    { type: 'solo_finished', mode: 'solo' },
  ]);

  // Play again: a new game in the same room.
  await me.getByRole('button', { name: 'Play again' }).click();
  await expect(me.getByText(`Solo · Q 1/${String(QUESTIONS)}`)).toBeVisible({ timeout: 15_000 });
  expect(codeOf(me.url())).toBe(code);
});

test('Quick game starts at once, and Leave asks first', async ({ browser }) => {
  const me = await phone(browser);
  await me.goto('/');
  await me.getByRole('link', { name: 'Quick game' }).click();
  await expect(me.getByText('Solo · Q 1/10')).toBeVisible({ timeout: 15_000 });

  await me.getByRole('button', { name: 'Leave the game' }).click();
  const dialog = me.getByRole('dialog', { name: 'Leave this game?' });
  await expect(dialog.getByRole('button', { name: 'Keep playing' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Keep playing' }).click();
  await expect(me.getByText('Solo · Q 1/10')).toBeVisible();

  await me.getByRole('button', { name: 'Leave the game' }).click();
  await me.getByRole('dialog').getByRole('button', { name: 'Leave', exact: true }).click();
  await me.waitForURL((url) => url.pathname === '/');
});
