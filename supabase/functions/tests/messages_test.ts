// The monthly summary and WhatsApp reminders, with stand-ins for the email sender and WhatsApp.
import { assert, assertEquals, assertStringIncludes } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { type Digest, digestEmail, isEmpty } from '../_shared/digest.ts';
import { sendEmail } from '../_shared/email.ts';
import { readMessage, replyFor, sendReminder, STOP_PAYLOAD } from '../_shared/whatsapp.ts';
import { handle as cron } from '../cron-digest/index.ts';
import { handle as stop } from '../email-stop/index.ts';
import { handle as settings } from '../message-settings/index.ts';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const email = { key: 'k', from: 'Sambhal <hello@example.com>', siteUrl: 'https://site.example' };
const digest: Digest = {
  user_id: 'u',
  email: 'a@example.com',
  name: 'Amit <b>',
  lang: 'en',
  stop_token: 'TOKEN',
  today: '2026-12-05',
  contents: {
    things: 38,
    covered: 29,
    ending: 12,
    due: 1,
    added: 1,
    ending_list: [
      { name: 'Samsung "Fridge" <script>', kind: 'warranty', part: null, ends_on: '2026-12-25' },
      { name: 'AC', kind: 'part_warranty', part: 'Compressor', ends_on: '2026-12-05' },
    ],
    due_list: [{ title: 'PUC', due_on: '2026-12-01', kind: 'puc' }],
    added_list: [{ name: 'LG Washing Machine', covered_until: '2028-11-27' }],
  },
};

Deno.test('the email says what needs doing, safely', () => {
  const e = digestEmail(digest, email.siteUrl, 'https://stop');
  assertEquals(e.subject, 'Sambhal: December at a glance');
  for (const part of [
    'Namaste Amit &lt;b&gt;',
    'Samsung &quot;Fridge&quot; &lt;script&gt;',
    'warranty ends 25 Dec 2026 · 20 days left',
    'Compressor warranty ends 5 Dec 2026 · last day today',
    'and 10 more',
    '1 Dec 2026 · overdue',
    'Added in November',
    'covered until 27 Nov 2028',
    'https://site.example/stop-emails#TOKEN',
  ])
    // Dates and counts are kept together with spaces that don't break
    assertStringIncludes(e.html.replace(/\u00a0/g, ' '), part);
  assert(!e.html.includes('<script>') && !/undefined|NaN|null/.test(e.html + e.text));
  assertStringIncludes(e.text, '- LG Washing Machine · covered until 27 Nov 2028');

  const hi = digestEmail({ ...digest, lang: 'hi', today: '2027-01-01' }, email.siteUrl, '');
  assertStringIncludes(hi.html, 'जनवरी एक नज़र में');
  assertStringIncludes(hi.html, 'दिसंबर में जोड़ी गईं');
  assertStringIncludes(hi.html, 'https://site.example/hi/stop-emails#TOKEN');
  const none = { ...digest.contents, ending: 0, due: 0, ending_list: [], due_list: [] };
  assertStringIncludes(
    digestEmail({ ...digest, contents: none }, email.siteUrl, '').text,
    'nothing needs you this month',
  );
  assert(isEmpty({ ...none, things: 0 }) && !isEmpty(none));
});

Deno.test('what becomes of an email', async () => {
  const how = (status: number) =>
    sendEmail(email, { ...digestEmail(digest, '', ''), once: 'x' }, () =>
      Promise.resolve(new Response('{}', { status })),
    );
  assertEquals(await Promise.all([200, 422, 401, 429, 500].map(how)), [
    'sent',
    'refused',
    'retry',
    'retry',
    'retry',
  ]);
});

Deno.test('a reminder on WhatsApp', async () => {
  const wa = {
    template: 'sambhal_reminder',
    config: { appSecret: 's', verifyToken: 'v', token: 't', phoneNumberId: '1', number: '91' },
  };
  let sent: { to?: string; recipient?: string; template?: { components: unknown[] } } = {};
  const send = (status: number, body: unknown, phone: string | null = '919800000000') =>
    sendReminder(
      wa,
      { phone, wa_user_id: 'WA' },
      { what: 'Fridge\n\twarranty  ends', date: '25 Dec 2026', lang: 'en', open: 'item=1' },
      (_url, init) => {
        sent = JSON.parse(String(init!.body));
        return Promise.resolve(Response.json(body, { status }));
      },
    );
  assertEquals(await send(200, {}), 'sent');
  assertEquals(sent.to, '919800000000');
  assertStringIncludes(JSON.stringify(sent.template), '"Fridge warranty ends"');
  assertStringIncludes(JSON.stringify(sent.template), STOP_PAYLOAD);
  await send(200, {}, null);
  assertEquals([sent.to, sent.recipient], [undefined, 'WA']);
  assertEquals(await send(400, { error: { code: 131026 } }), 'refused');
  assertEquals(await send(400, { error: { code: 132001 } }), 'retry');

  const kind = (m: object) => readMessage({ id: 'i', from: '919800000000', ...m })?.kind;
  assertEquals(kind({ type: 'button', button: { payload: STOP_PAYLOAD } }), 'stop');
  assertEquals(kind({ type: 'button', button: { payload: 'other' } }), undefined);
  assertEquals(kind({ type: 'text', text: { body: 'Stop.' } }), 'stop');
  assertEquals(kind({ type: 'text', text: { body: 'stop by the shop' } }), 'chat');
  assertStringIncludes(
    replyFor({ outcome: 'reminders_off', language: 'en' })!,
    'No more reminders',
  );
});

