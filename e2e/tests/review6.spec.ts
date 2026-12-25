// Phase 6 review: journeys that had no test. News from the team on Home, Export my data, the Filters
// sheet, coverages and files changed on one phone and seen on another, reminder timing, and the
// screens of those in Hindi.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import {
  addDays,
  addItem,
  addMenu,
  button,
  chooseSetting,
  expect,
  expectHindiOnly,
  expectSql,
  field,
  forceSync,
  heading,
  latestCode,
  lit,
  live,
  logIn,
  longDate,
  newUser,
  radio,
  samplePdf,
  SITE,
  sql,
  syncUntil,
  tab,
  test,
  text,
  today,
  userId,
  vaultId,
  vaultRows,
  ymd,
} from '../helpers';

const years = (n: number) => new Date(today().getFullYear() - n, today().getMonth(), 15);

/** Types in an item with its category, room and price through the form */
async function addThing(
  page: Page,
  o: { name: string; category: string; price: string; bought: Date; room?: string; years?: 1 | 2 },
) {
  await addMenu(page, /^Type it in/);
  await field(page, /What is it/).fill(o.name);
  await radio(page, o.category, true).click();
  await field(page, 'Purchase date').fill(ymd(o.bought));
  await field(page, /^Price/).fill(o.price);
  if (o.room) await field(page, /^Room/).fill(o.room);
  if (o.years) await radio(page, `${o.years} year${o.years > 1 ? 's' : ''}`).click();
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await button(page, 'Back', true).click();
  await expect(page).toHaveURL(/\/home/);
}

/** Item names on the Items tab, top to bottom */
const listed = async (page: Page, names: string[]) => {
  const at: { name: string; y: number }[] = [];
  for (const name of names) {
    const card = button(page, new RegExp(`^${name},`));
    if (await card.count()) at.push({ name, y: (await card.boundingBox())!.y });
  }
  return at.sort((a, b) => a.y - b.y).map((c) => c.name);
};

test('news from the team: a problem first, OK is remembered, Hindi, and nothing that is over', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  const mark = crypto.randomUUID().slice(0, 8);
  const later = new Date(Date.now() + 86_400_000).toISOString();
  const notice = (kind: string, en: string, hi: string, extra: object = {}) => ({
    id: crypto.randomUUID(),
    kind,
    title_en: en,
    title_hi: hi,
    body_en: `${en}, in full`,
    body_hi: 'पूरी बात',
    page: null,
    ends_at: later,
    ...extra,
  });
  // A real row would be on the Home of every test running now, so this phone gets its own answer
  await page.route('**/rest/v1/notices*', (route) => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    return route.fulfill({
      headers,
      json: [
        notice('news', 'New in this version', 'इस वर्शन में नया'),
        notice('policy', 'Our privacy policy changes', 'गोपनीयता नीति बदल रही है', {
          page: 'privacy',
        }),
        notice('problem', 'Backup is slow today', 'आज बैकअप धीमा है'),
        notice('problem', 'Yesterday’s outage', 'कल की दिक्कत', {
          ends_at: new Date(Date.now() - 60_000).toISOString(),
        }),
      ],
    });
  });

  // And the server itself hands out only what has started and isn't over. Nothing is committed.
  const seen = sql(`begin;
    insert into public.notices (kind, title_en, title_hi, starts_at, ends_at) values
      ('news', ${lit(`now ${mark}`)}, 'क', now() - interval '1 hour', now() + interval '1 hour'),
      ('news', ${lit(`later ${mark}`)}, 'क', now() + interval '1 hour', now() + interval '2 hours'),
      ('news', ${lit(`over ${mark}`)}, 'क', now() - interval '2 hours', now() - interval '1 hour');
    set local role anon;
    select title_en from public.notices where title_en like ${lit(`%${mark}`)};
    rollback;`);
  expect(seen).toContain(`now ${mark}`);
  expect(seen).not.toContain(`later ${mark}`);
  expect(seen).not.toContain(`over ${mark}`);

  await newUser(page, email);
  await expect(heading(page, 'Backup is slow today')).toBeVisible();
  await expect(text(page, 'Backup is slow today, in full')).toBeVisible();
  // One at a time, and a problem has no page to read
  await expect(heading(page, 'Our privacy policy changes')).toHaveCount(0);
  await expect(button(page, 'Read more')).toHaveCount(0);
  await button(page, 'OK', true).click();

  await expect(heading(page, 'Our privacy policy changes')).toBeVisible();
  await chooseSetting(page, /^Language/, 'हिंदी');
  await expect(heading(page, 'गोपनीयता नीति बदल रही है')).toBeVisible();
  const popup = page.waitForEvent('popup');
  await button(page, 'और पढ़ें', true).click();
  const site = await popup;
  await expect(site).toHaveURL(`${SITE}/hi/privacy?from=app`);
  await site.close();
  await button(page, 'ठीक है', true).click();

  await expect(heading(page, 'इस वर्शन में नया')).toBeVisible();
  await button(page, 'ठीक है', true).click();
  await expect(button(page, 'ठीक है', true)).toHaveCount(0);

  // What was read stays read, and what is over was never shown
  await page.reload();
  await expect(button(page, /^नया बिल जोड़ें/)).toBeVisible({ timeout: 60_000 });
  await expect(button(page, 'ठीक है', true)).toHaveCount(0);
  await expect(text(page, 'कल की दिक्कत')).toHaveCount(0);
});

