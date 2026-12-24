import {
  addItem,
  button,
  expect,
  expectSql,
  field,
  forceSync,
  heading,
  lit,
  newUser,
  radio,
  sql,
  tab,
  test,
  text,
  userId,
  setPlan,
} from '../helpers';

// One long story on two phones: the steps depend on each other
test('a family vault: create, invite, join, move an item, hand over and leave', async ({
  newApp,
  account,
  allowError,
}) => {
  test.setTimeout(240_000);
  allowError(/status of 400/); // the wrong invite code below
  const [amit, sunita] = [account(), account()];
  const a = await newApp();
  const b = await newApp();
  await Promise.all([newUser(a, amit), newUser(b, sunita)]);
  sql(`update public.profiles set display_name = case id when ${lit(userId(amit))} then 'Amit Garg'
    else 'Sunita Garg' end where id in (${lit(userId(amit))}, ${lit(userId(sunita))})`);
  const syncUntil = (page: typeof a, check: () => Promise<void>) =>
    expect(async () => {
      await forceSync(page);
      await check();
    }).toPass({ timeout: 45_000 });

  // Amit makes the vault and an invite: with the Family plan
  await tab(a, 'Family').click();
  setPlan(amit, 'free');
  await tab(a, 'Home').click();
  await tab(a, 'Family').click();
  await expect(text(a, 'A family vault comes with the Family plan')).toBeVisible();
  await expect(button(a, 'Create a family vault')).toHaveCount(0);
  setPlan(amit, 'family');
  await tab(a, 'Home').click();
  await tab(a, 'Family').click();
  await button(a, 'Create a family vault').click();
  await field(a, 'Vault name').fill('Garg family');
  await button(a, 'Create', true).click();
  await expect(heading(a, 'Garg family').first()).toBeVisible();
  await button(a, 'Invite', true).click();
  const code = (await a.getByText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/).textContent())!;
  await button(a, 'Close').last().click();
  await expect(text(a, 'Pending')).toBeVisible();

  // Sunita types the code and joins
  await tab(b, 'Family').click();
  await button(b, 'Join with an invite').click();
  await field(b, 'Invite code').fill('nope');
  await button(b, 'Continue').click();
  await expect(b.getByText(/Check the code/)).toBeVisible();
  // One that looks right but isn't: another can be typed there
  await field(b, 'Invite code').fill('AAAAA-AAAAA');
  await button(b, 'Continue').click();
  await expect(b.getByText(/This invite doesn't exist/)).toBeVisible();
  await button(b, 'Enter another code').click();
  await field(b, 'Invite code').fill(code.toLowerCase());
  await button(b, 'Continue').click();
  await expect(text(b, 'Amit invited you to Garg family')).toBeVisible();
  await button(b, 'Join family vault').click();
  await expect(button(b, /^Amit Garg, Owner/)).toBeVisible();
  await syncUntil(a, () =>
    expect(button(a, /^Sunita Garg, Member/)).toBeVisible({ timeout: 3_000 }),
  );

  // Amit's item reaches Sunita once it moves to the family, and leaves her phone when it moves back
  await addItem(a, { name: 'Family Geyser', years: 2 });
  const move = async (label: string) => {
    await button(a, 'More').click();
    await button(a, label).click();
    await button(a, 'Move', true).click();
    await expect(radio(a, /^Personal/)).toBeHidden({ timeout: 30_000 });
  };
  await move('Move to family vault');
  await expect(button(a, /^Reminds: You, Sunita/)).toBeVisible();
  await tab(b, 'Items').click();
  await syncUntil(b, () => expect(button(b, /^Family Geyser/)).toBeVisible({ timeout: 3_000 }));
  await move('Move to my own things');
  await syncUntil(b, () => expect(button(b, /^Family Geyser/)).toHaveCount(0, { timeout: 3_000 }));

  // Amit hands the vault to Sunita, who has the Family plan now too, and leaves
  setPlan(sunita, 'family');
  await button(a, 'Back', true).click();
  await tab(a, 'Family').click();
  await button(a, /^Sunita Garg/).click();
  await radio(a, /^Owner/).click();
  await button(a, 'Make owner').click();
  await expect(text(a, /^Owner/)).toBeVisible();
  await button(a, 'Back', true).click();
  await button(a, 'Leave vault').click();
  await button(a, 'Leave', true).click();
  await expect(button(a, 'Create a family vault')).toBeVisible(); // still on the Family plan
  await expectSql(
    `select owner_id from public.vaults where kind = 'family' and deleted_at is null
       and owner_id in (${lit(userId(amit))}, ${lit(userId(sunita))})`,
    userId(sunita),
  );
  await tab(a, 'Items').click();
  await expect(button(a, /^Family Geyser/)).toBeVisible();
});
