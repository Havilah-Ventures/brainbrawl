import { expect, test, type Page } from '@playwright/test';
import { localDb } from './db';
import { phone } from './phones';

// Crews (ADR-0033, design guide §20): an adult with an account starts a crew; two guests join it,
// one by the invite link and one by typing the code; the owner manages it; a member leaves.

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

test('an adult starts a crew, two guests join it, the owner manages it and a member leaves', async ({
  browser,
}) => {
  const db = localDb();
  const owner = await phone(browser);
  const ownerId = await guest(owner);
  try {
    // A guest can't start a crew: signing in comes first.
    await owner.goto('/c/new');
    await expect(owner.getByRole('link', { name: 'Sign in to start a crew' })).toHaveAttribute(
      'href',
      '/account/sign-in?for=crew',
    );

    // Signed in with Google as an adult, as the sign-in test proves the way there.
    await db`update auth.users set is_anonymous = false, email = ${`${ownerId}@test.invalid`}
             where id = ${ownerId}`;
    await db`insert into public.accounts (user_id, display_name, country, birth_year)
             values (${ownerId}, 'Ada', 'GB', 1990)`;

    await owner.goto('/account');
    await expect(owner.getByRole('heading', { name: 'Your crews' })).toBeVisible();
    await owner.getByRole('link', { name: 'Start a crew' }).click();
    await expect(owner.getByRole('heading', { level: 1, name: 'Start a crew' })).toBeVisible();
    const go = owner.getByRole('button', { name: 'Start the crew' });
    // Typing before the page has hydrated is reset by it: type again until it holds.
    await expect(async () => {
      await owner.getByLabel('Crew name').fill('Sunday Quiz Club');
      await expect(go).toBeEnabled({ timeout: 1000 });
    }).toPass();
    await expect(owner.getByLabel('Your name')).toHaveValue('Ada');
    await go.click();

    // The crew home, with the invite open at once.
    const invite = owner.getByRole('dialog', { name: 'Invite to Sunday Quiz Club' });
    await expect(invite).toBeVisible();
    const code = (await invite.getByText(/^[2-9A-HJKMNPR-Z]{8}$/).textContent()) ?? '';
    expect(code).toMatch(/^[2-9A-HJKMNPR-Z]{8}$/);
    await expect(
      invite.getByRole('img', { name: 'QR code that opens the crew invite' }),
    ).toBeVisible();
    await invite.getByRole('button', { name: 'Close' }).click();
    const crewUrl = owner.url().replace(/\?.*$/, '');
    await expect(
      owner.getByText('No crown yet. Win the first crown match to claim it.'),
    ).toBeVisible();

    // A guest joins by the invite link.
    const ben = await phone(browser);
    await ben.goto(`/c/join/${code}`);
    await expect(ben.getByRole('heading', { name: 'Sunday Quiz Club' })).toBeVisible();
    await expect(ben.getByText('No crown yet · 1 member')).toBeVisible();
    await ben.getByLabel('Your name in this crew').fill('Ben');
    await ben.getByRole('button', { name: 'Join the crew' }).click();
    await expect(ben.getByRole('heading', { level: 1, name: 'Sunday Quiz Club' })).toBeVisible();
    await expect(ben.getByRole('button', { name: /Ben\s*You/ })).toBeVisible();

    // Another types the code, as read aloud; names are unique in a crew.
    const cy = await phone(browser);
    await cy.goto('/c/join');
    await cy
      .getByLabel('Crew code')
      .pressSequentially(`${code.slice(0, 4).toLowerCase()} ${code.slice(4)}`);
    await cy.getByRole('button', { name: 'Find the crew' }).click();
    await expect(cy.getByText('No crown yet · 2 members')).toBeVisible();
    await cy.getByLabel('Your name in this crew').fill('ben');
    await cy.getByRole('button', { name: 'Join the crew' }).click();
    await expect(cy.getByText('Someone in this crew already uses that name.')).toBeVisible();
    await cy.getByLabel('Your name in this crew').fill('Cy');
    await cy.getByRole('button', { name: 'Join the crew' }).click();
    await expect(cy.getByRole('heading', { level: 1, name: 'Sunday Quiz Club' })).toBeVisible();

    // Only members see the crew.
    const stranger = await phone(browser);
    await guest(stranger);
    await stranger.goto(crewUrl);
    await expect(stranger.getByRole('heading', { name: 'Sunday Quiz Club' })).toBeHidden();

    // The owner renames the crew and removes a member.
    await owner.reload();
    await owner.getByRole('button', { name: 'Crew settings' }).click();
    const settings = owner.getByRole('dialog', { name: 'Crew settings' });
    await settings.getByRole('button', { name: 'Rename the crew' }).click();
    await settings.getByLabel('Crew name').fill('Friday Club');
    await settings.getByRole('button', { name: 'Save' }).click();
    await expect(owner.getByRole('heading', { level: 1, name: 'Friday Club' })).toBeVisible();
    await settings.getByRole('button', { name: 'Members' }).click();
    await settings.getByRole('button', { name: 'Remove: Cy' }).click();
    await owner
      .getByRole('dialog', { name: 'Remove Cy?' })
      .getByRole('button', { name: 'Remove' })
      .click();
    await expect(owner.getByRole('button', { name: /^3 .*Cy/ })).toBeHidden();
    await expect(owner.getByRole('list').getByText('Cy')).toBeHidden();

    // A member leaves from the same settings button.
    await ben.reload();
    await ben.getByRole('button', { name: 'Crew settings' }).click();
    await ben
      .getByRole('dialog', { name: 'Crew settings' })
      .getByRole('button', { name: 'Leave the crew' })
      .click();
    await ben
      .getByRole('dialog', { name: 'Leave Friday Club?' })
      .getByRole('button', { name: 'Leave' })
      .click();
    await ben.waitForURL(/\/account$/);
    await expect(ben.getByRole('heading', { name: 'Your crews' })).toBeVisible();
    await expect(ben.getByRole('link', { name: /Friday Club/ })).toBeHidden();

    // Crown history starts empty.
    await owner.goto(`${crewUrl}/history`);
    await expect(
      owner.getByText('No crowns yet. The first crown match starts the history.'),
    ).toBeVisible();
  } finally {
    await db`delete from public.crews where owner_id = ${ownerId}`;
    await db.end();
  }
});