test('export: the spreadsheet and the full backup hold what was saved, and archived things only when asked', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);

  // First, while Home is still empty and offers it
  await button(page, /^Add a renewal/).click();
  await field(page, 'Name').fill('Scooter insurance');
  await field(page, 'Next due date').fill(ymd(addDays(today(), 40)));
  await button(page, 'Save renewal').click();
  await expect(text(page, /Due in 40 days/)).toBeVisible();

  // Saving shows the renewal; back to Home for the rest
  await button(page, 'Back', true).click();
  await expect(page).toHaveURL(/\/home/);

  // A name that a spreadsheet would run as a formula, and one with a comma and quotes
  await addThing(page, {
    name: '=2+3 Kettle',
    category: 'Appliances',
    price: '1,499',
    bought: today(),
    years: 1,
  });
  await addThing(page, {
    name: 'Old "Sony" TV, 32 inch',
    category: 'Electronics',
    price: '20000',
    bought: years(3),
  });
  await tab(page, 'Items').click();
  await button(page, /^Old "Sony" TV/).click();
  await button(page, 'More').click();
  await button(page, /^Archive/).click();
  await expect(text(page, /^Archived on/)).toBeVisible();
  await button(page, 'Back', true).click();
  await tab(page, 'Home').click();

  const bill = samplePdf('Croma Invoice 7781');
  await button(page, /^Add new bill/).click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, /^Upload/).click();
  await (await chooser).setFiles({ name: 'bill.pdf', mimeType: 'application/pdf', buffer: bill });
  await field(page, 'Item name').fill('Croma Microwave');
  await field(page, /^Purchase date/).fill(ymd(today())); // needed, and not on the bill
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await button(page, 'Back', true).click();

  // Cancel and Back are the browser's "back": land before loading another page
  await expect(page).toHaveURL(/\/home/);
  await page.goto('/settings/export');
  const exportAs = async (format: RegExp) => {
    await radio(page, format).click();
    const download = page.waitForEvent('download');
    await button(page, 'Export', true).click();
    const file = await download;
    return { name: file.suggestedFilename(), path: await file.path() };
  };

  const csv = await exportAs(/^CSV spreadsheet/);
  expect(csv.name).toBe(`Sambhal export ${ymd(today())}.csv`);
  const sheet = readFileSync(csv.path, 'utf8');
  expect(sheet.startsWith('\uFEFFtype,name,')).toBe(true);
  const row = (name: string) => sheet.split('\r\n').find((l) => l.includes(name));
  expect(row('Kettle')).toMatch(/^item,'=2\+3 Kettle,appliance,/);
  expect(row('Kettle')).toContain(`,${ymd(today())},1499.00,`);
  expect(row('Kettle')).toContain(',warranty,');
  expect(row('Croma Microwave')).toMatch(/^item,Croma Microwave,/);
  expect(row('Scooter insurance')).toContain(ymd(addDays(today(), 40)));
  expect(sheet).not.toContain('Sony');

  await page.getByRole('switch', { name: 'Include archived items' }).click();
  const zip = await exportAs(/^Full backup/);
  expect(zip.name).toBe(`Sambhal export ${ymd(today())}.zip`);
  // A real archive (unzip checks every file's checksum), with the spreadsheet and the bill in it
  execFileSync('unzip', ['-tqq', zip.path]);
  const names = execFileSync('unzip', ['-Z1', zip.path], { encoding: 'utf8' }).trim().split('\n');
  expect(names).toHaveLength(2);
  const inside = (name: string) => execFileSync('unzip', ['-p', zip.path, name]);
  const table = inside(names.find((n) => n.endsWith('.csv'))!).toString('utf8');
  expect(table).toContain('"Old ""Sony"" TV, 32 inch"');
  expect(table).toMatch(/Sony.*,archived,/);
  expect(inside(names.find((n) => !n.endsWith('.csv'))!).equals(bill)).toBe(true);
});

