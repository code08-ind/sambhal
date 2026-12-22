// The team's panel (apps/web /admin; 04_SYSTEM_DESIGN.md section 7a). The auth server must have
// authenticator codes on (supabase/config.jsonc): restart a local stack that is older than that.
import { createHmac } from 'node:crypto';
import type { Locator, Page } from '@playwright/test';
import { expect, latestCode, lit, makeAccount, SITE, sql, test, userId } from '../helpers';

const desktop = { width: 1440, height: 1024 };

/** The six digits an authenticator app shows for this key now (RFC 6238) */
function digits(key: string, at = Date.now()) {
  const bits = [...key.replace(/=+$/, '')]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  const secret = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const count = Buffer.alloc(8);
  count.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const mac = createHmac('sha1', secret).update(count).digest();
  const n = (mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, '0');
}

/** `used`: every code sent to this address before */
async function logIn(page: Page, email: string, used: string[] = []) {
  if (!used.length) used.push(await latestCode(email)); // the one that made the account
  await page.waitForTimeout(1100); // the auth server sends one code a second to an address
  await page.goto(`${SITE}/admin`);
  await page.locator('#email').fill(email);
  await page.locator('#email').press('Enter');
  used.push(await latestCode(email, used));
  await page.locator('#code').fill(used.at(-1)!);
  await page.locator('#code').press('Enter');
}
const code = (page: Page) => page.getByRole('textbox', { name: '6-digit code' });
const go = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('link', { name }).click();
// Next has an empty alert of its own on every page
const problem = (at: Page | Locator) => at.locator('p[role=alert]');
const saved = (page: Page) => expect(page.getByText('Saved', { exact: true })).toBeVisible();

test('somebody who is not on the team gets nowhere', async ({ newApp, account }) => {
  const email = account();
  const page = await makeAccount(email).then(() => newApp());
  await page.setViewportSize(desktop);
  await logIn(page, email);
  await expect(page.getByRole('heading', { name: 'This account isn’t on the team' })).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  expect(sql(`select count(*) from auth.mfa_factors where user_id = ${lit(userId(email))}`)).toBe(
    '0',
  );
});

