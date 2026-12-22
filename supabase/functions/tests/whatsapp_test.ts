// WhatsApp forwarding. The handlers run in this process with a stand-in for Meta, against the local
// database; the last steps go over HTTP to check the gateway settings.
import { assertEquals, assertExists, assertStringIncludes } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { handle as fileHandler } from '../forwarded-file/index.ts';
import { handle as webhook } from '../webhook-whatsapp/index.ts';
import { handle as linkHandler } from '../whatsapp-link/index.ts';
import { readMessage, replyFor } from '../_shared/whatsapp.ts';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!anonKey || !serviceKey) throw new Error('Set SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY');
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

const config = {
  appSecret: 'test-app-secret',
  verifyToken: 'test-verify',
  token: 'test-token',
  phoneNumberId: '106540352242922',
  number: '918000000000',
};
const storage = {
  endpoint: 'https://acc.r2.example.com',
  bucket: 'docs',
  inboundBucket: 'inbound-bucket',
  keyId: 'id',
  secret: 'secret',
};
const base = { id: 'wamid.x', from: '919876543210', from_user_id: 'IN.1', timestamp: '1749416383' };

Deno.test('readMessage', () => {
  const text = (body: string) => readMessage({ ...base, type: 'text', text: { body } });
  assertEquals(text(' link k7x2q9 ')?.code, 'K7X2Q9');
  assertEquals(text('Unlink')?.kind, 'unlink');
  assertEquals(text('Thank you!')?.kind, 'chat');
  const order = text('Your Croma order 4471 is confirmed\nTotal Rs. 32,990');
  assertEquals([order?.kind, order?.title], ['bill', 'Your Croma order 4471 is confirmed']);

  // No phone number: people with a WhatsApp username
  const { from: _, ...hidden } = base;
  const pdf = readMessage({
    ...hidden,
    type: 'document',
    document: { id: '9', mime_type: 'application/pdf', filename: 'invoice.pdf' },
  });
  assertEquals([pdf?.wa_user_id, pdf?.phone, pdf?.title], ['IN.1', null, 'invoice.pdf']);

  const doc = { id: '9', mime_type: 'application/msword', filename: 'a.doc' };
  assertEquals(readMessage({ ...base, type: 'document', document: doc })?.kind, 'unsupported');
  assertEquals(readMessage({ ...base, type: 'audio' })?.kind, 'unsupported');
  assertEquals(readMessage({ ...base, type: 'reaction' }), null);
  assertEquals(readMessage({ ...base, type: 'audio', group_id: 'g' }), null);
});

Deno.test('replyFor', () => {
  assertEquals(
    replyFor({ outcome: 'saved', language: 'en' }, 'Pay $& now'),
    'Got it: Pay $& now. Open Sambhal to review and save it.',
  );
  const linked = replyFor({ outcome: 'linked', language: 'hi', email: 'amit.k@gmail.com' });
  assertStringIncludes(linked!, 'am•••@gmail.com');
  assertStringIncludes(replyFor({ outcome: 'not_linked', language: null })!, '\n\n');
  assertEquals(replyFor({ outcome: 'repeat' }), null);
});