test('filters: status, category, room and price order, and a way back when nothing matches', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  const names = ['Godrej Fridge', 'Nokia Phone', 'Teak Sofa'];
  await addThing(page, {
    name: names[0]!,
    category: 'Appliances',
    price: '30000',
    bought: today(),
    room: 'Kitchen',
    years: 2,
  });
  // Ends in about ten days
  const soon = addDays(
    new Date(today().getFullYear() - 1, today().getMonth(), today().getDate()),
    11,
  );
  await addThing(page, {
    name: names[1]!,
    category: 'Gadgets',
    price: '15000',
    bought: soon,
    room: 'Bedroom',
    years: 1,
  });
  await addThing(page, {
    name: names[2]!,
    category: 'Furniture',
    price: '50000',
    bought: years(3),
    years: 1,
  });
  await tab(page, 'Items').click();
  await expect(button(page, /^Teak Sofa,/)).toBeVisible();

  await radio(page, 'Expiring', true).click();
  await expect.poll(() => listed(page, names)).toEqual(['Nokia Phone']);
  await radio(page, 'Expired', true).click();
  await expect.poll(() => listed(page, names)).toEqual(['Teak Sofa']);
  await radio(page, 'All', true).click();

  const chip = (name: string) => page.getByRole('checkbox', { name, exact: true }).and(live(page));
  // A category and a room, with the count on the button before it is pressed
  await button(page, /^Filters/).click();
  await chip('Gadgets').click();
  await expect(button(page, 'Show 1 item', true)).toBeVisible();
  await chip('Appliances').click();
  await expect(button(page, 'Show 2 items')).toBeVisible();
  await chip('Kitchen').click();
  await button(page, 'Show 1 item', true).click();
  await expect(button(page, 'Reset', true)).toHaveCount(0);
  await expect.poll(() => listed(page, names)).toEqual(['Godrej Fridge']);
  await expect(button(page, 'Filters, 3')).toBeVisible();

  // Nothing is both a fridge in the kitchen and expired
  await radio(page, 'Expired', true).click();
  await expect(text(page, 'No items match these filters')).toBeVisible();
  await button(page, 'Clear filters').click();
  await expect.poll(async () => (await listed(page, names)).length).toBe(3);
  await expect(button(page, 'Filters', true)).toBeVisible();

  // Dearest first, in one list whatever the room
  await button(page, /^Filters/).click();
  await radio(page, 'Price', true).click();
  await button(page, 'Show 3 items').click();
  await expect
    .poll(() => listed(page, names))
    .toEqual(['Teak Sofa', 'Godrej Fridge', 'Nokia Phone']);

  // Reset inside the sheet clears the draft, and closing without "Show" changes nothing
  await button(page, /^Filters/).click();
  await chip('Furniture').click();
  await button(page, 'Reset', true).click();
  await expect(button(page, 'Show 3 items')).toBeVisible();
  await chip('Furniture').click();
  await button(page, 'Close', true)
    .last()
    .click({ position: { x: 10, y: 10 } });
  await expect(button(page, 'Reset', true)).toHaveCount(0);
  await expect.poll(async () => (await listed(page, names)).length).toBe(3);
});

