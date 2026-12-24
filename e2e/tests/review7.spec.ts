// Journeys asked for on 22 Dec 2026: an item's photo, the calendar's months, feedback written offline,
// and news written in the admin panel that people then see on Home.
import type { Locator, Page } from '@playwright/test';
import { setUpAndEnter } from '../admin';
import {
  addDays,
  addItem,
  addMenu,
  button,
  codesFor,
  expect,
  expectSql,
  field,
  forceSync,
  heading,
  lit,
  live,
  logIn,
  longDate,
  newUser,
  radio,
  signUp,
  sql,
  tab,
  test,
  TEST_NEWS,
  text,
  today,
  userId,
  vaultId,
  waitForTabs,
  ymd,
} from '../helpers';

/** A real picture of one colour, made by the browser so the test needs no fixture file */
async function picture(page: Page, colour: string) {
  const url = await page.evaluate((c) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d')!;
    g.fillStyle = c;
    g.fillRect(0, 0, 64, 64);
    return canvas.toDataURL('image/png');
  }, colour);
  return {
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(url.split(',')[1]!, 'base64'),
  };
}

async function choosePhoto(page: Page, open: 'Add photo' | 'Change photo', colour: string) {
  const file = await picture(page, colour);
  await button(page, open).first().click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Choose from this phone').click();
  await (await chooser).setFiles(file);
}

async function openEdit(page: Page) {
  await button(page, 'More', true).click();
  await button(page, /^Edit/).click();
}

/** The colours in the middle of the pictures on the screen */
const colours = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('img')]
      .filter((i) => !i.closest('[inert]') && i.complete && i.naturalWidth === 64)
      .map((i) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 64;
        const g = canvas.getContext('2d')!;
        g.drawImage(i, 0, 0);
        return [...g.getImageData(32, 32, 1, 1).data.slice(0, 3)].join();
      }),
  );
const RED = '255,0,0';
const BLUE = '0,0,255';

test('an item’s photo: added, changed, seen on another phone, removed', async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  await addMenu(a, /^Type it in/);
  await field(a, /What is it/).fill('Desk Fan');
  await field(a, /^Purchase date/).fill(ymd(today())); // needed
  await choosePhoto(a, 'Add photo', '#f00');
  await expect(button(a, 'Change photo').first()).toBeVisible();
  await button(a, 'Save', true).click();
  await expect(a).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await expect.poll(() => colours(a)).toContain(RED);

  await forceSync(a);
  const vault = lit(vaultId(email));
  // One living photo, in the storage, and the item points to it
  const kept = `select count(*) || ' ' || bool_and(d.kind = 'photo' and d.upload_state = 'uploaded'
      and i.cover_document_id = d.id)
    from public.documents d join public.items i on i.id = d.item_id
    where d.vault_id = ${vault} and d.deleted_at is null`;
  await expectSql(kept, '1 true');
  const first = sql(`select cover_document_id from public.items where vault_id = ${vault}`);

  await openEdit(a);
  await choosePhoto(a, 'Change photo', '#00f');
  await button(a, 'Save', true).click();
  await expect.poll(() => colours(a)).toContain(BLUE);
  await forceSync(a);
  await expectSql(
    `select (cover_document_id <> ${lit(first)})::text from public.items where vault_id = ${vault}`,
    'true',
  );
  await expectSql(kept, '1 true');

  // Another phone fetches it from the storage
  const b = await newApp();
  await logIn(b, email, await codesFor(email));
  // A new phone with a bill to fetch says so first (New phone - Bringing back your bills)
  await button(b, 'Go to Home').click();
  await tab(b, 'Items').click();
  await button(b, /^Desk Fan/).click();
  await expect.poll(() => colours(b), { timeout: 40_000 }).toContain(BLUE);
  expect(await colours(b)).not.toContain(RED);

  await openEdit(b);
  await button(b, 'Change photo').first().click();
  await button(b, 'Remove photo').click();
  await button(b, 'Save', true).click();
  await expect(button(b, 'Add photo').first()).toBeVisible();
  await forceSync(b);
  await expectSql(
    `select (cover_document_id is null)::text from public.items where vault_id = ${vault}`,
    'true',
  );
  await forceSync(a);
  await expect.poll(() => colours(a)).toEqual([]);
});

