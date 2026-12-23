// Phone sign-in (FR-AUTH-7; Stitch Batch 7): Create account with a mobile number, add an email in
// Settings > Ways to sign in, then log in to the website with the number. The local auth server gives the
// test numbers in supabase/config.jsonc a fixed code and sends no SMS.
import {
  button,
  deletePhoneAccount,
  expect,
  expectSql,
  field,
  heading,
  latestCode,
  lit,
  radio,
  SITE,
  skipOnboarding,
  test,
  text,
} from '../helpers';

// One number per test, as tests run side by side (phoneCode.integration.test.ts uses 00001 and 00002)
const NUMBER = '919876543210';
const CODE = '123456';
const UNUSED = '9876500003';

test('make an account with a phone number, add an email, and log in to the website with it', async ({
  newApp,
  account,
}) => {
  deletePhoneAccount(NUMBER);
  const page = await newApp();
  await page.goto('/sign-up');
  await radio(page, 'WhatsApp').click();
  await expect(text(page, /6-digit code on WhatsApp/)).toBeVisible();
  await field(page, 'Mobile number').fill('98765 43210');
  await button(page, 'Send me a code').click();
  await expect(text(page, 'Sent to +91 98765 43210')).toBeVisible();
  await page.getByRole('textbox', { name: /6-digit/ }).fill(CODE);
  await skipOnboarding(page);
  await expectSql(
    `select coalesce(p.email, 'none') from public.profiles p join auth.users u using (id) where u.phone = ${lit(NUMBER)}`,
    'none',
  );

  // Settings: the number is the account's contact, and an email can be added
  await page.goto('/settings');
  await expect(text(page, '+91 98765 43210')).toBeVisible();
  await button(page, 'Ways to sign in').click();
  await expect(heading(page, 'Ways to sign in')).toBeVisible();
  await expect(page.getByLabel('Phone, +91 98765 43210')).toBeVisible();
  await button(page, 'Add: Email').click();
  const email = account();
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill(email);
  await button(page, 'Send me a code').click();
  await page.getByRole('textbox', { name: /6-digit/ }).fill(await latestCode(email));
  await expect(heading(page, 'Ways to sign in')).toBeVisible();
  await expect(page.getByLabel(`Email, ${email}`)).toBeVisible();
  await expectSql(
    `select p.email from public.profiles p join auth.users u using (id) where u.phone = ${lit(NUMBER)}`,
    email,
  );

  // The website: log in with the number instead of the email
  const site = await newApp({ viewport: { width: 1440, height: 900 } });
  await site.goto(`${SITE}/app`);
  await site.getByRole('button', { name: 'Use your mobile number instead' }).click();
  await site.locator('#phone').fill('9876543210');
  await site.locator('#phone').press('Enter');
  await expect(site.getByText('We sent a code to +91 98765 43210.')).toBeVisible();
  await site.locator('#code').fill(CODE);
  await site.locator('#code').press('Enter');
  await expect(site.getByRole('searchbox')).toBeVisible();

  // A lost SIM: take the number off, now that there is an email
  await button(page, 'Remove: Phone').click();
  await button(page, 'Remove', true).click();
  await expect(page.getByLabel('Phone, Not added')).toBeVisible();
  await expectSql(`select count(*) from auth.users where phone = ${lit(NUMBER)}`, '0');
  deletePhoneAccount(NUMBER);
});

test('Log in with a number that has no account offers to make one', async ({
  newApp,
  allowError,
}) => {
  allowError(/status of 422/); // the auth server's answer for a number with no account
  const page = await newApp();
  await page.goto('/log-in');
  deletePhoneAccount(`91${UNUSED}`);
  await radio(page, 'WhatsApp').click();
  await field(page, 'Mobile number').fill(UNUSED);
  await button(page, 'Send me a code').click();
  await expect(text(page, /no account with this number yet/)).toBeVisible();
  await button(page, 'Create account').click();
  await expect(heading(page, 'Create your account')).toBeVisible();
  await expect(field(page, 'Mobile number')).toHaveValue(UNUSED);
});
