// Phase 5 review: what share-link.spec.ts leaves out. The chosen extras show on the page, and a link ends
// by itself when its thing is made extra private or deleted.
import type { Page } from '@playwright/test';
import {
  addItem,
  button,
  expect,
  field,
  lit,
  newUser,
  radio,
  sql,
  syncUntil,
  test,
  text,
  vaultId,
  vaultRows,
} from '../helpers';

async function thing(page: Page, email: string, name: string) {
  await newUser(page, email);
  await addItem(page, { name, years: 2 });
  await syncUntil(page, async () => expect(vaultRows(email, 'items', 'name')).toBe(name));
}

/** From Item Detail: makes a link and returns its address. Leaves the item screen showing. */
async function makeLink(page: Page, extras: string[] = []) {
  await button(page, 'More').click();
  await button(page, /^Share by link/).click();
  for (const label of extras) await page.getByRole('switch', { name: label }).click();
  await radio(page, '30 days').click();
  await button(page, 'Make link').click();
  await expect(text(page, 'Your link is ready')).toBeVisible();
  const url = (await button(page, /^Copy: /).getAttribute('aria-label'))!.replace('Copy: ', '');
  await button(page, 'Close').last().click();
  await button(page, 'Back', true).click();
  return url;
}

test('price and serial show only when chosen, and deleting the thing ends the link', async ({
  newApp,
  account,
}) => {
  const email = account();
  const phone = await newApp();
  await thing(phone, email, 'Linked Purifier');
  sql(`update public.items set serial_no = 'SER-CHOSEN-7', price_paise = 5499000, notes = 'PRIVATE NOTE'
       where vault_id = ${lit(vaultId(email))}`);
  const url = await makeLink(phone, ['Price paid', 'Serial number']);

  const stranger = await newApp();
  await stranger.goto(url);
  await expect(stranger.getByRole('heading', { name: 'Linked Purifier' })).toBeVisible();
  const body = await stranger.locator('body').innerText();
  expect(body).toContain('SER-CHOSEN-7');
  expect(body).toContain('54,990');
  expect(body).not.toContain('PRIVATE NOTE');

  await button(phone, 'More').click();
  await button(phone, /^Delete item/).click();
  await button(phone, 'Delete', true).last().click();
  await syncUntil(phone, async () => expect(vaultRows(email, 'items', 'name')).toBe(''));
  await stranger.goto(url);
  await expect(stranger.getByRole('heading', { name: 'This link has ended' })).toBeVisible();
  await expect(stranger.getByText('SER-CHOSEN-7')).toHaveCount(0);
});

test('making a shared thing extra private ends its link', async ({ newApp, account }) => {
  const email = account();
  const phone = await newApp();
  await thing(phone, email, 'Linked Locker');
  const item = phone.url();
  const url = await makeLink(phone);
  const stranger = await newApp();
  await stranger.goto(url);
  await expect(stranger.getByRole('heading', { name: 'Linked Locker' })).toBeVisible();

  await phone.goto(item);
  await button(phone, 'More', true).click();
  await button(phone, /^Make extra private/).click();
  await button(phone, 'Set up', true).click();
  const lines = phone.getByText(/^[0-9A-HJKMNP-TV-Z]{4}\s+[0-9A-HJKMNP-TV-Z]{4}$/);
  await expect(lines).toHaveCount(3);
  const groups = (await lines.allTextContents()).join(' ').split(/\s+/);
  await phone.getByRole('checkbox', { name: 'I have written it down' }).click();
  await button(phone, 'Next', true).click();
  // On the web preview a fill straight after another can drop the first one's value: refill until both hold
  await expect(async () => {
    await field(phone, '3rd group').fill(groups[2]!);
    await field(phone, '5th group').fill(groups[4]!);
    await expect(field(phone, '3rd group')).toHaveValue(groups[2]!, { timeout: 1000 });
    await expect(field(phone, '5th group')).toHaveValue(groups[4]!, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await button(phone, 'Finish', true).click();
  await expect(text(phone, 'Linked Locker is extra private now.')).toBeVisible();
  await syncUntil(phone, async () =>
    expect(vaultRows(email, 'items', 'name')).toBe('Extra private'),
  );

  await stranger.goto(url);
  await expect(stranger.getByRole('heading', { name: 'This link has ended' })).toBeVisible();
  await expect(stranger.getByText('Linked Locker')).toHaveCount(0);
  await phone.goto(`${new URL(item).origin}/settings/shared-links`);
  await expect(text(phone, /^Ended /)).toBeVisible();
  await expect(button(phone, 'Stop', true)).toHaveCount(0);
});

test('offline, no link is made and the screen says to connect', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(/ERR_INTERNET_DISCONNECTED|Failed to fetch/);
  const email = account();
  const phone = await newApp();
  await thing(phone, email, 'Offline Linker');
  await button(phone, 'More').click();
  await button(phone, /^Share by link/).click();
  await expect(button(phone, 'Make link')).toBeVisible();
  await phone.context().setOffline(true);
  await button(phone, 'Make link').click();
  await expect(text(phone, 'Connect to the internet and try again.')).toBeVisible();
  await expect(text(phone, 'Your link is ready')).toHaveCount(0);
  const made = `select count(*) from public.share_links where vault_id = ${lit(vaultId(email))}`;
  expect(sql(made)).toBe('0');
  await phone.context().setOffline(false);
  await button(phone, 'Make link').click();
  await expect(text(phone, 'Your link is ready')).toBeVisible();
  expect(sql(made)).toBe('1');
});
