// The dashboard's Calendar, Family and Settings, and the website's feedback page (apps/web)
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import {
  addDays,
  expect,
  expectHindiOnly,
  expectSql,
  latestCode,
  lit,
  makeAccount,
  SITE,
  sql,
  test,
  today,
  userId,
  vaultId,
  ymd,
  setPlan,
} from '../helpers';

const desktop = { width: 1440, height: 900 };

async function logIn(page: Page, email: string, path: string) {
  const used = [await latestCode(email)];
  await page.waitForTimeout(1100); // one code a second
  await page.goto(SITE + path);
  await page.locator('#email').fill(email);
  await page.locator('#email').press('Enter');
  await page.locator('#code').fill(await latestCode(email, used));
  await page.locator('#code').press('Enter');
  await expect(page.getByRole('navigation').getByRole('button').first()).toBeVisible();
}
const menu = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true });
const wide = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

function seed(vault: string, name: string, ends: string) {
  return sql(`with i as (insert into public.items (vault_id, name, category, store_name)
      values (${lit(vault)}, ${lit(name)}, 'appliance', 'Croma') returning id, vault_id),
    c as (insert into public.coverages (vault_id, item_id, kind, starts_on, ends_on)
      select vault_id, id, 'warranty', '2024-01-01', ${lit(ends)} from i)
    select id from i`);
}

test('the calendar shows what ends and what is due, and opens the thing', async ({
  newApp,
  account,
}) => {
  const email = account();
  await makeAccount(email);
  const vault = vaultId(email);
  seed(vault, 'Samsung Fridge', ymd(today()));
  seed(vault, 'LG Television', ymd(addDays(today(), 45)));
  const hidden = seed(vault, 'Sold Sofa', ymd(today()));
  sql(`update public.items set status = 'sold' where id = ${lit(hidden)}`);
  sql(`insert into public.renewals (vault_id, kind, title, due_on, repeat_unit, repeat_every, provider)
    values (${lit(vault)}, 'vehicle_insurance', 'Car insurance', ${lit(ymd(today()))}, 'year', 1, 'ACKO')`);

  const page = await newApp({ viewport: desktop });
  await logIn(page, email, '/app');
  await menu(page, 'Calendar').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible();
  await expect(page.getByText('2 items')).toBeVisible();
  await expect(page.getByText('Car insurance renewal')).toBeVisible();
  await expect(page.getByText('ACKO · every year')).toBeVisible();
  await expect(page.getByText('Sold Sofa')).toHaveCount(0);

  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: 'This month' }).click();
  await expect(page.getByText('2 items')).toBeVisible();

  // For Google Calendar and others: what is ahead, without what was sold
  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as a calendar file' }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe('sambhal.ics');
  const ics = readFileSync(await file.path(), 'utf8');
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  expect(ics).toContain('SUMMARY:LG Television warranty ends');
  expect(ics).toContain(`DTSTART;VALUE=DATE:${ymd(addDays(today(), 45)).replaceAll('-', '')}`);
  expect(ics).not.toContain('Sofa');

  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(2);
  await page.getByRole('button', { name: /LG Television warranty ends/ }).click();
  await expect(page.getByRole('region', { name: 'LG Television' })).toBeVisible();
});

