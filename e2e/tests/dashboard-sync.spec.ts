// The web dashboard and the phone looking at the same things (FR-WEB-2 to 5, FR-SYNC)
import type { Page } from '@playwright/test';
import {
  addItem,
  button,
  expect,
  expectRows,
  expectSql,
  field,
  forceSync,
  latestCode,
  lit,
  longDate,
  makeAccount,
  newUser,
  SITE,
  sql,
  syncUntil,
  tab,
  test,
  text,
  twoYearPurchase,
  userId,
  vaultId,
  vaultRows,
  ymd,
} from '../helpers';

const desktop = { width: 1440, height: 900 };

/** Logs in to the dashboard. `used` are the codes the account has already had. */
async function webLogIn(page: Page, email: string, used: string[]) {
  await page.goto(`${SITE}/app`);
  // The auth server sends one code a second to an address: press again until the code box shows
  await expect(async () => {
    await page.locator('#email').fill(email);
    await page.locator('#email').press('Enter');
    await expect(page.locator('#code')).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  await page.locator('#code').fill(await latestCode(email, used));
  await page.locator('#code').press('Enter');
  await expect(page.getByRole('searchbox')).toBeVisible();
}

/** Opens an item on the phone from the Items tab, from another item's page. */
async function openOnPhone(page: Page, name: RegExp) {
  await button(page, 'Back', true).click();
  await openOnPhoneFromHome(page, name);
}

async function openOnPhoneFromHome(page: Page, name: RegExp) {
  await tab(page, 'Items').click();
  await syncUntil(page, () => expect(button(page, name)).toBeVisible({ timeout: 3_000 }));
  await button(page, name).click();
}

/** Syncs the phone until the server has exactly this one item. */
const onServer = (page: Page, email: string, name: string) =>
  syncUntil(page, async () => expect(vaultRows(email, 'items', 'name')).toBe(name));

async function editOnPhone(page: Page, changes: Record<string, string>) {
  await button(page, 'More').click();
  await button(page, /^Edit details/).click();
  for (const [label, value] of Object.entries(changes))
    await field(page, new RegExp(`^${label}`)).fill(value);
  await button(page, 'Save', true).click();
}

test('an item edited on the web reaches the phone, and the phone’s edit reaches the web', async ({
  newApp,
  account,
}) => {
  const email = account();
  const phone = await newApp();
  await newUser(phone, email);
  await addItem(phone, { name: 'Old Kettle', years: 1 });
  await onServer(phone, email, 'Old Kettle');

  const web = await newApp({ viewport: desktop });
  await webLogIn(web, email, [await latestCode(email)]);
  await web.getByRole('button', { name: 'Old Kettle' }).click();
  await web.getByRole('button', { name: 'Edit' }).click();
  await expect(web.getByLabel(/What is it/)).toBeVisible(); // the form is open
  await web.getByLabel(/What is it/).fill('Web Kettle');
  await web.getByLabel('Store').fill('Croma');
  await web.getByRole('button', { name: 'Save changes' }).click();
  await expect(web.getByRole('region', { name: 'Web Kettle' })).toContainText('Croma');

  // The phone gets it, and the warranty it already had is untouched
  await openOnPhone(phone, /^Web Kettle/);
  await expect(text(phone, 'Croma')).toBeVisible();
  await expect(text(phone, /Covered until/)).toBeVisible();

  // The phone edits, and the open dashboard shows it the next time the tab is looked at
  await editOnPhone(phone, { Name: 'Phone Kettle' });
  await forceSync(phone);
  await expectRows(email, 'items', 'name', 'Phone Kettle');
  await expect(async () => {
    await web.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(web.getByRole('region', { name: 'Phone Kettle' })).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
});

// The phone says which fields it changed, so the server keeps both people's changes; where both changed
// the same field, the later edit stays (docs/02_DB_DESIGN.md section 7).
test('edits on the web and on an offline phone are both kept, and the same field keeps the later one', async ({
  newApp,
  account,
  allowError,
}) => {
  // The browser reports the sync requests it blocked while offline
  allowError(/ERR_INTERNET_DISCONNECTED|Failed to fetch/);
  const email = account();
  const phone = await newApp();
  await newUser(phone, email);
  await addItem(phone, { name: 'Steam Iron' });
  await onServer(phone, email, 'Steam Iron');
  const web = await newApp({ viewport: desktop });
  await webLogIn(web, email, [await latestCode(email)]);
  await web.getByRole('button', { name: 'Steam Iron' }).click();

  await phone.context().setOffline(true);
  await editOnPhone(phone, { Name: 'Phone Iron', Store: 'Croma' });
  await button(phone, 'Back', true).click();
  await expect(text(phone, /^You are offline/)).toBeVisible();
  await expect(text(phone, /^Pending [1-9]/)).toBeVisible();

  // Later the web, which hasn't heard, changes one of the two fields
  await web.getByRole('button', { name: 'Edit' }).click();
  await expect(web.getByLabel(/What is it/)).toBeVisible(); // the form is open
  await web.getByLabel('Store').fill('Reliance Digital');
  await web.getByRole('button', { name: 'Save changes' }).click();
  await expect(web.getByRole('region', { name: 'Steam Iron' })).toContainText('Reliance Digital');
  await expectRows(email, 'items', "name || ' ' || store_name", 'Steam Iron Reliance Digital');

  await phone.context().setOffline(false);
  await syncUntil(phone, () =>
    expect(text(phone, /^You are offline/)).toBeHidden({ timeout: 2000 }),
  );
  await expectRows(email, 'items', "name || ' ' || store_name", 'Phone Iron Reliance Digital');
  await openOnPhoneFromHome(phone, /^Phone Iron/);
  await expect(text(phone, 'Reliance Digital')).toBeVisible();
});

test('a warranty added on the web shows on the phone, with the days left', async ({
  newApp,
  account,
}) => {
  const email = account();
  const phone = await newApp();
  await newUser(phone, email);
  await addItem(phone, { name: 'Bajaj Mixer' });
  await onServer(phone, email, 'Bajaj Mixer');

  const bought = twoYearPurchase(20);
  const web = await newApp({ viewport: desktop });
  await webLogIn(web, email, [await latestCode(email)]);
  await web.getByRole('button', { name: 'Bajaj Mixer' }).click();
  await web.getByRole('button', { name: 'Edit' }).click();
  await expect(web.getByLabel(/What is it/)).toBeVisible(); // the form is open
  await web.getByLabel('Purchase date').fill(ymd(bought.bought));
  await web.getByRole('button', { name: '2 years' }).click();
  await web.getByRole('button', { name: 'Save changes' }).click();
  await expect(web.getByRole('region', { name: 'Bajaj Mixer' })).toContainText(
    `Covered until ${longDate(bought.ends)}`,
  );
  await expectRows(email, 'coverages', 'ends_on', ymd(bought.ends));

  // The item screen the phone is on shows it, and Home lists it as ending soon
  await syncUntil(phone, () =>
    expect(
      button(phone, new RegExp(`^Warranty: 20 days left, until ${longDate(bought.ends)}`)),
    ).toBeVisible({ timeout: 3_000 }),
  );
  await button(phone, 'Back', true).click();
  await expect(text(phone, /Bajaj Mixer/)).toBeVisible();
});

test('an item deleted on the phone while its form is open on the web is not brought back by Save', async ({
  newApp,
  account,
}) => {
  const email = account();
  const phone = await newApp();
  await newUser(phone, email);
  await addItem(phone, { name: 'Table Fan' });
  await onServer(phone, email, 'Table Fan');
  const web = await newApp({ viewport: desktop });
  // No live updates: hearing of it in time, the page would close the form before Save
  await web.routeWebSocket(/\/realtime\//, () => undefined);
  await webLogIn(web, email, [await latestCode(email)]);
  await web.getByRole('button', { name: 'Table Fan' }).click();
  await web.getByRole('button', { name: 'Edit' }).click();
  await expect(web.getByLabel(/What is it/)).toBeVisible(); // the form is open
  await web.getByLabel('Store').fill('Amazon');

  await button(phone, 'More').click();
  await button(phone, /^Delete item/).click();
  await button(phone, 'Delete', true).last().click();
  await expect(tab(phone, 'Items')).toBeVisible();
  await forceSync(phone);
  await expectRows(email, 'items', 'name', '');

  await web.getByRole('button', { name: 'Save changes' }).click();
  // The refresh after the save finds the item gone and closes the form with this message
  await expect(web.getByText('This item was deleted on another device.')).toBeVisible();
  // The deleted item is not brought back
  expect(
    sql(`select count(*) from public.items where name = 'Table Fan' and store_name = 'Amazon'`),
  ).toBe('0');
  await expect(web.getByText('Nothing here yet')).toBeVisible();
});

test('a member removed from the family while the dashboard is open can’t save to it and loses its items', async ({
  newApp,
  account,
}) => {
  const [owner, member] = [account(), account()];
  await makeAccount(owner);
  await makeAccount(member);
  const family = sql(`with v as (insert into public.vaults (kind, name, owner_id)
      values ('family', 'Garg family', ${lit(userId(owner))}) returning id),
    m as (insert into public.vault_members (vault_id, user_id, role)
      select id, ${lit(userId(owner))}::uuid, 'owner'::public.member_role from v
      union all select id, ${lit(userId(member))}::uuid, 'member' from v)
    select id from v`);
  sql(`insert into public.items (vault_id, name, category) values
    (${lit(family)}, 'Family TV', 'electronics'), (${lit(vaultId(member))}, 'My Own Torch', 'other')`);

  const web = await newApp({ viewport: desktop });
  await webLogIn(web, member, [await latestCode(member)]);
  const rows = web.getByRole('table', { name: 'Items' }).getByRole('button');
  await expect(rows).toHaveText(['Family TV', 'My Own Torch']);
  await web.getByRole('button', { name: 'Family TV' }).click();
  await web.getByRole('button', { name: 'Edit' }).click();
  await expect(web.getByLabel(/What is it/)).toHaveValue('Family TV'); // the form is open
  await web.getByLabel('Store').fill('Croma');

  sql(
    `update public.vault_members set deleted_at = now() where vault_id = ${lit(family)} and user_id = ${lit(userId(member))}`,
  );
  await web.getByRole('button', { name: 'Save changes' }).click();
  // Nothing is saved, and the family's things leave the list at once (the save reads it again)
  await expect(rows).toHaveText(['My Own Torch']);
  await expectSql(
    `select count(*) from public.items where vault_id = ${lit(family)} and store_name = 'Croma'`,
    '0',
  );
  await expect(web.getByText('Family TV')).toHaveCount(0);
  await expect(web.getByLabel(/What is it/)).toHaveCount(0);
});

test('log in with an email that has no account, then with a wrong code', async ({
  newApp,
  account,
  allowError,
}) => {
  // The auth server's answers to the unknown email (422) and to the wrong code (403)
  allowError(/status of (422|403)/);
  const page = await newApp({ viewport: desktop });
  await page.goto(`${SITE}/app`);
  await page.locator('#email').fill('nobody-e2e@example.com');
  await page.locator('#email').press('Enter');
  await expect(page.getByText('There’s no account with this email.')).toBeVisible();
  await expect(page.locator('#code')).toHaveCount(0);

  const email = account();
  await makeAccount(email);
  const signUpCode = await latestCode(email);
  await expect(async () => {
    await page.locator('#email').fill(email);
    await page.locator('#email').press('Enter');
    await expect(page.locator('#code')).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  await page.locator('#code').fill('000000');
  await page.locator('#code').press('Enter');
  await expect(page.getByText('That code isn’t right, or it’s too old.')).toBeVisible();
  await expect(page.getByRole('searchbox')).toHaveCount(0);

  // The right one still works afterwards
  await page.locator('#code').fill(await latestCode(email, [signUpCode]));
  await page.locator('#code').press('Enter');
  await expect(page.getByRole('searchbox')).toBeVisible();
});

// Confirmed twice: the server answers a badly written address with "no account", so the form says
// "There's no account with this email." instead of "Check the email address."
test('log in with something that is not an email says to check the address', async ({ newApp }) => {
  const page = await newApp({ viewport: desktop });
  await page.goto(`${SITE}/app`);
  await page.locator('#email').fill('not an email');
  await page.locator('#email').press('Enter');
  await expect(page.getByText('Check the email address.')).toBeVisible();
});

test('changing the language keeps the form and what was typed', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  const page = await newApp({ viewport: desktop });
  await webLogIn(page, email, [await latestCode(email)]);
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.getByLabel(/What is it/).fill('Half-typed kettle');
  await page.getByRole('button', { name: '2 years' }).click();
  await page.getByRole('link', { name: 'हिंदी' }).click();
  await expect(page).toHaveURL(`${SITE}/hi/app?view=new`);
  await expect(page.locator('#f-name')).toHaveValue('Half-typed kettle');
  await expect(page.getByRole('button', { name: '2 साल' })).toHaveAttribute('aria-pressed', 'true');
  // Leaving the form inside the dashboard starts afresh
  await page.getByRole('button', { name: 'रद्द करें' }).click();
  await page.getByRole('button', { name: 'चीज़ जोड़ें' }).click();
  await expect(page.locator('#f-name')).toHaveValue('');
});
