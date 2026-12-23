// The web dashboard (apps/web /app; FR-WEB-2 to 5), served as site.spec.ts needs it (README.md)
import type { Page } from '@playwright/test';
import {
  addDays,
  expect,
  expectHindiOnly,
  expectRows,
  expectSql,
  latestCode,
  lit,
  longDate,
  makeAccount,
  SITE,
  sql,
  test,
  today,
  userId,
  vaultId,
  ymd,
} from '../helpers';

const desktop = { width: 1440, height: 900 };

async function logIn(page: Page, email: string, path = '/app') {
  const used = [await latestCode(email)]; // the one that made the account
  await page.waitForTimeout(1100); // the auth server sends one code a second to an address
  await page.goto(SITE + path);
  await page.locator('#email').fill(email);
  await page.locator('#email').press('Enter');
  await page.locator('#code').fill(await latestCode(email, used));
  await page.locator('#code').press('Enter');
  await expect(page.getByRole('searchbox')).toBeVisible();
}

/** An item with a warranty ending `left` days from today. Returns the item's id. */
function seed(vault: string, name: string, left: number, more: Record<string, string> = {}) {
  const row = { name, vault_id: vault, category: 'appliance', ...more };
  return sql(`with i as (insert into public.items (${Object.keys(row).join(',')})
      values (${Object.values(row).map(lit).join(',')}) returning id, vault_id),
    c as (insert into public.coverages (vault_id, item_id, kind, starts_on, ends_on)
      select vault_id, id, 'warranty', ${lit(ymd(addDays(today(), left - 730)))}, ${lit(ymd(addDays(today(), left)))} from i)
    select id from i`);
}

function family(owner: string, other: string, role: 'member' | 'viewer') {
  return sql(`with v as (insert into public.vaults (kind, name, owner_id)
      values ('family', 'Garg family', ${lit(userId(owner))}) returning id),
    m as (insert into public.vault_members (vault_id, user_id, role)
      select id, ${lit(userId(owner))}::uuid, 'owner'::public.member_role from v
      union all select id, ${lit(userId(other))}::uuid, ${lit(role)} from v)
    select id from v`);
}

test('log in, look, search, filter, edit, log out', async ({ newApp, account }) => {
  const email = account();
  const phone = await makeAccount(email);
  const vault = vaultId(email);
  const fridge = seed(vault, 'Samsung Fridge', 20, { store_name: 'Croma', room: 'Kitchen' });
  sql(`insert into public.service_events (vault_id, item_id, happened_on, summary, cost_paise, provider, under_warranty)
    values (${lit(vault)}, ${lit(fridge)}, current_date, 'Gas refilled', 180000, 'Samsung Care', true)`);
  seed(vault, 'LG Washing Machine', 700, { serial_no: '405KWXY01234' });
  seed(vault, 'Old Mixer', -5);
  seed(vault, 'Sold Sofa', 300, { status: 'sold', category: 'furniture' });

  const page = await newApp({ viewport: desktop });
  await logIn(page, email);
  const rows = page.getByRole('table', { name: 'Items' }).getByRole('button');
  await expect(rows).toHaveText(['Samsung Fridge', 'LG Washing Machine', 'Old Mixer']);
  await expect(page.getByText('3 items')).toBeVisible();
  await expect(page.getByRole('row', { name: /Samsung/ })).toContainText('20 days left');

  await page.getByRole('searchbox').fill('405kwxy lg');
  await expect(rows).toHaveText(['LG Washing Machine']);
  await page.getByRole('searchbox').fill('');
  await page.getByLabel('Status').selectOption('Expired');
  await expect(rows).toHaveText(['Old Mixer']);
  await page.getByLabel('Status').selectOption('All');

  await page.getByRole('button', { name: 'Samsung Fridge' }).press('Enter');
  const panel = page.getByRole('region', { name: 'Samsung Fridge' });
  await expect(panel).toContainText(`Covered until ${longDate(addDays(today(), 20))}`);
  await expect(panel.getByRole('heading', { name: 'Samsung Fridge' })).toBeFocused();

  await expect(panel.getByRole('listitem')).toContainText(/Gas refilled\s*₹1,800/);
  await expect(panel.getByRole('listitem')).toContainText('Samsung Care · Under warranty');

  // A reload keeps the log-in and what is open
  await page.reload();
  await expect(panel).toBeVisible();

  // The phone changes the room while the form is open; the form must not undo it
  await panel.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Price (₹)').fill('abc');
  sql(`update public.items set room = 'Hall' where id = ${lit(fridge)}`);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(/Enter the price in rupees/)).toBeVisible();
  await page.getByLabel('Price (₹)').fill('32,990.50');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(panel).toContainText('₹32,990.50');
  await expect(panel).toContainText('Hall');

  // Logging out here leaves the phone signed in
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.locator('#email')).toBeVisible();
  expect((await phone.auth.refreshSession()).error).toBeNull();
});

