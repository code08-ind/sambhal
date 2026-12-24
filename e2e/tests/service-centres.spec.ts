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

// One after the other: they share the brand
test.describe.configure({ mode: 'serial' });
test.beforeAll(() => {
  clean();
  sql(`insert into public.service_centres (brand, phone, whatsapp, url, verified_at) values
    ('${BRAND}', '1800 000 0000', '919800000000', 'https://example.com', '2026-12-02'),
    ('${BRAND}two', '1800 000 0001', null, 'https://example.com', null)`);
  sql(`insert into public.service_centres (brand, phone, url, seen_at) values
    ('${BRAND}site', '1800 000 0002', 'https://example.com', '2026-12-24')`);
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
  await expect(text(page, `We don't have ${BRAND}two's number yet`)).toBeVisible();
  await field(page, 'Search a brand').fill(`${BRAND}site`);
  await expect(text(page, `From ${BRAND}site's website, not checked by us`)).toBeVisible();
  await field(page, 'Search a brand').fill(`${BRAND}two`);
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
  await expectHindiOnly(page, [`${BRAND}site`, BRAND], 'service centres');
});

test('centres near you, with the position rounded before it leaves', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 28.56781, longitude: 77.23456, accuracy: 20 });
  let asked: { lat?: number; lng?: number } = {};
  await page.route('**/functions/v1/service-centres-near', async (route) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*, authorization, apikey, content-type',
    };
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (method === 'GET') return route.fulfill({ headers, json: { available: true } });
    asked = route.request().postDataJSON();
    const closes = new Date(Date.now() + 60_000).toISOString();
    const centre = { phone: '011 0000 0000', open_now: true, closes_at: closes, opens_at: null };
    const more = { address: 'Lajpat Nagar, New Delhi', lng: 77.24, maps_url: null, credits: [] };
    return route.fulfill({
      headers,
      json: {
        outcome: 'ok',
        centres: [
          { id: '2', name: `${BRAND} Centre, Karol Bagh`, lat: 28.65, ...centre, ...more },
          { id: '1', name: `${BRAND} Centre, Lajpat Nagar`, lat: 28.57, ...centre, ...more },
        ],
      },
    });
  });
  await newUser(page, account());
  await forceSync(page);
  await page.goto(`/service-centres?brand=${BRAND}`);
  await button(page, 'Use my location').click();
  await expect(text(page, `${BRAND} Centre, Lajpat Nagar`)).toBeVisible();
  await expect(text(page, /^0\.6 km · Open until /)).toBeVisible();
  await expect(text(page, 'Google Maps', true)).toBeVisible();
  expect([asked.lat, asked.lng]).toEqual([28.57, 77.23]);
  await page.screenshot({ path: process.env.E2E_SHOT, fullPage: true });
});
