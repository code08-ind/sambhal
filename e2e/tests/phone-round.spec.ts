// The phone-test round: needed fields, the name asked at sign-up, the free plan's meter, the search
// start screen, the photo viewer, a small phone, and the claim kit document.
import type { Page } from '@playwright/test';
import {
  addDays,
  addItem,
  addMenu,
  button,
  chooseSetting,
  expect,
  expectRows,
  expectSql,
  field,
  forceSync,
  heading,
  latestCode,
  lit,
  live,
  longDate,
  makeAccount,
  newUser,
  setPlan,
  signUp,
  SITE,
  skipOnboarding,
  sql,
  tab,
  test,
  text,
  today,
  userId,
  vaultId,
  vaultRows,
  ymd,
} from '../helpers';

const NAME_ERROR = 'Write what it is, like "LG Fridge"';
const DATE_ERROR = 'Pick the date you bought it';

test('a junk name or a missing date is refused with messages, then saved', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addMenu(page, /^Type it in/);
  await button(page, 'Save', true).click();
  await expect(text(page, NAME_ERROR)).toBeVisible();
  await expect(text(page, DATE_ERROR)).toBeVisible();

  // A real name alone is not enough
  await field(page, /What is it/).fill('LG Fridge');
  await button(page, 'Save', true).click();
  await expect(text(page, DATE_ERROR)).toBeVisible();
  await expect(page.getByText(NAME_ERROR).and(live(page))).toHaveCount(0);
  await expect(page).not.toHaveURL(/\/items\/[0-9a-f-]{36}$/);

  await field(page, /^Purchase date/).fill(ymd(today()));
  for (const junk of ['asdf', '1234', 'aaaa', '....', '   ']) {
    await field(page, /What is it/).fill(junk);
    await button(page, 'Save', true).click();
    await expect(text(page, NAME_ERROR), junk).toBeVisible();
    await expect(page, junk).not.toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  }

  await field(page, /What is it/).fill('LG Fridge');
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'LG Fridge');
});

test('the name typed at sign-up greets on Home and is stored on the server', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await signUp(page, email);
  await expect(page).toHaveURL(/onboarding\/name/);
  await expect(button(page, 'Skip')).toHaveCount(0);
  await skipOnboarding(page, true, 'Meera Iyer');
  await expect(heading(page, 'Namaste, Meera')).toBeVisible();
  await expect(button(page, /^Add your name/)).toHaveCount(0);
  await forceSync(page);
  await expectSql(
    `select display_name from public.profiles where id = ${lit(userId(email))}`,
    'Meera Iyer',
  );
});

const THINGS = [
  'LG Fridge',
  'Sony TV',
  'Voltas AC',
  'Bajaj Mixer',
  'Havells Fan',
  'Godrej Almirah',
  'Dell Laptop',
  'Titan Watch',
  'Philips Iron',
  'Prestige Cooker',
  'Kent Purifier',
];

test('six items: the meter fills at 5, the 6th is kept and marked not backed up', async ({
  newApp,
  account,
}) => {
  test.setTimeout(300_000);
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  for (const name of THINGS.slice(0, 5)) {
    await addItem(page, { name });
    await button(page, 'Back', true).click();
  }
  await tab(page, 'Items').click();
  await expect(text(page, '5 of 5 items')).toBeVisible();
  await expect(text(page, 'Backup is full. New items stay on this phone only.')).toBeVisible();

  await addItem(page, { name: THINGS[5]! });
  await expect(text(page, 'Saved on this phone only')).toBeVisible();
  await button(page, 'Not now').click();
  await button(page, 'Back', true).click();
  await tab(page, 'Items').click();
  await expect(text(page, '5 of 5 items')).toBeVisible();
  await expect(text(page, '1 item is on this phone only.')).toBeVisible();
  await forceSync(page);
  await expect(button(page, /^Godrej Almirah.*Not backed up/)).toBeVisible({ timeout: 40_000 });
  await expect
    .poll(() => vaultRows(email, 'items', 'name').split(',').length, { timeout: 40_000 })
    .toBe(5);
  expect(vaultRows(email, 'items', 'name')).not.toContain('Godrej Almirah');
});

test('search shows a start picture and title before anything is typed', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await newUser(page, account());
  await button(page, 'Search').click();
  await expect(text(page, 'Find anything you’ve saved')).toBeVisible();
  await expect(
    text(page, 'Search by name, brand, store, serial number or words on the bill.'),
  ).toBeVisible();
  const picture = page.locator('img[src*="search"]').and(live(page)).first();
  await expect(picture).toBeAttached();
  await expect
    .poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(0);
  await page.getByRole('textbox').and(live(page)).first().fill('zzz');
  await expect(text(page, 'Nothing found for "zzz"')).toBeVisible();
  await expect(page.getByText('Find anything you’ve saved').and(live(page))).toHaveCount(0);
});

