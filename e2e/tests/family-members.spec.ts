import {
  addItemTo,
  button,
  createFamily,
  expect,
  expectHindiOnly,
  expectRows,
  expectSql,
  field,
  forceSync,
  inviteCode,
  joinWithCode,
  lit,
  newUser,
  pick,
  radio,
  setNames,
  signUp,
  skipOnboarding,
  syncUntil,
  tab,
  test,
  text,
  userId,
  vaultId,
} from '../helpers';

test('changing your name reaches the family, and removing a member takes family things off their phone but keeps their own', async ({
  newApp,
  account,
}) => {
  test.setTimeout(240_000);
  const [amit, sunita] = [account(), account()];
  const [a, b] = [await newApp(), await newApp()];
  await Promise.all([newUser(a, amit), newUser(b, sunita)]);
  setNames({ [amit]: 'Amit Garg', [sunita]: 'Sunita Garg' });
  await createFamily(a, 'Garg family');
  await joinWithCode(b, await inviteCode(a));
  await syncUntil(a, () =>
    expect(button(a, /^Sunita Garg, Member/)).toBeVisible({ timeout: 3_000 }),
  );

  // Both add a family thing and a personal one
  await addItemTo(a, { name: 'Amit Family Fridge', vault: 'Garg family' });
  await button(a, 'Back', true).click();
  await addItemTo(a, { name: 'Amit Private Watch' });
  await button(a, 'Back', true).click();
  await addItemTo(b, { name: 'Sunita Family Mixer', vault: 'Garg family' });
  await button(b, 'Back', true).click();
  await addItemTo(b, { name: 'Sunita Private Phone' });
  await button(b, 'Back', true).click();
  await forceSync(a);
  await tab(b, 'Items').click();
  await syncUntil(b, () =>
    expect(button(b, /^Amit Family Fridge/)).toBeVisible({ timeout: 3_000 }),
  );
  await expect(button(b, /^Amit Private Watch/)).toHaveCount(0);

  // Sunita changes her name in Settings; Amit sees it on the Family tab
  await tab(b, 'Home').click();
  await button(b, 'Settings').click();
  await button(b, /^Your account:/).click();
  await field(b, 'Your name').fill('Sunita Sharma');
  await button(b, 'Save', true).click();
  await expect(text(b, 'Name saved.')).toBeVisible();
  await expectSql(
    `select display_name from public.profiles where id = ${lit(userId(sunita))}`,
    'Sunita Sharma',
  );
  await tab(a, 'Family').click();
  await syncUntil(a, () =>
    expect(button(a, /^Sunita Sharma, Member/)).toBeVisible({ timeout: 3_000 }),
  );

  // Amit removes her
  await button(a, /^Sunita Sharma, Member/).click();
  await expect(text(a, 'Items they added (1)')).toBeVisible();
  await button(a, 'Remove from vault').click();
  await button(a, 'Remove', true).click();
  await expect(text(a, 'Sunita Sharma was removed.')).toBeVisible();
  await expectSql(
    `select count(*) from public.vault_members where user_id = ${lit(userId(sunita))} and deleted_at is null
       and vault_id <> ${lit(vaultId(sunita))}`,
    '0',
  );

  // On her phone the family items are gone and her own remain
  await button(b, 'Back', true).click();
  await tab(b, 'Items').click();
  await syncUntil(b, async () => {
    await expect(button(b, /^Amit Family Fridge/)).toHaveCount(0, { timeout: 3_000 });
    await expect(button(b, /^Sunita Family Mixer/)).toHaveCount(0, { timeout: 3_000 });
  });
  await expect(button(b, /^Sunita Private Phone/)).toBeVisible();
  await tab(b, 'Family').click();
  await expect(button(b, 'Create a family vault')).toBeVisible();

  // On the server her own item is still hers, and the family keeps what she added
  await forceSync(b);
  await expectRows(sunita, 'items', 'name', 'Sunita Private Phone');
  await expectSql(
    `select string_agg(name, ',' order by name) from public.items
       where vault_id = (select id from public.vaults where kind = 'family' and owner_id = ${lit(userId(amit))})
         and deleted_at is null`,
    'Amit Family Fridge,Sunita Family Mixer',
  );
});

