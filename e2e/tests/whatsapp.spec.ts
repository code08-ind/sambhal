import {
  button,
  expect,
  field,
  expectRows,
  expectSql,
  forceSync,
  lit,
  newUser,
  sql,
  test,
  text,
  userId,
  today,
  ymd,
} from '../helpers';

/** Hands one WhatsApp message to the same SQL function the webhook uses (never POST to Meta). */
const receive = (msg: Record<string, unknown>) =>
  JSON.parse(sql(`select public.whatsapp_receive(${lit(JSON.stringify(msg))}::jsonb)`));

test('forwarded WhatsApp bill: from the link to a saved item', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  const uid = lit(userId(email));
  const urls: string[] = [];
  // Stand-in for WhatsApp, so nothing leaves the machine
  await page.context().route('https://wa.me/**', (route) => {
    urls.push(route.request().url());
    return route.fulfill({ body: 'stub' });
  });

  // Link: Settings > Bill forwarding > Connect opens wa.me with a one-time code
  await button(page, 'Settings').click();
  await button(page, /^Bill forwarding/).click();
  await button(page, /^Connect/)
    .first()
    .click();
  await button(page, 'Connect WhatsApp').click();
  await expect.poll(() => urls.length).toBeGreaterThan(0);
  const code = /text=LINK%20([A-Z0-9]{6})/.exec(urls[0] ?? '')?.[1];
  expect(code, 'the link carries a code').toBeTruthy();
  await expectSql(
    `select granted from public.consents where user_id = ${uid} and purpose = 'email_ingest' order by created_at desc limit 1`,
    't',
  );

  // The sender sends the code, then a bill
  const sender = `wa-${crypto.randomUUID()}`;
  const linked = receive({
    wamid: `w-${crypto.randomUUID()}`,
    wa_user_id: sender,
    phone: '919000000001',
    kind: 'link',
    code,
  });
  expect(linked.outcome).toBe('linked');
  const bill = receive({
    wamid: `w-${crypto.randomUUID()}`,
    wa_user_id: sender,
    kind: 'bill',
    title: 'Croma Microwave invoice',
    body: 'Croma Microwave invoice, 12,490 rupees',
  });
  expect(bill.outcome).toBe('saved');
  expect(sql(`select state from public.forwarded_bills where user_id = ${uid}`)).toBe('new');

  // The app shows it, and saving it makes an item
  await forceSync(page);
  await page.goto('/home');
  await button(page, /1 forwarded bill to review/).click();
  await expect(text(page, 'Croma Microwave invoice').first()).toBeVisible();
  await button(page, /^Review/)
    .first()
    .click();
  await field(page, 'Item name').fill('Croma Microwave');
  const bought = field(page, /^Purchase date/); // needed, when the bill didn't say
  if (!(await bought.inputValue())) await bought.fill(ymd(today()));
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);

  await forceSync(page);
  await expectRows(email, 'items', 'name', 'Croma Microwave');
  await expectRows(email, 'items', 'source', 'whatsapp');
  await expectSql(`select state from public.forwarded_bills where user_id = ${uid}`, 'saved');
  await expectSql(
    `select item_id is not null from public.forwarded_bills where user_id = ${uid}`,
    't',
  );
});
