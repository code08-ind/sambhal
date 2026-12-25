import {
  button,
  expect,
  expectHindiOnly,
  field,
  heading,
  newUser,
  pick,
  radio,
  tab,
  test,
  today,
  ymd,
} from '../helpers';

// The avatar in Settings shows the first letters of the account's email, which is not translated
const avatar = (email: string) => email.slice(0, 2).toUpperCase();

test('Hindi: the main screens have no raw keys and no English sentences', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await button(page, 'Settings').click();
  await pick(page, /^Language/, 'हिंदी');
  await button(page, 'वापस', true).click();

  const leaks: string[] = [];
  const check = async (label: string) => {
    await page.waitForTimeout(700); // let screen transitions finish
    try {
      await expectHindiOnly(
        page,
        [email, email.split('@')[0] ?? '', avatar(email), 'Asha Verma', 'Asha'],
        label,
        ['am', 'pm'],
      );
    } catch (e) {
      leaks.push((e as Error).message.split('\n').slice(0, 14).join('\n'));
    }
  };

  await check('Home, empty');
  await button(page, /नया बिल जोड़ें/).click();
  await check('Add sheet');
  await button(page, /^खुद लिखें/).click();
  await check('Item form');
  await field(page, /यह क्या है/).fill('सैमसंग फ़्रिज');
  await field(page, /^खरीद की तारीख/).fill(ymd(today()));
  await radio(page, '2 साल').click();
  await button(page, 'सेव करें', true).click();
  await check('Item detail');
  await button(page, /^सर्विस हिस्ट्री/).click();
  await check('Service history');
  await button(page, 'सर्विस रिकॉर्ड जोड़ें').click();
  await check('Service form');
  await button(page, 'रद्द करें', true).click();
  await button(page, 'वापस', true).click();
  await button(page, 'और', true).click();
  await button(page, 'रीसेल PDF शेयर करें').click();
  await check('Resale handover');
  await button(page, 'वापस', true).click();
  await button(page, 'वापस', true).click();
  await check('Home with an item');
  await tab(page, 'चीज़ें').click();
  await check('Items');
  await tab(page, 'कैलेंडर').click();
  await check('Calendar');
  await tab(page, 'परिवार').click();
  await check('Family');
  await tab(page, 'होम').click();
  await expect(heading(page, /^नमस्ते/)).toBeVisible();
  await button(page, 'सेटिंग्स', true).click();
  await check('Settings');
  for (const [row, label] of [
    ['रिमाइंडर और शांत समय', 'Reminder settings'],
    ['बिल फ़ॉरवर्डिंग', 'Forwarding settings'],
    ['गोपनीयता और सहमति', 'Privacy'],
    ['मेरा डेटा एक्सपोर्ट करें', 'Export'],
    ['इनसाइट्स', 'Insights'],
    ['मदद और सपोर्ट', 'Help and support'],
    ['प्रतिक्रिया भेजें', 'Feedback'],
  ] as const) {
    await button(page, new RegExp(`^${row}`)).click();
    await check(label);
    await button(page, 'वापस', true).click();
    await expect(button(page, /^भाषा/)).toBeVisible();
  }
  await button(page, 'वापस', true).click();
  await button(page, 'खोजें', true).click();
  await check('Search');
  await button(page, 'रद्द करें', true).click();
  // Cancel is a browser "back": left unfinished, it lands after the next page and undoes it
  await page.waitForURL(/\/home/);
  await page.goto('/renewals/new');
  await expect(field(page, 'नाम')).toBeVisible({ timeout: 60_000 });
  await check('Renewal form');
  await page.goto('/renewals');
  await check('Renewals');

  // Claim, from the item
  await page.goto('/items');
  await button(page, /^सैमसंग फ़्रिज/).click();
  await button(page, /^वारंटी क्लेम/).click();
  await check('Claim');

  // Simple Mode in Hindi
  await page.goto('/settings');
  await pick(page, /^मोड/, 'सिंपल');
  await page.goto('/home');
  await expect(tab(page, 'मेरी चीज़ें')).toBeVisible({ timeout: 60_000 });
  await check('Simple Home');
  await tab(page, 'मेरी चीज़ें').click();
  await check('Simple My things');
  await tab(page, 'मदद').click();
  await check('Simple Help');

  expect(leaks, 'English or raw keys on Hindi screens').toEqual([]);
});

test('Hindi: quiet hours are not shown with English am/pm', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await button(page, 'Settings').click();
  await pick(page, /^Language/, 'हिंदी');
  await expectHindiOnly(
    page,
    [email, email.split('@')[0] ?? '', avatar(email), 'Asha Verma'],
    'Settings',
    [],
  );
});