test('the team: codes, then each screen', async ({ newApp, account, allowError }) => {
  allowError(/status of 4\d\d/); // the wrong code, and what the database refuses
  const email = account();
  const page = await makeAccount(email).then(() => newApp());
  await page.setViewportSize(desktop);
  sql(`insert into public.admins (user_id) values (${lit(userId(email))})`);
  const mark = crypto.randomUUID().slice(0, 8);
  const waiting = `wait-${mark}@example.com`;
  const message = `Scanner stays black ${mark}`;
  sql(`insert into public.waitlist (email, language) values (${lit(waiting)}, 'hi')`);
  sql(`insert into public.feedback (user_id, kind, message, reply_email, app_version, platform, language, screenshot_key)
    values (${lit(userId(email))}, 'bug', ${lit(message)}, ${lit(email)}, '1.0.3', 'android', 'en', 'feedback/x/y.png')`);
  sql('select public.record_metrics()');
  try {
    // The first time: the authenticator app is set up
    const used: string[] = [];
    await logIn(page, email, used);
    await expect(page.getByRole('img', { name: /QR code/ })).toBeVisible();
    const key = (await page.locator('code').textContent()) ?? '';
    await code(page).fill('000000');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(problem(page)).toContainText('That code isn’t right');
    await code(page).fill(digits(key));
    await page.getByRole('button', { name: 'Continue' }).click();

    // Overview
    await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Things kept' })).toBeVisible();
    await expect(page.getByText(/of 500 MB/)).toBeVisible();

    // Feedback: read, see the picture, write a note, finish it
    await go(page, 'Feedback');
    await page.getByRole('button', { name: message }).click();
    await page.route('**/functions/v1/feedback-screenshot*', (r) =>
      r.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: { url: `${SITE}/icon.png` },
      }),
    );
    await page.getByRole('button', { name: 'Open the screenshot' }).click();
    await expect(page.getByRole('img', { name: 'Open the screenshot' })).toBeVisible();
    await page.getByLabel('Note for the team').fill('Same as last week');
    await page.getByRole('button', { name: 'Save note' }).click();
    await saved(page);
    await page.getByRole('button', { name: 'Mark as done' }).click();
    await expect(page.getByRole('button', { name: message })).toHaveCount(0);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.getByRole('button', { name: message }).click();
    await expect(page.getByLabel('Note for the team')).toHaveValue('Same as last week');

    // Waitlist: download, remove
    await go(page, 'Waitlist');
    const file = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download list' }).click();
    expect((await file).suggestedFilename()).toMatch(/^waitlist-.*\.csv$/);
    await page.getByRole('button', { name: `Remove: ${waiting}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
    await expect(page.getByText(waiting)).toHaveCount(0);

    // App releases: refused, then saved after being asked. For iPhone, which these tests don't run.
    await go(page, 'App releases');
    const ios = page.getByRole('form', { name: 'iPhone' });
    await ios.getByLabel('Newest version').fill('0.0.2');
    await ios.getByLabel('Oldest version that still works').fill('0.0.3');
    await ios.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect(problem(ios)).toContainText('A version has three numbers');
    await ios.getByLabel('Oldest version that still works').fill('0.0.1');
    await ios.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    expect(sql("select count(*) from public.app_releases where latest_version = '0.0.2'")).toBe(
      '0',
    );
    await ios.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await saved(page);
    await expect(ios.getByText(/^Released/)).toBeVisible();

    // News: only for tomorrow, so that no other test sees it on Home
    await go(page, 'News on Home');
    await page.getByRole('button', { name: 'Show it' }).click();
    await expect(problem(page)).toContainText('both languages');
    await page.getByLabel('Title, English').fill(`Backup is slow ${mark}`);
    await page.getByLabel('Title, Hindi').fill(`बैकअप धीमा है ${mark}`);
    await page.getByLabel('Starts').fill('2099-01-01T10:00');
    await page.getByLabel('Ends', { exact: true }).fill('2098-01-01T10:00');
    await page.getByRole('button', { name: 'Show it' }).click();
    await expect(problem(page)).toContainText('must end after');
    await page.getByLabel('Ends', { exact: true }).fill('2099-01-02T10:00');
    await page.getByRole('button', { name: 'Show it' }).click();
    const news = page.getByRole('listitem').filter({ hasText: `Backup is slow ${mark}` });
    await expect(news).toContainText('Not started');
    await expect(news).toContainText('1 Jan 2099, 10:00 am');
    await news.getByRole('button', { name: 'End it now' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'End it now' }).click();
    await expect(news).toHaveCount(0);

    // Service numbers: added, checked, changed, deleted
    const brand = `Havells ${mark}`;
    await go(page, 'Service numbers');
    await page.getByRole('button', { name: 'Add a number' }).click();
    const form = page.getByRole('form');
    await form.getByLabel('Brand').fill(brand);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(problem(form)).toContainText('Check the fields');
    await form.getByLabel('Phone').fill('1800 000 0000');
    await form.getByRole('button', { name: 'Save' }).click();
    await saved(page);
    const row = page.getByRole('row').filter({ hasText: brand });
    await expect(row).toContainText('Not yet');
    await form.getByRole('button', { name: 'I checked it today' }).click();
    await expect(row).toHaveCount(0); // no longer one to check
    await page.getByRole('button', { name: /^Checked \d/ }).click();
    await expect(row).toBeVisible();
    await form.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await expect(row).toHaveCount(0);

    // Usual warranties
    await go(page, 'Usual warranties');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('textbox', { name: 'Brand', exact: true }).fill(brand);
    await page.getByRole('textbox', { name: 'Months' }).fill('999');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(problem(page)).toContainText('1 to 240');
    await page.getByRole('textbox', { name: 'Months' }).fill('24');
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('button', { name: new RegExp(`Edit: .*${brand}`) }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText(brand)).toHaveCount(0);

    // Activity has all of it, and Hindi is whole
    await go(page, 'Activity');
    await expect(page.getByText(`${email} · Logged in`).first()).toBeVisible();
    await expect(page.getByText(`Checked a service number · ${brand}`)).toBeVisible();
    await page.getByRole('button', { name: 'हिंदी' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'गतिविधि' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await page.getByRole('button', { name: 'English' }).click();

    // Taken off the team: out at the next question
    sql(`delete from public.admins where user_id = ${lit(userId(email))}`);
    await go(page, 'Waitlist');
    await expect(
      page.getByRole('heading', { name: 'This account isn’t on the team' }),
    ).toBeVisible();
    sql(`insert into public.admins (user_id) values (${lit(userId(email))})`);

    // The next time there is only a code to type
    await page.getByRole('button', { name: 'Use another account' }).click();
    await logIn(page, email, used);
    await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
    await expect(page.getByRole('img', { name: /QR code/ })).toHaveCount(0);
    // The same digits don't work twice, so those of the next half minute
    await code(page).fill(digits(key, Date.now() + 30_000));
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  } finally {
    sql(`delete from public.waitlist where email = ${lit(waiting)}`);
    sql(`delete from public.feedback where message = ${lit(message)}`);
    sql("delete from public.app_releases where platform = 'ios' and latest_version = '0.0.2'");
    sql(`delete from public.notices where title_en like ${lit(`%${mark}`)}`);
    sql(`delete from public.service_centres where brand like ${lit(`%${mark}`)}`);
    sql(`delete from public.warranty_defaults where brand like ${lit(`%${mark}`)}`);
  }
});