test('a part warranty and a return window, then a deleted coverage and file, reach a second phone', async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  await button(a, /^Add new bill/).click();
  const chooser = a.waitForEvent('filechooser');
  await button(a, /^Upload/).click();
  await (
    await chooser
  ).setFiles({ name: 'bill.pdf', mimeType: 'application/pdf', buffer: samplePdf('LG 5521') });
  await field(a, 'Item name').fill('LG Washer');
  await field(a, 'Purchase date').fill(ymd(today()));
  await radio(a, '2 years').click();
  await button(a, 'Save', true).click();
  await expect(a).toHaveURL(/\/items\/[0-9a-f-]{36}$/);

  const add = async (kind: string, fill: () => Promise<void>) => {
    await button(a, 'More').click();
    // The sheet's row, once it has come up: the screen under it has a button of the same name
    await expect(button(a, /^Mark as sold/)).toBeVisible();
    await button(a, /^Add coverage/)
      .last()
      .click();
    await radio(a, kind, true).click();
    await fill();
    await button(a, 'Save coverage').click();
    await expect(heading(a, 'LG Washer').first()).toBeVisible();
  };
  await add('Part warranty', async () => {
    await button(a, 'Save coverage').click();
    await expect(text(a, 'Enter which part is covered')).toBeVisible();
    await field(a, 'Part name').fill('Motor');
    await radio(a, '10 yr', true).click();
  });
  const closes = addDays(today(), 10);
  await add('Return window', async () => {
    await radio(a, '10 days', true).click();
    await expect(text(a, `Return closes ${longDate(closes)} · 10 days left`)).toBeVisible();
  });
  // The longer part warranty doesn't become the headline: the item's own warranty does
  await expect(button(a, /^Warranty: \d+ days left/)).toBeVisible();

  const kinds = () =>
    vaultRows(email, 'coverages', "kind || ':' || coalesce(part_name, '') || ':' || ends_on");
  await syncUntil(a, async () => {
    expect(kinds()).toContain('part_warranty:Motor:');
    expect(kinds()).toContain(`return_window::${ymd(closes)}`);
    expect(vaultRows(email, 'documents', 'mime_type')).toBe('application/pdf');
  });

  const b = await newApp();
  await logIn(b, email, [await latestCode(email)]);
  // With a bill in the account, a new phone first says what it brought back
  await button(b, 'Go to Home').click();
  await tab(b, 'Items').click();
  await syncUntil(b, () => expect(button(b, /^LG Washer,/)).toBeVisible({ timeout: 3000 }));
  await button(b, /^LG Washer,/).click();
  await expect(button(b, /^Return window/)).toBeVisible();
  await expect(button(b, /Motor/)).toBeVisible();
  await expect(button(b, /^Invoice · PDF/)).toBeVisible();

  // The first phone deletes the return window, calls the bill a warranty card, then deletes it
  await button(a, /^Return window/).click();
  await button(a, 'Delete coverage').click();
  await expect(button(a, /^Return window/)).toHaveCount(0);
  await button(a, /^Change or delete Invoice/).click();
  await radio(a, 'Warranty card', true).click();
  await expect(button(a, /^Warranty card · PDF/)).toBeVisible();
  await syncUntil(a, async () => {
    expect(kinds()).not.toContain('return_window');
    expect(vaultRows(email, 'documents', 'kind')).toBe('warranty_card');
  });
  await syncUntil(b, async () => {
    await expect(button(b, /^Return window/)).toHaveCount(0, { timeout: 3000 });
    await expect(button(b, /^Warranty card · PDF/)).toBeVisible({ timeout: 3000 });
  });
  await expect(button(b, /Motor/)).toBeVisible();

  await button(a, /^Change or delete Warranty card/).click();
  await button(a, 'Delete this file').click();
  await expect(text(a, /It is deleted from every phone/)).toBeVisible();
  await button(a, 'Delete', true).click();
  await expect(button(a, /^Warranty card · PDF/)).toHaveCount(0);
  await syncUntil(a, async () => expect(vaultRows(email, 'documents', 'kind')).toBe(''));
  await syncUntil(b, () =>
    expect(button(b, /^Warranty card · PDF/)).toHaveCount(0, { timeout: 3000 }),
  );
});

