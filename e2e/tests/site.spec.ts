// The website (apps/web), built and served by Cloudflare's local server (README.md)
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { expect, expectSql, latestCode, lit, sql, SUPABASE, test, userId } from '../helpers';

const SITE = process.env.E2E_SITE_URL ?? 'http://localhost:3100';
const PAGES = ['', 'privacy', 'terms', 'support', 'delete-account', 'join'];
/** The public key, as the website has it */
const anonKey = () =>
  /^ANON_KEY="?([^"\n]+)/m.exec(
    execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'env'], {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      encoding: 'utf8',
    }),
  )![1]!;

test('every page in both languages, on a small phone', async ({ newApp }) => {
  const page = await newApp({ viewport: { width: 320, height: 700 } });
  for (const lang of ['en', 'hi']) {
    for (const p of PAGES) {
      const path = `${lang === 'hi' ? '/hi' : ''}/${p}`;
      const res = await page.goto(SITE + path);
      expect(res?.status(), path).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(wide, `${path} scrolls sideways`).toBe(0);
    }
  }
  const headers = (await page.request.get(SITE)).headers();
  expect(headers['x-frame-options']).toBe('DENY');
  expect((await page.request.get(`${SITE}/nothing-here`)).status()).toBe(404);
});

test('the language switch keeps the page, and the waitlist takes an email', async ({
  newApp,
  allowError,
}) => {
  allowError(/status of 400/); // the email that isn't one, below
  const page = await newApp();
  await page.goto(`${SITE}/terms`);
  await page.getByRole('link', { name: 'हिंदी' }).click();
  await expect(page).toHaveURL(`${SITE}/hi/terms`);
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(`${SITE}/terms`);

  await page.goto(SITE);
  const email = `e2e-${crypto.randomUUID()}@example.com`;
  const box = page.getByRole('textbox', { name: 'Your email' });
  await box.fill('nonsense');
  await page.getByRole('button', { name: 'Join the waitlist' }).click();
  await expect(page.getByText('Check the email address.')).toBeVisible();
  await box.fill(email);
  await page.getByRole('button', { name: 'Join the waitlist' }).click();
  await expect(page.getByText(/You’re on the list/)).toBeVisible();
  await expectSql(`select language from public.waitlist where email = ${lit(email)}`, 'en');
  sql(`delete from public.waitlist where email = ${lit(email)}`);
});

test('an invite link shows its code', async ({ newApp }) => {
  const page = await newApp();
  await page.goto(`${SITE}/j/ABCDE-FGHJK`);
  await expect(page.getByText('ABCDE-FGHJK')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open in the Sambhal app' })).toHaveAttribute(
    'href',
    'sambhal://j/ABCDE-FGHJK',
  );
  await page.getByRole('link', { name: 'हिंदी' }).click();
  await expect(page).toHaveURL(`${SITE}/hi/j/ABCDE-FGHJK`);
  await expect(page.getByText('ABCDE-FGHJK')).toBeVisible();
  await page.goto(`${SITE}/join`);
  await expect(page.getByText(/no invite code/)).toBeVisible();
});

test('deletes an account without the app, after handing over the family vault', async ({
  newApp,
  account,
  allowError,
}) => {
  allowError(/status of 4(03|22)/); // the unknown email and the wrong code below
  const [owner, first, second] = [account(), account(), account()];
  for (const email of [owner, first, second]) {
    const client = createClient(SUPABASE, anonKey(), { auth: { persistSession: false } });
    const { error } = await client.auth.signInWithOtp({ email });
    expect(error).toBeNull();
    const { error: bad } = await client.auth.verifyOtp({
      email,
      token: await latestCode(email),
      type: 'email',
    });
    expect(bad).toBeNull();
  }
  const id = (email: string) => lit(userId(email));
  sql(`with v as (insert into public.vaults (kind, name, owner_id) values ('family', 'Garg family', ${id(owner)}) returning id)
    insert into public.vault_members (vault_id, user_id, role)
    select id, ${id(owner)}::uuid, 'owner'::public.member_role from v
    union all select id, ${id(first)}::uuid, 'admin' from v union all select id, ${id(second)}::uuid, 'member' from v;
    update public.profiles set display_name = 'Rohan Garg' where id = ${id(second)}`);

  const page = await newApp();
  await page.goto(`${SITE}/delete-account`);
  const email = page.getByRole('textbox', { name: /account’s email/ });
  await email.fill(`nobody-${crypto.randomUUID()}@example.com`);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByText('There’s no account with this email.')).toBeVisible();
  const used = [await latestCode(owner)];
  // The auth server sends one code a second at most to the same address
  await email.fill(owner);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  const code = page.getByRole('textbox', { name: '6-digit code' });
  await code.fill('000000');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/code isn’t right/)).toBeVisible();
  await code.fill(await latestCode(owner, used));
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByText(/You own Garg family/)).toBeVisible();
  await page.getByRole('combobox', { name: 'New owner' }).selectOption({ label: 'Rohan Garg' });
  const remove = page.getByRole('button', { name: 'Delete my account' });
  await expect(remove).toBeDisabled();
  await page.getByRole('textbox', { name: /Type DELETE/ }).fill('DELETE');
  await page.getByRole('checkbox').check();
  await remove.click();
  await expect(page.getByText('Your account is being deleted')).toBeVisible();
  expect(sql(`select deleted_at is not null from public.profiles where id = ${id(owner)}`)).toBe(
    't',
  );
  expect(
    sql(`select v.owner_id = ${id(second)} from public.vaults v where v.name = 'Garg family'
      and v.id in (select vault_id from public.vault_members where user_id = ${id(second)})`),
  ).toBe('t');
});