test('the calendar: months back and forth, over a new year, and the days in them', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await newUser(page, account());
  // A year's warranty that ends 40 days from now: next month or the one after
  const ends = addDays(today(), 40);
  const bought = addDays(new Date(ends.getFullYear() - 1, ends.getMonth(), ends.getDate()), 1);
  await addItem(page, { name: 'Mixer', years: 1, bought });
  const id = page.url().split('/').pop()!;
  await forceSync(page);
  const saved = `select ends_on from public.coverages where item_id = ${lit(id)}`;
  await expectSql(saved, /^\d{4}-\d\d-\d\d$/);
  const [y, m, d] = sql(saved).split('-').map(Number) as [number, number, number];
  const endDay = new Date(y, m - 1, d);
  const name = (month: Date) => month.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const month = (n: number) => new Date(today().getFullYear(), today().getMonth() + n, 1);

  await page.goto('/calendar');
  await expect(heading(page, name(month(0)))).toBeVisible();
  await expect(button(page, 'This month')).toHaveCount(0);
  const ahead = (y - today().getFullYear()) * 12 + (m - 1 - today().getMonth());
  for (let i = 1; i <= ahead; i++) {
    await button(page, 'Next month').click();
    await expect(heading(page, name(month(i)))).toBeVisible();
  }
  // The month opens on the first day with something due
  const day = longDate(endDay);
  const dueOn = (d: Date) => `Due on ${longDate(d).split(' ').slice(0, 2).join(' ')}`;
  await expect(heading(page, dueOn(endDay))).toBeVisible();
  const entry = button(page, /^Mixer warranty ends/);
  await expect(entry).toBeVisible();
  // Another day of it has nothing; the first one again has it
  const other = new Date(y, m - 1, d === 1 ? 2 : 1);
  await button(page, `${longDate(other)}, 0 due`, true).click();
  await expect(text(page, `Nothing due on ${longDate(other)}.`)).toBeVisible();
  await expect(entry).toHaveCount(0);
  await button(page, `${day}, 1 due`, true).click();
  await expect(entry).toBeVisible();

  // Straight back, then a whole year backwards
  await button(page, 'This month').click();
  await expect(heading(page, name(month(0)))).toBeVisible();
  await expect(heading(page, dueOn(today()))).toBeVisible();
  for (let i = 1; i <= 12; i++) await button(page, 'Previous month').click();
  await expect(heading(page, name(month(-12)))).toBeVisible();
  const days = new Date(month(-12).getFullYear(), month(-12).getMonth() + 1, 0).getDate();
  await expect(button(page, /, \d+ due$/)).toHaveCount(days);
});

test('feedback written offline waits, and goes once when the connection is back', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(/ERR_INTERNET_DISCONNECTED|Failed to fetch|Network/); // it is offline
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await button(page, 'Settings').click();
  await button(page, 'Send feedback').click();
  await page.context().setOffline(true);
  await radio(page, /Idea/).click();
  await field(page, /Your message/).fill('Written in the lift');
  await button(page, 'Send feedback', true).last().click();
  await expect(text(page, /You're offline\. We'll send it/)).toBeVisible();
  await expect(text(page, /Waiting to send/)).toBeVisible();
  const mine = `select string_agg(kind || '|' || message, ',') from public.feedback where user_id = ${lit(userId(email))}`;
  expect(sql(mine)).toBe('');

  await page.context().setOffline(false);
  await forceSync(page);
  await expectSql(mine, /^idea\|Written in the lift$/);
  await expect(text(page, /Waiting to send/)).toHaveCount(0);
  await expect(page.getByText(/· Sent$/).and(live(page))).toBeVisible();
  await forceSync(page);
  expect(sql(mine)).toBe('idea|Written in the lift'); // not a second time
});

