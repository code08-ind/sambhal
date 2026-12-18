import {
  addItemTo,
  button,
  createFamily,
  expect,
  expectSql,
  field,
  forceSync,
  inviteCode,
  joinWithCode,
  lit,
  newUser,
  setNames,
  sql,
  syncUntil,
  tab,
  test,
  userId,
} from '../helpers';

test('who gets reminders for a family item is saved and reaches the other phone', async ({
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

  await addItemTo(a, { name: 'Hall Fan', vault: 'Garg family', years: 2 });
  await expect(button(a, /^Reminds: You, Sunita/)).toBeVisible();

  // Amit takes Sunita off the reminders
  await button(a, /^Reminds:/).click();
  await a.getByRole('checkbox', { name: /^Sunita Garg/ }).click();
  await button(a, 'Save', true).last().click();
  await expect(button(a, /^Reminds: You$/)).toBeVisible();
  await forceSync(a);
  await expectSql(
    `select string_agg(remind_user_ids::text, ',') from public.coverages c
       join public.items i on i.id = c.item_id where i.name = 'Hall Fan'`,
    `{${userId(amit)}}`,
  );

  // Sunita's phone shows the same choice
  await tab(b, 'Items').click();
  await syncUntil(b, () => expect(button(b, /^Hall Fan/)).toBeVisible({ timeout: 3_000 }));
  await button(b, /^Hall Fan/).click();
  await syncUntil(b, () => expect(button(b, /^Reminds: Amit/)).toBeVisible({ timeout: 3_000 }));
});

test('deleting an account and the nightly purge erase it, and only that account', async ({
  newApp,
  account,
  allowError,
}) => {
  // The sign-out that follows the deletion is refused by the server, which is expected
  allowError(/status of 403/);
  const [gone, kept] = [account(), account()];
  const [a, b] = [await newApp(), await newApp()];
  await Promise.all([newUser(a, gone), newUser(b, kept)]);
  await addItemTo(a, { name: 'Purge Kettle', years: 1 });
  await addItemTo(b, { name: 'Kept Kettle', years: 1 });
  await forceSync(a);
  await forceSync(b);
  await expectSql(`select count(*) from public.items where name = 'Purge Kettle'`, '1');
  await expectSql(`select count(*) from public.items where name = 'Kept Kettle'`, '1');

  await button(a, 'Back', true).click();
  await button(a, 'Settings').click();
  await button(a, 'Delete account', true).click();
  await a.getByRole('checkbox', { name: /I understand/ }).click();
  await field(a, /Type DELETE/).fill('DELETE');
  await button(a, 'Delete account', true).last().click();
  await expect(a).toHaveURL(/welcome|launch/);
  const goneId = userId(gone);
  await expectSql(
    `select deleted_at is not null from public.profiles where id = ${lit(goneId)}`,
    't',
  );

  // Not yet 29 days old: purge leaves it alone
  sql(`select public.purge()`);
  expect(sql(`select count(*) from public.profiles where id = ${lit(goneId)}`)).toBe('1');

  // 30 days on: purge erases the account and its data (it runs on the whole local database)
  sql(
    `update public.profiles set deleted_at = now() - interval '30 days' where id = ${lit(goneId)}`,
  );
  sql(`select public.purge()`);
  expect(sql(`select count(*) from public.profiles where id = ${lit(goneId)}`)).toBe('0');
  expect(sql(`select count(*) from public.items where name = 'Purge Kettle'`)).toBe('0');
  expect(sql(`select count(*) from auth.users where id = ${lit(goneId)}`)).toBe('0');
  // The other account is untouched
  expect(sql(`select count(*) from public.items where name = 'Kept Kettle'`)).toBe('1');
  expect(sql(`select count(*) from auth.users where id = ${lit(userId(kept))}`)).toBe('1');
});
