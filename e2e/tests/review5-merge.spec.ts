// Phase 5 review: field-level merging between two phones of one account that edit the same thing while
// both are offline (docs/02_DB_DESIGN.md section 7). dashboard-sync.spec.ts covers phone against web.
import type { Page } from '@playwright/test';
import {
  addItem,
  button,
  expect,
  expectRows,
  field,
  heading,
  logIn,
  newUser,
  syncUntil,
  tab,
  test,
  text,
  vaultRows,
} from '../helpers';
import type { Fixtures } from '../helpers';

// The browser reports the sync requests it blocked while offline
const OFFLINE = /ERR_INTERNET_DISCONNECTED|Failed to fetch/;
const ROW = "name || ' | ' || coalesce(store_name, '-')";

/** Two phones of one account, both showing the same thing, synced */
async function twoPhones(newApp: Fixtures['newApp'], email: string, name: string) {
  const a = await newApp();
  await newUser(a, email);
  await addItem(a, { name, store: 'Croma' });
  await syncUntil(a, async () => expect(vaultRows(email, 'items', 'name')).toBe(name));
  const b = await newApp();
  await logIn(b, email);
  await tab(b, 'Items').click();
  await syncUntil(b, () =>
    expect(button(b, new RegExp(`^${name}`))).toBeVisible({ timeout: 3000 }),
  );
  await button(b, new RegExp(`^${name}`)).click();
  return { a, b };
}

async function edit(page: Page, changes: { name?: string; store?: string }) {
  await button(page, 'More').click();
  await button(page, /^Edit details/).click();
  if (changes.name) await field(page, /^Name/).fill(changes.name);
  if (changes.store) await field(page, 'Store').fill(changes.store);
  await button(page, 'Save', true).click();
  await expect(heading(page, changes.name ?? /./).first()).toBeVisible();
  if (changes.store) await expect(text(page, changes.store)).toBeVisible();
}

/** Back online, synced until nothing is waiting on this phone */
async function reconnect(page: Page, check: () => void) {
  await page.context().setOffline(false);
  await syncUntil(page, async () => check());
}

const server = (email: string) => vaultRows(email, 'items', ROW);

test('two offline phones changing different fields both keep their change, on both phones', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(OFFLINE);
  const email = account();
  const { a, b } = await twoPhones(newApp, email, 'Merge Cooler');
  await a.context().setOffline(true);
  await b.context().setOffline(true);
  await edit(a, { name: 'Merge Cooler Desert' });
  await edit(b, { store: 'Vijay Sales' });

  await reconnect(a, () => expect(server(email)).toBe('Merge Cooler Desert | Croma'));
  await reconnect(b, () => expect(server(email)).toBe('Merge Cooler Desert | Vijay Sales'));
  for (const page of [a, b])
    await syncUntil(page, async () => {
      await expect(heading(page, 'Merge Cooler Desert').first()).toBeVisible({ timeout: 3000 });
      await expect(text(page, 'Vijay Sales')).toBeVisible({ timeout: 3000 });
    });
});

test('the same field keeps the later edit even when the earlier one arrives last', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(OFFLINE);
  const email = account();
  const { a, b } = await twoPhones(newApp, email, 'Merge Mixer');
  await a.context().setOffline(true);
  await b.context().setOffline(true);
  await edit(a, { name: 'Earlier Mixer', store: 'Reliance Digital' });
  await edit(b, { name: 'Later Mixer' });

  await reconnect(b, () => expect(server(email)).toBe('Later Mixer | Croma'));
  // A's name lost to the later one; its store, which nobody else touched, stays
  await reconnect(a, () => expect(server(email)).toBe('Later Mixer | Reliance Digital'));
  for (const page of [a, b])
    await syncUntil(page, async () => {
      await expect(heading(page, 'Later Mixer').first()).toBeVisible({ timeout: 3000 });
      await expect(text(page, 'Reliance Digital')).toBeVisible({ timeout: 3000 });
    });
});

test('an offline edit does not bring back a thing another phone deleted meanwhile', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(OFFLINE);
  const email = account();
  const { a, b } = await twoPhones(newApp, email, 'Merge Toaster');
  await b.context().setOffline(true);
  await button(a, 'More').click();
  await button(a, /^Delete item/).click();
  await button(a, 'Delete', true).last().click();
  await syncUntil(a, async () => expect(server(email)).toBe(''));
  await edit(b, { store: 'Amazon' }); // later than the delete

  await b.context().setOffline(false);
  await button(b, 'Back', true).click();
  await syncUntil(b, () => expect(button(b, /^Merge Toaster/)).toHaveCount(0, { timeout: 3000 }));
  await expectRows(email, 'items', 'name', '');
});
