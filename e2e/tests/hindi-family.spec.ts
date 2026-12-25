import {
  button,
  expect,
  expectHindiOnly,
  field,
  forceSync,
  newUser,
  pick,
  radio,
  setNames,
  syncUntil,
  tab,
  test,
  text,
  expectSql,
  lit,
  userId,
  setPlan,
} from '../helpers';
import type { Page } from '@playwright/test';

// Names the test types in itself are in Hindi, so only the app's own words can leak English
const AMIT = 'अमित गर्ग';
const SUNITA = 'सुनीता गर्ग';
const VAULT = 'गर्ग परिवार';

async function hindi(page: Page) {
  await button(page, 'Settings').click();
  await pick(page, /^Language/, 'हिंदी');
  await button(page, 'वापस', true).click();
}

test('Hindi: family, invite, join, viewer, duplicate warning and forwarded-bills screens have no English', async ({
  newApp,
  account,
}) => {
  test.setTimeout(240_000);
  const [amit, sunita] = [account(), account()];
  const [a, b] = [await newApp(), await newApp()];
  await Promise.all([newUser(a, amit), newUser(b, sunita)]);
  // The name typed at sign-up must reach the server first, or it would overwrite these
  for (const email of [amit, sunita])
    await expectSql(
      `select display_name from public.profiles where id = ${lit(userId(email))}`,
      'Asha Verma',
    );
  setNames({ [amit]: AMIT, [sunita]: SUNITA });
  await Promise.all([hindi(a), hindi(b)]);

  // Invite codes and the code field's example are letters and digits by design
  let code = '';
  const leaks: string[] = [];
  const check = async (page: Page, label: string, who: string[]) => {
    await page.waitForTimeout(700); // let screen transitions finish
    try {
      await expectHindiOnly(
        page,
        [code, 'ABCDE-FGHJK', ...who, ...who.map((e) => e.split('@')[0] ?? '')].filter(Boolean),
        label,
        ['am', 'pm'],
      );
    } catch (e) {
      leaks.push((e as Error).message.split('\n').slice(0, 14).join('\n'));
    }
  };

  // Amit: no vault yet, create sheet, the vault, the invite sheet
  await tab(a, 'परिवार').click();
  await check(a, 'Family, no vault', [amit]);
  setPlan(amit, 'family');
  await tab(a, 'होम').click();
  await tab(a, 'परिवार').click();
  await button(a, 'फ़ैमिली वॉल्ट बनाएँ').click();
  await check(a, 'Create vault sheet', [amit]);
  await field(a, 'वॉल्ट का नाम').fill(VAULT);
  await button(a, 'बनाएँ', true).click();
  await expect(text(a, VAULT)).toBeVisible();
  await check(a, 'Family vault', [amit]);
  await button(a, 'निमंत्रण भेजें', true).click();
  await expect(a.getByText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)).toBeVisible();
  code = (await a.getByText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/).textContent())!;
  await check(a, 'Invite sheet', [amit]);
  await radio(a, 'व्यूअर', true).click();
  await button(a, 'बंद करें').last().click();
  await check(a, 'Family with pending invite', [amit]);

  // Sunita: the join screen, then the vault as a viewer
  await tab(b, 'परिवार').click();
  await button(b, 'निमंत्रण से जुड़ें').click();
  await check(b, 'Join sheet', [sunita]);
  await field(b, /^निमंत्रण कोड|कोड/).fill(code);
  await button(b, 'आगे बढ़ें').click();
  await expect(button(b, 'फ़ैमिली वॉल्ट से जुड़ें')).toBeVisible();
  await check(b, 'Accept invite', [sunita]);
  await button(b, 'फ़ैमिली वॉल्ट से जुड़ें').click();
  await expect(text(b, VAULT)).toBeVisible();
  await check(b, 'Family vault as viewer', [sunita]);

  // Amit opens Sunita's member screen
  await syncUntil(a, () =>
    expect(button(a, new RegExp(`^${SUNITA}`))).toBeVisible({ timeout: 3_000 }),
  );
  await button(a, new RegExp(`^${SUNITA}`)).click();
  await check(a, 'Member screen', [amit]);
  await button(a, 'वापस', true).click();

  // Amit adds a family item, then a second bill with the same shop, date and amount
  const bill = { store: 'Croma', date: '2025-03-14', price: '24999' };
  const add = async (name: string) => {
    await button(a, /नया बिल जोड़ें/).click();
    await button(a, /^खुद लिखें/).click();
    await field(a, /यह क्या है/).fill(name);
    await field(a, 'स्टोर').fill(bill.store);
    await field(a, 'खरीद की तारीख').fill(bill.date);
    await field(a, /^कीमत/).fill(bill.price);
    await radio(a, VAULT, true).click();
    await button(a, 'सेव करें', true).click();
  };
  await add('माइक्रोवेव');
  await expect(a).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await check(a, 'Item detail with bill', [amit]);
  await button(a, 'वापस', true).click();
  await add('ओवन');
  await expect(text(a, 'यह बिल शायद पहले से सेव है')).toBeVisible();
  await check(a, 'Duplicate warning', [amit]);
  await button(a, 'नया हटाएँ').click();
  await expect(a).toHaveURL(/\/family$/); // it goes back by itself: a page opened meanwhile is dropped

  // The forwarded-bills list
  await a.goto('/forwarded');
  await check(a, 'Forwarded bills', [amit]);

  // Sunita (viewer) sees the item with the view-only note
  await forceSync(a);
  await tab(b, 'चीज़ें').click();
  await syncUntil(b, () => expect(button(b, /^माइक्रोवेव/)).toBeVisible({ timeout: 3_000 }));
  await button(b, /^माइक्रोवेव/).click();
  await expect(text(b, 'आप इसे देख सकते हैं, बदल नहीं सकते।')).toBeVisible();
  await check(b, 'Viewer item detail', [sunita]);

  expect(leaks, 'English or raw keys on Hindi screens').toEqual([]);
});
