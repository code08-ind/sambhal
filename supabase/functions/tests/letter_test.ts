// The complaint letter with a stand-in for the AI, against the local database.
import { assert, assertEquals, assertStringIncludes, assertThrows } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { AiError } from '../_shared/ai.ts';
import { toLetter } from '../_shared/letter.ts';
import { handle } from '../ai-complaint-draft/index.ts';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.test('a letter may not have blanks or numbers nobody gave', () => {
  const facts = 'bought on 26 December 2024 for 24,900';
  const letter = (p: string) => ({ subject: 'Refused claim', paragraphs: [p] });
  const fine = 'I bought it on 26 December 2024. Please reply within 15 days, or I will call 1915.';
  assertEquals(toLetter(letter(fine), facts), letter(fine));
  assertEquals(toLetter(letter('२६ दिसंबर 2024 को 24900 में'), facts).paragraphs.length, 1);
  for (const [p, why] of [
    ['I paid ₹27,500 for it.', 'made_up'],
    ['Under Section 35 I can sue.', 'made_up'],
    ['My name is [Your Name].', 'blanks'],
    ['Call me on ____.', 'blanks'],
    ['', 'bad_answer'],
  ]) {
    assertThrows(() => toLetter(letter(p!), facts), AiError, why);
  }
});

Deno.test('ai-complaint-draft', async (t) => {
  const email = `letter-${crypto.randomUUID()}@example.com`;
  const made = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name: 'Amit Privateson' },
  });
  if (made.error) throw made.error;
  const userId = made.data.user.id;
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const session = await signIn(admin, client, email);
  if (session.error) throw session.error;
  const token = session.data.session!.access_token;
  const vault = (await client.from('vaults').select('id').single()).data!.id as string;
  const [item, cover, claim, open] = [0, 1, 2, 3].map(() => crypto.randomUUID());
  const add = async (table: string, row: Record<string, unknown>) => {
    const { error } = await admin.from(table).insert({ vault_id: vault, ...row });
    if (error) throw error;
  };
  await add('items', {
    id: item,
    name: 'Samsung 253L Fridge',
    brand: 'Samsung',
    serial_no: 'SERIAL-1',
    purchase_date: '2024-12-26',
    store_name: 'Croma',
    notes: 'SECRET',
  });
  await add('coverages', {
    id: cover,
    item_id: item,
    kind: 'warranty',
    starts_on: '2024-12-26',
    ends_on: '2026-12-25',
  });
  const base = { item_id: item, coverage_id: cover, opened_on: '2026-11-29' };
  await add('claims', {
    ...base,
    id: claim,
    status: 'rejected',
    closed_on: '2026-12-03',
    ticket_no: 'SR-1',
  });
  await add('claims', { ...base, id: open, status: 'open' });
  await add('claim_events', { claim_id: claim, status: 'rejected', note: 'physical damage' });

  let sent = '';
  let says = 'It was bought on 26 December 2024 and refused on 3 December 2026.';
  const ai = (async (input: string | URL | Request, init?: RequestInit) => {
    sent = await new Request(input, init).text();
    const text = JSON.stringify({ subject: 'Refused warranty claim', paragraphs: [says] });
    return Response.json({
      status: 'completed',
      steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
    });
  }) as typeof fetch;
  const ask = {
    claim_id: claim,
    problem: 'It stopped cooling on 28 Nov.',
    wants: 'repair',
    tone: 'firm',
    language: 'en',
  };
  const call = async (body: unknown, auth = token, on = true) => {
    const res = await handle(
      new Request('http://x/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth}` },
        body: JSON.stringify(body),
      }),
      on ? { key: 'k', model: 'm' } : null,
      () => admin,
      ai,
    );
    return { status: res.status, body: await res.json() };
  };
  try {
    await t.step('checks who asks and what for', async () => {
      assertEquals((await call(ask, token, false)).status, 404);
      assertEquals((await call(ask, anonKey)).status, 401);
      assertEquals((await call({ ...ask, tone: 'rude' })).status, 400);
      assertEquals((await call({ ...ask, claim_id: crypto.randomUUID() })).status, 404);
      assertEquals((await call({ ...ask, claim_id: open })).status, 400);
      assertEquals((await call(ask)).body.outcome, 'consent_off');
      assertEquals(sent, '');
    });
    await t.step('writes from the claim, without who they are', async () => {
      assertEquals((await client.rpc('ai_usage', { what: 'qa' })).data, {
        used: 0,
        limit: 0,
        once: true,
      });
      assertEquals((await client.rpc('ai_usage', { what: 'complaint_draft' })).data, {
        used: 0,
        limit: 5,
        once: true,
      });
      await admin.from('entitlements').update({ plan: 'plus' }).eq('user_id', userId);
      await client.from('consents').insert({
        user_id: userId,
        purpose: 'ai_processing',
        granted: true,
        notice_version: 'v1',
      });
      const { body } = await call(ask);
      assertEquals([body.outcome, body.letter.paragraphs, body.usage.used], ['ok', [says], 1]);
      for (const fact of ['physical damage', '3 December 2026', 'Croma', 'It stopped cooling'])
        assertStringIncludes(sent, fact);
      assert(!/Privateson|@example\.com|SERIAL-1|SR-1|SECRET/.test(sent));
      await call({ ...ask, language: 'hi' });
      assertStringIncludes(sent, '3 दिसंबर 2026');
    });
    await t.step('a letter with made-up numbers is not given, nor counted', async () => {
      says = 'Your engineer came at 4:45 on 17 November 2025.';
      const { body } = await call(ask);
      assertEquals([body.outcome, body.letter, body.usage.used], ['failed', undefined, 2]);
    });
    await t.step(
      'nothing for an extra-private thing, whose words are locked on the phone',
      async () => {
        const seal = { sealed: 'v1.c2VhbGVk' };
        for (const [table, id] of [
          ['items', item],
          ['claims', claim],
        ] as const) {
          const { error } = await admin.from(table).update(seal).eq('id', id);
          if (error) throw error;
        }
        sent = '';
        assertEquals((await call(ask)).status, 404);
        assertEquals(sent, '');
      },
    );
  } finally {
    for (const table of ['claim_events', 'claims', 'coverages', 'items'])
      await admin.from(table).delete().eq('vault_id', vault);
    await admin.from('entitlements').delete().eq('user_id', userId);
    await admin.from('vault_members').delete().eq('user_id', userId);
    await admin.from('vaults').delete().eq('owner_id', userId);
    await admin.auth.admin.deleteUser(userId);
  }
});
