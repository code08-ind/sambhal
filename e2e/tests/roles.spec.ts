import {
  addMenu,
  addDays,
  button,
  createFamily,
  expect,
  field,
  forceSync,
  inviteCode,
  joinWithCode,
  lit,
  newUser,
  radio,
  setNames,
  sql,
  syncUntil,
  tab,
  test,
  text,
  today,
  userId,
  ymd,
} from '../helpers';

test('a viewer sees family things but cannot change them, and the server refuses a forced change', async ({
  newApp,
  account,
}) => {
  test.setTimeout(240_000);
  const [amit, sunita] = [account(), account()];
  const [a, b] = [await newApp(), await newApp()];
  await Promise.all([newUser(a, amit), newUser(b, sunita)]);
  setNames({ [amit]: 'Amit Garg', [sunita]: 'Sunita Garg' });

  await createFamily(a, 'Garg family');
  await joinWithCode(b, await inviteCode(a, 'Viewer'));
  await expect(button(b, /^Sunita Garg \(You\), Viewer/)).toBeVisible();

  // Amit puts an item and a renewal straight into the family vault
  await addMenu(a, /^Type it in/);
  await field(a, /What is it/).fill('Family Fridge');
  await field(a, /^Purchase date/).fill(ymd(today())); // needed
  await radio(a, 'Garg family').click();
  await radio(a, '2 years').click();
  await button(a, 'Save', true).click();
  await expect(a).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await a.goto('/renewals/new');
  await field(a, 'Name').fill('Family car insurance');
  await field(a, 'Next due date').fill(ymd(addDays(today(), 30)));
  await radio(a, 'Garg family').click();
  await button(a, 'Save renewal').click();
  await expect(text(a, /Due in 30 days/)).toBeVisible();
  await forceSync(a);

  // Sunita sees both, with no way to change them
  await tab(b, 'Items').click();
  await syncUntil(b, () => expect(button(b, /^Family Fridge/)).toBeVisible({ timeout: 3_000 }));
  await button(b, /^Family Fridge/).click();
  await expect(text(b, 'You can view this, but not change it.')).toBeVisible();
  await expect(button(b, 'More')).toHaveCount(0);
  await expect(button(b, 'Claim warranty')).toHaveCount(0);
  await expect(button(b, /^Reminds:/)).toBeDisabled();
  await b.goto('/renewals');
  await syncUntil(b, () => expect(text(b, /Family car insurance/)).toBeVisible({ timeout: 3_000 }));
  await text(b, /Family car insurance/).click();
  await expect(button(b, 'Mark as renewed')).toHaveCount(0);
  await expect(button(b, 'More')).toHaveCount(0);

  // The server refuses changes forced by SQL as Sunita, who is a viewer: no row is touched
  const asUser = (email: string, stmt: string) =>
    sql(`begin; set local role authenticated;
      select set_config('request.jwt.claims', json_build_object('sub', ${lit(userId(email))}, 'role', 'authenticated')::text, true) > '';
      ${stmt}; commit;`)
      .split('\n')
      .filter((l) => /^\d+$/.test(l))
      .at(-1);
  // Control: the same kind of change by the owner goes through, so the zeros below are the rule
  expect(
    asUser(
      amit,
      `with u as (update public.items set name = 'Family Fridge' where name = 'Family Fridge' returning 1) select count(*) from u`,
    ),
  ).toBe('1');
  expect(
    asUser(
      sunita,
      `with u as (update public.items set name = 'Hacked' where name = 'Family Fridge' returning 1) select count(*) from u`,
    ),
  ).toBe('0');
  expect(
    asUser(
      sunita,
      `with u as (update public.renewals set title = 'Hacked' where title = 'Family car insurance' returning 1) select count(*) from u`,
    ),
  ).toBe('0');
  expect(
    asUser(
      sunita,
      `with u as (update public.items set deleted_at = now() where name = 'Family Fridge' returning 1) select count(*) from u`,
    ),
  ).toBe('0');
  expect(
    sql(
      `select name from public.items where name in ('Family Fridge', 'Hacked') and deleted_at is null
       union all select title from public.renewals where title in ('Family car insurance', 'Hacked') and deleted_at is null`,
    ),
  ).toBe('Family Fridge\nFamily car insurance');
});
