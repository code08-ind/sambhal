// Settings > Ways to sign in, for an email account: wrong code, going back mid-flow, changing the
// email (a code from the new address, then one from the old), the phone row, and the Hindi screens.
import {
  button,
  expect,
  expectHindiOnly,
  expectSql,
  heading,
  latestCode,
  lit,
  newUser,
  sql,
  test,
  text,
  userId,
} from '../helpers';

test('changing the sign-in email: a wrong code and going back change nothing, two good codes do', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(/status of 400|status of 403|status of 422/); // the auth server refusing the wrong code
  const email = account();
  const next = account();
  const page = await newApp();
  await newUser(page, email);
  await page.goto('/settings/sign-in');
  await expect(page.getByLabel(`Email, ${email}`)).toBeVisible();

  // Going back before sending a code: nothing changes
  await button(page, 'Change: Email').click();
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill(next);
  await button(page, 'Back', true).click();
  await expect(heading(page, 'Ways to sign in')).toBeVisible();
  await expect(page.getByLabel(`Email, ${email}`)).toBeVisible();
  expect(sql(`select email from auth.users where id = ${lit(userId(email))}`)).toBe(email);

  // The change: a wrong code first (the screen says so and stays), then the new address's code
  await button(page, 'Change: Email').click();
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill(next);
  await button(page, 'Send me a code').click();
  const box = page.getByRole('textbox', { name: /6-digit/ });
  await box.fill('000000');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(box).toHaveValue('');
  await box.fill(await latestCode(next));
  await expect(text(page, new RegExp(email.replace(/[.+]/g, '\\$&')))).toBeVisible();
  // Still the old email while the second code is not typed
  expect(sql(`select email from auth.users where id = ${lit(userId(email))}`)).toBe(email);
  await page.getByRole('textbox', { name: /6-digit/ }).fill(await latestCode(email));
  await expect(heading(page, 'Ways to sign in')).toBeVisible();
  await expect(page.getByLabel(`Email, ${next}`)).toBeVisible();
  await expectSql(
    `select p.email from public.profiles p join auth.users u using (id) where u.email = ${lit(next)}`,
    next,
  );
});

test('Ways to sign in in Hindi, and an email account has no phone to remove', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await page.goto('/settings');
  await button(page, /^Language/).click();
  await page.getByRole('radio', { name: 'हिंदी' }).click();
  await page.goto('/settings/sign-in');
  await expect(page.getByLabel(new RegExp(`${email}$`))).toBeVisible();
  await expectHindiOnly(page, [email], 'ways to sign in');
  // Only an email: no remove link on it
  await expect(page.getByRole('button', { name: /^(हटाएं|हटाएँ)/ })).toHaveCount(0);
});
