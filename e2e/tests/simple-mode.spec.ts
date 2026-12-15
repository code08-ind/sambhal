import { addItem, button, chooseSetting, expect, newUser, tab, test, text } from '../helpers';

test('every tab opens its screen in Simple Mode', async ({ newApp, account }) => {
  const page = await newApp();
  await newUser(page, account());
  await addItem(page, { name: 'Sony TV', years: 2 });
  await button(page, 'Back', true).click();
  await chooseSetting(page, /^Mode/, 'Simple');

  await expect(text(page, 'Nothing coming up. You are all set.')).toBeVisible();
  await expect(button(page, /^Add a bill/)).toBeVisible();
  await tab(page, 'My things').click();
  await expect(text(page, 'Covered for 2 years')).toBeVisible();
  await expect(text(page, 'Sony TV')).toBeVisible();
  await tab(page, 'Help').click();
  await expect(text(page, 'Common questions')).toBeVisible();
  await expect(button(page, 'Make text bigger')).toBeVisible();
  await tab(page, 'Home').click();
  await expect(text(page, /^Namaste/)).toBeVisible();
});
