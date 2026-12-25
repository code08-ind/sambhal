// Shared helpers for the end-to-end tests: accounts, sign-in codes, SQL, and page locators.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  test as base,
  expect,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

export { expect };

const MAILPIT = process.env.E2E_MAILPIT ?? 'http://127.0.0.1:56324';
export const SITE = process.env.E2E_SITE_URL ?? 'http://localhost:3100';
export const SUPABASE = process.env.E2E_SUPABASE ?? 'http://127.0.0.1:56321';
const DB_CONTAINER = process.env.E2E_DB_CONTAINER ?? 'supabase_db_sambhal';
export const ACCOUNTS_FILE = fileURLToPath(new URL('./.accounts', import.meta.url));

/** Runs SQL as the postgres user in the local database container and returns the trimmed text. */
export function sql(query: string): string {
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      DB_CONTAINER,
      'psql',
      '-U',
      'postgres',
      '-At',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      query,
    ],
    { encoding: 'utf8' },
  ).trim();
}

/** SQL string literal. Only used with values the tests make up themselves. */
export const lit = (value: string) => `'${value.replace(/'/g, "''")}'`;

export const newEmail = () => `e2e-${crypto.randomUUID()}@example.com`;

export const userId = (email: string) =>
  sql(`select id from auth.users where email = ${lit(email)}`);
export const vaultId = (email: string) =>
  sql(`select id from public.vaults where kind = 'personal' and owner_id = ${lit(userId(email))}`);

/**
 * Removes an account the way supabase/functions/tests/account_test.ts does (entitlements,
 * vault_members, vaults, then the auth user), after clearing the rows that hang off its vaults.
 */
export function deleteAccountRows(email: string) {
  deleteUserRows(userId(email));
}

/** As deleteAccountRows, for an account made with one of the local test numbers (supabase/config.jsonc) */
export function deletePhoneAccount(phone: string) {
  for (const id of sql(`select id from auth.users where phone = ${lit(phone)}`).split('\n'))
    deleteUserRows(id);
}

function deleteUserRows(uid: string) {
  if (!uid) return;
  const u = lit(uid);
  sql(`set session_replication_role = replica;
    do $$ declare t text; begin
      for t in select c.table_name from information_schema.columns c
               where c.table_schema = 'public' and c.column_name = 'vault_id'
                 and c.table_name not in ('vaults', 'vault_members') loop
        execute format('delete from public.%I where vault_id in (select id from public.vaults where owner_id = %L)', t, ${u});
      end loop; end $$;
    delete from public.entitlements where user_id = ${u};
    delete from public.inbound_addresses where user_id = ${u};
    delete from public.vault_members where user_id = ${u}
      or vault_id in (select id from public.vaults where owner_id = ${u});
    delete from public.moved_rows where from_vault in (select id from public.vaults where owner_id = ${u});
    delete from public.vaults where owner_id = ${u};
    delete from auth.users where id = ${u};`);
}

/** One column of the account's live (not soft-deleted) rows in a vault table, as text. */
export const vaultRows = (email: string, table: string, column: string, where = 'true') =>
  sql(
    `select string_agg(${column}::text, ',' order by ${column}::text) from public.${table}
     where vault_id = ${lit(vaultId(email))} and deleted_at is null and (${where})`,
  );

// Sign-in codes -----------------------------------------------------------------------------------

/** Every sign-in code sent to an address, newest first */
export async function codesFor(email: string): Promise<string[]> {
  const list = (await (
    await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
  ).json()) as { messages?: { ID: string }[] };
  const codes: string[] = [];
  for (const m of list.messages ?? []) {
    const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()) as {
      Text: string;
    };
    const found = /\b(\d{6})\b/.exec(msg.Text);
    if (found?.[1]) codes.push(found[1]);
  }
  return codes; // newest first
}

/** The newest sign-in code for an address that isn't one of `used`. */
export async function latestCode(email: string, used: string[] = []): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(async () => (code = (await codesFor(email)).find((c) => !used.includes(c))), {
      message: `a sign-in code for ${email}`,
      timeout: 30_000,
    })
    .toBeTruthy();
  return code as string;
}

/** The public key, as the website has it */
const anonKey = () =>
  /^ANON_KEY="?([^"\n]+)/m.exec(
    execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'env'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      encoding: 'utf8',
    }),
  )![1]!;

