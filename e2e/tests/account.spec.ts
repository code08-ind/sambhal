import {
  button,
  expect,
  field,
  latestCode,
  live,
  userId,
  newUser,
  sql,
  lit,
  test,
  text,
} from '../helpers';

test('delete account blocks logging in again', async ({ newApp, account, allowError }) => {
  // The sign-out that follows the deletion is refused by the server, which is expected
  allowError(/status of 403/);
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await button(page, 'Settings').click();
  await button(page, 'Delete account', true).click();
  await page.getByRole('checkbox', { name: /I understand/ }).click();
  await field(page, /Type DELETE/).fill('DELETE');
  await button(page, 'Delete account', true).last().click();
  await expect(page).toHaveURL(/welcome|launch/);
  expect(
    sql(`select deleted_at is not null from public.profiles where id = ${lit(userId(email))}`),
  ).toBe('t');

  // Logging in again must not get into the app
  await page.goto('/log-in');
  const box = page.getByRole('textbox').first();
  await box.fill(email);
  await box.press('Enter');
  await page.getByRole('textbox', { name: /6-digit/ }).fill(await latestCode(email));
  await expect(text(page, /didn't work|no account|Couldn't/i)).toBeVisible();
  await expect(page.getByRole('tablist').and(live(page))).toHaveCount(0);
  await expect(page).not.toHaveURL(/home/);
});