async function sign(body: string, secret = config.appSecret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  return `sha256=${[...mac].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

Deno.test('forwarding a bill', async (t) => {
  const run = crypto.randomUUID();
  const sender = `IN.${run}`;
  const email = `wa-${run}@example.com`;
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error) throw created.error;
  const userId = created.data.user.id;
  const client = createClient(url, anonKey!, { auth: { persistSession: false } });
  const session = await signIn(admin, client, email);
  if (session.error) throw session.error;
  const auth = { Authorization: `Bearer ${session.data.session!.access_token}` };

  const sent: Record<string, unknown>[] = [];
  let media: 'ok' | 'gone' = 'ok';
  const kept = new Map<string, string>();
  let keeps: typeof storage | null = null;
  const meta = async (to: string | Request, init?: RequestInit): Promise<Response> => {
    if (to instanceof Request) {
      const { pathname } = new URL(to.url);
      if (to.method === 'PUT') kept.set(pathname, await to.text());
      const file = kept.get(pathname);
      return new Response(file ?? null, { status: file ? 200 : 404 });
    }
    const address = to;
    assertEquals(new Headers(init?.headers).get('Authorization'), 'Bearer test-token');
    if (address.endsWith('/messages')) {
      sent.push(JSON.parse(init!.body as string));
      return Response.json({});
    }
    if (address === 'https://lookaside.example/file') return new Response('%PDF-1');
    return media === 'ok'
      ? Response.json({ url: 'https://lookaside.example/file', file_size: 6 })
      : Response.json({ error: { code: 100 } }, { status: 400 });
  };

  const post = async (messages: unknown[], opts: { secret?: string; number?: string } = {}) => {
    const body = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: opts.number ?? config.phoneNumberId },
                messages,
              },
            },
          ],
        },
      ],
    });
    const work: Promise<unknown>[] = [];
    const res = await webhook(
      new Request('http://x/webhook-whatsapp', {
        method: 'POST',
        headers: { 'X-Hub-Signature-256': await sign(body, opts.secret) },
        body,
      }),
      {
        config,
        admin: () => admin,
        storage: keeps,
        fetcher: meta,
        background: (w) => void work.push(w),
      },
    );
    await res.body?.cancel();
    await Promise.all(work);
    return res.status;
  };
  const message = (id: string, rest: object) => ({
    id: `wamid.${run}.${id}`,
    from_user_id: sender,
    from: '919876543210',
    timestamp: String(Math.floor(Date.now() / 1000)),
    ...rest,
  });
  const pdf = {
    type: 'document',
    document: { id: '77', mime_type: 'application/pdf', filename: 'invoice_4471.pdf' },
  };
  const lastReply = () => (sent.at(-1)?.text as { body: string }).body;
  const bills = async () =>
    (await client.from('forwarded_bills').select('id, title, mime_type, state')).data ?? [];
  const link = (method: string) =>
    linkHandler(new Request('http://x/whatsapp-link', { method, headers: auth }), config);

  try {
    await t.step('answers Meta’s subscription check', async () => {
      const ask = (token: string) =>
        webhook(
          new Request(
            `http://x/?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=1158201444`,
          ),
          { config, admin: () => admin, fetcher: meta, background: () => {} },
        );
      assertEquals(await (await ask('test-verify')).text(), '1158201444');
      assertEquals((await ask('wrong')).status, 403);
    });

    await t.step('refuses a wrong signature, ignores other numbers', async () => {
      assertEquals(await post([message('0', pdf)], { secret: 'wrong' }), 401);
      assertEquals(await post([message('0', pdf)], { number: '1' }), 200);
      assertEquals(sent.length, 0);
    });

    await t.step('tells an unknown sender how to link', async () => {
      assertEquals(await post([message('1', pdf)]), 200);
      assertStringIncludes(lastReply(), 'isn’t linked');
      assertEquals(sent.at(-1)?.to, '919876543210');
    });

    await t.step('links with a code from the app', async () => {
      const made = await (await link('POST')).json();
      assertEquals(made.open_url, `https://wa.me/918000000000?text=LINK%20${made.code}`);
      await post([message('2', { type: 'text', text: { body: `LINK ${made.code}` } })]);
      assertStringIncludes(lastReply(), 'wa•••@example.com');
      const status = await (await link('GET')).json();
      assertEquals(
        [status.available, status.linked, status.phone, status.used, status.limit],
        [true, true, '919876543210', 0, 10],
      );
    });

    await t.step('needs the consent', async () => {
      await post([message('3', pdf)]);
      assertStringIncludes(lastReply(), 'forwarding is off');
      assertEquals((await bills()).length, 0);
      const { error } = await client
        .from('consents')
        .insert({ user_id: userId, purpose: 'email_ingest', granted: true, notice_version: 't' });
      assertEquals(error, null);
    });

    await t.step('keeps a bill once, and replies without a phone number', async () => {
      const { from: _, ...m } = message('4', pdf);
      await post([m]);
      assertEquals(sent.at(-1)?.recipient, sender);
      assertEquals(sent.at(-1)?.to, undefined);
      assertStringIncludes(lastReply(), 'invoice_4471.pdf');
      const count = sent.length;
      await post([m]); // Meta sends it again
      assertEquals(sent.length, count);
      assertEquals((await bills()).length, 1);
    });

    await t.step('gives the file to its user only', async () => {
      const id = (await bills())[0]!.id;
      const get = (headers: HeadersInit) =>
        fileHandler(new Request(`http://x/forwarded-file?id=${id}`, { headers }), config, meta);
      const ok = await get(auth);
      assertEquals(ok.headers.get('Content-Type'), 'application/pdf');
      assertEquals(await ok.text(), '%PDF-1');
      assertEquals((await get({})).status, 401);
      media = 'gone';
      assertEquals((await get(auth)).status, 404);
    });

    await t.step(
      'keeps the file, once there is storage, for when WhatsApp no longer has it',
      async () => {
        media = 'ok';
        keeps = storage;
        await post([message('k', { ...pdf, document: { ...pdf.document, id: `${run}-k` } })]);
        media = 'gone';
        const { data } = await admin
          .from('forwarded_bills')
          .select('id, file_key')
          .eq('media_id', `${run}-k`)
          .single();
        const bill = data!;
        assertEquals([...kept.keys()], [`/inbound-bucket/${bill.file_key}`]);
        const res = await fileHandler(
          new Request(`http://x/forwarded-file?id=${bill.id}`, { headers: auth }),
          config,
          meta,
          null,
          storage,
        );
        assertEquals(await res.text(), '%PDF-1');
      },
    );

    await t.step('unlinks from the app', async () => {
      await client.from('whatsapp_links').delete().eq('user_id', userId);
      await post([message('5', pdf)]);
      assertStringIncludes(lastReply(), 'isn’t linked');
    });

    await t.step('over HTTP: Meta needs no token, the app does', async () => {
      const hook = await fetch(`${url}/functions/v1/webhook-whatsapp`, {
        method: 'POST',
        body: '{}',
      });
      const body = await hook.json();
      assertExists(body.error.request_id); // our own answer (404 without settings, or 401), not the gateway's
      const status = await fetch(`${url}/functions/v1/whatsapp-link`, {
        headers: { apikey: anonKey!, ...auth },
      });
      assertEquals(status.status, 200);
      assertEquals((await status.json()).linked, false);
      const file = await fetch(`${url}/functions/v1/forwarded-file?id=x`);
      assertEquals(file.status, 401);
      await file.body?.cancel();
    });
  } finally {
    await admin.from('whatsapp_messages').delete().like('wamid', `wamid.${run}.%`);
    await admin.from('entitlements').delete().eq('user_id', userId);
    await admin.from('vault_members').delete().eq('user_id', userId);
    await admin.from('vaults').delete().eq('owner_id', userId);
    await admin.auth.admin.deleteUser(userId);
  }
});
