// Buying and cancelling a plan on the website. Razorpay's window and the server's answers are stand-ins
// here; the server's own part is in supabase/functions/tests/payments_test.ts.
import type { Page } from '@playwright/test';
import { expect, expectHindiOnly, latestCode, makeAccount, SITE, test } from '../helpers';

async function logIn(page: Page, email: string, path: string) {
  const used = [await latestCode(email)];
  await page.waitForTimeout(1100); // one code a second
  await page.goto(SITE + path);
  await page.locator('#email').fill(email);
  await page.locator('#email').press('Enter');
  await page.locator('#code').fill(await latestCode(email, used));
  await page.locator('#code').press('Enter');
  await expect(page.getByRole('navigation').getByRole('button').first()).toBeVisible();
}
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
};

async function pretend(page: Page) {
  const free = {
    plan: 'free',
    from_family: false,
    period: null,
    paid_until: null,
    amount_paise: null,
    renews: false,
    payment_failed: false,
    available: true,
    test: true,
  };
  let now: Record<string, unknown> = free;
  const asked: Record<string, unknown>[] = [];
  await page.route('**/functions/v1/subscription', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const say = (json: unknown) => route.fulfill({ json, headers: cors });
    if (req.method() === 'GET') return say(now);
    const body = req.postDataJSON() as Record<string, unknown>;
    asked.push(body);
    if (body.action === 'start') {
      return say({ outcome: 'ok', subscription_id: 'sub_test1', key_id: 'rzp_test_1' });
    }
    now =
      body.action === 'confirm'
        ? {
            ...free,
            plan: 'family',
            period: 'month',
            paid_until: '2027-01-23T10:00:00Z',
            renews: true,
          }
        : { ...now, renews: false };
    return say({ outcome: 'ok', ...now });
  });
  await page.route('https://checkout.razorpay.com/v1/checkout.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.Razorpay = class {
        constructor(o) { this.o = o; window.opened = { ...o, handler: undefined, modal: undefined }; }
        open() {
          if (window.closeIt) return this.o.modal.ondismiss();
          this.o.handler({ razorpay_payment_id: 'pay_1', razorpay_signature: 'abc' });
        }
      };`,
    }),
  );
  return asked;
}

test('a plan is bought and cancelled', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  const page = await newApp({ viewport: { width: 360, height: 780 } });
  const asked = await pretend(page);
  await logIn(page, email, '/app');
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  const card = page.getByRole('region', { name: 'Your plan' });
  await expect(card.getByText('Test mode', { exact: false })).toBeVisible();
  await expect(card.getByText('₹999/year', { exact: true })).toBeVisible();
  await expect(card.getByText('Save 35%')).toBeVisible();
  await card.getByText('Family', { exact: true }).click();
  await expect(card.getByText('Save 33%')).toBeVisible();
  await card.getByText('Monthly').click();

  // Closing the window costs nothing and says nothing
  await page.evaluate(() => Object.assign(window, { closeIt: true }));
  await card.getByRole('button', { name: 'Pay ₹249/month' }).click();
  await expect(card.getByRole('button', { name: 'Pay ₹249/month' })).toBeEnabled();
  expect(asked.map((a) => a.action)).toEqual(['start']);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);

  await page.evaluate(() => Object.assign(window, { closeIt: false }));
  await card.getByRole('button', { name: 'Pay ₹249/month' }).click();
  await expect(card.getByText('Your plan is on', { exact: false })).toBeVisible();
  await expect(card.getByText('Renews on 23 Jan 2027')).toBeVisible();
  expect(asked.at(-1)).toEqual({
    action: 'confirm',
    subscription_id: 'sub_test1',
    payment_id: 'pay_1',
    signature: 'abc',
  });
  const opened = await page.evaluate(() => (window as never as { opened: object }).opened);
  expect(opened).toMatchObject({
    key: 'rzp_test_1',
    subscription_id: 'sub_test1',
    name: 'Sambhal',
  });

  await card.getByRole('button', { name: 'Cancel plan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Keep it' }).click();
  await card.getByRole('button', { name: 'Cancel plan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel plan' }).click();
  await expect(card.getByText('Ends on 23 Jan 2027')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Cancel plan' })).toHaveCount(0);
});

test('the plan card in Hindi, and nothing for sale while payments are off', async ({
  newApp,
  account,
}) => {
  const email = account();
  await makeAccount(email);
  const page = await newApp({ viewport: { width: 1280, height: 900 } });
  await logIn(page, email, '/app'); // the real server, which has no Razorpay keys here
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  const card = page.getByRole('region', { name: 'Your plan' });
  await expect(card.getByText('Free · ₹0')).toBeVisible();
  await expect(card.getByRole('button')).toHaveCount(0);

  await pretend(page);
  await page.goto(`${SITE}/hi/app`);
  await page.getByRole('navigation').getByRole('button', { name: 'सेटिंग्स', exact: true }).click();
  await expect(page.getByText('टेस्ट मोड', { exact: false })).toBeVisible();
  await expectHindiOnly(page, [email, email.split('@')[0] ?? ''], 'plan', [
    'EN',
    'English', // the language switch
    'Razorpay',
    'UPI',
    'AI',
  ]);
});