/** Signs up without the app (for the website's tests). The client it returns stays signed in. */
export async function makeAccount(email: string) {
  const client = createClient(SUPABASE, anonKey(), { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithOtp({ email });
  expect(error).toBeNull();
  const { error: bad } = await client.auth.verifyOtp({
    email,
    token: await latestCode(email),
    type: 'email',
  });
  expect(bad).toBeNull();
  return client;
}

// Browser, errors and accounts ------------------------------------------------------------------

/** Console errors that are not the app's fault. Keep this short, with a reason for each. */
const ALLOWED_ERRORS: RegExp[] = [
  // Expo's dev server tries to reach a dev-tools socket that the web preview doesn't serve
  /expo-dev-plugins\/broadcast/,
  // The local auth server's sign-in code limit; the sign-in helper waits and asks again
  /status of 429/,
];

/** In the title of news a test really puts on Home: it would show in every test running then */
export const TEST_NEWS = 'e2e-news';

export interface Fixtures {
  /** Opens a new isolated browser context (own storage, own local database) with error tracking. */
  newApp: (options?: {
    offlineOk?: boolean;
    viewport?: { width: number; height: number };
    /** Shows this test's own news (a title with TEST_NEWS in it), which everybody else is spared */
    testNews?: boolean;
  }) => Promise<Page>;
  /** Allows one more known console error in this test. State why next to the call. */
  allowError: (pattern: RegExp) => void;
  /** A fresh account, remembered so it is deleted at the end of the run. */
  account: () => string;
}

export const test = base.extend<Fixtures & { allowed: RegExp[] }>({
  // Playwright reads the fixtures a function needs from its first parameter, so it must be destructured
  // eslint-disable-next-line no-empty-pattern
  allowed: async ({}, use) => use([]),
  allowError: async ({ allowed }, use) => use((pattern) => void allowed.push(pattern)),
  // eslint-disable-next-line no-empty-pattern
  account: async ({}, use) => {
    await use(() => {
      const email = newEmail();
      appendFileSync(ACCOUNTS_FILE, `${email}\n`);
      return email;
    });
  },
  newApp: async ({ browser, allowed }, use, testInfo) => {
    const contexts: BrowserContext[] = [];
    const errors: string[] = [];
    const failed: string[] = [];
    const record = (text: string) => {
      if ([...ALLOWED_ERRORS, ...allowed].some((re) => re.test(text))) return;
      errors.push(text.slice(0, 400));
    };
    await use(async (options) => {
      const context = await browser.newContext({
        viewport: options?.viewport ?? { width: 390, height: 844 },
        timezoneId: 'Asia/Kolkata',
        locale: 'en-IN',
        baseURL: testInfo.project.use.baseURL,
      });
      contexts.push(context);
      if (!options?.testNews)
        await context.route('**/rest/v1/notices?*', (route) =>
          route.continue({ url: `${route.request().url()}&title_en=not.like.*${TEST_NEWS}*` }),
        );
      const page = await context.newPage();
      page.on('pageerror', (e) => record(`pageerror: ${e.message}`));
      page.on('console', (m) => m.type() === 'error' && record(`console: ${m.text()}`));
      // "Failed to load resource" doesn't say which one: remember the failing requests
      page.on('response', (r) => {
        if (r.status() >= 400)
          failed.push(`${r.status()} ${r.request().method()} ${r.url().slice(0, 160)}`);
      });
      return page;
    });
    await Promise.all(contexts.map((c) => c.close()));
    expect(
      errors.length ? [...errors, ...failed.map((f) => `failed request: ${f}`)] : [],
      'page errors and console errors',
    ).toEqual([]);
  },
});

// Locators --------------------------------------------------------------------------------------

/** react-native-web keeps hidden tab screens in the DOM but marks them inert: ignore those. */
export const live = (page: Page) => page.locator(':not([inert]):not([inert] *)');
type Name = string | RegExp;
const by = (page: Page, role: Parameters<Page['getByRole']>[0], name: Name, exact = false) =>
  page
    .getByRole(role, { name, exact: typeof name === 'string' ? exact : undefined })
    .and(live(page));
export const button = (page: Page, name: Name, exact = false) => by(page, 'button', name, exact);
export const tab = (page: Page, name: Name) => by(page, 'tab', name);
export const radio = (page: Page, name: Name, exact = false) => by(page, 'radio', name, exact);
export const heading = (page: Page, name: Name) => by(page, 'heading', name);
export const text = (page: Page, value: Name, exact = false): Locator =>
  page.getByText(value, { exact }).and(live(page)).first();
export const field = (page: Page, label: Name): Locator =>
  page.getByLabel(label).and(live(page)).first();

// Flows -----------------------------------------------------------------------------------------

/** Waits until the tab bar shows, which means the signed-in app has loaded. */
export const waitForTabs = (page: Page) =>
  expect(page.getByRole('tablist').and(live(page))).toBeVisible({ timeout: 60_000 });

export async function signUp(page: Page, email: string) {
  // All tests ask from one address, and it may ask 30 times in 10 minutes (account_taken)
  sql('delete from public.account_checks');
  await page.goto('/sign-up');
  await enterCode(page, email);
  await page.waitForURL(/onboarding/, { timeout: 60_000 });
}

export async function logIn(page: Page, email: string, usedCodes: string[] = []) {
  await page.goto('/log-in');
  await enterCode(page, email, usedCodes);
  await waitForTabs(page);
}

async function enterCode(page: Page, email: string, used: string[] = []) {
  const box = page.getByRole('textbox').first();
  await box.fill(email, { timeout: 120_000 });
  const codeBox = page.getByRole('textbox', { name: /6-digit/ });
  // The local auth server allows about 30 codes per 5 minutes: wait and ask again if it says no
  for (let attempt = 0; attempt < 12; attempt++) {
    await box.press('Enter');
    const tooMany = page.getByText(/Too many tries/);
    await expect(codeBox.or(tooMany)).toBeVisible({ timeout: 30_000 });
    if (await codeBox.isVisible()) break;
    await page.waitForTimeout(30_000);
  }
  await codeBox.fill(await latestCode(email, used));
}

export async function skipOnboarding(page: Page, waitForHome = true, name = 'Asha Verma') {
  await expect(page).toHaveURL(/onboarding\/name/);
  await field(page, /^(Your name|आपका नाम)$/).fill(name);
  await button(page, /^(Continue|आगे बढ़ें|जारी रखें)$/).click();
  await expect(page).toHaveURL(/onboarding\/mode/);
  await button(page, 'Skip').click();
  await expect(page).toHaveURL(/onboarding\/own/);
  await button(page, 'Skip').click();
  await expect(page).toHaveURL(/onboarding\/notifications/);
  await button(page, 'Not now').click();
  if (waitForHome) await waitForTabs(page);
}

/** Signs up a new account and lands on Home, in Standard Mode. */
export async function newUser(page: Page, email: string) {
  emails.set(page, email);
  await signUp(page, email);
  await skipOnboarding(page);
  // The typed name is saved a moment later: a test that renames the account must come after it
  await expectSql(
    `select coalesce(display_name, '') from public.profiles where id = ${lit(userId(email))}`,
    /^Asha/, // not the name the account starts with
  );
}

/** Opens the Add sheet and picks one of its choices ("Type it in", "Upload", ...). */
export async function addMenu(page: Page, choice: Name) {
  await button(page, /^Add new bill/).click();
  await button(page, choice).click();
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
/** Today's date in India, as the app sees it (the tests run in Asia/Kolkata). */
export const today = () =>
  new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }).replace(/,/, ''));
