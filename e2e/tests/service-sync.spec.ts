// Service history across devices and vaults: offline, family viewers, moving, deleting (FR-ITEM-6)
import type { Page } from '@playwright/test';
import {
  addItem,
  addItemTo,
  button,
  createFamily,
  expect,
  expectRows,
  expectSql,
  field,
  forceSync,
  inviteCode,
  joinWithCode,
  lit,
  newUser,
  setNames,
  syncUntil,
  tab,
  test,
  text,
  userId,
  vaultId,
  vaultRows,
} from '../helpers';

/** Adds a record from the item's screen or its history list, and ends on the history list. */
async function addRecord(page: Page, summary: string, cost?: string) {
  const history = button(page, /^Service history/);
  const add = button(page, 'Add service record');
  await expect(history.or(add)).toBeVisible();
  if (await history.isVisible()) await history.click();
  await add.click();
  await field(page, 'What was done').fill(summary);
  if (cost) await field(page, 'Cost (₹)').fill(cost);
  await button(page, 'Save', true).click();
  await expect(button(page, new RegExp(`, ${summary}`))).toBeVisible();
}

test('a service record added offline reaches the server when the phone is back online', async ({
  newApp,
  account,
  allowError,
}) => {
  // The browser reports the sync requests it blocked while offline
  allowError(/ERR_INTERNET_DISCONNECTED|Failed to fetch/);
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addItem(page, { name: 'Bosch Dishwasher', years: 1 });
  await syncUntil(page, async () =>
    expect(vaultRows(email, 'items', 'name')).toBe('Bosch Dishwasher'),
  );

  await page.context().setOffline(true);
  await addRecord(page, 'Drain pump cleaned', '800');
  await button(page, 'Back', true).click();
  await button(page, 'Back', true).click();
  await expect(text(page, /^You are offline/)).toBeVisible();
  await expect(text(page, /^Pending [1-9]/)).toBeVisible();
  expect(vaultRows(email, 'service_events', 'summary')).toBe('');

  await page.context().setOffline(false);
  await expectRows(
    email,
    'service_events',
    "summary || ' ' || cost_paise",
    'Drain pump cleaned 80000',
  );
  await expect(text(page, /^You are offline/)).toBeHidden();
});

test('deleting an item deletes its service records on the server', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addItem(page, { name: 'Voltas AC', years: 1 });
  await addRecord(page, 'Gas top-up', '2,500');
  await addRecord(page, 'Filter wash');
  await forceSync(page);
  await expectRows(email, 'service_events', 'summary', 'Filter wash,Gas top-up');

  await button(page, 'Back', true).click(); // to the item
  await button(page, 'More').click();
  await button(page, /^Delete item/).click();
  await button(page, 'Delete', true).last().click();
  await expect(tab(page, 'Items')).toBeVisible();
  await forceSync(page);
  await expectRows(email, 'items', 'name', '');
  await expectRows(email, 'service_events', 'summary', '');
  // Gone, not just hidden: no live row is left under the account's vault for the item
  await expectSql(
    `select count(*) from public.service_events where vault_id = ${lit(vaultId(email))} and deleted_at is null`,
    '0',
  );
});

test('a viewer sees the service history of a family item, read only, and it moves with the item', async ({
  newApp,
  account,
}) => {
  test.setTimeout(240_000);
  const [amit, sunita] = [account(), account()];
  const [a, b] = [await newApp(), await newApp()];
  await Promise.all([newUser(a, amit), newUser(b, sunita)]);
  setNames({ [amit]: 'Amit Garg', [sunita]: 'Sunita Garg' });
  await createFamily(a, 'Garg family');
  await joinWithCode(b, await inviteCode(a, 'Viewer'));

  // Amit keeps a record on a personal item, then moves the item to the family
  await addItemTo(a, { name: 'Prestige Cooker', years: 1 });
  await addRecord(a, 'Gasket replaced', '350');
  await button(a, 'Back', true).click(); // to the item
  await forceSync(a);
  const personal = vaultId(amit);
  await expectSql(
    `select vault_id from public.service_events where summary = 'Gasket replaced'`,
    personal,
  );
  await button(a, 'More').click();
  await button(a, 'Move to family vault').click();
  await button(a, 'Move', true).click();
  await expect(text(a, /Moved to Garg family/)).toBeVisible();
  await forceSync(a);
  await expectSql(
    `select v.kind || ' ' || v.name from public.service_events s join public.vaults v on v.id = s.vault_id
     where s.summary = 'Gasket replaced' and s.deleted_at is null`,
    'family Garg family',
  );

  // Sunita, a viewer, sees the item and its record but has no way to add one
  await tab(b, 'Items').click();
  await syncUntil(b, () => expect(button(b, /^Prestige Cooker/)).toBeVisible({ timeout: 3_000 }));
  await button(b, /^Prestige Cooker/).click();
  await syncUntil(b, () => expect(button(b, /^Service history/)).toBeVisible({ timeout: 3_000 }));
  await button(b, /^Service history/).click();
  // Not a button for them: there is nothing to open
  await expect(text(b, 'Gasket replaced', true)).toBeVisible();
  await expect(text(b, '₹350', true).first()).toBeVisible();
  await expect(button(b, 'Add service record')).toHaveCount(0);

  // Amit takes it back: the record goes with it, and Sunita's phone drops both
  await button(a, 'More').click();
  await button(a, 'Move to my own things').click();
  await button(a, 'Move', true).click();
  await expect(text(a, /Moved to/)).toBeVisible();
  await forceSync(a);
  await expectSql(
    `select vault_id from public.service_events where summary = 'Gasket replaced' and deleted_at is null`,
    personal,
  );
  expect(userId(sunita)).not.toBe('');
  await syncUntil(b, async () => {
    await expect(text(b, 'Gasket replaced')).toHaveCount(0, { timeout: 3_000 });
  });
});