test('adds an item with a warranty, and asks about the same bill twice', async ({
  newApp,
  account,
}) => {
  const email = account();
  await makeAccount(email);
  const page = await newApp({ viewport: desktop });
  await logIn(page, email);
  await expect(page.getByText('Nothing here yet')).toBeVisible();

  const bought = addDays(today(), -10);
  const fillIn = async (name: string) => {
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel(/What is it/).fill(name);
    await page.getByLabel('Store').fill('Croma');
    await page.getByLabel('Purchase date').fill(ymd(bought));
    await page.getByLabel('Price (₹)').fill('3499');
  };
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.getByRole('button', { name: 'Save item' }).click();
  await expect(page.getByText('Write what it is, like "LG Fridge"')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();

  await fillIn('Havells Kettle');
  await expect(page.getByLabel('Category')).toHaveValue('appliance'); // from the name
  // Nothing is chosen until they choose (FR-ITEM-4)
  await page.getByRole('button', { name: 'Use 1 year' }).click();
  await expect(page.getByRole('button', { name: '1 year' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '2 years' }).click();
  await page.getByRole('button', { name: 'Save item' }).click();
  const ends = addDays(new Date(bought.getFullYear() + 2, bought.getMonth(), bought.getDate()), -1);
  await expect(page.getByRole('region', { name: 'Havells Kettle' })).toContainText(
    `Covered until ${longDate(ends)}`,
  );
  await expectRows(email, 'coverages', 'ends_on', ymd(ends));

  await fillIn('Kettle');
  await page.getByRole('button', { name: 'Save item' }).click();
  await expect(page.getByText(/Is this the same bill/)).toBeVisible();
  await expectRows(email, 'items', 'name', 'Havells Kettle');
  await page.getByRole('button', { name: 'Save anyway' }).click();
  await expect(page.getByRole('region', { name: 'Kettle', exact: true })).toBeVisible();
  await expectRows(email, 'items', 'name', 'Havells Kettle,Kettle');
});

test('a family viewer can look but not change; strangers see nothing', async ({
  newApp,
  account,
}) => {
  const [owner, viewer] = [account(), account()];
  await makeAccount(owner);
  await makeAccount(viewer);
  const vault = family(owner, viewer, 'viewer');
  const tv = seed(vault, 'Family TV', 200);
  const secret = seed(vaultId(owner), 'Owner’s own phone', 200);

  const page = await newApp({ viewport: desktop });
  await logIn(page, viewer);
  await page.getByRole('button', { name: 'Family TV' }).click();
  await expect(page.getByText(/can see this vault but not change it/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await expect(page.getByText('Owner’s own phone')).toHaveCount(0);
  await page.goto(`${SITE}/app?view=edit&item=${tv}`);
  await expect(page.getByRole('region', { name: 'Family TV' })).toBeVisible();
  await page.goto(`${SITE}/app?item=${secret}`);
  await expect(page.getByText('This item was deleted.')).toBeVisible();
  // The family vault isn't offered to someone who can't add to it
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByLabel(/What is it/)).toBeVisible();
  await expect(page.locator('#f-vault')).toHaveCount(0);

  // Made a member, they can
  sql(
    `update public.vault_members set role = 'member' where vault_id = ${lit(vault)} and user_id = ${lit(userId(viewer))}`,
  );
  await page.reload();
  await page.getByLabel(/What is it/).fill('Sofa');
  await page.getByLabel('Purchase date').fill(ymd(today()));
  await page.getByLabel('Vault').selectOption('Garg family');
  await page.getByRole('button', { name: 'Save item' }).click();
  await expect(page.getByRole('region', { name: 'Sofa' })).toBeVisible();
  await expectSql(
    `select string_agg(name, ',' order by name) from public.items where vault_id = ${lit(vault)}`,
    'Family TV,Sofa',
  );
});

test('an old date can be typed and kept, a wrong one is explained, Escape closes the panel', async ({
  newApp,
  account,
}) => {
  const email = account();
  await makeAccount(email);
  // The app takes any past date
  const radio = seed(vaultId(email), 'Old Radio', 200, { purchase_date: '1880-05-01' });
  const page = await newApp({ viewport: desktop });
  await logIn(page, email);
  await page.goto(`${SITE}/app?view=edit&item=${radio}`);
  await page.getByLabel(/What is it/).fill('Older Radio');
  await page.getByRole('button', { name: 'Save changes' }).click();
  const panel = page.getByRole('region', { name: 'Older Radio' });
  await expect(panel).toBeVisible();

  await panel.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Purchase date').fill('1850-06-01');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Enter a date from 1900 up to today.')).toBeVisible();
  await page.getByLabel('Purchase date').fill('1949-06-01');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectSql(
    `select purchase_date::text from public.items where id = ${lit(radio)}`,
    '1949-06-01',
  );
  await panel.getByRole('button', { name: 'Edit' }).focus();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

test('says so when the free plan is full', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  sql(
    `insert into public.items (vault_id, name) select ${lit(vaultId(email))}, 'Thing ' || n from generate_series(1, 10) n`,
  );
  const page = await newApp({ viewport: desktop });
  await logIn(page, email);
  await expect(page.getByText('10 items')).toBeVisible();
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.getByLabel(/What is it/).fill('One more');
  await page.getByLabel('Purchase date').fill(ymd(today()));
  await page.getByRole('button', { name: 'Save item' }).click();
  await expect(page.getByText(/backs up 10 items/)).toBeVisible();
  await expect(page.getByLabel(/What is it/)).toHaveValue('One more');
});

test('claim kit, in English and Hindi, ready to print', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  seed(vaultId(email), 'LG Washing Machine', 700, { serial_no: '405KWXY01234' });
  const page = await newApp({ viewport: desktop });
  await page.emulateMedia({ colorScheme: 'dark' });
  await logIn(page, email);
  await page.getByRole('button', { name: 'LG Washing Machine' }).click();
  await page.getByRole('button', { name: 'Make a claim kit' }).click();
  await page.getByLabel(/Describe in a few words/).fill('drum does not spin');
  const kit = page.getByRole('article');
  await expect(kit).toContainText('Hello LG Support');
  await expect(kit).toContainText('drum does not spin.');
  await expect(kit).toContainText(longDate(addDays(today(), 700)));
  await page.getByLabel('Message language').selectOption('हिंदी');
  await expect(kit).toContainText('405KWXY01234');
  await expect(kit).not.toContainText('Hello');

  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  await expect(kit).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save as PDF or print' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Dashboard' })).toBeHidden();
  expect(await kit.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 255, 255)');
  expect(await kit.evaluate((e) => getComputedStyle(e).color)).toBe('rgb(17, 18, 20)');
});