Deno.test('choices, a sample, and stopping', async (t) => {
  const address = `msg-${crypto.randomUUID()}@example.com`;
  const made = await admin.auth.admin.createUser({ email: address, email_confirm: true });
  if (made.error) throw made.error;
  const userId = made.data.user.id;
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const session = await signIn(admin, client, address);
  if (session.error) throw session.error;
  const token = session.data.session!.access_token;
  const vault = (await client.from('vaults').select('id').single()).data!.id;
  const mails: { to: string[]; html: string; headers: Record<string, string> }[] = [];
  const sender = ((_url: string, init: RequestInit) => {
    mails.push(JSON.parse(String(init.body)));
    return Promise.resolve(new Response('{}'));
  }) as unknown as typeof fetch;
  const call = async (method: string, body?: unknown, on = true, auth = token) => {
    const res = await settings(
      new Request('http://x/', {
        method,
        headers: { Authorization: `Bearer ${auth}` },
        body: body ? JSON.stringify(body) : undefined,
      }),
      on ? email : null,
      false,
      () => admin,
      sender,
    );
    return { status: res.status, body: await res.json() };
  };
  try {
    await t.step('only on a paid plan', async () => {
      const { body } = await call('GET');
      assertEquals(body.email, { available: false, paid_only: true, address });
      assertEquals((await call('POST', { sample: true })).status, 403);
      await admin.from('entitlements').upsert({ user_id: userId, plan: 'plus', source: 'manual' });
    });
    await t.step('says what is on', async () => {
      assertEquals((await call('GET', undefined, true, anonKey)).status, 401);
      const { body } = await call('GET');
      assertEquals(
        [body.email, body.whatsapp, body.digest_on],
        [
          { available: true, paid_only: false, address },
          { available: false, paid_only: false, left: null },
          false,
        ],
      );
      assertEquals((await call('GET', undefined, false)).body.email.available, false);
      assertEquals((await call('POST', { sample: true }, false)).status, 404);
    });
    await t.step('sends a sample only to their own address', async () => {
      assertEquals(
        (await call('POST', { sample: true, to: 'x@example.com' })).body.outcome,
        'sent',
      );
      assertEquals(mails.at(-1)!.to, [address]);
      assertEquals((await call('POST', { sample: true })).body.outcome, 'wait');
    });
    await t.step('sends nothing to someone with nothing at home', async () => {
      await client.rpc('message_prefs_set', { change: { digest_on: true } });
      const claimed = () =>
        admin.rpc('claim_digests', { at: '2030-01-01T09:00:00+05:30', most: 1000 });
      // Straight from the database: the cron takes whoever is due on the real day
      const mine = ((await claimed()).data as Digest[]).find((d) => d.user_id === userId)!;
      assert(isEmpty(mine.contents));
      await admin.from('items').insert({ vault_id: vault, name: 'LG TV' });
    });
    await t.step('the mail app’s Unsubscribe button', async () => {
      const link = /email-stop\?t=([0-9a-f]+)/.exec(mails[0]!.headers['List-Unsubscribe']!)![1]!;
      const ask = (method: string, tok: string) =>
        stop(new Request(`http://x/email-stop?t=${tok}`, { method }), () => admin);
      assertEquals((await ask('GET', link)).status, 405); // scanners open every link
      assertEquals((await call('GET')).body.digest_on, true);
      assertEquals((await ask('POST', 'nonsense')).status, 404);
      assertEquals((await ask('POST', link)).status, 200);
      assertEquals((await call('GET')).body.digest_on, false);
    });
    await t.step('the monthly run needs the secret', async () => {
      const run = (secret: string, on = true) =>
        cron(
          new Request('http://x/', { method: 'POST', headers: { 'X-Cron-Secret': secret } }),
          's',
          on ? email : null,
          () => admin,
          sender,
        );
      assertEquals((await run('wrong')).status, 401);
      assertEquals((await run('s', false)).status, 404);
      assertEquals((await run('s')).status, 200);
    });
  } finally {
    await admin.from('items').delete().eq('vault_id', vault);
    await admin.from('entitlements').delete().eq('user_id', userId);
    await admin.from('vault_members').delete().eq('user_id', userId);
    await admin.from('vaults').delete().eq('owner_id', userId);
    await admin.auth.admin.deleteUser(userId);
  }
});
