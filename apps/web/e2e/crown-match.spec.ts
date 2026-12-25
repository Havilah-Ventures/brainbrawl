import { expect, test, type Page } from '@playwright/test';
import { localDb } from './db';
import { createRoom, joinRoom, phone } from './phones';
import { answer, correctSlot } from './rounds';

// A crown match (ADR-0033, design guide §20 C7 to C9): a member opens a crown room from the crew
// page, another member joins it from there, and a guest who isn't in the crew joins by code. The
// guest wins the game, but the crown goes to the best crew member, on every phone.

const QUESTIONS = 5;
const avatar = (presetId: string) => JSON.stringify({ kind: 'preset', presetId });

const sql = localDb();
test.afterAll(async () => {
  await sql.end();
});

/** This phone's user id, from its session cookie (base64 JSON, possibly in chunks). */
async function userIdOf(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  const parts = cookies
    .filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => c.value)
    .join('');
  const json = Buffer.from(parts.replace(/^base64-/, ''), 'base64url').toString('utf8');
  return (JSON.parse(json) as { user: { id: string } }).user.id;
}

/** A phone signed in as a guest: the Daily signs a new phone in. */
async function guest(page: Page): Promise<string> {
  await page.goto('/daily');
  await expect(page.getByRole('button', { name: "Play today's Daily" })).toBeVisible();
  return userIdOf(page);
}