/** A solid square, drawn by the browser so the test needs no fixture file */
const png = async (page: Page) =>
  Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 240;
      const g = c.getContext('2d')!;
      g.fillStyle = '#c33';
      g.fillRect(0, 0, 240, 240);
      return c.toDataURL('image/png').split(',')[1]!;
    }),
    'base64',
  );

test("tapping an item's photo opens it full screen, and it closes", async ({ newApp, account }) => {
  const page = await newApp();
  await newUser(page, account());
  await addMenu(page, /^Type it in/);
  await field(page, /What is it/).fill('Sony TV');
  await field(page, /^Purchase date/).fill(ymd(today()));
  await button(page, 'Add photo', true).first().click(); // the tile, or the button beside it
  const chooser = page.waitForEvent('filechooser');
  await button(page, /^Choose from this phone/).click();
  await (
    await chooser
  ).setFiles({ name: 'tv.png', mimeType: 'image/png', buffer: await png(page) });

  const full = page.getByRole('img', { name: 'Sony TV' });
  const openAndClose = async () => {
    await button(page, 'Open the photo').click();
    await expect(full.last()).toBeVisible();
    const box = (await full.last().boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(380);
    expect(box.height).toBeGreaterThanOrEqual(700);
    await page.getByRole('button', { name: 'Close', exact: true }).last().click();
    await expect(page.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0);
  };
  await openAndClose(); // on the form, before saving
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await openAndClose(); // on the item
});

// A small phone ----------------------------------------------------------------------------------

/**
 * Scrolls every list on the screen to its end, then reports what sticks out sideways and what is
 * still under the tab bar.
 */
async function fits(page: Page, label: string) {
  await page.waitForTimeout(1200); // entry movement
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>('*'))
      if (!el.closest('[inert]') && /(auto|scroll)/.test(getComputedStyle(el).overflowY))
        el.scrollTop = el.scrollHeight;
  });
  await page.waitForTimeout(500);
  const found = await page.evaluate(() => {
    const bar = [...document.querySelectorAll('[role="tablist"]')].find(
      (e) => !e.closest('[inert]'),
    )!;
    const barTop = bar.getBoundingClientRect().top;
    const width = document.documentElement.clientWidth;
    const sideways: string[] = [];
    const under: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement!;
      const words = n.textContent!.trim();
      if (!words || el.closest('[inert],[aria-hidden="true"],[role="tablist"]')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
      let scroller: Element | null = el;
      let inRow = false;
      let inList = false;
      for (; scroller; scroller = scroller.parentElement) {
        const s = getComputedStyle(scroller);
        if (/(auto|scroll)/.test(s.overflowX) && scroller.scrollWidth > scroller.clientWidth)
          inRow = true;
        if (/(auto|scroll)/.test(s.overflowY) && scroller.clientHeight > 300) inList = true;
      }
      if (!inRow && (r.right > width + 1 || r.left < -1))
        sideways.push(`${words} [${Math.round(r.left)} to ${Math.round(r.right)}]`);
      if (inList && r.bottom > barTop + 1 && r.top < window.innerHeight) under.push(words);
    }
    return {
      pageScrolls: document.documentElement.scrollWidth - width,
      sideways,
      under,
    };
  });
  expect({ screen: label, ...found }).toEqual({
    screen: label,
    pageScrolls: 0,
    sideways: [],
    under: [],
  });
}

test('on a 360x740 phone nothing overflows or hides behind the tab bar', async ({
  newApp,
  account,
}) => {
  test.setTimeout(240_000);
  const email = account();
  const page = await newApp({ viewport: { width: 360, height: 740 } });
  await newUser(page, email);
  setPlan(email, 'plus'); // more things than the free plan has
  // Enough things that every list scrolls, put on the server and synced down
  const vault = vaultId(email);
  for (const [i, name] of THINGS.slice(0, 8).entries())
    sql(`with i as (insert into public.items (vault_id, name, category, store_name, price_paise)
        values (${lit(vault)}, ${lit(`${name} with a rather long name`)}, 'appliance', 'Croma Electronics', 12345600)
        returning id, vault_id)
      insert into public.coverages (vault_id, item_id, kind, starts_on, ends_on)
      select vault_id, id, 'warranty', ${lit(ymd(addDays(today(), i - 700)))}, ${lit(ymd(addDays(today(), i + 2)))} from i`);
  await expect(async () => {
    await forceSync(page);
    await expect(button(page, /^Expiring soon: 8/)).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 60_000 });

  // Every screen is checked, so that one failure doesn't hide the others
  const problems: string[] = [];
  const check = (label: string) =>
    fits(page, label).catch((e: Error) => void problems.push(e.message));
  await check('Home');
  await tab(page, 'Items').click();
  await check('Items');
  await tab(page, 'Calendar').click();
  await check('Calendar');
  await tab(page, 'Family').click();
  await check('Family');
  await tab(page, 'Home').click();
  await page.waitForTimeout(1500); // the tab's slide: its buttons stay inert until it ends
  await chooseSetting(page, /^Mode/, 'Simple');
  await check('Simple Home');
  await tab(page, 'My things').click();
  await check('Simple My things');
  await tab(page, 'Help').click();
  await check('Help');
  expect(problems).toEqual([]);
});

