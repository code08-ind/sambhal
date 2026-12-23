// The list of extra-private things and "Call Amit" (Stitch Batch 9)
import {
  addItem,
  button,
  createFamily,
  expect,
  expectHindiOnly,
  expectSql,
  field,
  forceSync,
  heading,
  inviteCode,
  joinWithCode,
  lit,
  logIn,
  newUser,
  pick,
  setNames,
  sql,
  syncUntil,
  tab,
  test,
  text,
  userId,
} from '../helpers';

test('private things are listed in Settings, and are locked on another phone', async ({
  newApp,
  account,
}) => {
  test.setTimeout(240_000);
  const email = account();
  const a = await newApp();
  await newUser(a, email);

  await button(a, 'Settings').click();
  await button(a, /^Privacy and consents/).click();
  await button(a, /^Private things/).click();
  await expect(text(a, 'Nothing private yet')).toBeVisible();
  await button(a, 'Choose a thing').click();
  await expect(a).toHaveURL(/\/items$/);

  await addItem(a, { name: 'Passport Amit', years: 1 });
  await button(a, 'More', true).click();
  await button(a, /^Make extra private/).click();
  await button(a, 'Set up', true).click();
  const found = a.getByText(/^[0-9A-HJKMNP-TV-Z]{4}\s+[0-9A-HJKMNP-TV-Z]{4}$/);
  await expect(found).toHaveCount(3);
  const groups = (await found.allTextContents()).join(' ').split(/\s+/);
  await a.getByRole('checkbox', { name: 'I have written it down' }).click();
  await button(a, 'Next', true).click();
  await expect(async () => {
    await field(a, '3rd group').fill(groups[2]!);
    await field(a, '5th group').fill(groups[4]!);
    await expect(field(a, '3rd group')).toHaveValue(groups[2]!, { timeout: 1_000 });
    await expect(field(a, '5th group')).toHaveValue(groups[4]!, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await button(a, 'Finish', true).click();
  await expect(text(a, 'Passport Amit is extra private now.')).toBeVisible();
  await forceSync(a);
  await expectSql(
    `select count(*) from public.items i join public.vaults v on v.id = i.vault_id
     where v.owner_id = ${lit(userId(email))} and i.sealed like 'v1.%'`,
    '1',
  );

  await a.goto('/private');
  await expect(text(a, '1 private thing', true)).toBeVisible();
  await button(a, /^Passport Amit, Expires/).click();
  await expect(a).toHaveURL(/\/items\/[^/]+$/);

  const b = await newApp();
  await logIn(b, email);
  await tab(b, 'Items').click();
  await expect(button(b, /^Extra private thing/)).toBeVisible({ timeout: 30_000 });
  await tab(b, 'Home').click();
  await button(b, 'Settings').click();
  await button(b, /^Privacy and consents/).click();
  await button(b, /^Private things/).click();
  await expect(text(b, 'Locked on this phone')).toBeVisible();
  await expect(text(b, 'Passport Amit')).toHaveCount(0);
  await button(b, 'Open it', true).click();
  await expect(heading(b, 'Open your private things')).toBeVisible();
});

test('a helper gives a number, and only the person helped can call it', async ({
  newApp,
  account,
}) => {
  test.setTimeout(240_000);
  const [amit, papa] = [account(), account()];
  const [a, b] = [await newApp(), await newApp()];
  await Promise.all([newUser(a, amit), newUser(b, papa)]);
  setNames({ [amit]: 'Amit Garg', [papa]: 'Papa Garg' });
  await createFamily(a, 'Garg family');
  await joinWithCode(b, await inviteCode(a));
  await button(b, 'Settings').click();
  await pick(b, /^Mode/, 'Simple');
  await forceSync(b);
  await syncUntil(a, () =>
    expect(button(a, /^Papa Garg, Member · Simple Mode/)).toBeVisible({ timeout: 3_000 }),
  );
  await button(a, /^Papa Garg/).click();
  await a.getByRole('switch', { name: /^Amit can manage their settings/ }).click();

  await button(a, /^Let Papa call you/).click();
  await field(a, 'Your mobile number').fill('98765 43210');
  await button(a, 'Save', true).click();
  await expect(text(a, 'Papa can call you now.')).toBeVisible();
  await expect(button(a, /\+91 98765 43210/)).toBeVisible();
  const saved = `select coalesce(string_agg(phone, ','), 'none') from public.helper_phones where member_id = ${lit(userId(papa))}`;
  expect(sql(saved)).toBe('+919876543210');

  await syncUntil(b, async () => {
    await b.goto('/help');
    await expect(button(b, /^Call Amit/)).toBeVisible({ timeout: 6_000 });
  });

  // Taken back: Papa's Help asks by message again
  await button(a, /\+91 98765 43210/).click();
  await button(a, 'Remove my number').click();
  await expect(text(a, 'Your number is removed.')).toBeVisible();
  expect(sql(saved)).toBe('none');
  await b.goto('/help');
  await expect(button(b, /^Ask Amit for help/)).toBeVisible();
});

test('the private things list reads in Hindi', async ({ newApp, account }) => {
  const a = await newApp();
  await newUser(a, account());
  await button(a, 'Settings').click();
  await pick(a, /^Language/, 'हिंदी');
  await a.goto('/private');
  await expect(heading(a, 'निजी चीज़ें')).toBeVisible();
  await expectHindiOnly(a, [], 'private things, empty');
});
