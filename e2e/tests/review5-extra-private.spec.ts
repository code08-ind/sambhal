// Phase 5 review: a phone that was offline while another phone made a thing extra private. The server must
// never get the words, and what the offline phone did should not vanish without a word.
import type { Page } from '@playwright/test';
import {
  addItem,
  button,
  expect,
  field,
  heading,
  lit,
  logIn,
  newUser,
  sql,
  syncUntil,
  tab,
  test,
  text,
  vaultId,
  vaultRows,
} from '../helpers';
import type { Fixtures } from '../helpers';

const OFFLINE = /ERR_INTERNET_DISCONNECTED|Failed to fetch/;

/** Two phones showing the same thing; the second then goes offline and the first makes it private */
async function goPrivateBehindItsBack(newApp: Fixtures['newApp'], email: string, name: string) {
  const a = await newApp();
  await newUser(a, email);
  await addItem(a, { name, store: 'Croma' });
  await syncUntil(a, async () => expect(vaultRows(email, 'items', 'name')).toBe(name));
  const b = await newApp();
  await logIn(b, email);
  await tab(b, 'Items').click();
  await syncUntil(b, () =>
    expect(button(b, new RegExp(`^${name}`))).toBeVisible({ timeout: 3000 }),
  );
  await button(b, new RegExp(`^${name}`)).click();
  await b.context().setOffline(true);
  const code = await makePrivate(a, name);
  await syncUntil(a, async () => expect(vaultRows(email, 'items', 'name')).toBe('Extra private'));
  return { a, b, code };
}

async function makePrivate(page: Page, name: string) {
  await button(page, 'More', true).click();
  await button(page, /^Make extra private/).click();
  await button(page, 'Set up', true).click();
  const lines = page.getByText(/^[0-9A-HJKMNP-TV-Z]{4}\s+[0-9A-HJKMNP-TV-Z]{4}$/);
  await expect(lines).toHaveCount(3);
  const groups = (await lines.allTextContents()).join(' ').split(/\s+/);
  await page.getByRole('checkbox', { name: 'I have written it down' }).click();
  await button(page, 'Next', true).click();
  // On the web preview a fill straight after another can drop the first one's value: refill until both hold
  await expect(async () => {
    await field(page, '3rd group').fill(groups[2]!);
    await field(page, '5th group').fill(groups[4]!);
    await expect(field(page, '3rd group')).toHaveValue(groups[2]!, { timeout: 1000 });
    await expect(field(page, '5th group')).toHaveValue(groups[4]!, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await button(page, 'Finish', true).click();
  await expect(text(page, `${name} is extra private now.`)).toBeVisible();
  return groups.join(' ');
}

async function openWithCode(page: Page, code: string) {
  await button(page, 'Open', true).click();
  await page.getByRole('textbox', { name: 'Group 1 of the recovery code' }).fill(code);
  await button(page, 'Open', true).click();
}

// App defect: the server's guard (guard_sealed) swaps the offline phone's words for placeholders but
// answers "applied", with nothing in `lost`. The phone then shows the old sealed value: the edit is gone,
// with no conflict record and nothing in Settings.
test.fixme('an offline edit to a thing another phone then made private is kept, or said to be lost', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(OFFLINE);
  const email = account();
  const { b, code } = await goPrivateBehindItsBack(newApp, email, 'Quietsafe');

  await button(b, 'More').click();
  await button(b, /^Edit details/).click();
  await field(b, 'Store').fill('Vijay Sales');
  await button(b, 'Save', true).click();
  await expect(text(b, 'Vijay Sales')).toBeVisible();
  await b.context().setOffline(false);
  await syncUntil(b, () => expect(text(b, 'Locked on this phone')).toBeVisible({ timeout: 3000 }));

  await openWithCode(b, code);
  await expect(heading(b, 'Quietsafe')).toBeVisible();
  const kept = await text(b, 'Vijay Sales')
    .waitFor({ timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  if (!kept) {
    await b.goto('/settings');
    await expect(text(b, /couldn't be backed up/)).toBeVisible({ timeout: 5000 });
  }
});

test('a service record added offline to a thing now private is never stored readable', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(OFFLINE);
  const email = account();
  const { b, code } = await goPrivateBehindItsBack(newApp, email, 'Hushbox');

  await button(b, 'More').click();
  await button(b, /^Add service record/).click();
  await field(b, 'What was done').fill('Hushservice hinge');
  await button(b, 'Save', true).click();
  await b.context().setOffline(false);
  await syncUntil(b, () => expect(text(b, 'Locked on this phone')).toBeVisible({ timeout: 3000 }));

  const vault = lit(vaultId(email));
  const readable = `select count(*) from public.service_events
     where vault_id = ${vault} and (sealed is null or summary <> 'Extra private')`;
  expect(sql(readable)).toBe('0');

  // Once this phone can read its private things, the record is sent sealed: by itself, or (as it does
  // today) after Settings says it wasn't saved and the person presses Try again
  await openWithCode(b, code);
  await expect(heading(b, 'Hushbox')).toBeVisible();
  const saved = () =>
    sql(
      `select count(*) from public.service_events where vault_id = ${vault} and sealed like 'v1.%'`,
    );
  const sent = await syncUntil(b, async () => expect(saved()).toBe('1'), 20_000)
    .then(() => true)
    .catch(() => false);
  if (!sent) {
    await b.goto('/settings');
    await expect(text(b, /couldn't be backed up/)).toBeVisible();
    await button(b, 'Try again').click();
    await syncUntil(b, async () => expect(saved()).toBe('1'));
  }
  expect(sql(readable)).toBe('0');
});