test('news written in the admin panel shows on Home, until it is ended', async ({
  newApp,
  account,
}) => {
  const email = account();
  const mark = `${TEST_NEWS} ${crypto.randomUUID().slice(0, 8)}`;
  const phone = await newApp({ testNews: true });
  await newUser(phone, email);
  sql(`insert into public.admins (user_id) values (${lit(userId(email))})`);
  try {
    const panel = await newApp({ viewport: { width: 1440, height: 1024 } });
    await setUpAndEnter(panel, email);
    await panel.getByRole('link', { name: 'News on Home' }).click();
    await panel.getByLabel('Title, English').fill(`Backup is slow ${mark}`);
    await panel.getByLabel('Title, Hindi').fill(`बैकअप धीमा है ${mark}`);
    await panel.getByLabel('Text, English').fill('Your things are safe on your phone.');
    await panel.getByLabel('Text, Hindi').fill('आपकी चीज़ें फ़ोन पर सुरक्षित हैं।');
    await panel.getByRole('button', { name: 'Show it' }).click();
    const row = panel.getByRole('listitem').filter({ hasText: mark });
    await expect(row).toContainText('On Home now');

    // A phone looks again at most every half hour: one that just logged in looks at once
    const seen = await newApp({ testNews: true });
    await logIn(seen, email, await codesFor(email));
    await expect(heading(seen, `Backup is slow ${mark}`)).toBeVisible();
    await expect(text(seen, 'Your things are safe on your phone.')).toBeVisible();

    await row.getByRole('button', { name: 'End it now' }).click();
    await panel.getByRole('dialog').getByRole('button', { name: 'End it now' }).click();
    await expect(row).toContainText('Ended');
    const after = await newApp({ testNews: true });
    const asked = after.waitForResponse((r) => r.url().includes('/rest/v1/notices'), {
      timeout: 90_000,
    });
    await logIn(after, email, await codesFor(email));
    expect((await asked).ok()).toBe(true);
    await expect(heading(after, `Backup is slow ${mark}`)).toHaveCount(0);
  } finally {
    sql(`delete from public.notices where title_en like ${lit(`%${mark}`)}`);
  }
});

test('nothing runs off a small phone: pictures, long words, dates to come', async ({
  newApp,
  account,
}) => {
  const page = await newApp({ viewport: { width: 360, height: 740 } });
  await page.goto('/welcome');
  const inside = async (what: Locator) => {
    const box = (await what.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
    return box;
  };
  const drawing = page.getByRole('img').first();
  await expect(drawing).toBeVisible({ timeout: 60_000 });
  expect((await inside(drawing)).height).toBeLessThan(260);

  const email = account();
  await signUp(page, email);
  await field(page, 'Your name').fill('Asha Verma');
  await button(page, 'Continue').click();
  await button(page, 'Skip').click();
  await expect(page).toHaveURL(/onboarding\/own/);
  await button(page, 'Skip').click();
  await expect(page).toHaveURL(/onboarding\/notifications/);
  await expect(heading(page, /Get reminded/)).toBeInViewport();
  await button(page, 'Not now').click();
  await waitForTabs(page);

  await addMenu(page, /^Type it in/);
  await field(page, /What is it/).fill('Lamp');
  const room = 'R'.repeat(30);
  await field(page, /^Room/).fill(room);
  for (const label of ['Brand', 'Store', 'Purchase date', /^Price/])
    await inside(field(page, label));
  await field(page, 'Purchase date').fill('2099-12-31');
  await expect(field(page, 'Purchase date')).toHaveValue(ymd(today()));
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await page.goto('/items');
  await button(page, 'Filters', true).click();
  await inside(page.getByRole('checkbox', { name: room }).and(live(page)));

  // What didn't work doesn't get the green check
  await page.goto('/settings/app-lock');
  await page.getByRole('switch').first().and(live(page)).click();
  await expect(page.getByRole('alert').and(live(page))).toContainText(/screen lock/);
});
