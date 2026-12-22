// "Is this covered?" in the real app, with the AI's answers stood in: the local server has no AI key.
// The server side has its own tests (supabase/functions/tests/ask_test.ts).
import type { Page } from '@playwright/test';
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
  test,
  text,
  vaultId,
} from '../helpers';

const TERMS = 'The motor is warranted for a period of ten years.';

async function standIn(page: Page, asked: { question: string }[]) {
  await page.route('**/functions/v1/ai-ask', async (route) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*, authorization, apikey, content-type',
    };
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (method === 'GET')
      return route.fulfill({ headers, json: { available: true, used: 2, limit: 20 } });
    asked.push(route.request().postDataJSON());
    return route.fulfill({
      headers,
      json: {
        outcome: 'ok',
        job: crypto.randomUUID(),
        answer: {
          verdict: 'covered',
          text: 'मोटर पर दस साल की वारंटी है।',
          quotes: [{ text: TERMS, document_id: null, page: null }],
        },
        usage: { used: 3, limit: 20 },
      },
    });
  });
}

test('paste the terms, agree, ask, and see the words behind the answer', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  const asked: { question: string }[] = [];
  await standIn(page, asked);
  await newUser(page, email);
  await addItem(page, { name: 'LG Washing Machine', years: 2 });
  await forceSync(page);

  await button(page, 'Is this covered?').click();
  await expect(text(page, 'Nothing to read yet')).toBeVisible();
  await button(page, 'Add warranty terms').click();
  await field(page, 'Or paste the text').fill(TERMS);
  await button(page, 'Save', true).click();
  await expect(text(page, 'Warranty terms you added')).toBeVisible();
  await forceSync(page);
  await expectSql(
    `select terms_text from public.coverages where vault_id = ${lit(vaultId(email))}`,
    TERMS,
  );

  await expect(text(page, 'Warranty terms you added')).toBeVisible();
  await button(page, 'Is it covered if it stops working?').click();
  await expect(text(page, 'Let AI read these papers?')).toBeVisible();
  expect(asked).toHaveLength(0);
  await button(page, 'Turn on and ask').click();
  await expect(text(page, 'Looks covered')).toBeVisible();
  await expect(text(page, `“${TERMS}”`)).toBeVisible();
  await expect(text(page, '17 questions left this month')).toBeVisible();
  expect(asked[0]!.question).toBe('Is it covered if it stops working?');
  await button(page, 'Start a claim').click();
  await expect(page).toHaveURL(/\/claim$/);

  // In Hindi
  const item = page.url().replace(/\/claim$/, '');
  await page.goto('/settings');
  await button(page, /^Language/).click();
  await radio(page, 'हिंदी').click();
  await page.goto(`${item}/ask`);
  await button(page, 'क्लेम करने के लिए क्या-क्या चाहिए?').click();
  await expect(text(page, 'वारंटी में लगता है')).toBeVisible();
  await expectHindiOnly(page, ['LG Washing Machine', TERMS], 'answer');
  await page.goto(`${item}/terms`);
  await expect(text(page, 'वारंटी की शर्तें')).toBeVisible();
  await expectHindiOnly(page, ['LG Washing Machine', TERMS], 'terms');
});
