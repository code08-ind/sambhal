import {
  addDays,
  addItemTo,
  button,
  createFamily,
  expect,
  expectSql,
  field,
  forceSync,
  heading,
  inviteCode,
  joinWithCode,
  lit,
  newUser,
  radio,
  samplePdf,
  setNames,
  syncUntil,
  tab,
  test,
  text,
  today,
  userId,
  ymd,
} from '../helpers';

test('moving an item takes its bill, renewal and claim to the family and onto the other phone', async ({
  newApp,
  account,
  allowError,
}) => {
  test.setTimeout(240_000);
  // The claim kit opens whatsapp://send, which has no handler in a browser
  allowError(/Failed to launch 'whatsapp:'/);
  const [amit, sunita] = [account(), account()];
  const [a, b] = [await newApp(), await newApp()];
  await Promise.all([newUser(a, amit), newUser(b, sunita)]);
  setNames({ [amit]: 'Amit Garg', [sunita]: 'Sunita Garg' });
  await createFamily(a, 'Garg family');
  await joinWithCode(b, await inviteCode(a));

  // A personal item made from an uploaded bill
  await button(a, /^Add new bill/).click();
  const chooser = a.waitForEvent('filechooser');
  await button(a, /^Upload/).click();
  await (
    await chooser
  ).setFiles({
    name: 'geyser-bill.pdf',
    mimeType: 'application/pdf',
    buffer: samplePdf('Geyser Invoice 5521'),
  });
  await field(a, 'Item name').fill('Bajaj Geyser');
  await field(a, /^Purchase date/).fill(ymd(today())); // needed, and not on the bill
  await radio(a, 'Appliances').click();
  await radio(a, '2 years').click();
  await button(a, 'Save', true).click();
  await expect(a).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await expect(button(a, /^Invoice · PDF/)).toBeVisible();
  const itemUrl = a.url();

  // A claim on it
  await button(a, 'Claim warranty').click();
  await field(a, 'Describe in a few words').fill('No hot water');
  await button(a, 'Next').click();
  await button(a, 'Next').click();
  await expect(text(a, 'Claim kit ready')).toBeVisible();
  await button(a, 'WhatsApp').click();
  await button(a, /^Add follow-up reminder/).click();
  await button(a, 'Done').click();
  await expect(text(a, 'Claim kit sent')).toBeVisible();

  // A renewal for it (an annual service contract)
  await a.goto('/renewals/new');
  await field(a, 'Name').fill('Geyser service plan');
  await button(a, /^For,/).click();
  await a.getByRole('radio', { name: /^Bajaj Geyser/ }).click();
  await field(a, 'Next due date').fill(ymd(addDays(today(), 40)));
  await button(a, 'Save renewal').click();
  await expect(text(a, /Geyser service plan/)).toBeVisible();
  await forceSync(a);

  // Move the item
  await a.goto(itemUrl);
  await button(a, 'More').click();
  await button(a, 'Move to family vault').click();
  await button(a, 'Move', true).click();
  await expect(text(a, /Moved to Garg family/)).toBeVisible();
  await forceSync(a);

  // Everything that hangs off the item is in the family vault on the server
  const inFamily = (table: string, where: string) =>
    expectSql(
      `select count(*) from public.${table} t join public.vaults v on v.id = t.vault_id
         where v.kind = 'family' and v.owner_id = ${lit(userId(amit))} and t.deleted_at is null and ${where}`,
      '1',
    );
  await inFamily('items', `t.name = 'Bajaj Geyser'`);
  await inFamily('documents', `t.mime_type = 'application/pdf'`);
  await inFamily('renewals', `t.title = 'Geyser service plan'`);
  await inFamily('claims', `t.fault_text = 'No hot water'`);
  await expectSql(
    `select count(*) from public.items i join public.vaults v on v.id = i.vault_id
       where v.kind = 'personal' and v.owner_id = ${lit(userId(amit))} and i.name = 'Bajaj Geyser'`,
    '0',
  );

  // Sunita's phone gets the item, its renewal, the claim and the bill's row
  await tab(b, 'Items').click();
  await syncUntil(b, () => expect(button(b, /^Bajaj Geyser/)).toBeVisible({ timeout: 3_000 }));
  await button(b, /^Bajaj Geyser/).click();
  await expect(button(b, /^Invoice · PDF/)).toBeVisible();
  await expect(text(b, /Geyser service plan/)).toBeVisible();
  await expect(text(b, /No hot water|open claim|Claim/i).first()).toBeVisible();
});

test('an offline edit to an item that has since moved out of the family does not come back', async ({
  newApp,
  account,
  allowError,
}) => {
  test.setTimeout(240_000);
  // The browser reports the sync requests it blocked while offline
  allowError(/ERR_INTERNET_DISCONNECTED|Failed to fetch/);
  const [amit, sunita] = [account(), account()];
  const [a, b] = [await newApp(), await newApp()];
  await Promise.all([newUser(a, amit), newUser(b, sunita)]);
  setNames({ [amit]: 'Amit Garg', [sunita]: 'Sunita Garg' });
  await createFamily(a, 'Garg family');
  await joinWithCode(b, await inviteCode(a));

  await addItemTo(a, { name: 'Shared Lamp', vault: 'Garg family' });
  await forceSync(a);
  await tab(b, 'Items').click();
  await syncUntil(b, () => expect(button(b, /^Shared Lamp/)).toBeVisible({ timeout: 3_000 }));
  await button(b, /^Shared Lamp/).click();

  // Sunita goes offline and renames it; Amit meanwhile takes it back to his own things
  await b.context().setOffline(true);
  await button(b, 'More').click();
  await button(b, /^Edit details/).click();
  await field(b, /^Name/).fill('Sunita Renamed Lamp');
  await button(b, 'Save', true).click();
  await expect(heading(b, 'Sunita Renamed Lamp').first()).toBeVisible();
  await button(a, 'More').click();
  await button(a, 'Move to my own things').click();
  await button(a, 'Move', true).click();
  await expect(text(a, /Moved to/)).toBeVisible();
  await forceSync(a);
  await expectSql(
    `select v.kind from public.items i join public.vaults v on v.id = i.vault_id where i.name = 'Shared Lamp'`,
    'personal',
  );

  // She reconnects: her edit is not applied to Amit's item, and the lamp leaves her phone
  await b.context().setOffline(false);
  await forceSync(b);
  await button(b, 'Back', true)
    .click()
    .catch(() => undefined);
  await tab(b, 'Items').click();
  await syncUntil(b, async () => {
    await expect(button(b, /Lamp/)).toHaveCount(0, { timeout: 3_000 });
  });
  await expectSql(
    `select name from public.items where name like '%Lamp'
       and vault_id in (select id from public.vaults where owner_id = ${lit(userId(amit))})`,
    'Shared Lamp',
  );
});
