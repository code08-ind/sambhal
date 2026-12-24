// Extra-private things (Stitch Batch 8) in the real app: set up with a recovery code, the server keeps
// only placeholders, another phone opens them with the code, a third is approved from the first, and
// turned off the words come back.
import { createHash } from 'node:crypto';
import type { Page } from '@playwright/test';
import {
  addItem,
  button,
  expect,
  expectSql,
  field,
  forceSync,
  heading,
  latestCode,
  lit,
  logIn,
  newUser,
  samplePdf,
  syncUntil,
  tab,
  test,
  text,
  vaultId,
  today,
  ymd,
} from '../helpers';

/** The code as the screen shows it, in three lines of two groups */
async function readCode(page: Page): Promise<string> {
  const lines = page.getByText(/^[0-9A-HJKMNP-TV-Z]{4}\s+[0-9A-HJKMNP-TV-Z]{4}$/);
  await expect(lines).toHaveCount(3);
  return (await lines.allTextContents()).join(' ').replace(/\s+/g, ' ');
}

/** From Item Detail: What it means, the code, and the check. Returns the code. */
async function setUp(page: Page): Promise<string> {
  await button(page, 'More', true).click();
  await button(page, /^Make extra private/).click();
  await button(page, 'Set up', true).click();
  const code = await readCode(page);
  const groups = code.split(' ');
  await page.getByRole('checkbox', { name: 'I have written it down' }).click();
  await button(page, 'Next', true).click();
  await field(page, '3rd group').fill(groups[2]!);
  await field(page, '5th group').fill(groups[4]!);
  await button(page, 'Finish', true).click();
  return code;
}

async function typeCode(page: Page, code: string) {
  await page.getByRole('textbox', { name: 'Group 1 of the recovery code' }).fill(code);
  await button(page, 'Open', true).click();
}

test('set up, locked on the server, opened on a second phone, approved on a third, turned off', async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  await addItem(a, { name: 'Passport Amit', years: 1, store: 'Passport Seva Kendra' });

  // Phone A: What it means, then the recovery code
  await button(a, 'More', true).click();
  await button(a, /^Make extra private/).click();
  await expect(text(a, 'Only you can open this')).toBeVisible();
  await button(a, 'Set up', true).click();
  await expect(heading(a, 'Your recovery code')).toBeVisible();
  const code = await readCode(a);
  const groups = code.split(' ');
  await a.getByRole('checkbox', { name: 'I have written it down' }).click();
  await button(a, 'Next', true).click();
  await field(a, '3rd group').fill(groups[2]!);
  await field(a, '5th group').fill(groups[4]!);
  await button(a, 'Finish', true).click();
  await expect(text(a, 'Passport Amit is extra private now.')).toBeVisible();
  await expect(text(a, /^Only your phones can read its details and bills\./)).toBeVisible();

  // The server: placeholders and the sealed copy only
  await forceSync(a);
  const vault = lit(vaultId(email));
  await expectSql(
    `select name || '|' || coalesce(store_name, '-') || '|' || left(sealed, 3) from public.items where vault_id = ${vault}`,
    'Extra private|-|v1.',
  );
  await expectSql(
    `select count(*) from public.coverages where vault_id = ${vault} and sealed like 'v1.%'`,
    '1',
  );

  // Phone B: locked, then opened with the code
  const b = await newApp();
  await logIn(b, email);
  await tab(b, 'Items').click();
  await button(b, /^Extra private thing/).click();
  await expect(text(b, 'Locked on this phone')).toBeVisible();
  await button(b, 'Open', true).click();
  await expect(heading(b, 'Open your private things')).toBeVisible();
  await typeCode(b, 'AAAA BBBB CCCC DDDD EEEE FFFF');
  await expect(text(b, /code doesn't open them/)).toBeVisible();
  await typeCode(b, code.toLowerCase());
  await expect(text(b, 'Your private things are open on this phone.')).toBeVisible();
  // Back on the thing, readable now
  await expect(heading(b, 'Passport Amit')).toBeVisible();
  await expect(text(b, 'Passport Seva Kendra')).toBeVisible();

  // Phone C: approved from phone A, after comparing the number
  const c = await newApp();
  await logIn(c, email);
  await c.goto('/private/open');
  await button(c, 'Use my other phone instead', true).click();
  // Commit, then reveal: no number until the other phone has answered
  await expect(text(c, 'The number shows here once your other phone answers.')).toBeVisible();
  await expect(c.getByText(/^\d{3} \d{3}$/)).toHaveCount(0);
  await a.reload(); // the other phone looks for requests when it opens
  // It asks before it answers anything
  await expect(text(a, 'Are you setting up a new phone right now?')).toBeVisible({
    timeout: 30_000,
  });
  await expect(c.getByText(/^\d{3} \d{3}$/)).toHaveCount(0);
  await button(a, 'Yes, I am', true).click();
  await expect(text(a, 'A new phone wants your private things')).toBeVisible({ timeout: 30_000 });
  const number = (await c.getByText(/^\d{3} \d{3}$/).textContent())!;
  await expect(text(a, number, true)).toBeVisible();
  await button(a, "Yes, it's my phone", true).click();
  await expect(text(a, 'Sent. Now tap Yes on your new phone.')).toBeVisible();
  // The new phone keeps the key only after a yes there too
  await c.waitForTimeout(4_000);
  await expect(text(c, 'Your private things are open on this phone.')).toHaveCount(0);
  await button(c, 'Yes, both phones show this number', true).click();
  await expect(text(c, 'Your private things are open on this phone.')).toBeVisible({
    timeout: 20_000,
  });

  // Turned off on phone B: the words go back to the server
  await button(b, 'Turn off extra private', true).click();
  await b.getByRole('button', { name: 'Turn off extra private' }).last().click();
  await forceSync(b);
  await expectSql(
    `select name || '|' || store_name || '|' || coalesce(sealed, 'none') from public.items where vault_id = ${vault}`,
    'Passport Amit|Passport Seva Kendra|none',
  );

  // Phone A didn't do that, so it asks before it believes the server. No makes it private again
  const question = 'Did you turn off extra private for Passport Amit on your other phone?';
  await syncUntil(a, () => expect(text(a, question)).toBeVisible({ timeout: 3000 }));
  // Said while a sync is on its way that has sent its changes already: it must not wait for the timer
  let slow = 0;
  await a.route('**/functions/v1/sync-pull*', async (r) => {
    if (r.request().method() === 'GET' && !slow++) await a.waitForTimeout(4_000);
    await r.continue();
  });
  await expect(async () => {
    await forceSync(a);
    expect(slow).toBeGreaterThan(0);
  }).toPass({ timeout: 20_000, intervals: [200] });
  await button(a, 'No, keep it private', true).click();
  await expect(text(a, 'Passport Amit stays extra private.')).toBeVisible();
  await expectSql(
    `select name || '|' || left(sealed, 3) from public.items where vault_id = ${vault}`,
    'Extra private|v1.',
  );
});

test('a locked thing can not be changed on a phone without the key', async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  await addItem(a, { name: 'Locked Locker', years: 1 });
  const item = new URL(a.url()).pathname;
  await setUp(a);
  await expect(text(a, 'Locked Locker is extra private now.')).toBeVisible();
  await forceSync(a);

  const b = await newApp();
  await logIn(b, email);
  await tab(b, 'Items').click();
  await expect(button(b, /^Extra private thing/)).toBeVisible();
  for (const screen of ['', '/edit', '/service', '/claim', '/ask']) {
    await b.goto(`${item}${screen}`);
    await expect(text(b, 'Locked on this phone')).toBeVisible();
  }
});

