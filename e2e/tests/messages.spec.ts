// Monthly summary and WhatsApp reminders. What can be sent is stood in: the local server has no email
// sender. Choices, and stopping from the link in the email, are real.
import {
  button,
  expect,
  expectHindiOnly,
  expectSql,
  lit,
  newUser,
  radio,
  SITE,
  sql,
  test,
  text,
  userId,
} from '../helpers';

test('turn the summary on in the app, stop it from the email without logging in', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await page.route('**/functions/v1/message-settings', async (route) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*, authorization, apikey, content-type',
    };
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    return route.fulfill({
      headers,
      json: {
        email: { available: true, address: email },
        whatsapp: { available: true },
        digest_on: false,
        digest_language: 'en',
        wa_on: false,
        wa_kinds: ['warranty', 'return_window', 'renewal'],
        linked: false,
        phone: null,
      },
    });
  });
  await newUser(page, email);
  await page.goto('/settings/reminders');
  await button(page, 'Monthly summary, Off').click();
  await page.getByRole('switch', { name: 'Email me once a month' }).click();
  const choice = `select digest_on::text from public.message_prefs where user_id = ${lit(userId(email))}`;
  await expectSql(choice, 'true');
  await page.screenshot({ path: `${process.env.E2E_SHOT ?? '/tmp/sambhal'}-m1.png` });

  // Somebody else's browser, with the link from the email
  const token = sql(
    `select stop_token from public.message_prefs where user_id = ${lit(userId(email))}`,
  ).trim();
  const web = await newApp();
  await web.goto(`${SITE}/stop-emails#nonsense`);
  await expect(web.getByText(/^This link isn’t complete/)).toBeVisible();
  await web.goto(`${SITE}/hi/stop-emails#${token}`);
  await expect(web.getByRole('button', { name: 'ये ईमेल बंद करें' })).toBeEnabled();
  expect(sql(choice).trim()).toBe('true'); // opening the link alone changes nothing
  await web.getByRole('link', { name: 'English' }).click();
  await expect(web).toHaveURL(`${SITE}/stop-emails#${token}`);
  await web.getByRole('button', { name: 'Stop these emails' }).click();
  await expect(web.getByRole('heading', { name: 'Stopped' })).toBeVisible();
  await expectSql(choice, 'false');

  await page.goto('/settings');
  await button(page, /^Language/).click();
  await radio(page, 'हिंदी').click();
  await page.goto('/settings/monthly-summary');
  await expect(text(page, 'महीने में एक बार ईमेल भेजें')).toBeVisible();
  await expectHindiOnly(page, [email, 'English'], 'monthly summary');
  await page.goto('/settings/whatsapp-reminders');
  await expect(text(page, 'आपका WhatsApp अभी जुड़ा नहीं है')).toBeVisible();
  await expectHindiOnly(page, ['Samsung 253L Fridge', 'Meta'], 'WhatsApp reminders');
});
