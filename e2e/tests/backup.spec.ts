// File backup, from one phone to another through the functions and a stand-in for the storage.
import {
  button,
  expect,
  expectRows,
  field,
  forceSync,
  latestCode,
  logIn,
  newUser,
  samplePdf,
  sql,
  syncUntil,
  tab,
  test,
  text,
  userId,
  lit,
  today,
  ymd,
} from '../helpers';
import type { Page } from '@playwright/test';

async function addBill(page: Page, name: string) {
  await button(page, /^Add new bill/).click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, /^Upload/).click();
  await (
    await chooser
  ).setFiles({ name: `${name}.pdf`, mimeType: 'application/pdf', buffer: samplePdf(name) });
  await expect(text(page, 'Check details')).toBeVisible();
  await field(page, 'Item name').fill(name);
  await field(page, /^Purchase date/).fill(ymd(today())); // needed, and not on the bill
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
}

test('a bill added on one phone opens on a new one, and can be deleted to make space', async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  await addBill(a, 'Croma Microwave');
  await forceSync(a);
  await expectRows(email, 'documents', 'upload_state', 'uploaded');
  await expect(button(a, /^Invoice · PDF · 1 page, Backed up$/)).toBeVisible();

  // Settings > Backup says so
  await button(a, 'Back', true).click();
  await tab(a, 'Home').click();
  await button(a, 'Settings').click();
  await button(a, /^Backup, 1 KB$/).click();
  await expect(text(a, '1 of 1 bill backed up')).toBeVisible();
  await expect(text(a, '1 KB of 1 GB used')).toBeVisible();

  // A new phone: the screen for it, then the bill itself
  const b = await newApp();
  await logIn(b, email, [await latestCode(email)]);
  await expect(b).toHaveURL(/\/restore$/, { timeout: 30_000 });
  await expect(text(b, 'Your things are back')).toBeVisible({ timeout: 30_000 });
  await button(b, 'Go to Home').click();
  await tab(b, 'Items').click();
  await button(b, /^Croma Microwave/).click();
  const bill = button(b, /^Invoice · PDF · 1 page, Backed up$/);
  await expect(bill).toBeVisible();
  const opened = b.waitForEvent('popup');
  await bill.click();
  expect((await opened).url()).toMatch(/^blob:/);

  // Deleted on the first phone, with its item kept
  await button(a, 'See the largest files').click();
  await button(a, 'Delete Invoice · Croma Microwave').click();
  await button(a, 'Delete', true).click();
  await expect(text(a, 'No bills are backed up yet.')).toBeVisible();
  await syncUntil(b, () => expect(bill).toBeHidden({ timeout: 2000 }));
  await expectRows(email, 'items', 'name', 'Croma Microwave');
});

test('when the storage is full, the phone says so and keeps the bill', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addBill(page, 'First');
  await forceSync(page);
  await expectRows(email, 'documents', 'upload_state', 'uploaded');
  // Fills the rest of the 1 GB with bills that were only ever rows, too old to be downloaded by themselves
  sql(`insert into public.documents (vault_id, item_id, file_key, mime_type, bytes, sha256, source, upload_state, created_at)
    select d.vault_id, d.item_id, 'e2e/none', 'application/pdf', 20971520, lpad(n::text, 64, '0'), 'upload', 'uploaded', '2020-01-01'
    from public.documents d join public.vaults v on v.id = d.vault_id, generate_series(1, 51) n
    where v.owner_id = ${lit(userId(email))};
    update public.documents d set bytes = 4194304 from public.vaults v
    where v.id = d.vault_id and v.owner_id = ${lit(userId(email))} and d.sha256 = lpad('1', 64, '0');
    insert into public.documents (vault_id, item_id, file_key, mime_type, bytes, sha256, source, upload_state, created_at)
    select d.vault_id, d.item_id, 'e2e/none', 'application/pdf', 20971520, lpad('99', 64, '0'), 'upload', 'uploaded', '2020-01-01'
    from public.documents d join public.vaults v on v.id = d.vault_id
    where v.owner_id = ${lit(userId(email))} and d.sha256 = lpad('1', 64, '0')`);

  await button(page, 'Back', true).click();
  await addBill(page, 'Second');
  await forceSync(page);
  await expect(text(page, 'Backup storage is full')).toBeVisible({ timeout: 30_000 });
  await button(page, 'Not now').click();
  await expect(button(page, /^Invoice · PDF · 1 page, Storage is full$/)).toBeVisible();
});