test('Hindi on a small phone: every screen fits and is translated', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  seed(vaultId(email), 'Samsung', 20, { store_name: 'Croma', room: 'रसोई' });
  const page = await newApp({ viewport: { width: 320, height: 700 } });
  // The claim's number ends with four characters of the item's id, like "9EFE"
  let reference = email;
  const check = async (label: string) => {
    await expectHindiOnly(page, [email, 'English', 'sambhal.roznio.com', reference], label, [
      'EN',
      'Play',
      'App',
      'Store',
      // The bill box, when the site is built with the storage
      'JPG',
      'PNG',
      'WebP',
    ]);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(wide, `${label} scrolls sideways`).toBe(0);
  };
  await page.goto(`${SITE}/hi/app`);
  await expect(page.locator('#email')).toBeVisible();
  await check('log in');
  await logIn(page, email, '/hi/app');
  await check('items');
  await page.getByRole('button', { name: 'Samsung' }).click();
  await expect(page.locator('#item-title')).toBeVisible();
  await check('item');
  const id = new URL(page.url()).searchParams.get('item');
  reference = id!.slice(-4).toUpperCase();
  for (const view of ['edit', 'claim', 'new', 'app']) {
    await page.goto(`${SITE}/hi/app?view=${view}&item=${id}`);
    // The claim kit's paper has a heading of its own: the page's comes first
    await expect(page.getByRole('heading', { level: 1 }).first()).not.toHaveClass(/sr-only/);
    await check(view);
  }
});
