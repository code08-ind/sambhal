// AI bill reading with a stand-in for the AI, against the local database.
import { assertEquals, assertRejects } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { AiError, extract, toReading } from '../_shared/ai.ts';
import { handle } from '../ai-extract/index.ts';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const config = { key: 'k', model: 'test-model' };
const said = {
  is_bill: true,
  store: 'Croma',
  store_confidence: 0.97,
  gstin: '27aaaci1234f1z5',
  purchase_date: '2026-11-28',
  date_confidence: 0.9,
  total_rupees: 32990.5,
  total_confidence: 0.6,
  items: [{ name: 'LG Washing Machine', brand: 'LG', model: 'FHM1408BDL', confidence: 0.9 }],
  warranties: [
    { months: 24, confidence: 0.8 },
    { months: 120, part: 'Motor', confidence: 0.7 },
  ],
};
const reply = (text: string, status = 'completed') =>
  Response.json({
    status,
    steps: [
      { type: 'thought', content: [{ type: 'text', text: 'hmm' }] },
      { type: 'model_output', content: [{ type: 'text', text }] },
    ],
    usage: { total_input_tokens: 900, total_output_tokens: 80 },
  });

Deno.test('the AI answer is checked, not trusted', () => {
  const r = toReading(said, '2026-12-05');
  assertEquals(r.store_gstin?.value, '27AAACI1234F1Z5');
  assertEquals(r.total_paise, { value: 3299050, confidence: 0.6 });
  assertEquals(r.warranty[1], { months: 120, part_name: 'Motor', confidence: 0.7 });
  const odd = toReading(
    {
      ...said,
      purchase_date: '2027-01-01',
      total_rupees: -5,
      gstin: 'nonsense',
      store: 'x'.repeat(500),
      store_confidence: 7,
      warranties: 'none',
    },
    '2026-12-05',
  );
  assertEquals(
    [odd.purchase_date, odd.total_paise, odd.store_gstin],
    [undefined, undefined, undefined],
  );
  assertEquals(odd.store_name?.value.length, 120);
  assertEquals(odd.warranty, []);
  assertEquals(toReading({ ...said, is_bill: false }, '2026-12-05'), { items: [], warranty: [] });
});

Deno.test('the request asks Google to keep nothing', async () => {
  let sent: Request | undefined;
  const file = { mime: 'application/pdf', base64: 'AAAA' };
  const ok = (input: string | URL | Request, init?: RequestInit) => {
    sent = new Request(input, init);
    return Promise.resolve(reply(JSON.stringify(said)));
  };
  const got = await extract(config, file, '2026-12-05', ok);
  assertEquals([got.tokensIn, got.reading.items[0]?.model], [900, 'FHM1408BDL']);
  const body = await sent!.json();
  assertEquals([body.store, body.model, body.input[0].type], [false, 'test-model', 'document']);
  assertEquals(sent!.headers.get('x-goog-api-key'), 'k');
  for (const bad of [
    () => Promise.resolve(new Response('', { status: 503 })),
    () => Promise.resolve(reply('not json')),
    () => Promise.resolve(reply('{}', 'failed')),
    () => Promise.reject(new TypeError('down')),
  ]) {
    await assertRejects(() => extract(config, file, '2026-12-05', bad), AiError);
  }
});

Deno.test('ai-extract', async (t) => {
  const email = `ai-${crypto.randomUUID()}@example.com`;
  const made = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (made.error) throw made.error;
  const userId = made.data.user.id;
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const session = await signIn(admin, client, email);
  if (session.error) throw session.error;
  const token = session.data.session!.access_token;
  let works = true;
  let asked = 0;
  const ai = () => {
    asked++;
    return Promise.resolve(works ? reply(JSON.stringify(said)) : new Response('', { status: 500 }));
  };
  const call = async (method: string, mime = 'image/jpeg', bytes = 10, on = true, auth = token) => {
    const res = await handle(
      new Request('http://x/ai-extract', {
        method,
        headers: { Authorization: `Bearer ${auth}`, 'Content-Type': mime },
        body: method === 'POST' ? new Uint8Array(bytes) : undefined,
      }),
      on ? config : null,
      () => admin,
      ai,
    );
    return { status: res.status, body: await res.json() };
  };
  try {
    await t.step('is off without a key', async () => {
      assertEquals((await call('GET', '', 0, false)).body, { available: false });
      assertEquals((await call('POST', 'image/jpeg', 10, false)).status, 404);
    });
    await t.step('checks who asks and what is sent', async () => {
      assertEquals((await call('POST', 'image/jpeg', 10, true, anonKey)).status, 401);
      assertEquals((await call('POST', 'text/html')).status, 400);
      assertEquals((await call('POST', 'image/png', 10 * 1024 * 1024 + 1)).status, 413);
      assertEquals(asked, 0);
    });
    await t.step('sends nothing without the consent', async () => {
      assertEquals((await call('POST')).body.outcome, 'consent_off');
      assertEquals(asked, 0);
    });
    await t.step('reads, counts, and forgives a failure', async () => {
      await client
        .from('consents')
        .insert({ user_id: userId, purpose: 'ai_processing', granted: true, notice_version: 'v1' });
      // The free plan: five tries, once
      const first = await call('POST');
      assertEquals(
        [first.body.outcome, first.body.usage],
        ['ok', { used: 1, limit: 5, once: true }],
      );
      await admin.from('usage_counters').update({ value: 5 }).eq('user_id', userId);
      asked = 0;
      assertEquals((await call('POST')).body, {
        outcome: 'quota',
        usage: { used: 5, limit: 5, once: true },
      });
      assertEquals(asked, 0);
      await admin.from('entitlements').update({ plan: 'plus' }).eq('user_id', userId);
      const ok = await call('POST');
      assertEquals([ok.body.outcome, ok.body.usage], ['ok', { used: 1, limit: 300, once: false }]);
      assertEquals(ok.body.fields.store_name.value, 'Croma');
      works = false;
      const bad = await call('POST');
      assertEquals([bad.body.outcome, bad.body.usage.used], ['failed', 1]);
      const jobs = await admin.from('ai_jobs').select('state, error').order('created_at');
      assertEquals(
        jobs.data?.slice(-2).map((j) => j.error),
        [null, 'http_500'],
      );
      assertEquals((await call('GET')).body, { available: true, used: 1, limit: 300, once: false });
    });
  } finally {
    await admin.from('entitlements').delete().eq('user_id', userId);
    await admin.from('vault_members').delete().eq('user_id', userId);
    await admin.from('vaults').delete().eq('owner_id', userId);
    await admin.auth.admin.deleteUser(userId);
  }
});