test('reminder days: one thing’s own, then for all warranties, on the server and a second phone', async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  await addItem(a, { name: 'Bajaj Fan', years: 2 });
  await button(a, 'Back', true).click();
  await addItem(a, { name: 'Usha Cooler', years: 2 });
  await button(a, 'Back', true).click();

  const open = async (page: Page, name: string) => {
    await tab(page, 'Items').click();
    await button(page, new RegExp(`^${name},`)).click();
    await expect(button(page, 'Edit: Reminders')).toBeVisible();
  };
  const chips = async (page: Page, shown: string[], gone: string[]) => {
    for (const c of shown) await expect(text(page, c, true)).toBeVisible({ timeout: 5000 });
    for (const c of gone) await expect(text(page, c, true)).toHaveCount(0, { timeout: 5000 });
  };
  const offsets = (name: string) =>
    `select coalesce((select string_agg(o::text, ',' order by o::int desc)
       from unnest(c.reminder_offsets) o), 'default')
     from public.coverages c join public.items i on i.id = c.item_id
     where i.vault_id = ${lit(vaultId(email))} and i.name = ${lit(name)}`;

  // Only the fan: no 30-day reminder, one 45 days before
  await open(a, 'Bajaj Fan');
  await chips(a, ['30 days', '7 days', '1 day'], []);
  await button(a, 'Edit: Reminders').click();
  await a.getByRole('switch', { name: '30 days before' }).click();
  await button(a, 'Custom', true).click();
  const days = a.getByRole('textbox', { name: 'Days before' });
  await days.fill('999');
  await button(a, 'Add', true).click();
  await expect(text(a, 'Enter a number from 1 to 365')).toBeVisible();
  await days.fill('45');
  await button(a, 'Add', true).click();
  await button(a, 'Save', true).last().click();
  await chips(a, ['45 days', '7 days', '1 day'], ['30 days']);
  await forceSync(a);
  await expectSql(offsets('Bajaj Fan'), '45,7,1');
  await expectSql(offsets('Usha Cooler'), 'default');

  const b = await newApp();
  await logIn(b, email, [await latestCode(email)]);
  await tab(b, 'Items').click();
  await syncUntil(b, () => expect(button(b, /^Usha Cooler,/)).toBeVisible({ timeout: 3000 }));
  await open(b, 'Bajaj Fan');
  await syncUntil(b, () => chips(b, ['45 days'], ['30 days']));
  await button(b, 'Back', true).click();

  // From the cooler: 15 days for every warranty. The fan keeps its own.
  await button(a, 'Back', true).click();
  await open(a, 'Usha Cooler');
  await button(a, 'Edit: Reminders').click();
  await a.getByRole('switch', { name: '15 days before' }).click();
  await a.getByRole('checkbox', { name: 'Use these for all warranties' }).click();
  await button(a, 'Save', true).last().click();
  await chips(a, ['30 days', '15 days', '7 days', '1 day'], []);
  await forceSync(a);
  await expectSql(
    `select reminder_defaults->'offsets'->>'warranty' from public.profiles
     where id = ${lit(userId(email))}`,
    /^\[30, 15, 7, 1\]$/,
  );
  await expectSql(offsets('Usha Cooler'), 'default');
  await expectSql(offsets('Bajaj Fan'), '45,7,1');

  await open(b, 'Usha Cooler');
  await syncUntil(b, () => chips(b, ['15 days'], []));
  await button(b, 'Back', true).click();
  await open(b, 'Bajaj Fan');
  await chips(b, ['45 days'], ['15 days', '30 days']);
});

test('Hindi: filters, add coverage, reminder timing and the file sheet', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await button(page, /^Add new bill/).click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, /^Upload/).click();
  await (
    await chooser
  ).setFiles({ name: 'bill.pdf', mimeType: 'application/pdf', buffer: samplePdf('Bill 31') });
  await field(page, 'Item name').fill('पंखा');
  await field(page, /^Room/).fill('रसोई');
  await field(page, 'Purchase date').fill(ymd(today()));
  await radio(page, '2 years').click();
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await button(page, 'Back', true).click();
  await chooseSetting(page, /^Language/, 'हिंदी');

  const ignore = [email, email.split('@')[0]!];
  const check = async (label: string) => {
    await page.waitForTimeout(700); // let screen transitions finish
    // The file's own type and the clock's am/pm aren't translated
    await expectHindiOnly(page, ignore, label, ['KB', 'MB', 'am', 'pm']);
  };

  await tab(page, 'चीज़ें').click();
  await check('Items with a room');
  await button(page, /^फ़िल्टर/).click();
  await expect(button(page, '1 चीज़ दिखाएँ')).toBeVisible();
  await check('Filters');
  // This sheet has Reset where others have a close button: tap the dimmed screen above it
  await button(page, 'बंद करें', true)
    .last()
    .click({ position: { x: 10, y: 10 } });

  await button(page, /^पंखा,/).click();
  await button(page, /बदलें या हटाएँ/).click();
  await expect(text(page, 'यह क्या है?')).toBeVisible();
  await check('File sheet');
  await button(page, 'बंद करें', true).last().click();

  await button(page, 'बदलें: रिमाइंडर').click();
  await expect(text(page, 'मुझे याद दिलाएँ')).toBeVisible();
  await check('Reminder timing');
  await button(page, 'बंद करें', true).last().click();

  await button(page, 'और', true).click();
  await expect(button(page, /^बिक गया/)).toBeVisible(); // the sheet is up
  await button(page, /^कवरेज जोड़ें/)
    .last()
    .click();
  await radio(page, 'रिटर्न विंडो', true).click();
  await check('Return window');
  await radio(page, 'पार्ट वारंटी', true).click();
  await button(page, 'कवरेज सेव करें').click();
  await check('Part warranty with its error');
});
