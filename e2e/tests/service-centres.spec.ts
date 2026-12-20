// Service numbers: only checked ones reach the phone, and a claim calls them directly
import {
  addItem,
  button,
  expect,
  expectHindiOnly,
  expectSql,
  field,
  forceSync,
  lit,
  newUser,
  radio,
  sql,
  test,
  text,
  userId,
} from '../helpers';

// A made-up brand, so that real numbers in the local database don't matter
const BRAND = 'Zedtest';
const clean = () => sql(`delete from public.service_centres where brand like '${BRAND}%'`);

test.beforeAll(() => {
  clean();
  sql(`insert into public.service_centres (brand, phone, whatsapp, url, verified_at) values
    ('${BRAND}', '1800 000 0000', '919800000000', 'https://example.com', '2026-12-02'),
    ('${BRAND}two', '1800 000 0001', null, 'https://example.com', null)`);
});
test.afterAll(clean);

test('a checked number shows for the item’s brand; an unchecked one never does', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addItem(page, { name: `${BRAND} Fridge`, years: 2 });
  await forceSync(page);

  await button(page, 'Claim warranty').click();
  await field(page, 'Describe in a few words').fill('Not cooling');
  await button(page, 'Next').click();
  await button(page, 'Next').click();
  await expect(button(page, `Call ${BRAND}, 1800 000 0000`)).toBeVisible();
  await button(page, 'Done').click();
  await page.goto(`/service-centres?brand=${BRAND}`);
  await expect(text(page, `${BRAND} customer care`)).toBeVisible();
  await expect(text(page, 'Checked 2 Dec 2026')).toBeVisible();

  await field(page, 'Search a brand').fill(`${BRAND}two`);
  await expect(text(page, `We don't have ${BRAND}two yet`)).toBeVisible();
  await button(page, 'Ask us to add it').click();
  await expectSql(
    `select kind || ': ' || message from public.feedback where user_id = ${lit(userId(email))}`,
    `idea: Add service number: ${BRAND}two`,
  );

  await page.goto('/settings');
  await button(page, /^Language/).click();
  await radio(page, 'हिंदी').click();
  await page.goto(`/service-centres?brand=${BRAND}`);
  await expect(text(page, '2 दिसं 2026 को जाँचा गया')).toBeVisible();
  await page.screenshot({ path: process.env.E2E_SHOT });
  await expectHindiOnly(page, [BRAND], 'service centres');
});
