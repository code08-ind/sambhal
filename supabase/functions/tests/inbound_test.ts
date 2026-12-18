// Email forwarding: the Worker's signature, the webhook and the file, against the local database.
import { assertEquals } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { sign, signed } from '../_shared/inbound.ts';
import { handle as file } from '../forwarded-file/index.ts';
import { handle as webhook } from '../webhook-inbound/index.ts';
import { handle as status } from '../whatsapp-link/index.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const config = {
  domain: 'bills.example.com',
  secret: 'shh',
  filesUrl: 'https://files.example.com',
};
const now = () => String(Math.floor(Date.now() / 1000));

Deno.test('signature: the same value the Worker makes, and nothing old or changed', async () => {
  // workers/email-inbound/src/index.test.ts checks this value too
  const mac = await sign('shh', '1800000000', 'hello');
  assertEquals(mac, 'b3b692e62b685de976ded0f87fee92357e05eb0a299483ab975a314c62892c2c');
  const headers = new Headers({ 'X-Sambhal-Timestamp': '1800000000', 'X-Sambhal-Signature': mac });
  const at = 1_800_000_000_000;
  assertEquals(await signed(headers, 'shh', 'hello', at), true);
  assertEquals(await signed(headers, 'shh', 'hello!', at), false);
  assertEquals(await signed(headers, 'other', 'hello', at), false);
  assertEquals(await signed(headers, 'shh', 'hello', at + 301_000), false);
});

Deno.test('a forwarded email becomes bills to review', async (t) => {
  const email = `inb-${crypto.randomUUID()}@example.com`;
  const password = crypto.randomUUID();
  const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (made.error) throw made.error;
  const userId = made.data.user.id;
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error) throw session.error;
  const auth = { Authorization: `Bearer ${session.data.session.access_token}` };
  const local = (await client.rpc('forwarding_address')).data as string;
  const key = `inbound/${crypto.randomUUID()}/0.pdf`;
  const mail = {
    to: `${local}@bills.example.com`,
    from: email,
    message_id: '<1@example.com>',
    title: 'Your Croma order',
    body: 'Total Rs 100',
    received_at: new Date().toISOString(),
    files: [{ file_key: key, file_name: 'invoice.pdf', mime_type: 'application/pdf' }],
  };
  const post = async (value: unknown, secret = config.secret) => {
    const body = JSON.stringify(value);
    const timestamp = now();
    const req = new Request('http://x/webhook-inbound', {
      method: 'POST',
      body,
      headers: {
        'X-Sambhal-Timestamp': timestamp,
        'X-Sambhal-Signature': await sign(secret, timestamp, body),
      },
    });
    const res = await webhook(req, config, () => admin);
    return { status: res.status, outcome: (await res.json()).outcome };
  };

  try {
    await t.step('refuses a wrong signature and a bad body', async () => {
      assertEquals((await post(mail, 'guess')).status, 401);
      const bad = { ...mail, files: [{ ...mail.files[0], file_key: '../secrets' }] };
      assertEquals((await post(bad)).status, 400);
    });
    await t.step('is off without its settings', async () => {
      const res = await webhook(new Request('http://x', { method: 'POST' }), null, () => admin);
      assertEquals(res.status, 404);
    });
    await t.step('keeps the bill once there is consent', async () => {
      assertEquals((await post(mail)).outcome, 'consent_off');
      await admin
        .from('consents')
        .insert({ user_id: userId, purpose: 'email_ingest', granted: true, notice_version: 'v1' });
      const next = { ...mail, message_id: '<2@example.com>' };
      assertEquals((await post(next)).outcome, 'saved');
      assertEquals((await post(next)).outcome, 'repeat');
      assertEquals((await post({ ...next, to: `${local}@other.example.com` })).outcome, 'refused');
    });
    await t.step('gives the file to its user, with a signed request to the Worker', async () => {
      const bill = (await client.from('forwarded_bills').select('id').single()).data!;
      const asked: Request[] = [];
      const worker = (input: string | URL | Request, init?: RequestInit) => {
        asked.push(new Request(input, init));
        return Promise.resolve(new Response('%PDF'));
      };
      const req = new Request(`http://x/forwarded-file?id=${bill.id}`, { headers: auth });
      const res = await file(req, null, worker, config);
      assertEquals([res.status, await res.text()], [200, '%PDF']);
      assertEquals(asked[0]!.url, `https://files.example.com/files/${key}`);
      assertEquals(await signed(asked[0]!.headers, 'shh', `GET /files/${key}`), true);
    });
    await t.step('the status shows the address', async () => {
      const req = new Request('http://x/whatsapp-link', { headers: auth });
      const body = await (await status(req, null, config)).json();
      assertEquals(body.available, false);
      assertEquals(body.email, { available: true, address: mail.to });
      assertEquals('email_local' in body, false);
    });
  } finally {
    await admin.from('entitlements').delete().eq('user_id', userId);
    await admin.from('inbound_addresses').delete().eq('user_id', userId);
    await admin.from('vault_members').delete().eq('user_id', userId);
    await admin.from('vaults').delete().eq('owner_id', userId);
    await admin.auth.admin.deleteUser(userId);
  }
});
