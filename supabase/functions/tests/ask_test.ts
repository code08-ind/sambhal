// "Is this covered?" with stand-ins for the AI and the storage, against the local database.
import { assert, assertEquals, assertStringIncludes } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { type Answer, toAnswer } from '../_shared/ask.ts';
import { handle } from '../ai-ask/index.ts';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const config = { key: 'k', model: 'test-model' };
const storage = {
  endpoint: 'https://r2.example.com',
  bucket: 'b',
  inboundBucket: 'i',
  keyId: 'id',
  secret: 's',
};
const TERMS =
  'The motor is warranted for ten years.\nDamage by pests, animals or misuse is not covered.';
const quote = (paper: number, text: string, page: number | null = null) => ({ paper, text, page });

Deno.test('an answer needs words from the papers behind it', () => {
  const papers = [{ id: 'card' }];
  const yes = { verdict: 'covered', answer: 'Yes, for ten years.' };
  assertEquals(
    toAnswer(
      { ...yes, quotes: [quote(0, 'the motor is warranted, for ten years')] },
      papers,
      TERMS,
    ),
    {
      verdict: 'covered',
      text: 'Yes, for ten years.',
      quotes: [{ text: 'the motor is warranted, for ten years', document_id: null, page: null }],
    },
  );
  assertEquals(
    toAnswer({ ...yes, quotes: [quote(1, 'Printed on the card', 2)] }, papers, '').quotes,
    [{ text: 'Printed on the card', document_id: 'card', page: 2 }],
  );
  const none: Answer = { verdict: 'unclear', text: null, quotes: [] };
  // Made up, from a paper that isn't there, too short to mean anything, or missing
  for (const quotes of [
    [quote(0, 'The compressor is covered for life')],
    [quote(2, 'Printed on the card')],
    [quote(0, 'The')],
    [],
    'nonsense',
  ]) {
    assertEquals(toAnswer({ ...yes, quotes }, papers, TERMS), none);
  }
  assertEquals(
    toAnswer({ verdict: 'surely', answer: 'x', quotes: [] }, papers, TERMS).verdict,
    'unclear',
  );
  assertEquals(
    toAnswer({ verdict: 'unclear', answer: 'The card doesn’t say.', quotes: [] }, papers, ''),
    { ...none, text: 'The card doesn’t say.' },
  );
});

async function person() {
  const email = `ask-${crypto.randomUUID()}@example.com`;
  const made = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (made.error) throw made.error;
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const session = await signIn(admin, client, email);
  if (session.error) throw session.error;
  const vault = await client.from('vaults').select('id').single();
  return {
    id: made.data.user.id,
    client,
    token: session.data.session!.access_token,
    vault: vault.data!.id as string,
  };
}

