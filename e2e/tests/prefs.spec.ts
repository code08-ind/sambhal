import { button, expect, newUser, pick, test } from '../helpers';

test('mode, theme and language survive a reload', async ({ newApp, account }) => {
  const page = await newApp();
  await newUser(page, account());

  await button(page, 'Settings').click();
  await pick(page, /^Mode/, 'Simple');
  await pick(page, /^Theme/, 'Dark', true);
  await pick(page, /^Language/, 'हिंदी');
  await expect(button(page, 'भाषा, हिंदी')).toBeVisible();

  await page.reload();
  await expect(button(page, 'भाषा, हिंदी')).toBeVisible({ timeout: 60_000 });
  await expect(button(page, 'मोड, सिंपल')).toBeVisible();
  await expect(button(page, 'थीम, डार्क')).toBeVisible();
  await page.goto('/home');
  await expect(button(page, /^बिल जोड़ें/)).toBeVisible(); // Simple Home, in Hindi
});

// After a reload, or opening /settings directly, there is no screen to go back to
test('Back on Settings goes Home when the page was opened directly', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await newUser(page, account());
  await page.goto('/settings');
  await button(page, 'Back', true).click();
  await expect(page).toHaveURL(/\/home/);
});
