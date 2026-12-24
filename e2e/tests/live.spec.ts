// What is changed on one device shows on the others within seconds, without touching them; and an account
// that exists is never set up again (docs/Phone Test Issues.md, 28 to 38). No forceSync here on purpose.
import type { Page } from '@playwright/test';
import {
  addItemTo,
  button,
  codesFor,
  createFamily,
  expect,
  field,
  inviteCode,
  joinWithCode,
  latestCode,
  logIn,
  newUser,
  pick,
  SITE,
  tab,
  test,
  text,
} from '../helpers';

/** Far below the 60 seconds of the timer, and the 15 of the one without messages */
const SOON = { timeout: 9_000 };

async function rename(page: Page, name: string) {
  await button(page, 'Settings').click();
  await button(page, /^Your account:/).click();
  await field(page, 'Your name').fill(name);
  await button(page, 'Save', true).click();
  await expect(text(page, 'Name saved.')).toBeVisible();
}

test('a second phone gets the name, and every change goes both ways by itself', async ({
  newApp,
  account,
}) => {
  test.setTimeout(240_000);
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  const b = await newApp();
  await logIn(b, email, [await latestCode(email)]);
  await expect(b).toHaveURL(/home/);
  await expect(text(b, /Asha/)).toBeVisible();

  // A thing, its edit, and its going
  await tab(b, 'Items').click();
  await addItemTo(a, { name: 'Live Kettle' });
  await expect(button(b, /^Live Kettle/)).toBeVisible(SOON);
  await button(a, 'More').click();
  await button(a, /^Edit details/).click();
  await field(a, /^Name/).fill('Red Kettle');
  await button(a, 'Save', true).click();
  await expect(button(b, /^Red Kettle/)).toBeVisible(SOON);
  await button(a, 'Back', true).click();

  // Name, theme and mode from the settings
  await tab(b, 'Home').click();
  await tab(a, 'Home').click();
  await rename(b, 'Asha Sharma');
  await button(b, 'Back', true).click();
  await button(a, 'Settings').click();
  await expect(button(a, /^Your account: Asha Sharma/)).toBeVisible(SOON);
  await button(b, 'Settings').click();
  await pick(b, /^Theme/, 'Dark', true);
  await expect(button(a, /^Theme.*Dark/)).toBeVisible(SOON);
});

test('somebody who joins shows on the open Family screen, and the website keeps up', async ({
  newApp,
  account,
}) => {
  test.setTimeout(240_000);
  const [amit, jivan] = [account(), account()];
  const [a, b] = [await newApp(), await newApp()];
  await Promise.all([newUser(a, amit), newUser(b, jivan)]);
  await createFamily(a, 'Garg family');

  const web = await newApp({ viewport: { width: 1440, height: 900 } });
  await web.goto(`${SITE}/app`);
  const used = [await latestCode(amit)];
  await expect(async () => {
    await web.locator('#email').fill(amit);
    await web.locator('#email').press('Enter');
    await expect(web.locator('#code')).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  await web.locator('#code').fill(await latestCode(amit, used));
  await web.locator('#code').press('Enter');
  await expect(web.getByRole('searchbox')).toBeVisible();

  await joinWithCode(b, await inviteCode(a));
  // Amit's phone is not touched
  await expect(text(a, '2 members', false)).toBeVisible(SOON);
  await addItemTo(b, { name: 'Jivan Mixer', vault: 'Garg family' });
  await expect(web.getByText('Jivan Mixer').first()).toBeVisible(SOON);
});

test('Create account with an email that has one is refused without a code, and Log in takes it along', async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  const sent = await codesFor(email);
  const b = await newApp();
  await b.goto('/sign-up');
  const box = b.getByRole('textbox').first();
  await box.fill(email, { timeout: 120_000 });
  await box.press('Enter');
  await expect(text(b, /^This email already has an account/)).toBeVisible();
  await b.waitForTimeout(3000); // time for a mail that must not come
  expect(await codesFor(email)).toEqual(sent);
  await button(b, 'Log in', true).click();
  await expect(b).toHaveURL(/log-in/);
  await button(b, 'Send me a code').click();
  await b.getByRole('textbox', { name: /6-digit/ }).fill(await latestCode(email, sent));
  await expect(b).toHaveURL(/home/);
  await expect(text(b, /Asha/)).toBeVisible();
});
