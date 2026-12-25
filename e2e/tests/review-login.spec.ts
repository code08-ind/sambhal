// The log-in of Google Play's reviewers (functions/review-sign-in): one address, always the same code.
// Needs REVIEW_CODE=246810 in the functions' settings (README).
import type { Page } from '@playwright/test';
import {
  button,
  codesFor,
  deleteAccountRows,
  expect,
  field,
  lit,
  skipOnboarding,
  sql,
  test,
  text,
  userId,
} from '../helpers';

const EMAIL = 'play-review@roznio.com';
const CODE = '246810';
const emails = () =>
  sql(`select email from auth.users where email like 'play-review%@roznio.com'`).split('\n');
const clear = () => {
  for (const e of emails().filter(Boolean)) deleteAccountRows(e);
  sql('delete from public.review_tries');
};

async function enter(page: Page, code: string) {
  await page.goto('/log-in');
  const box = page.getByRole('textbox').first();
  await box.fill(EMAIL, { timeout: 120_000 });
  await box.press('Enter');
  await page.getByRole('textbox', { name: /6-digit/ }).fill(code);
}

test('a Play reviewer gets in without an email, and again after deleting the account', async ({
  newApp,
  allowError,
}) => {
  allowError(/status of 40[13]/); // the wrong code, and the sign-out after the deletion
  clear();
  try {
    const mails = (await codesFor(EMAIL)).length;
    const page = await newApp();
    await enter(page, '111111');
    await expect(text(page, /That code didn't work/)).toBeVisible();
    await page.getByRole('textbox', { name: /6-digit/ }).fill(CODE);
    await skipOnboarding(page, true, 'Play Review');
    const first = userId(EMAIL);
    expect(sql(`select public.current_plan(${lit(first)})`)).toBe('family');
    expect((await codesFor(EMAIL)).length).toBe(mails);

    await button(page, 'Settings').click();
    await button(page, 'Delete account', true).click();
    await page.getByRole('checkbox', { name: /I understand/ }).click();
    await field(page, /Type DELETE/).fill('DELETE');
    await button(page, 'Delete account', true).last().click();
    await expect(page).toHaveURL(/welcome|launch/);

    await enter(page, CODE);
    await skipOnboarding(page, true, 'Play Review');
    expect(userId(EMAIL)).not.toBe(first);
    expect(sql(`select public.current_plan(${lit(userId(EMAIL))})`)).toBe('family');
  } finally {
    clear();
  }
});
