// The website (apps/web), built and served by Cloudflare's local server (README.md)
import {
  expect,
  expectSql,
  latestCode,
  lit,
  makeAccount,
  SITE,
  sql,
  test,
  userId,
} from '../helpers';

const PAGES = [
  '',
  'privacy',
  'terms',
  'refunds',
  'fair-design',
  'about',
  'contact',
  'docs',
  'support',
  'delete-account',
  'feedback',
  'join',
  'app',
];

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
  // Each page allows only its own scripts, once: two policies would block each other
  for (const path of ['/', '/app', '/hi', '/join', '/j/ABCDE-FGHJK', '/nothing-here']) {
    const policies = (await page.request.get(SITE + path))
      .headersArray()
      .filter((h) => h.name.toLowerCase() === 'content-security-policy');
    expect(policies, path).toHaveLength(1);
    expect(policies[0]!.value.split(';')[1], path).toMatch(/script-src 'self' 'sha256-/);
    expect(policies[0]!.value.split(';')[1], path).not.toContain('unsafe');
  }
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
  for (const email of [owner, first, second]) await makeAccount(email);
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
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my data' }).click();
  expect((await file).suggestedFilename()).toMatch(/^Sambhal data .*\.csv$/);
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

test('light or dark: follows the computer until chosen, then stays', async ({ newApp }) => {
  const page = await newApp({ viewport: { width: 320, height: 700 } });
  await page.emulateMedia({ colorScheme: 'dark' });
  const look = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const [light, dark] = ['rgb(243, 243, 241)', 'rgb(15, 16, 17)'];
  await page.goto(`${SITE}/support`);
  await expect.poll(look).toBe(dark);
  await page.getByRole('button', { name: 'Light or dark' }).click();
  await expect.poll(look).toBe(light);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
  // Another page, in Hindi, keeps it
  await page.goto(`${SITE}/hi/app`);
  await expect(page.locator('#email')).toBeVisible();
  await expect.poll(look).toBe(light);
  await page.getByRole('button', { name: 'लाइट या डार्क' }).click();
  await expect.poll(look).toBe(dark);
});

test('the privacy policy prints without the menus', async ({ newApp }) => {
  const page = await newApp();
  await page.goto(`${SITE}/privacy`);
  await expect(page.getByRole('button', { name: 'Download as PDF' })).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Download as PDF' })).toBeHidden();
  await expect(page.getByRole('banner')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible();
});

test('opened from the app, no page leads to the prices or the log-in', async ({ newApp }) => {
  for (const width of [360, 1280]) {
    const page = await newApp({ viewport: { width, height: 800 } });
    const ways = page.locator(
      'a[href$="/app"], a[href*="#pricing"], a[href*="#get-app"], a[href="/"], a[href="/hi"]',
    );
    await page.goto(`${SITE}/terms`);
    await expect(ways.filter({ visible: true })).not.toHaveCount(0);
    for (const path of ['/terms?from=app', '/hi/privacy?from=app']) {
      await page.goto(SITE + path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(ways.filter({ visible: true })).toHaveCount(0);
    }
    // And the pages after it
    await page.getByRole('contentinfo').locator('a[href="/hi/refunds"]').click();
    await expect(page).toHaveURL(/\/hi\/refunds$/);
    await expect(ways.filter({ visible: true })).toHaveCount(0);
    await page.goto(`${SITE}/delete-account`);
    await expect(ways.filter({ visible: true })).toHaveCount(0);
  }
});

test('feedback gives a ticket number and shows what was written', async ({ newApp }) => {
  const page = await newApp();
  await page.goto(`${SITE}/feedback`);
  await page.locator('#message').fill('The ticket test');
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expect(page.getByText('The ticket test')).toBeVisible();
  const id = sql(
    `select id from public.feedback where message = 'The ticket test' order by created_at desc limit 1`,
  );
  await expect(
    page.getByText(`Ticket number: SB-${id.replace(/-/g, '').slice(-8).toUpperCase()}`),
  ).toBeVisible();
  sql(`delete from public.feedback where message = 'The ticket test'`);
});

test('light and dark open in a circle on every page, and at once with less motion', async ({
  newApp,
}) => {
  const page = await newApp();
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const moving = () =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter(
            (a) =>
              (a.effect as KeyframeEffect).pseudoElement === '::view-transition-new(root)' &&
              a.effect!.getTiming().duration === 600,
          ).length,
    );
  const change = page.getByRole('button', { name: 'Light or dark' });
  let dark = false;
  for (const path of PAGES) {
    await page.goto(`${SITE}/${path}`);
    await change.click();
    await expect.poll(moving, { intervals: [20] }).toBe(1);
    dark = !dark;
    await expect.poll(theme).toBe(dark ? 'dark' : 'light');
    await expect.poll(moving).toBe(0);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await change.click();
  expect(await theme()).toBe(dark ? 'light' : 'dark');
  expect(await moving()).toBe(0);
});

test('the search box answers without leaving the page, by mouse and by keyboard', async ({
  newApp,
}) => {
  const page = await newApp({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${SITE}/terms`);
  const box = page.getByRole('dialog', { name: 'Search the docs' });
  await page.getByRole('button', { name: 'Search the docs' }).click();
  const input = box.getByRole('searchbox');
  await expect(input).toBeFocused();
  await expect(box.getByText('Often looked for')).toBeVisible();
  await input.fill('new phone');
  await box.getByRole('button', { name: /Backup, and moving to a new phone/ }).click();
  await expect(box.getByRole('heading', { name: /Backup, and moving/ })).toBeVisible();
  await expect(page).toHaveURL(/\/terms$/);
  await box.getByRole('button', { name: 'All results' }).click();
  await expect(input).toHaveValue('new phone'); // and what was typed is still there
  await input.fill('zebra');
  await expect(box.getByRole('status')).toContainText('Nothing found for “zebra”');
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);

  // Ctrl K, arrows, Enter; then to the same topic in the docs
  await page.keyboard.press('Control+k');
  await input.fill('puc');
  await expect(box.locator('[data-result]')).not.toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await box.getByRole('link', { name: 'Open in Docs' }).click();
  await expect(page).toHaveURL(/\/docs#[a-z-]+$/);
  await expect(box).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Insurance, PUC/ })).toBeInViewport();

  // Hindi, on a small phone, and in the dashboard's log-in page
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`${SITE}/hi/app`);
  await page.getByRole('button', { name: 'गाइड में खोजें' }).click();
  const hindi = page.getByRole('dialog', { name: 'गाइड में खोजें' });
  await hindi.getByRole('searchbox').fill('बीमा');
  await expect(hindi.locator('[data-result]').first()).toContainText('बीमा, PUC');
  expect(await hindi.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
});

test('the docs menu glides to a part and follows the reading, beside the text and on a phone', async ({
  newApp,
}) => {
  const page = await newApp({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${SITE}/docs`);
  const menu = page.getByRole('navigation', { name: 'Parts of this page' });
  const marked = menu.locator('a[aria-current]');
  await expect(marked).toHaveText('Add your bills');

  // A click glides there: on the way it is somewhere in between
  const stops = await page.evaluate(async () => {
    const seen = new Set<number>();
    document.querySelector<HTMLElement>('nav a[href="#claims"]')!.click();
    for (let i = 0; i < 90; i++) {
      await new Promise(requestAnimationFrame);
      seen.add(Math.round(window.scrollY));
    }
    return seen.size;
  });
  expect(stops).toBeGreaterThan(5);
  await expect(page.locator('#claims')).toBeInViewport();
  await expect(marked).toHaveAttribute('href', '#claims');

  // Each part is marked when the reading reaches it, up and down, and the last at the end
  const parts = await menu.locator('a').evaluateAll((a) => a.map((x) => x.getAttribute('href')!));
  const reach = (id: string) =>
    page.evaluate(
      (at) =>
        window.scrollTo({
          top: document.querySelector(at)!.getBoundingClientRect().top + window.scrollY - 150,
          behavior: 'instant',
        }),
      id,
    );
  for (const id of [...parts, ...parts.slice(0, 2)]) {
    await reach(id);
    await expect(marked).toHaveAttribute('href', id);
  }
  await page.evaluate(() => window.scrollTo({ top: 1e6, behavior: 'instant' }));
  await expect(marked).toHaveAttribute('href', parts.at(-1)!);

  // With less motion, at once
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe(
    'auto',
  );

  // On a phone: one row that names the part, stays in sight, opens, and closes after a choice
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`${SITE}/hi/docs`);
  const small = page.getByRole('navigation', { name: 'इस पेज के हिस्से' });
  const row = small.locator('summary');
  await reach('#family');
  await expect(row).toBeInViewport();
  await expect(row).toContainText((await page.locator('#family-title').textContent())!);
  await row.click();
  await small.locator('a[href="#safety"]').click();
  await expect(small.locator('a[href="#safety"]')).toBeHidden();
  await expect(page.locator('#safety-title')).toBeInViewport();
  await expect(row).toContainText((await page.locator('#safety-title').textContent())!);
  // and the row doesn't cover the title
  await expect
    .poll(async () => {
      const [r, h] = [await row.boundingBox(), await page.locator('#safety-title').boundingBox()];
      return h!.y - (r!.y + r!.height);
    })
    .toBeGreaterThan(0);
});
