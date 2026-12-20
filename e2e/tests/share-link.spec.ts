// Share one thing by link (FR-SHR-3): made on the phone, opened by a stranger in a browser
import {
  addItem,
  button,
  expect,
  expectHindiOnly,
  forceSync,
  lit,
  newUser,
  radio,
  SITE,
  sql,
  syncUntil,
  test,
  text,
  vaultId,
  vaultRows,
} from '../helpers';

test('a link shows the thing to a stranger, counts, and ends when stopped', async ({
  newApp,
  account,
  browser,
}) => {
  const email = account();
  const phone = await newApp();
  await newUser(phone, email);
  await addItem(phone, { name: 'Sony Bravia TV', years: 2 });
  await syncUntil(phone, async () =>
    expect(vaultRows(email, 'items', 'name')).toBe('Sony Bravia TV'),
  );
  sql(`update public.items set serial_no = 'SER-1', notes = 'PRIVATE NOTE', price_paise = 5499000
       where vault_id = ${lit(vaultId(email))}`);

  await button(phone, 'More').click();
  await button(phone, /^Share by link/).click();
  await radio(phone, '1 day').click();
  await button(phone, 'Make link').click();
  await expect(text(phone, 'Your link is ready')).toBeVisible();
  const copy = button(phone, /^Copy: /);
  const url = (await copy.getAttribute('aria-label'))!.replace('Copy: ', '');
  expect(url).toMatch(new RegExp(`^${SITE}/s/[2-9A-HJ-NP-Za-km-z]{12}$`));

  // A stranger: another browser, no account
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Sony Bravia TV' })).toBeVisible();
  await expect(page.getByText(/^2 years of warranty left$/)).toBeVisible();
  const body = await page.locator('body').innerText();
  expect(body).not.toMatch(/SER-1|PRIVATE NOTE|54,990|@example\.com/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  await page.getByRole('link', { name: 'हिंदी' }).click();
  await expect(page).toHaveURL(url.replace('/s/', '/hi/s/'));
  await expect(page.getByText('संभाल ऐप लें')).toBeVisible();
  await page.goto(`${SITE}/s/222222222222`);
  await expect(page.getByRole('heading', { name: 'This link has ended' })).toBeVisible();

  // The owner sees it was opened, and stops it
  await button(phone, 'Close').last().click();
  await phone.goto('/settings/shared-links');
  await expect(text(phone, /opened 2 times$/)).toBeVisible();
  await button(phone, 'Stop', true).click();
  await expect(text(phone, /^Ended /)).toBeVisible();
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'This link has ended' })).toBeVisible();
  expect(problems).toEqual([]);
  await context.close();
});

test('the share screens in Hindi', async ({ newApp, account }) => {
  const email = account();
  const phone = await newApp();
  await newUser(phone, email);
  await addItem(phone, { name: 'Sony Bravia TV', years: 2 });
  await forceSync(phone);
  const item = phone.url();
  await phone.goto('/settings');
  await button(phone, /^Language/).click();
  await radio(phone, 'हिंदी').click();
  await phone.goto(`${item}/share`);
  await button(phone, 'लिंक बनाएँ').click();
  await expect(text(phone, 'आपका लिंक तैयार है')).toBeVisible();
  await expect(button(phone, new RegExp(`${SITE}/hi/s/`))).toBeVisible();
  await phone.goto('/settings/shared-links');
  await expect(text(phone, 'Sony Bravia TV')).toBeVisible();
  await expectHindiOnly(phone, ['Sony Bravia TV'], 'shared links');
});