test('a crown match: the guest wins the game, the best crew member claims the crown', async ({
  browser,
}) => {
  test.setTimeout(180_000);

  // Ada (an adult with an account) owns the crew, Ben joins it, and crowns are on (the pilot).
  const ada = await phone(browser);
  const adaId = await guest(ada);
  const ben = await phone(browser);
  const benId = await guest(ben);
  await sql`update auth.users set is_anonymous = false, email = ${`${adaId}@test.invalid`}
            where id = ${adaId}`;
  await sql`insert into public.accounts (user_id, display_name, country, birth_year)
            values (${adaId}, 'Ada', 'GB', 1990)`;
  const [made] = await sql<{ crew: { crewId: string; inviteCode: string } }[]>`
    select public.crew_create(${adaId}, 'Sunday Quiz Club', 7::smallint, 'Ada', 'ada',
                              ${avatar('bolt')}::text::jsonb) as crew`;
  if (!made) throw new Error('No crew');
  const { crewId, inviteCode } = made.crew;
  await sql`select public.crew_join(${benId}, ${inviteCode}, null, 'Ben', 'ben',
                                    ${avatar('hoot')}::text::jsonb)`;
  await sql`update public.crews set crowns_on = true where id = ${crewId}`;

  try {
    // C7: Play for the crown, from the crew page; the choice is already made.
    await ada.goto(`/c/${crewId}`);
    await ada.getByRole('link', { name: 'Play for the crown' }).click();
    await ada.getByLabel('Your name').fill('Ada');
    await ada.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(ada.getByRole('radio', { name: 'Play for the crown' })).toBeChecked();
    await ada.getByRole('button', { name: 'Select all' }).click();
    await ada.getByText('5', { exact: true }).click();
    await ada.getByText('10 s', { exact: true }).click();
    await ada.getByRole('button', { name: 'Open the room' }).click();
    await ada.waitForURL(/\/r\/[2-9A-Z]{6}$/);
    const code = ada.url().slice(-6);

    // C8: the strip says what's at stake.
    await expect(ada.getByText('Crown match · Sunday Quiz Club')).toBeVisible();

    // Ben joins from the crew page; Eve, a guest, by the code.
    await ben.goto(`/c/${crewId}`);
    await ben.getByRole('link', { name: `Join the crown match · ${code}` }).click();
    await ben.getByLabel('Your name').fill('Ben');
    await ben.getByRole('button', { name: 'Join the room' }).click();
    await expect(ben.getByRole('heading', { name: "You're in, Ben." })).toBeVisible();
    const eve = await phone(browser);
    await joinRoom(eve, code, 'Eve', 'code');
    await expect(eve.getByText(/You're a guest in this crown match/)).toBeVisible();
    await expect(ada.getByText('Guest', { exact: true })).toBeVisible();

    await ada.getByRole('button', { name: 'Start game' }).click();
    for (let no = 1; no <= QUESTIONS; no++) {
      for (const page of [ada, ben, eve]) {
        await expect(page.getByText(`Question ${String(no)}`, { exact: true })).toBeVisible({
          timeout: 15_000,
        });
      }
      const right = await correctSlot(sql, code, no);
      // Eve answers first and right, then Ben right, then Ada wrong (closing the round).
      for (const page of [eve, ben]) {
        await answer(page, right).click();
        await expect(page.getByText('Locked', { exact: true })).toBeVisible();
      }
      await answer(ada, (right + 1) % 4).click();
    }

    // C9: first, before any podium names a winner (ADR-0043), every phone sees the crown go to
    // Ben, not to Eve. Then the podium names Eve, the game's winner.
    await expect(ada.getByText('The crown in', { exact: false })).toBeVisible({ timeout: 15_000 });
    for (const page of [ada, ben, eve]) {
      await expect(page.getByRole('heading', { name: 'Ben claims the crown.' })).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.getByText('Eve wins the game.')).toHaveCount(0);
    }
    await expect(ada.getByText('Eve wins the game.')).toBeVisible({ timeout: 15_000 });

    // C9: Eve, a guest, shares it with names; a friend opens the link on a new phone (C10).
    await eve.evaluate(() => {
      const shared = window as unknown as { sharedUrl?: string };
      navigator.share = (data?: ShareData) => {
        shared.sharedUrl = data?.url ?? '';
        return Promise.resolve();
      };
    });
    const shareButton = eve.getByRole('button', { name: 'Share the crown' });
    await expect(shareButton).toBeVisible({ timeout: 30_000 });
    await eve.getByLabel(/Show names/).check();
    await shareButton.click();
    await expect
      .poll(() => eve.evaluate(() => (window as unknown as { sharedUrl?: string }).sharedUrl))
      .toMatch(/\/s\/[A-Za-z0-9_-]{32}$/);
    const url = await eve.evaluate(
      () => (window as unknown as { sharedUrl?: string }).sharedUrl ?? '',
    );
    const friend = await phone(browser);
    await friend.goto(new URL(url).pathname);
    await expect(
      friend.getByRole('heading', {
        name: 'Ben just claimed the crown. Think you could take it?',
      }),
    ).toBeVisible();
    await friend.keyboard.press('1');
    await expect(friend.getByText(/^(Correct\.|Not this time)/)).toBeVisible();
    await expect(friend.getByRole('link', { name: 'Start your own crew' })).toBeVisible();
    // An old or wrong link says so.
    await friend.goto(`/s/${'A'.repeat(32)}`);
    await expect(
      friend.getByRole('heading', { name: 'This steal is old news. Start your own crew?' }),
    ).toBeVisible();

    // The crew page shows the new holder.
    await ada.goto(`/c/${crewId}`);
    await expect(ada.getByText('Ben', { exact: true }).first()).toBeVisible();
    const [crown] = await sql<{ holder: string | null }[]>`
      select m.nickname as holder from public.crowns c
      join public.crew_members m on m.id = c.holder_id where c.crew_id = ${crewId}`;
    expect(crown?.holder).toBe('Ben');
  } finally {
    await sql`delete from public.rooms where created_by = ${adaId}`;
    await sql`delete from public.crews where id in
              (select crew_id from public.crew_members where user_id = ${adaId})`;
    await sql`delete from public.accounts where user_id = ${adaId}`;
  }
});

test("Keep this group? A quick game's host starts a crew; a player joins it from the results", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const ada = await phone(browser);
  const adaId = await guest(ada);
  await sql`update auth.users set is_anonymous = false, email = ${`${adaId}@test.invalid`}
            where id = ${adaId}`;
  await sql`insert into public.accounts (user_id, display_name, country, birth_year)
            values (${adaId}, 'Ada', 'GB', 1990)`;
  try {
    const code = await createRoom(ada, 'Ada', async (page) => {
      await page.getByRole('button', { name: 'Select all' }).click();
      await page.getByText('5', { exact: true }).click();
      await page.getByText('10 s', { exact: true }).click();
    });
    const ben = await phone(browser);
    await joinRoom(ben, code, 'Ben', 'code');
    await ada.getByRole('button', { name: 'Start game' }).click();
    for (let no = 1; no <= QUESTIONS; no++) {
      for (const page of [ada, ben]) {
        await expect(page.getByText(`Question ${String(no)}`, { exact: true })).toBeVisible({
          timeout: 15_000,
        });
      }
      const right = await correctSlot(sql, code, no);
      await answer(ada, right).click();
      await expect(ada.getByText('Locked', { exact: true })).toBeVisible();
      await answer(ben, right).click();
    }

    // C3: the host's gold card, after Rematch.
    await expect(ada.getByRole('heading', { name: 'Keep this group?' })).toBeVisible({
      timeout: 30_000,
    });
    await ada.getByRole('link', { name: 'Start a crew' }).click();
    const go = ada.getByRole('button', { name: 'Start the crew' });
    await expect(async () => {
      await ada.getByLabel('Crew name').fill('Friday Club');
      await expect(go).toBeEnabled({ timeout: 1000 });
    }).toPass();
    await go.click();
    // Back to the room, where everyone is offered the crew.
    await ada.waitForURL(new RegExp(`/r/${code}$`));

    await expect(ben.getByRole('heading', { name: "Join Ada's crew, Friday Club?" })).toBeVisible({
      timeout: 15_000,
    });
    await expect(ben.getByText("You'll play for its crown as Ben. No sign-up.")).toBeVisible();
    await ben.getByRole('button', { name: 'Join the crew' }).click();
    await expect(ben.getByText("You're in Friday Club.")).toBeVisible();

    // Home's plaque (ADR-0043): Ben's crew, no holder yet, so a blank line; it opens the crew.
    await ben.goto('/');
    await expect(
      ben.getByRole('link', { name: 'This crown belongs to No one yet' }),
    ).toHaveAttribute('href', /^\/c\/[0-9a-f-]{36}$/);
  } finally {
    await sql`delete from public.rooms where created_by = ${adaId}`;
    await sql`delete from public.crews where owner_id = ${adaId}`;
    await sql`delete from public.accounts where user_id = ${adaId}`;
  }
});