test('a new recovery code opens them on a new phone, and the old one still does for a week', async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  await addItem(a, { name: 'Recoded Passport', years: 1 });
  const old = await setUp(a);
  await expect(text(a, 'Recoded Passport is extra private now.')).toBeVisible();
  await forceSync(a);

  await a.goto('/settings/privacy');
  const signUpCode = await latestCode(email);
  await button(a, /^Make a new recovery code/).click();
  await expect(text(a, email)).toBeVisible();
  await button(a, 'Send the code', true).click();
  await a.getByRole('textbox', { name: /6-digit/ }).fill(await latestCode(email, [signUpCode]));
  await expect(heading(a, 'Your recovery code')).toBeVisible();
  const code = await readCode(a);
  expect(code).not.toBe(old);
  const groups = code.split(' ');
  await a.getByRole('checkbox', { name: 'I have written it down' }).click();
  await button(a, 'Next', true).click();
  await field(a, '3rd group').fill(groups[2]!);
  await field(a, '5th group').fill(groups[4]!);
  await button(a, 'Finish', true).click();
  await expect(text(a, /^Your new recovery code is ready/)).toBeVisible();
  await expect(a).toHaveURL(/\/settings\/privacy$/);

  for (const works of [code, old]) {
    const b = await newApp();
    await logIn(b, email);
    await b.goto('/private/open');
    await typeCode(b, works);
    await expect(text(b, 'Your private things are open on this phone.')).toBeVisible();
  }
});

test('a backed-up bill is sent again encrypted, and opens on another phone', async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  await button(a, /^Add new bill/).click();
  const chooser = a.waitForEvent('filechooser');
  await button(a, /^Upload/).click();
  const pdf = samplePdf('PASSPORT-SCAN-42');
  await (
    await chooser
  ).setFiles({ name: 'passport.pdf', mimeType: 'application/pdf', buffer: pdf });
  await field(a, 'Item name').fill('Passport scan');
  await field(a, /^Purchase date/).fill(ymd(today())); // needed, and not on the bill
  await button(a, 'Save', true).click();
  await expect(a).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await forceSync(a);
  const vault = lit(vaultId(email));
  const plain = createHash('sha256').update(pdf).digest('hex');
  await expectSql(
    `select sha256 || ' ' || upload_state from public.documents where vault_id = ${vault}`,
    `${plain} uploaded`,
  );

  const code = await setUp(a);
  await expect(text(a, 'Passport scan is extra private now.')).toBeVisible();
  await forceSync(a);
  // The stand-in storage takes it only with the encrypted file's own size and fingerprint
  await expectSql(
    `select e2e_encrypted::text || ' ' || (sha256 <> ${lit(plain)})::text || ' ' || (bytes = ${pdf.length + 16})::text || ' ' || upload_state
     from public.documents where vault_id = ${vault}`,
    'true true true uploaded',
  );

  const b = await newApp();
  await logIn(b, email);
  await b.goto('/private/open');
  await typeCode(b, code);
  await expect(text(b, 'Your private things are open on this phone.')).toBeVisible();
  await b.goto('/items');
  await button(b, /^Passport scan/).click();
  const bill = button(b, /^Invoice · PDF · 1 page/);
  await expect(bill).toBeVisible();
  const opened = b.waitForEvent('popup');
  await bill.click();
  const popup = await opened;
  const got = await popup.evaluate(async () =>
    Array.from(new Uint8Array(await (await fetch(location.href)).arrayBuffer())),
  );
  expect(Buffer.from(got).equals(pdf)).toBe(true);
});
