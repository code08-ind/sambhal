// What a free account is shown instead of the paid features in the app (01_PRD.md section 6): the summary
// email, WhatsApp reminders and "Is this covered?". The server's rule for the two messages is asked for
// real; the answers that need an email sender, a WhatsApp template or an AI key are stood in.
import type { Page } from '@playwright/test';
import {
  addItem,
  button,
  expect,
  forceSync,
  lit,
  makeAccount,
  newUser,
  setPlan,
  sql,
  test,
  text,
  userId,
} from '../helpers';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*, authorization, apikey, content-type',
};

async function standIn(page: Page, fn: string, json: unknown) {
  await page.route(`**/functions/v1/${fn}`, (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers })
      : route.fulfill({ headers, json }),
  );
}

test('the server allows the two messages only on a paid plan', async ({ account }) => {
  const email = account();
  const client = await makeAccount(email);
  const allowed = async () => {
    const { data, error } = await client.rpc('message_prefs_get');
    expect(error).toBeNull();
    return (data as { allowed: boolean }).allowed;
  };
  expect(await allowed()).toBe(false);
  setPlan(email, 'plus');
  expect(await allowed()).toBe(true);
  setPlan(email, 'free');
  expect(await allowed()).toBe(false);
  // And a family vault is refused to a Plus plan too: it takes the Family plan
  setPlan(email, 'plus');
  const { error } = await client.rpc('vault_create', { name: 'Garg family' });
  expect(error?.message).toBe('family_plan');
  expect(
    sql(
      `select count(*)::text from public.vaults where kind = 'family' and owner_id = ${lit(userId(email))}`,
    ),
  ).toBe('0');
});

test('summary email and WhatsApp reminders: a free account sees what a plan gives', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await standIn(page, 'message-settings', {
    email: { available: false, paid_only: true, address: email },
    whatsapp: { available: false, paid_only: true },
    digest_on: false,
    digest_language: 'en',
    wa_on: false,
    wa_kinds: ['warranty'],
    linked: false,
    phone: null,
  });
  await newUser(page, email);
  for (const [row, title, words] of [
    ['Monthly summary, Plus', 'This comes with a paid plan', /an email each month sums up/],
    [
      'WhatsApp reminders, Plus',
      "You've used your free WhatsApp reminders",
      /reminders come on WhatsApp too/,
    ],
  ] as const) {
    await page.goto('/settings/reminders');
    await button(page, row).click();
    await expect(text(page, title)).toBeVisible();
    await expect(text(page, words)).toBeVisible();
    await expect(page.getByRole('switch')).toHaveCount(0);
    await button(page, 'See plans').click();
    await expect(page).toHaveURL(/\/plans$/);
  }
});

test('"Is this covered?" on the free plan asks for a plan, not a question', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await standIn(page, 'ai-ask', { available: true, used: 0, limit: 0 });
  await newUser(page, account());
  await addItem(page, { name: 'LG Washing Machine', years: 2 });
  await forceSync(page);
  await button(page, 'Is this covered?').click();
  await expect(text(page, 'Answers come with a paid plan')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await button(page, 'See plans').click();
  await expect(page).toHaveURL(/\/plans$/);
});
