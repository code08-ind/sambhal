import { button, expect, heading, newUser, tab, test, text } from '../helpers';

// Regression: tapping any tab used to crash the app.
test('every tab opens its screen in Standard Mode', async ({ newApp, account }) => {
  const page = await newApp();
  await newUser(page, account());

  await tab(page, 'Items').click();
  await expect(heading(page, 'Items')).toBeVisible();
  await tab(page, 'Calendar').click();
  await expect(heading(page, 'Calendar')).toBeVisible();
  await tab(page, 'Family').click();
  await expect(text(page, 'Share bills with your family')).toBeVisible();
  await tab(page, 'Home').click();
  await expect(heading(page, /^Namaste/)).toBeVisible();
  await button(page, 'Settings').click();
  await expect(heading(page, 'Settings')).toBeVisible();
});