test('the owner alone closes the vault and everything moves back to their own things', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await createFamily(page, 'Solo family');
  await addItemTo(page, { name: 'Solo Cooler', vault: 'Solo family', years: 1 });
  await forceSync(page);
  await expectSql(
    `select count(*) from public.items i join public.vaults v on v.id = i.vault_id
       where i.name = 'Solo Cooler' and v.kind = 'family'`,
    '1',
  );
  await button(page, 'Back', true).click();
  await tab(page, 'Family').click();
  await button(page, 'Leave vault').click();
  await expect(text(page, 'Close Solo family?')).toBeVisible();
  await expect(text(page, /You are the only one here/)).toBeVisible();
  await button(page, 'Close vault').click();
  await expect(button(page, 'Create a family vault')).toBeVisible();

  await tab(page, 'Items').click();
  await expect(button(page, /^Solo Cooler/)).toBeVisible();
  await forceSync(page);
  await expectSql(
    `select v.kind from public.items i join public.vaults v on v.id = i.vault_id where i.name = 'Solo Cooler'`,
    'personal',
  );
  await expectSql(
    `select count(*) from public.vaults where kind = 'family' and owner_id = ${lit(userId(email))} and deleted_at is null`,
    '0',
  );
});

test('an invite link opened before signing up is finished after onboarding', async ({
  newApp,
  account,
}) => {
  const [amit, sunita] = [account(), account()];
  const [a, b] = [await newApp(), await newApp()];
  await newUser(a, amit);
  setNames({ [amit]: 'Amit Garg' });
  await createFamily(a, 'Garg family');
  const code = await inviteCode(a);

  // Sunita opens the link with no account: she is sent to the welcome screen
  await b.goto(`/j/${code}`);
  await expect(b).toHaveURL(/welcome|launch|\/$/);
  await signUp(b, sunita);
  await expect(b).toHaveURL(/onboarding/);

  // The invite waits through onboarding, then shows
  await skipOnboarding(b, false);
  await expect(text(b, 'Amit invited you to Garg family')).toBeVisible({ timeout: 30_000 });
  await expect(text(b, 'Role: Member')).toBeVisible();
  await button(b, 'Join family vault').click();
  await expect(button(b, /^Amit Garg, Owner/)).toBeVisible();
  await expectSql(
    `select count(*) from public.vault_members where user_id = ${lit(userId(sunita))} and role = 'member'`,
    '1',
  );
});

test("a helper changes a Simple Mode member's language and it shows on that phone", async ({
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

  // Papa moves to Simple Mode on his own phone
  await button(b, 'Settings').click();
  // The new name has reached his phone, or the next change there sends the old one back
  await syncUntil(b, () => expect(text(b, 'Papa Garg')).toBeVisible({ timeout: 3_000 }));
  await pick(b, /^Mode/, 'Simple');
  await forceSync(b);
  await expectSql(`select ui_mode from public.profiles where id = ${lit(userId(papa))}`, 'simple');

  // Amit sees "Simple Mode", turns on helping, and sets Hindi for him
  await syncUntil(a, () =>
    expect(button(a, /^Papa Garg, Member · Simple Mode/)).toBeVisible({ timeout: 3_000 }),
  );
  await button(a, /^Papa Garg/).click();
  await expect(text(a, 'Their language')).toHaveCount(0);
  await a.getByRole('switch', { name: /^Amit can manage their settings/ }).click();
  await expect(text(a, 'Their language')).toBeVisible();
  await radio(a, 'हिंदी').click();
  await expectSql(`select language from public.profiles where id = ${lit(userId(papa))}`, 'hi');

  // Papa's phone follows after a sync: Simple Home in Hindi
  await syncUntil(b, async () => {
    await b.goto('/home');
    await expect(text(b, /^नमस्ते/)).toBeVisible({ timeout: 8_000 });
  });
  await expectHindiOnly(b, [papa, papa.split('@')[0] ?? '', 'PA'], 'Simple Home, helped', [
    'am',
    'pm',
    'Papa',
    'Garg',
  ]);
});
