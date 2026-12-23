import { button, expect, signUp, test, text, waitForTabs, field } from '../helpers';

test('onboarding all the way through: Simple Mode, owned things, notifications', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await signUp(page, account());

  await expect(page.getByRole('progressbar', { name: 'Step 1 of 4' })).toBeVisible();
  await expect(button(page, 'Skip')).toHaveCount(0); // the name is needed
  await button(page, 'Continue').click();
  await expect(text(page, 'Write your name.')).toBeVisible();
  await field(page, 'Your name').fill('Asha Verma');
  await button(page, 'Continue').click();

  await expect(page.getByRole('progressbar', { name: 'Step 2 of 4' })).toBeVisible();
  await page.getByRole('radio', { name: /^Simple/ }).click();
  await button(page, 'Continue').click();

  await expect(page.getByRole('progressbar', { name: 'Step 3 of 4' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Fridge' }).click();
  await page.getByRole('checkbox', { name: 'AC', exact: true }).click();
  await expect(text(page, '2 selected')).toBeVisible();
  await button(page, 'Continue').click();

  await expect(page.getByRole('progressbar', { name: 'Step 4 of 4' })).toBeVisible();
  await button(page, 'Allow notifications').click();
  await waitForTabs(page);
  await expect(page).toHaveURL(/home/);
  await expect(button(page, /^Add a bill/)).toBeVisible(); // Simple Mode Home
  await expect(page.getByRole('tab', { name: 'My things' })).toBeVisible();

  // Done is remembered: a reload goes straight Home, not back to onboarding
  await page.reload();
  await waitForTabs(page);
  await expect(page).toHaveURL(/home/);
});
