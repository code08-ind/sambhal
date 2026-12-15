import {
  expectRows,
  forceSync,
  addItem,
  button,
  expect,
  logIn,
  newUser,
  signOut,
  signUp,
  skipOnboarding,
  tab,
  test,
  text,
} from '../helpers';

test('sign out, log in again, and the data comes back from the server', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addItem(page, { name: 'Bosch Dishwasher', years: 2 });
  await button(page, 'Back', true).click();
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'Bosch Dishwasher');

  await signOut(page);
  await logIn(page, email);
  await tab(page, 'Items').click();
  await expect(button(page, /^Bosch Dishwasher/)).toBeVisible();

  // A brand-new browser has no local copy: everything must come from the server
  const other = await newApp();
  await logIn(other, email);
  await tab(other, 'Items').click();
  await expect(button(other, /^Bosch Dishwasher/)).toBeVisible({ timeout: 60_000 });
});

test('a second account in the same browser sees nothing of the first', async ({
  newApp,
  account,
}) => {
  const first = account();
  const second = account();
  const page = await newApp();
  await newUser(page, first);
  await addItem(page, { name: 'Private Fridge', years: 1 });
  await button(page, 'Back', true).click();
  await signOut(page);

  await signUp(page, second);
  await skipOnboarding(page);
  await tab(page, 'Items').click();
  await expect(text(page, /Nothing here yet/)).toBeVisible();
  await expect(button(page, /Private Fridge/)).toHaveCount(0);
  await page.reload();
  await tab(page, 'Items').click();
  await expect(text(page, /Nothing here yet/)).toBeVisible();
  await expect(page.getByText('Private Fridge')).toHaveCount(0);
});
