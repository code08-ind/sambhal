// Phase 5 review: logging in to the app with a phone number, the only way to sign in staying put, and a
// number that another account already has. These need the numbers 919876500005 (code 555555) and
// 919876500006 (code 666666) in supabase/config.jsonc's test_otp; without them they are skipped.
import { execFileSync } from 'node:child_process';
import type { Page } from '@playwright/test';
import {
  addItem,
  button,
  deletePhoneAccount,
  expect,
  expectSql,
  field,
  lit,
  newUser,
  radio,
  skipOnboarding,
  syncUntil,
  tab,
  test,
  text,
  waitForTabs,
} from '../helpers';

const FIVE = { number: '919876500005', typed: '98765 00005', code: '555555' };
const SIX = { number: '919876500006', typed: '98765 00006', code: '666666' };

/** Whether the running auth server knows the number (it reads test_otp when the stack starts) */
const known = (number: string) =>
  execFileSync('docker', ['inspect', 'supabase_auth_sambhal', '--format', '{{.Config.Env}}'], {
    encoding: 'utf8',
  }).includes(`${number}:`);
const WHY = 'the local auth server has no test code for this number (supabase/config.jsonc)';

async function sendCode(page: Page, path: '/sign-up' | '/log-in', typed: string) {
  await page.goto(path);
  await radio(page, 'WhatsApp').click();
  await field(page, 'Mobile number').fill(typed);
  await button(page, 'Send me a code').click();
  await expect(page.getByRole('textbox', { name: /6-digit/ })).toBeVisible();
}
const typeCode = (page: Page, code: string) =>
  page.getByRole('textbox', { name: /6-digit/ }).fill(code);

test('a phone account logs in on a second phone and finds its things; its only way in stays', async ({
  newApp,
}) => {
  test.skip(!known(FIVE.number), WHY);
  deletePhoneAccount(FIVE.number);
  try {
    const a = await newApp();
    await sendCode(a, '/sign-up', FIVE.typed);
    await typeCode(a, FIVE.code);
    await skipOnboarding(a);
    await addItem(a, { name: 'Phoneonly Kettle', years: 1 });
    const onServer = `select string_agg(i.name, ',') from public.items i join public.vaults v on v.id = i.vault_id
       join auth.users u on u.id = v.owner_id where u.phone = ${lit(FIVE.number)}`;
    await syncUntil(a, () => expectSql(onServer, 'Phoneonly Kettle', 1000));

    const b = await newApp();
    await sendCode(b, '/log-in', FIVE.typed);
    await typeCode(b, FIVE.code);
    await waitForTabs(b);
    await tab(b, 'Items').click();
    await syncUntil(b, () => expect(button(b, /^Phoneonly Kettle/)).toBeVisible({ timeout: 3000 }));

    await b.goto('/settings/sign-in');
    await expect(b.getByLabel('Phone, +91 98765 00005')).toBeVisible();
    await expect(button(b, 'Add: Email')).toBeVisible();
    await expect(button(b, /^Remove/)).toHaveCount(0);
  } finally {
    deletePhoneAccount(FIVE.number);
  }
});

test('a number that another account has cannot be added to this one', async ({
  newApp,
  account,
  allowError,
}) => {
  test.skip(!known(SIX.number), WHY);
  allowError(/status of 4(00|03|09|22)/); // the auth server refusing the taken number
  deletePhoneAccount(SIX.number);
  const email = account();
  try {
    const owner = await newApp();
    await sendCode(owner, '/sign-up', SIX.typed);
    await typeCode(owner, SIX.code);
    await skipOnboarding(owner);

    const page = await newApp();
    await newUser(page, email);
    await page.goto('/settings/sign-in');
    await button(page, 'Add: Phone').click();
    await field(page, 'Mobile number').fill(SIX.typed);
    await button(page, 'Send me a code').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(text(page, /number/i)).toBeVisible();
    await expect(page.getByRole('textbox', { name: /6-digit/ })).toHaveCount(0);
    await expectSql(
      `select coalesce(nullif(phone, ''), 'none') from auth.users where email = ${lit(email)}`,
      'none',
    );
  } finally {
    deletePhoneAccount(SIX.number);
  }
});