Deno.test('ai-ask', async (t) => {
  const me = await person();
  const other = await person();
  const [item, cover, card] = [0, 1, 2].map(() => crypto.randomUUID()) as [string, string, string];
  const must = <T extends { error: unknown }>(r: T) => {
    if (r.error) throw r.error;
    return r;
  };
  must(
    await admin.from('items').insert({
      id: item,
      vault_id: me.vault,
      name: 'LG Washing Machine',
      notes: 'SECRET NOTE',
      serial_no: 'SERIAL-1',
    }),
  );
  must(
    await admin.from('documents').insert({
      id: card,
      vault_id: me.vault,
      item_id: item,
      kind: 'warranty_card',
      file_key: `v/x/d/${card}.pdf`,
      mime_type: 'application/pdf',
      bytes: 3,
      sha256: 'a'.repeat(64),
      source: 'scan',
      upload_state: 'uploaded',
    }),
  );
  let sent = '';
  let works = true;
  let asked = 0;
  let quotes = [quote(1, 'The motor is warranted for ten years', 1)];
  const net = (async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input).startsWith(storage.endpoint)) return new Response('PDF');
    asked++;
    sent = await new Request(input, init).text();
    if (!works) return new Response('', { status: 503 });
    const text = JSON.stringify({ verdict: 'covered', answer: 'Yes.', quotes });
    return Response.json({
      status: 'completed',
      steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
      usage: { total_input_tokens: 900, total_output_tokens: 80 },
    });
  }) as typeof fetch;
  const call = async (
    body: unknown,
    { token = me.token, on = true, files = true, method = 'POST' } = {},
  ) => {
    const res = await handle(
      new Request('http://x/ai-ask', {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: method === 'POST' ? JSON.stringify(body) : undefined,
      }),
      on ? config : null,
      files ? storage : null,
      () => admin,
      net,
    );
    return { status: res.status, body: await res.json() };
  };
  const question = { item_id: item, question: 'Is the motor covered?', document_ids: [card] };

  try {
    await t.step('is off without a key', async () => {
      assertEquals((await call(null, { method: 'GET', on: false })).body, { available: false });
      assertEquals((await call(question, { on: false })).status, 404);
      assertEquals((await call(null, { method: 'GET' })).body, {
        available: true,
        used: 0,
        limit: 0,
        once: true,
      });
      // AI is only on paid plans
      await admin.from('entitlements').update({ plan: 'plus' }).eq('user_id', me.id);
    });
    await t.step('checks who asks and what', async () => {
      assertEquals((await call(question, { token: anonKey })).status, 401);
      assertEquals((await call({ ...question, question: ' ' })).status, 400);
      assertEquals((await call({ ...question, question: 'x'.repeat(501) })).status, 400);
      assertEquals((await call(question, { token: other.token })).status, 404);
    });
    await t.step('sends nothing without the consent, or with nothing to read', async () => {
      assertEquals((await call(question)).body.outcome, 'consent_off');
      assertEquals((await call({ ...question, document_ids: [] })).body.outcome, 'no_papers');
      assertEquals((await call(question, { files: false })).body.outcome, 'no_papers');
      assertEquals(asked, 0);
    });
    await t.step('answers from the card, and tells the AI no more than it needs', async () => {
      must(
        await me.client.from('consents').insert({
          user_id: me.id,
          purpose: 'ai_processing',
          granted: true,
          notice_version: 'v1',
        }),
      );
      const { body } = await call(question);
      assertEquals([body.outcome, body.answer.verdict, body.usage.used], ['ok', 'covered', 1]);
      assertEquals(body.answer.quotes[0].document_id, card);
      const req = JSON.parse(sent);
      assertEquals([req.store, req.input[1].type], [false, 'document']);
      assertStringIncludes(sent, 'Is the motor covered?');
      assert(!/SECRET NOTE|SERIAL-1|@example\.com/.test(sent));
      must(await me.client.rpc('ai_rate', { job: body.job, good: true }));
      const job = await admin
        .from('ai_jobs')
        .select('kind, helpful, state')
        .eq('id', body.job)
        .single();
      assertEquals(job.data, { kind: 'qa', helpful: true, state: 'done' });
    });
    await t.step('answers from typed terms without storage', async () => {
      must(
        await admin.from('coverages').insert({
          id: cover,
          vault_id: me.vault,
          item_id: item,
          kind: 'warranty',
          starts_on: '2026-01-01',
          ends_on: '2028-01-01',
          terms_text: TERMS,
        }),
      );
      quotes = [quote(0, 'The motor is warranted for ten years.')];
      const { body } = await call(question, { files: false });
      assertEquals(body.answer.quotes, [
        { text: 'The motor is warranted for ten years.', document_id: null, page: null },
      ]);
      quotes = [quote(0, 'Everything is covered for ever.')];
      assertEquals((await call(question, { files: false })).body.answer.verdict, 'unclear');
    });
    await t.step('a failure isn’t counted', async () => {
      works = false;
      const { body } = await call(question);
      assertEquals([body.outcome, body.usage.used], ['failed', 3]);
    });
    await t.step(
      'nothing about an extra-private thing, whose words are locked on the phone',
      async () => {
        must(await admin.from('items').update({ sealed: 'v1.c2VhbGVk' }).eq('id', item));
        const before = asked;
        assertEquals((await call(question)).status, 404);
        assertEquals(asked, before);
      },
    );
  } finally {
    for (const table of ['documents', 'coverages', 'items'])
      await admin.from(table).delete().eq('vault_id', me.vault);
    for (const p of [me, other]) {
      await admin.from('entitlements').delete().eq('user_id', p.id);
      await admin.from('vault_members').delete().eq('user_id', p.id);
      await admin.from('vaults').delete().eq('owner_id', p.id);
      await admin.auth.admin.deleteUser(p.id);
    }
  }
});
