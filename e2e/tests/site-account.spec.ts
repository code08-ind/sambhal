// Logged in, the public pages say who, and can log out (apps/web Account.tsx)
import {
  expect,
  expectSql,
  latestCode,
  lit,
  makeAccount,
  SITE,
  sql,
  test,
  userId,
} from '../helpers';

test('the top bar shows who is logged in, and logs out', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  sql(`update public.profiles set display_name = 'Amit Garg' where id = ${lit(userId(email))}`);
  const page = await newApp({ viewport: { width: 1440, height: 900 } });
  const top = page.getByRole('banner');
  await page.goto(SITE);
  await expect(top.getByRole('link', { name: 'Log in' })).toBeVisible();

  const used = [await latestCode(email)];
  await page.waitForTimeout(1100); // one code a second
  await top.getByRole('link', { name: 'Log in' }).click();
  await page.locator('#email').fill(email);
  await page.locator('#email').press('Enter');
  await page.locator('#code').fill(await latestCode(email, used));
  await page.locator('#code').press('Enter');
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();

  // The name comes slowly: its place stays empty, and never has the email. Then every page has it at once
  await page.route('**/rest/v1/profiles?*', async (r) => {
    await page.waitForTimeout(1500);
    await r.continue();
  });
  await page.evaluate(() => sessionStorage.removeItem('sambhal-name'));
  await page.goto(SITE);
  const late = top.getByRole('button', { name: /^Your account/ });
  await expect(top.getByRole('link', { name: 'Log in' })).toHaveCount(0);
  await expect(late).toHaveCount(0);
  await expect(late).toHaveAccessibleName('Your account: Amit Garg');
  await page.evaluate(() => sessionStorage.removeItem('sambhal-name'));
  await page.goto(`${SITE}/app`);
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);
  await expect(top.getByText('Amit Garg')).toBeVisible();

  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // By the logo, and after a reload
  await page.getByRole('link', { name: 'Sambhal' }).first().click();
  const who = top.getByRole('button', { name: 'Your account: Amit Garg' });
  await expect(who).toBeVisible();
  await page.reload();
  await expect(who).toContainText('Amit');
  await expect(top.getByRole('link', { name: 'Log in' })).toHaveCount(0);
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Log in' })).toHaveCount(0);

  await who.click();
  await expect(top.getByText(email)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('menu.png') });
  await page.keyboard.press('Escape');
  await expect(top.getByText(email)).toHaveCount(0);
  await expect(who).toBeFocused();

  // On a small phone, in Hindi: nothing runs off the page
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(`${SITE}/hi`);
  await top.getByRole('button', { name: 'आपका अकाउंट: Amit Garg' }).click();
  await expect(top.getByRole('link', { name: 'मेरा डैशबोर्ड' })).toBeInViewport({ ratio: 1 });
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(wide).toBe(0);
  await page.screenshot({ path: test.info().outputPath('small.png') });

  await top.getByRole('button', { name: 'लॉग आउट' }).click();
  await expect(top.getByRole('link', { name: 'लॉग इन' })).toBeVisible();
  await page.goto(`${SITE}/app`);
  await expect(page.locator('#email')).toBeVisible();
  // Only here: the account itself is as it was
  await expectSql(
    `select count(*)::text from public.profiles where id = ${lit(userId(email))}`,
    '1',
  );
});
