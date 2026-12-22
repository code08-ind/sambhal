// Extra-private things, the parts private.spec.ts leaves out: what is added or changed after a thing
// is private never reaches the server readable, search and sharing keep away from it, a wrong
// answer in the set-up check is refused, and the screens read in Hindi.
import type { Page } from '@playwright/test';
import {
  addItem,
  button,
  expect,
  expectHindiOnly,
  expectSql,
  field,
  forceSync,
  heading,
  lit,
  live,
  logIn,
  newUser,
  radio,
  sql,
  tab,
  test,
  text,
  vaultId,
} from '../helpers';

/** Every table of the database, searched for a word: the names of the tables that hold it */
const tablesHolding = (word: string) =>
  sql(`select coalesce(string_agg(table_name, ','), 'none') from (
    select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
      and query_to_xml(
        format('select 1 as hit from public.%I t where t::text ilike %L limit 1', table_name, '%${word}%'),
        false, true, '')::text <> ''
  ) x`);

async function lines(page: Page) {
  const found = page.getByText(/^[0-9A-HJKMNP-TV-Z]{4}\s+[0-9A-HJKMNP-TV-Z]{4}$/);
  await expect(found).toHaveCount(3);
  return (await found.allTextContents()).join(' ').replace(/\s+/g, ' ').split(' ');
}

test('what is added to a private thing later stays sealed, and search and sharing keep away from it', async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  await addItem(a, { name: 'Zebrapass Amit', years: 1, store: 'Zebrastore Delhi' });

  // The More sheet offers a share link before, and not after
  await button(a, 'More', true).click();
  await expect(button(a, /^Share by link/)).toBeVisible();
  await button(a, /^Make extra private/).click();
  await button(a, 'Set up', true).click();
  const groups = await lines(a);
  await a.getByRole('checkbox', { name: 'I have written it down' }).click();
  await button(a, 'Next', true).click();

  // A wrong answer to the check is refused and nothing is set up
  await field(a, '3rd group').fill('AAAA');
  await field(a, '5th group').fill('BBBB');
  await button(a, 'Finish', true).click();
  await expect(text(a, 'Passport')).toHaveCount(0);
  await expect(text(a, 'Zebrapass Amit is extra private now.')).toHaveCount(0);
  // On the web preview a fill straight after another can drop the first one's value: refill until both hold
  await expect(async () => {
    await field(a, '3rd group').fill(groups[2]!);
    await field(a, '5th group').fill(groups[4]!);
    await expect(field(a, '3rd group')).toHaveValue(groups[2]!, { timeout: 1_000 });
    await expect(field(a, '5th group')).toHaveValue(groups[4]!, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await button(a, 'Finish', true).click();
  await expect(text(a, 'Zebrapass Amit is extra private now.')).toBeVisible();

  // No share link for it any more
  await button(a, 'More', true).click();
  await expect(button(a, /^Share by link/)).toHaveCount(0);
  await a.keyboard.press('Escape');
  await button(a, 'Close', true)
    .last()
    .click()
    .catch(() => undefined);

  // Change it and add to it: the store, a service record, and a claim
  await button(a, 'More', true).click();
  await button(a, /^Edit details/).click();
  await field(a, 'Store').fill('Zebrastore Mumbai');
  await field(a, /^Price/).fill('48210');
  await button(a, 'Save', true).click();
  await expect(text(a, 'Zebrastore Mumbai')).toBeVisible();

  await button(a, 'More', true).click();
  await button(a, /^Add service record/).click();
  await field(a, 'What was done').fill('Zebraservice visa check');
  await field(a, 'Cost (₹)').fill('777');
  await button(a, 'Save', true).click();
  await expect(
    button(a, /Zebraservice visa check/).or(button(a, /^Service history/)),
  ).toBeVisible();
  await expect(async () => {
    if (!(await button(a, 'Claim warranty').isVisible()))
      await button(a, 'Back', true).click({ timeout: 2_000 });
    await expect(button(a, 'Claim warranty')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });

  await button(a, 'Claim warranty').click();
  await field(a, 'Describe in a few words').fill('Zebraclaim page torn');
  await button(a, 'Next').click();
  await button(a, 'Next').click();
  await button(a, 'Done').click();
  await expect(heading(a, 'Claim status')).toBeVisible(); // the fault text itself shows only in the claim kit
  await forceSync(a);

  // The server: sealed rows only, none of the words anywhere in the database
  // Other tests run side by side: count only this account's rows
  const mine = `vault_id = ${lit(vaultId(email))}`;
  await expectSql(
    `select count(*) from public.service_events where ${mine} and sealed like 'v1.%'`,
    '1',
  );
  await expectSql(`select count(*) from public.claims where ${mine} and sealed like 'v1.%'`, '1');
  await expectSql(
    `select left(sealed, 3) from public.items where ${mine} and name = 'Extra private'`,
    'v1.',
  );
  for (const word of ['Zebrapass', 'Zebrastore', 'Zebraservice', 'Zebraclaim', '48210'])
    expect(tablesHolding(word), `a table holding "${word}"`).toBe('none');

  // Search on the phone finds nothing of it
  await button(a, 'Back', true).click();
  await button(a, 'Search').click();
  await a.getByRole('textbox').and(live(a)).first().fill('Zebrapass');
  await expect(text(a, /No results|Nothing found|couldn.t find/i)).toBeVisible();
  await expect(button(a, /^Zebrapass/)).toHaveCount(0);

  // Another phone, signed in but locked: sees only the placeholder, and not the words
  const b = await newApp();
  await logIn(b, email);
  await tab(b, 'Items').click();
  await expect(button(b, /^Extra private thing/)).toBeVisible();
  await expect(text(b, 'Zebrapass')).toHaveCount(0);
  await expect(text(b, 'Zebrastore')).toHaveCount(0);
});

test('the extra-private set-up screens read in Hindi', async ({ newApp, account }) => {
  const a = await newApp();
  await newUser(a, account());
  await addItem(a, { name: 'Zebrafridge', years: 1 });
  await expect(a).toHaveURL(/\/items\/[^/]+$/);
  const item = new URL(a.url()).pathname;

  await a.goto('/settings');
  await button(a, /^Language/).click();
  await radio(a, 'हिंदी').click();

  await a.goto(`${item}/private`);
  await expect(heading(a, 'अतिरिक्त निजी')).toBeVisible();
  await expectHindiOnly(a, ['Zebrafridge'], 'extra private: what it means', ['AI']);
  await button(a, 'सेट अप करें', true).click();
  await expect(heading(a, 'आपका रिकवरी कोड')).toBeVisible();
  const groups = await lines(a);
  await expectHindiOnly(a, groups, 'extra private: the recovery code', ['PDF']);
  await a.getByRole('checkbox', { name: 'मैंने इसे लिख लिया है' }).click();
  await button(a, 'आगे बढ़ें', true).click();
  await expect(heading(a, 'अपना कोड जांचें')).toBeVisible();
  await expectHindiOnly(a, [], 'extra private: checking the code');
});
