import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import {
  button,
  expect,
  expectRows,
  expectSql,
  field,
  forceSync,
  lit,
  newUser,
  SUPABASE,
  test,
  text,
  userId,
  today,
  ymd,
} from '../helpers';

// The made-up values the functions are served with (README.md)
const SECRET = process.env.E2E_INBOUND_SECRET ?? 'made-up-inbound-secret';
const FILES_PORT = 8790;
const PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF';

test('forwarded email: from the address to a saved item with its PDF', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  const uid = lit(userId(email));

  await button(page, 'Settings').click();
  await button(page, /^Bill forwarding/).click();
  await button(page, 'Turn on', true).click();
  // The empty Home behind shows it too
  const address = (await text(page, /^[a-z0-9]+\.[a-z0-9]{6}@bills\.example\.com$/).textContent())!;

  // Stands in for the Email Worker: signs the webhook call, and hands out the file it kept
  const key = `inbound/${crypto.randomUUID()}/0.pdf`;
  const asked: string[] = [];
  const worker = createServer((req, res) => {
    asked.push(req.url ?? '');
    res.writeHead(200, { 'Content-Type': 'application/pdf' }).end(PDF);
  }).listen(FILES_PORT);
  try {
    const send = async (from: string) => {
      const body = JSON.stringify({
        to: address,
        from,
        message_id: `<${crypto.randomUUID()}@example.com>`,
        title: 'Your Croma order 4471',
        body: 'Croma\nGrand Total: Rs. 32,990.00',
        received_at: new Date().toISOString(),
        files: [{ file_key: key, file_name: 'invoice_4471.pdf', mime_type: 'application/pdf' }],
      });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const res = await fetch(`${SUPABASE}/functions/v1/webhook-inbound`, {
        method: 'POST',
        body,
        headers: {
          'X-Sambhal-Timestamp': timestamp,
          'X-Sambhal-Signature': createHmac('sha256', SECRET)
            .update(`${timestamp}.${body}`)
            .digest('hex'),
        },
      });
      return ((await res.json()) as { outcome?: string }).outcome;
    };
    expect(await send('stranger@example.com')).toBe('refused');
    expect(await send(email)).toBe('saved');

    await page.goto('/home');
    await forceSync(page);
    await button(page, /1 forwarded bill to review/).click();
    await expect(text(page, 'Your Croma order 4471')).toBeVisible();
    await expect(text(page, 'Croma · ₹32,990')).toBeVisible();
    await button(page, 'Review', true).click();
    await field(page, 'Item name').fill('LG Washing Machine');
    await field(page, /^Purchase date/).fill(ymd(today())); // needed, and not on the bill
    await button(page, 'Save', true).click();
    await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
    await expect(button(page, /PDF/).first()).toBeVisible();
  } finally {
    worker.close();
  }
  expect(asked).toEqual([`/files/${key}`]);
  await forceSync(page);
  await expectRows(email, 'items', 'source', 'email');
  await expectSql(`select state from public.forwarded_bills where user_id = ${uid}`, 'saved');
});
