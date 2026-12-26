// Buying and cancelling a plan on the website. Razorpay's window and the server's answers are stand-ins
// here; the server's own part is in supabase/functions/tests/payments_test.ts.
import type { Page } from '@playwright/test';
import {
  expect,
  expectHindiOnly,
  expectSql,
  latestCode,
  lit,
  makeAccount,
  SITE,
  sql,
  test,
} from '../helpers';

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

const offer = (plan: 'plus' | 'family', period: 'month' | 'year', more = {}) => ({
  plan,
  period,
  starts: null,
  auto: true,
  credit_paise: 0,
  pay_paise: { plus: { month: 14900, year: 119900 }, family: { month: 29900, year: 249900 } }[plan][
    period
  ],
  ...more,
});
const ENDS = '2027-01-23T18:30:00Z'; // midnight in India

async function pretend(page: Page, start = {}, after = {}) {
  const free = {
    plan: 'free',
    from_family: false,
    period: null,
    paid_until: null,
    amount_paise: null,
    renews: false,
    payment_failed: false,
    next: null,
    available: true,
    test: true,
    offers: [
      offer('plus', 'year'),
      offer('plus', 'month'),
      offer('family', 'year'),
      offer('family', 'month'),
    ],
  };
  let now: Record<string, unknown> = { ...free, ...start };
  const asked: Record<string, unknown>[] = [];
  await page.route('**/functions/v1/subscription', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const say = (json: unknown) => route.fulfill({ json, headers: cors });
    if (req.method() === 'GET') return say(now);
    const body = req.postDataJSON() as Record<string, unknown>;
    asked.push(body);
    if (body.action === 'receipts') {
      return say({
        receipts: [
          {
            payment_id: 'pay_1',
            paid_at: '2026-12-25T04:30:00Z',
            plan: 'family',
            period: 'month',
            amount_paise: 17900,
            credit_paise: 12000,
            refunded_paise: 0,
            from: '2026-12-25T04:30:00Z',
            until: '2027-01-24T18:30:00Z',
          },
        ],
      });
    }
    if (body.action === 'start') {
      return say({
        outcome: 'ok',
        id: body.once ? 'order_test1' : 'sub_test1',
        key_id: 'rzp_test_1',
      });
    }
    // Long enough to see that the page says it is checking
    if (body.action === 'confirm') await new Promise((r) => setTimeout(r, 1500));
    now =
      body.action === 'confirm'
        ? {
            ...free,
            plan: 'family',
            period: 'month',
            paid_until: ENDS,
            renews: true,
            offers: [],
            ...after,
          }
        : { ...now, renews: false };
    return say({ outcome: 'ok', ...now });
  });
  await page.route('https://checkout.razorpay.com/v1/checkout.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.Razorpay = class {
        constructor(o) { this.o = o; window.opened = { ...o, handler: undefined, modal: undefined }; }
        on(event, then) { this.failed = then; }
        open() {
          if (window.refuse) this.failed();
          if (window.closeIt || window.refuse) return this.o.modal.ondismiss();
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

  // No plan or length is chosen for them, and the prices are there before they choose
  await expect(card.getByRole('radio')).toHaveCount(2);
  await expect(card.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(card.getByText('Plus ₹1,199/year · Family ₹2,499/year')).toBeVisible();
  await expect(card.getByText('Save 30%')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Choose a plan' })).toBeDisabled();
  await card.getByText('Yearly').click();
  await expect(card.getByRole('radio', { checked: true })).toHaveCount(1);
  await expect(card.getByRole('button', { name: 'Choose a plan' })).toBeDisabled();
  await card.getByText('Plus', { exact: true }).click();
  await expect(card.getByText('₹1,199/year', { exact: true })).toBeVisible();
  await expect(card.getByText('Save 33%')).toBeVisible();
  await card.getByText('Family', { exact: true }).click();
  await expect(card.getByText('Save 30%')).toBeVisible();
  await card.getByText('Monthly').click();

  // Nothing is chosen for them: a renewal is never agreed to by default
  await expect(
    card.getByRole('radio', { name: /Renew automatically|Pay once/, checked: true }),
  ).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Choose how to pay' })).toBeDisabled();
  await expect(card.getByText('no GST is charged', { exact: false })).toBeVisible();
  await expect(card.getByRole('link', { name: 'Seller details' })).toHaveAttribute(
    'href',
    '/contact',
  );
  await card.getByText('Renew automatically').click();
  await expect(
    card.getByText('₹299 is taken today, then every month until you cancel.', { exact: false }),
  ).toBeVisible();

  // Closing the window costs nothing and says nothing
  await page.evaluate(() => Object.assign(window, { closeIt: true }));
  await card.getByRole('button', { name: 'Pay ₹299/month' }).click();
  await expect(card.getByRole('button', { name: 'Pay ₹299/month' })).toBeEnabled();
  expect(asked.map((a) => a.action)).toEqual(['start']);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);

  // Refused by the bank: a banner that goes by itself, and the words stay on the card
  await page.evaluate(() => Object.assign(window, { closeIt: false, refuse: true }));
  await card.getByRole('button', { name: 'Pay ₹299/month' }).click();
  const refused = page.getByText('Payment didn’t go through');
  await expect(refused).toBeVisible();
  await expect(refused).toBeHidden({ timeout: 8000 });
  await expect(card.getByText('Your plan hasn’t changed.', { exact: false })).toBeVisible();

  await page.evaluate(() => Object.assign(window, { refuse: false }));
  await card.getByRole('button', { name: 'Pay ₹299/month' }).click();
  await expect(page.getByRole('dialog', { name: /Checking your payment/ })).toBeVisible();
  await expect(page.getByText('You’re on Family')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText('You’re on Family')).toHaveCount(0);
  await expect(card.getByText('Your plan is on', { exact: false })).toBeVisible();
  await expect(card.getByText('Renews on 24 Jan 2027')).toBeVisible();
  expect(asked.at(-1)).toEqual({
    action: 'confirm',
    id: 'sub_test1',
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
  await expect(page.getByRole('dialog')).toContainText('until 23 Jan 2027');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel plan' }).click();
  await expect(page.getByText('Plan cancelled')).toBeVisible();
  await expect(card.getByText('Ends on 23 Jan 2027')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Cancel plan' })).toHaveCount(0);
});

test('moving between plans', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  const page = await newApp({ viewport: { width: 360, height: 780 } });
  const plus = { plan: 'plus', period: 'month', paid_until: ENDS, renews: false };
  const later = { starts: ENDS };
  const moved = {
    renews: false,
    offers: [offer('plus', 'year', later), offer('family', 'month', later)],
  };
  const asked = await pretend(
    page,
    {
      ...plus,
      offers: [
        offer('plus', 'year', later),
        offer('plus', 'month', later),
        offer('family', 'year', { auto: false, credit_paise: 12000, pay_paise: 237900 }),
        offer('family', 'month', { auto: false, credit_paise: 12000, pay_paise: 17900 }),
      ],
    },
    moved,
  );
  await logIn(page, email, '/app');
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  const card = page.getByRole('region', { name: 'Your plan' });
  await expect(card.getByText('Ends on 23 Jan 2027')).toBeVisible();
  await expect(card.getByRole('radio')).toHaveCount(0);
  await card.getByRole('button', { name: 'Change or extend plan' }).click();
  await card.getByText('Monthly').click();
  await expect(card.getByText('Starts on 24 Jan 2027, when your plan ends')).toBeVisible();

  // Family starts at once, with the rest of Plus taken off, and is paid once
  await card.getByText('Family', { exact: true }).click();
  await expect(
    card.getByText('₹299/month, less ₹120 for the time left on your plan'),
  ).toBeVisible();
  await expect(card.getByText('Renew automatically')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
  await card.getByRole('button', { name: 'Pay ₹179' }).click();
  await expect(page.getByText('You’re on Family')).toBeVisible();
  expect(asked[0]).toEqual({ action: 'start', plan: 'family', period: 'month', once: true });
  expect(asked.at(-1)).toMatchObject({ action: 'confirm', id: 'order_test1' });
  const opened = await page.evaluate(() => (window as never as { opened: object }).opened);
  expect(opened).toMatchObject({ order_id: 'order_test1', amount: 17900, currency: 'INR' });
  expect(opened).not.toHaveProperty('subscription_id');

  // Then renewing by itself, from the day it ends
  Object.assign(moved, {
    next: { plan: 'family', period: 'month', starts: ENDS, until: null, renews: true },
  });
  await card.getByRole('button', { name: 'Change or extend plan' }).click();
  // Only one plan is left for a month, so there is nothing to choose
  await card.getByText('Monthly').click();
  await card.getByText('Renew automatically').click();
  await card.getByRole('button', { name: 'Agree to ₹299/month' }).click();
  await expect(page.getByText('Family is set for 24 Jan 2027')).toBeVisible();
  await expect(card.getByText('Then Family from 24 Jan 2027, ₹299/month')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Cancel plan' })).toBeVisible();
});

test('a payment that fails leads to the feedback form, filled in', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  const page = await newApp({ viewport: { width: 360, height: 780 } });
  await pretend(page);
  await logIn(page, email, '/app');
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  await page.evaluate(() => Object.assign(window, { refuse: true }));
  await page.getByText('Yearly').click();
  await page.getByText('Plus', { exact: true }).click();
  await page.getByText('Renew automatically').click();
  await page.getByRole('button', { name: 'Pay ₹1,199/year' }).click();
  const banner = page.getByRole('alert').filter({ hasText: 'Payment didn’t go through' });
  await banner.getByRole('link', { name: 'Tell us about it' }).hover();
  await page.waitForTimeout(6000); // it waits while somebody is about to press it
  await banner.getByRole('link', { name: 'Tell us about it' }).click();
  await expect(page).toHaveURL(`${SITE}/feedback?about=payment`);
  await expect(page.locator('#message')).toHaveValue(/^I had a problem paying/);
  await expect(page.locator('#email')).toHaveValue(email);
  const words = `I had a problem paying ${email}`;
  await page.locator('#message').fill(words);
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await expectSql(
    `select kind || '/' || platform || '/' || reply_email from public.feedback where message = ${lit(words)}`,
    `issue/web/${email}`,
  );
  sql(`delete from public.feedback where message = ${lit(words)}`);
});

test('a receipt, in the look of the claim kit', async ({ newApp, account }) => {
  const email = account();
  await makeAccount(email);
  const page = await newApp({ viewport: { width: 360, height: 780 } });
  await pretend(page, { has_receipts: true });
  await logIn(page, email, '/app');
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Payments and receipts' }).click();
  await page.getByRole('button', { name: 'Receipt of 25 Dec 2026, ₹179' }).click();
  const paper = page.getByRole('article');
  await expect(paper.getByRole('heading', { name: 'Payment receipt' })).toBeVisible();
  for (const words of ['24 Jan 2027', '₹299', '− ₹120', 'No GST is charged.', email]) {
    await expect(paper.getByText(words, { exact: false }).first()).toBeVisible();
  }
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeHidden();
  if (process.env.RECEIPT_PDF) {
    await page.pdf({ path: process.env.RECEIPT_PDF, format: 'A4', printBackground: true });
  }
  await page.emulateMedia({ media: 'screen' });
  await page.getByRole('button', { name: 'Back to settings' }).click();
  await expect(page.getByRole('region', { name: 'Your plan' })).toBeVisible();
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
