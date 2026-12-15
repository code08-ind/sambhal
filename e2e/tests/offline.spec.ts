import { addItem, button, expect, expectRows, newUser, test, text, vaultRows } from '../helpers';

test('offline: add an item, see the banner and pending count, go online, it reaches the server', async ({
  newApp,
  account,
  allowError,
}) => {
  // The browser reports the sync requests it blocked while offline
  allowError(/ERR_INTERNET_DISCONNECTED|Failed to fetch/);
  const email = account();
  const page = await newApp();
  await newUser(page, email);

  await page.context().setOffline(true);
  await expect(text(page, /^You are offline/)).toBeVisible();
  await addItem(page, { name: 'Offline Heater', years: 1 });
  await button(page, 'Back', true).click();
  await expect(text(page, /^You are offline/)).toBeVisible();
  await expect(text(page, /^Pending [1-9]/)).toBeVisible();
  expect(vaultRows(email, 'items', 'name')).toBe('');

  await page.context().setOffline(false);
  await expectRows(email, 'items', 'name', 'Offline Heater');
  await expect(text(page, /^You are offline/)).toBeHidden();
});