export const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};
const utcDay = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
export const daysBetween = (a: Date, b: Date) => Math.round((utcDay(b) - utcDay(a)) / 86_400_000);
/** yyyy-mm-dd of a local date (not shifted by the time zone). */
export const ymd = (d: Date) =>
  isoDate(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
export const longDate = (d: Date) =>
  `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })} ${d.getFullYear()}`;

/** A 2-year warranty that ends `daysLeft` days from today: bought two years ago, plus that. */
export function twoYearPurchase(daysLeft: number) {
  const t = today();
  const bought = addDays(new Date(t.getFullYear() - 2, t.getMonth(), t.getDate()), daysLeft + 1);
  const ends = addDays(new Date(bought.getFullYear() + 2, bought.getMonth(), bought.getDate()), -1);
  return { bought, ends, daysLeft: daysBetween(t, ends) };
}

/** Types an item in through the form. `bought`: today when not given. */
export async function addItem(
  page: Page,
  o: { name: string; years?: 1 | 2; bought?: Date; store?: string },
) {
  await addMenu(page, /^Type it in/);
  await field(page, /What is it/).fill(o.name);
  if (o.store) await field(page, 'Store').fill(o.store);
  await field(page, /^Purchase date/).fill(ymd(o.bought ?? today()));
  if (o.years) await radio(page, `${o.years} year${o.years > 1 ? 's' : ''}`).click();
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
}

/** Waits until the SQL query's text result matches (the server got the change). */
export const expectSql = (query: string, expected: string | RegExp, timeout = 40_000) =>
  expect
    .poll(() => sql(query), { timeout, intervals: [1000] })
    .toMatch(
      typeof expected === 'string'
        ? new RegExp(`^${expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)
        : expected,
    );

/** On the Settings screen: opens a row's sheet (mode, language, theme), picks an option, waits. */
export async function pick(page: Page, row: Name, option: Name, closeButton = false) {
  await button(page, row).click();
  await radio(page, option).click();
  // Mode and language close the sheet by themselves; theme lets you try each and has a close button
  if (closeButton)
    await button(page, /^(Close|बंद करें)$/)
      .last()
      .click();
  await expect(radio(page, option)).toBeHidden();
}

/** Opens Settings, picks an option of the mode, language or theme row, and goes back. */
export async function chooseSetting(page: Page, row: Name, option: Name) {
  await button(page, 'Settings').click();
  await pick(page, row, option);
  await button(page, /^(Back|वापस)$/).click();
}

/** Signs out from Settings (confirming the dialog) and waits for the welcome screen. */
export async function signOut(page: Page) {
  await tab(page, 'Home')
    .click()
    .catch(() => undefined);
  await button(page, 'Settings').click();
  await button(page, 'Sign out', true).click();
  // The sheet slides up: its Cancel is there once it is open
  await expect(button(page, 'Cancel', true)).toBeVisible();
  await page.waitForTimeout(400);
  await button(page, /^Sign out/)
    .last()
    .click();
  await expect(page).toHaveURL(/welcome|launch|log-in|sign-up|\/$/);
}

/** The item names listed on the Items tab. */
export async function itemNames(page: Page) {
  await tab(page, 'Items').click();
  await expect(heading(page, 'Items')).toBeVisible();
}

/** Waits until the server has exactly these live rows (comma-joined, sorted) for the account. */
export const expectRows = (
  email: string,
  table: string,
  column: string,
  expected: string,
  where?: string,
) =>
  expect
    .poll(() => vaultRows(email, table, column, where), { timeout: 40_000, intervals: [1000] })
    .toBe(expected);

/**
 * Makes the app sync now instead of waiting for its 60 second timer. The app syncs whenever it
 * comes to the foreground, which on the web is the page's visibilitychange event.
 */
export const forceSync = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

/** Words that stay in Latin letters in Hindi on purpose (brand names, units, file types). */
const LATIN_OK = new Set(
  [
    'sambhal',
    'whatsapp',
    'plus',
    'family',
    'pdf',
    'csv',
    'ac',
    'tv',
    'puc',
    'amc',
    'id',
    'upi',
    'gst',
    'ai',
    'delete',
    'inr',
    'havells',
    'samsung',
    'croma',
    'amazon',
    'flipkart',
    'excel',
    'google',
    'sheets',
    'zip',
    'web',
    'macintosh',
    'android',
    'ios',
    'iphone',
    'chrome',
  ].map((w) => w.toLowerCase()),
);

/**
 * Fails when the visible text of the current screen has a raw translation key (like
 * "settings.title") or a Latin-letter word that isn't a known brand name. `ignore` lists text the
 * test typed in itself, such as the account's email.
 */
export async function expectHindiOnly(
  page: Page,
  ignore: string[] = [],
  label = '',
  allowWords: string[] = [],
) {
  const shown = await page.evaluate(() => {
    const out: string[] = [];
    const ok = (el: Element) => !el.closest('[inert]') && !el.closest('[aria-hidden="true"]');
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (el && ok(el) && el.getClientRects().length && n.textContent?.trim())
        out.push(n.textContent);
    }
    for (const el of document.querySelectorAll('[aria-label],input[placeholder]')) {
      if (!ok(el) || !el.getClientRects().length) continue;
      out.push(el.getAttribute('aria-label') ?? '', el.getAttribute('placeholder') ?? '');
    }
    return out;
  });
  let all = shown.join(' \n ');
  for (const i of ignore) all = all.split(i).join(' ');
  all = all.replace(/\S+@\S+/g, ' ').replace(/Asha Verma|Asha/g, ' '); // the name newUser types
  const keys = all.match(/\b[a-z][A-Za-z0-9]+(?:\.[a-zA-Z0-9_]+)+\b/g) ?? [];
  const words = (all.match(/[A-Za-z]{2,}/g) ?? []).filter(
    (w) => !LATIN_OK.has(w.toLowerCase()) && !allowWords.includes(w) && !/^[A-Z]{2}$/.test(w),
  );
  expect(
    { screen: label, rawKeys: keys, englishWords: [...new Set(words)] },
    `Hindi screen "${label}"`,
  ).toEqual({
    screen: label,
    rawKeys: [],
    englishWords: [],
  });
}

// Family ----------------------------------------------------------------------------------------

/** Gives accounts a name the family screens show (the sign-up leaves it empty). */
export function setNames(names: Record<string, string>) {
  for (const [email, name] of Object.entries(names))
    sql(`update public.profiles set display_name = ${lit(name)} where id = ${lit(userId(email))}`);
}

/** Turns a plan on or off, as if it were bought */
export const setPlan = (email: string, plan: 'free' | 'plus' | 'family') =>
  sql(`insert into public.entitlements (user_id, plan, source) values (${lit(userId(email))}, '${plan}', 'manual')
    on conflict (user_id) do update set plan = excluded.plan, source = 'manual', expires_at = null`);

/** Whose app a page is, for createFamily */
const emails = new WeakMap<Page, string>();

/** The owner makes a family vault from the Family tab. It takes the Family plan, but keeping it doesn't. */
export async function createFamily(page: Page, name: string) {
  const email = emails.get(page)!;
  setPlan(email, 'family');
  await tab(page, 'Family').click();
  await button(page, 'Create a family vault').click();
  await field(page, 'Vault name').fill(name);
  await button(page, 'Create', true).click();
  await expect(heading(page, name).first()).toBeVisible();
  setPlan(email, 'free');
}

/** On the owner's Family tab: opens the invite, picks the role, and returns the code. */
export async function inviteCode(page: Page, role: 'Admin' | 'Member' | 'Viewer' = 'Member') {
  await button(page, 'Invite', true).click();
  const code = (await page.getByText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/).textContent())!;
  if (role !== 'Member') {
    await radio(page, role, true).click();
    const hint = { Admin: /Admins can also/, Viewer: /Viewers can only/ }[role];
    await expect(text(page, hint)).toBeVisible();
  }
  await button(page, 'Close').last().click();
  return code;
}

/** The invited person types the code on their Family tab and joins. */
export async function joinWithCode(page: Page, code: string) {
  await tab(page, 'Family').click();
  await button(page, 'Join with an invite').click();
  await field(page, 'Invite code').fill(code);
  await button(page, 'Continue').click();
  await button(page, 'Join family vault').click();
  await expect(text(page, 'Members')).toBeVisible();
}

/** Retries a check, asking the phone to sync before each try, until it holds. */
export const syncUntil = (page: Page, check: () => Promise<void>, timeout = 45_000) =>
  expect(async () => {
    await forceSync(page);
    await check();
  }).toPass({ timeout });

/** Types in an item through the form, into the named vault when `vault` is given (else personal). */
export async function addItemTo(
  page: Page,
  o: { name: string; vault?: string; years?: 1 | 2; store?: string; price?: string; date?: string },
) {
  await addMenu(page, /^Type it in/);
  await field(page, /What is it/).fill(o.name);
  if (o.store) await field(page, 'Store').fill(o.store);
  await field(page, /^Purchase date/).fill(o.date ?? ymd(today()));
  if (o.price) await field(page, /^Price/).fill(o.price);
  if (o.years) await radio(page, `${o.years} year${o.years > 1 ? 's' : ''}`).click();
  if (o.vault) await radio(page, o.vault, true).click();
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
}

/** A one-page PDF with some text on it, made here so the test needs no fixture file. */
export function samplePdf(label: string, rows: string[][] = []): Buffer {
  // A bill's rows, each cell in its own column
  const table = rows.flatMap((cells, i) =>
    cells.map((c, n) => `BT /F1 10 Tf ${[40, 360, 460][n]} ${660 - i * 20} Td (${c}) Tj ET`),
  );
  const stream = [`BT /F1 18 Tf 40 700 Td (${label}) Tj ET`, ...table].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