async function webLogIn(page: Page, email: string) {
  const used = [await latestCode(email)]; // the one that made the account
  await page.waitForTimeout(1100); // the auth server sends one code a second to an address
  await page.goto(`${SITE}/app`);
  await page.locator('#email').fill(email);
  await page.locator('#email').press('Enter');
  await page.locator('#code').fill(await latestCode(email, used));
  await page.locator('#code').press('Enter');
  await expect(page.getByRole('searchbox')).toBeVisible();
}

// The claim kit document --------------------------------------------------------------------------

test("the app's claim kit document has the customer's name, product and warranty", async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await newUser(page, account());
  await addItem(page, { name: 'LG Washing Machine', years: 2 });
  await button(page, 'Claim warranty').click();
  await field(page, 'Describe in a few words').fill("Drum doesn't start");
  await button(page, 'Next').click();
  await button(page, 'Next').click();
  await expect(text(page, 'Claim kit ready')).toBeVisible();
  // The web preview "shares" the PDF by opening the page it would be printed from
  await page.evaluate(() => {
    window.open = (url) => {
      (window as unknown as { kit: string }).kit = String(url);
      return null;
    };
  });
  await button(page, 'Share PDF').click();
  const url = await page
    .waitForFunction(() => (window as unknown as { kit?: string }).kit)
    .then((h) => h.jsonValue());
  const html = decodeURIComponent(url!.slice(url!.indexOf(',') + 1));
  const ends = new Date(today().getFullYear() + 2, today().getMonth(), today().getDate() - 1);
  expect(html).toContain('Asha Verma');
  expect(html).toContain('LG Washing Machine');
  expect(html).toContain(longDate(ends));
  expect(html).toContain('Drum doesn');
});

test("the website's claim kit has the customer's name, product and warranty", async ({
  newApp,
  account,
}) => {
  const email = account();
  await makeAccount(email);
  sql(`update public.profiles set display_name = 'Asha Verma' where id = ${lit(userId(email))}`);
  const ends = addDays(today(), 700);
  sql(`with i as (insert into public.items (vault_id, name, category)
      values (${lit(vaultId(email))}, 'LG Washing Machine', 'appliance') returning id, vault_id)
    insert into public.coverages (vault_id, item_id, kind, starts_on, ends_on)
    select vault_id, id, 'warranty', ${lit(ymd(today()))}, ${lit(ymd(ends))} from i`);

  const page = await newApp({ viewport: { width: 1440, height: 900 } });
  await webLogIn(page, email);
  await page.getByRole('button', { name: 'LG Washing Machine' }).click();
  await page.getByRole('button', { name: 'Make a claim kit' }).click();
  const kit = page.getByRole('article');
  await expect(kit).toContainText('LG Washing Machine');
  await expect(kit).toContainText(longDate(ends));
  await expect.soft(kit).not.toContainText(/shareLink\.|claim\.|paper\./); // no raw keys
  await expect.soft(kit).toContainText('Asha Verma');
});

test('the website, like the app, refuses a junk name and a missing purchase date', async ({
  newApp,
  account,
}) => {
  const email = account();
  await makeAccount(email);
  const page = await newApp({ viewport: { width: 1440, height: 900 } });
  await webLogIn(page, email);
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.getByLabel(/What is it/).fill('asdf');
  await page.getByRole('button', { name: 'Save item' }).click();
  await expect(page.getByText(NAME_ERROR)).toBeVisible();
  await expect(page.getByText(/Pick the date|Enter a date/)).toBeVisible();
  expect(vaultRows(email, 'items', 'name')).toBe('');
});

test('a screen opened right after a tab is tapped leaves that tab where it was', async ({
  newApp,
  account,
}) => {
  const page = await newApp({ viewport: { width: 360, height: 740 } });
  await newUser(page, account());
  await tab(page, 'Items').click();
  await page.waitForTimeout(1500);
  await tab(page, 'Home').click();
  await button(page, 'Settings').click(); // while the tab is still sliding in
  await expect(heading(page, 'Settings')).toBeVisible();
  await button(page, 'Back', true).click();
  const greeting = heading(page, /^Namaste/);
  await expect(greeting).toBeVisible();
  await expect.poll(async () => (await greeting.boundingBox())?.x).toBe(16);
});
