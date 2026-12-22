// Phone sign-in beyond the happy path: a wrong code, changing a number, and Hindi, using the local
// test numbers (supabase/config.jsonc), which have a fixed code and send no SMS. phone.spec.ts uses
// 919876543210 and 9876500003; the numbers here are 9876500001 and 9876500002.
import {
  button,
  deletePhoneAccount,
  expect,
  expectHindiOnly,
  expectSql,
  field,
  lit,
  newUser,
  radio,
  test,
} from '../helpers';

const ONE = '919876500001';
const TWO = '919876500002';

test('a wrong SMS code is refused, and the number can be changed, with Hindi screens', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(/status of 400|status of 403|status of 422/); // the auth server refusing the wrong code
  deletePhoneAccount(ONE);
  deletePhoneAccount(TWO);
  const email = account();
  try {
    const page = await newApp();
    await newUser(page, email);

    // Add a number: the wrong code first, then the right one
    await page.goto('/settings/sign-in');
    await button(page, 'Add: Phone').click();
    await field(page, 'Mobile number').fill('98765 00001');
    await button(page, 'Send me a code').click();
    const box = page.getByRole('textbox', { name: /6-digit/ });
    await box.fill('999999');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(box).toHaveValue('');
    await expectSql(`select count(*) from auth.users where phone = ${lit(ONE)}`, '0');
    await box.fill('111111');
    await expect(page.getByLabel('Phone, +91 98765 00001')).toBeVisible();
    await expectSql(`select u.email from auth.users u where u.phone = ${lit(ONE)}`, email);

    // Change it to another number, going back once on the way
    await button(page, 'Change: Phone').click();
    await field(page, 'Mobile number').fill('98765 00002');
    await button(page, 'Back', true).click();
    await expect(page.getByLabel('Phone, +91 98765 00001')).toBeVisible();
    await button(page, 'Change: Phone').click();
    await field(page, 'Mobile number').fill('98765 00002');
    await button(page, 'Send me a code').click();
    await page.getByRole('textbox', { name: /6-digit/ }).fill('222222');
    await expect(page.getByLabel('Phone, +91 98765 00002')).toBeVisible();
    await expectSql(`select phone from auth.users where email = ${lit(email)}`, TWO);

    // Hindi, with both ways shown
    await page.goto('/settings');
    await button(page, /^Language/).click();
    await radio(page, 'हिंदी').click();
    await page.goto('/settings/sign-in');
    await expect(page.getByLabel(/\+91 98765 00002/)).toBeVisible();
    await expectHindiOnly(page, [email], 'ways to sign in with a phone');
  } finally {
    deletePhoneAccount(ONE);
    deletePhoneAccount(TWO);
  }
});