test('the family: reminders, an invite and cancelling it; a member has no invites', async ({
  newApp,
  account,
}) => {
  const [amit, sunita] = [account(), account()];
  await Promise.all([makeAccount(amit), makeAccount(sunita)]);
  sql(`update public.profiles set display_name = 'Sunita Garg' where id = ${lit(userId(sunita))}`);
  const vault = sql(`with v as (insert into public.vaults (kind, name, owner_id)
      values ('family', 'Garg family', ${lit(userId(amit))}) returning id),
    m as (insert into public.vault_members (vault_id, user_id, role)
      select id, ${lit(userId(amit))}::uuid, 'owner'::public.member_role from v
      union all select id, ${lit(userId(sunita))}::uuid, 'member' from v)
    select id from v`);
  const page = await newApp({ viewport: desktop });
  await logIn(page, amit, '/app?view=family');
  await expect(page.getByRole('heading', { name: 'Garg family' })).toBeVisible();
  await page.getByRole('switch', { name: 'Sunita Garg gets reminders' }).click();
  await expectSql(
    `select gets_reminders from public.vault_members where vault_id = ${lit(vault)} and user_id = ${lit(userId(sunita))}`,
    'f',
  );
  await page.getByRole('radio', { name: /Viewer/ }).check();
  await page.getByRole('button', { name: 'Invite', exact: true }).click();
  await expect(page.getByText(/\/j\/[A-Z0-9]{5}-[A-Z0-9]{5}$/)).toBeVisible();
  await expectSql(`select role from public.vault_invites where vault_id = ${lit(vault)}`, 'viewer');
  await page.getByRole('button', { name: 'Cancel invite' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting invites' })).toHaveCount(0);
  await expectSql(`select count(*) from public.vault_invites where vault_id = ${lit(vault)}`, '0');

  const other = await newApp({ viewport: { width: 360, height: 800 } });
  await logIn(other, sunita, '/app?view=family');
  await expect(other.getByRole('heading', { name: 'Garg family' })).toBeVisible();
  await expect(other.getByRole('button', { name: 'Invite', exact: true })).toHaveCount(0);
  // Only their own switch
  await expect(other.getByRole('switch', { disabled: false })).toHaveCount(1);
  expect(await wide(other)).toBe(0);
});

test('the family: make a vault, rename it, change a role, hand it over, remove, leave', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(/status of 400/); // the server refusing an owner without the Family plan
  const [amit, sunita, ravi] = [account(), account(), account()];
  await Promise.all([amit, sunita, ravi].map((e) => makeAccount(e)));
  const named = (email: string, name: string) =>
    sql(`update public.profiles set display_name = ${lit(name)} where id = ${lit(userId(email))}`);
  named(amit, 'Amit Garg');
  named(sunita, 'Sunita Garg');
  named(ravi, 'Ravi Garg');

  const page = await newApp({ viewport: desktop });
  await logIn(page, amit, '/app?view=family');
  await expect(page.getByText('A family vault comes with the Family plan')).toBeVisible();
  await expect(page.getByLabel('Vault name')).toHaveCount(0);
  setPlan(amit, 'family');
  await page.reload();
  await expect(page.getByLabel('Vault name')).toHaveValue('Garg family');
  await page.getByLabel('Vault name').fill('1234');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByText('Give the vault a name.')).toBeVisible();
  await page.getByLabel('Vault name').fill('Garg home');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByText('Garg home is ready. Invite your family.')).toBeVisible();
  await page.getByRole('button', { name: 'Rename vault' }).click();
  await page.getByLabel('Vault name').fill('Garg parivar');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Garg parivar' })).toBeVisible();

  const vault = sql(
    `select id from public.vaults where kind = 'family' and owner_id = ${lit(userId(amit))}`,
  );
  sql(`insert into public.vault_members (vault_id, user_id, role)
    values (${lit(vault)}, ${lit(userId(sunita))}, 'member'), (${lit(vault)}, ${lit(userId(ravi))}, 'member')`);
  const role = (email: string) =>
    `select role from public.vault_members where vault_id = ${lit(vault)} and user_id = ${lit(userId(email))} and deleted_at is null`;
  await page.reload();
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.getByLabel('Role: Ravi Garg')).toBeVisible();
  expect(await wide(page)).toBe(0);
  await page.setViewportSize(desktop);
  await page.getByLabel('Role: Ravi Garg').selectOption('viewer');
  await expectSql(role(ravi), 'viewer');

  // The owner can't leave while others are here
  await page.getByRole('button', { name: 'Leave vault' }).click();
  await expect(page.getByRole('dialog')).toContainText('Choose a new owner first');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Remove from vault: Ravi Garg' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expectSql(role(ravi), 'viewer');
  await page.getByRole('button', { name: 'Remove from vault: Ravi Garg' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Ravi Garg was removed.')).toBeVisible();
  await expectSql(role(ravi), '');

  await page.getByLabel('Role: Sunita Garg').selectOption('owner');
  await expect(page.getByRole('dialog')).toContainText('Make Sunita Garg the owner?');
  await page.getByRole('dialog').getByRole('button', { name: 'Make owner' }).click();
  // The vault stays with somebody who has the plan
  await expect(page.getByText('The new owner needs the Family plan first.')).toBeVisible();
  await expectSql(role(sunita), 'member');
  setPlan(sunita, 'family');
  await page.getByLabel('Role: Sunita Garg').selectOption('owner');
  await page.getByRole('dialog').getByRole('button', { name: 'Make owner' }).click();
  await expectSql(role(sunita), 'owner');
  await expect(page.getByLabel('Role: Sunita Garg')).toHaveCount(0);

  await page.getByRole('button', { name: 'Leave vault' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
  await expect(page.getByText('You left Garg parivar.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Share bills with your family' })).toBeVisible();
  await expectSql(role(amit), '');
});

test('Continue with Google: goes there and comes back signed in', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  seed(vaultId(email), 'Samsung Fridge', '2030-05-01');
  const page = await newApp({ viewport: desktop });
  // The local server has no Google client: play its part, and Google's
  let sent: URL | null = null;
  await page.route('**/auth/v1/settings', (r) =>
    r.fulfill({
      json: { external: { google: true } },
      headers: { 'access-control-allow-origin': '*' },
    }),
  );
  await page.route('**/auth/v1/authorize?**', (r) => {
    sent = new URL(r.request().url());
    return r.fulfill({
      status: 302,
      headers: { location: `${sent.searchParams.get('redirect_to')}?code=made-up-code` },
    });
  });
  await page.goto(`${SITE}/app`);
  // A real session, for the answer to the code
  const used = [await latestCode(email)];
  await page.waitForTimeout(1100);
  await page.locator('#email').fill(email);
  const answer = page.waitForResponse((r) => r.url().includes('/auth/v1/verify'));
  await page.locator('#email').press('Enter');
  await page.locator('#code').fill(await latestCode(email, used));
  await page.locator('#code').press('Enter');
  const session = (await (await answer).json()) as object;
  // Loaded: a request still under way would go out without the login that is cleared next
  await expect(page.getByText('Samsung Fridge').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => sessionStorage.clear());
  let asked: { auth_code?: string; code_verifier?: string } = {};
  await page.route('**/auth/v1/token?grant_type=pkce', (r) => {
    asked = r.request().postDataJSON() as typeof asked;
    return r.fulfill({ json: session, headers: { 'access-control-allow-origin': '*' } });
  });

  await page.goto(`${SITE}/app`);
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByText('Samsung Fridge').first()).toBeVisible();
  expect(sent!.searchParams.get('provider')).toBe('google');
  expect(sent!.searchParams.get('code_challenge_method')?.toLowerCase()).toBe('s256');
  expect(asked.auth_code).toBe('made-up-code');
  expect(asked.code_verifier?.length).toBeGreaterThan(40);
  expect(page.url()).toBe(`${SITE}/app`);

  // The same through our own address, when the server is set up for it: /google passes the code on
  await page.evaluate(() => sessionStorage.clear());
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  let own: URL | null = null;
  let changed: { code?: string; verifier?: string } = {};
  let shown: { id_token?: string; nonce?: string } = {};
  await page.route('**/functions/v1/google-sign-in', (r) => {
    if (r.request().method() === 'POST') changed = r.request().postDataJSON() as typeof changed;
    return r.fulfill({
      headers: cors,
      json:
        r.request().method() === 'POST'
          ? { id_token: 'made-up-token' }
          : { client_id: 'made-up-client', redirect_uri: `${SITE}/google` },
    });
  });
  await page.route('https://accounts.google.com/**', (r) => {
    own = new URL(r.request().url());
    const back = new URLSearchParams({ state: own.searchParams.get('state')!, code: '4/made-up' });
    return r.fulfill({
      status: 302,
      headers: { location: `${own.searchParams.get('redirect_uri')}?${back}` },
    });
  });
  await page.route('**/auth/v1/token?grant_type=id_token', (r) => {
    shown = r.request().postDataJSON() as typeof shown;
    return r.fulfill({ json: session, headers: cors });
  });
  await page.goto(`${SITE}/app`);
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByText('Samsung Fridge').first()).toBeVisible();
  expect(page.url()).toBe(`${SITE}/app`);
  expect(changed.code).toBe('4/made-up');
  const sha = (words: string, as: 'hex' | 'base64url') =>
    createHash('sha256').update(words).digest(as);
  expect(own!.searchParams.get('code_challenge')).toBe(sha(changed.verifier!, 'base64url'));
  expect(shown.id_token).toBe('made-up-token');
  expect(own!.searchParams.get('nonce')).toBe(sha(shown.nonce!, 'hex'));

  // Cancelled at Google: back at the form, with nothing to worry about
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${SITE}/app?error=access_denied&error_description=x`);
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(page.getByText('Google sign-in didn’t work')).toHaveCount(0);
  await page.goto(`${SITE}/app?error=server_error&error_code=unexpected_failure`);
  await expect(page.getByText('Google sign-in didn’t work')).toBeVisible();
});

test('settings: the name, a consent and the spreadsheet', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  seed(vaultId(email), 'Samsung Fridge', '2030-05-01');
  const page = await newApp({ viewport: desktop });
  await logIn(page, email, '/app?view=settings');
  await expect(page.getByText('1 of 5')).toBeVisible();

  await page.getByLabel('Your name').fill('  ');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Write your name.')).toBeVisible();
  await page.getByLabel('Your name').fill('Amit Garg');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Name saved.')).toBeVisible();
  await expectSql(
    `select display_name from public.profiles where id = ${lit(userId(email))}`,
    'Amit Garg',
  );

  const ai = page.getByRole('switch', { name: 'AI reading' });
  await expect(ai).toHaveAttribute('aria-checked', 'false');
  await ai.click();
  await expect(ai).toHaveAttribute('aria-checked', 'true');
  await expectSql(
    `select granted from public.consents where user_id = ${lit(userId(email))} and purpose = 'ai_processing'`,
    't',
  );

  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download spreadsheet' }).click();
  const csv = readFileSync(await (await file).path(), 'utf8');
  expect(csv).toContain('item,Samsung Fridge,appliance');
  expect(csv).toContain('warranty,2024-01-01,2030-05-01');
});

test('the new pages in Hindi on a small phone', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  const page = await newApp({ viewport: { width: 320, height: 700 } });
  await logIn(page, email, '/hi/app?view=calendar');
  for (const view of ['calendar', 'family', 'settings']) {
    await page.evaluate((v) => {
      history.pushState(null, '', `?view=${v}`);
    }, view);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expectHindiOnly(page, [email, email.split('@')[0] ?? ''], view, [
      'EN',
      'English', // the language switch
      'AI',
      'WhatsApp',
    ]);
    expect(await wide(page), view).toBe(0);
  }
});

test('feedback from anybody is kept, with what is needed to look into it', async ({ newApp }) => {
  const page = await newApp({ viewport: { width: 360, height: 800 } });
  await page.goto(`${SITE}/support`);
  await page.getByRole('contentinfo').getByRole('link', { name: 'Send feedback' }).click();
  await expect(page).toHaveURL(`${SITE}/feedback`);
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByText('Write a few words')).toBeVisible();

  const words = `The scan stops ${crypto.randomUUID()}`;
  await page.getByLabel('Your message').fill(words);
  await page.getByLabel('Your phone (optional)').fill('Realme Neo');
  await page.getByLabel(/Reply email/).fill('nonsense');
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByText('This email looks wrong')).toBeVisible();
  await page.getByLabel(/Reply email/).fill('amit@example.com');
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expectSql(
    `select kind || '/' || reply_email || '/' || device_model || '/' || coalesce(platform, 'app') || '/' || (user_id is null)
      from public.feedback where message = ${lit(words)}`,
    'bug/amit@example.com/Realme Neo/app/true',
  );

  await page.getByRole('button', { name: 'Send another' }).click();
  await page.getByText('On the website', { exact: true }).click();
  await page.getByText('Idea', { exact: true }).click();
  const pick = page.getByLabel('Add a screenshot');
  await pick.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(page.getByText('Choose a JPG, PNG or WebP picture.')).toBeVisible();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  await pick.setInputFiles({ name: 'home page.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByAltText('Your screenshot')).toBeVisible();
  await expect(page.getByText('Choose a JPG, PNG or WebP picture.')).toHaveCount(0);
  const stored = page.waitForResponse((r) => r.request().method() === 'PUT');
  await page.getByLabel('Your message').fill(`${words} idea`);
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  expect((await stored).ok()).toBe(true);
  await expect(page.getByText('the screenshot didn’t go through')).toHaveCount(0);
  await expectSql(
    `select kind || '/' || platform || '/' || (screenshot_key like 'feedback/web/%') from public.feedback where message = ${lit(`${words} idea`)}`,
    'idea/web/true',
  );
  sql(`delete from public.feedback where message like ${lit(`${words}%`)}`);
});
