// The sender with a stand-in for the database: many reminders, a run that is stopped, services that are down
import { assert, assertEquals } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';
import { handle } from '../cron-reminders/index.ts';
import type { WhatsAppConfig } from '../_shared/whatsapp.ts';

const due = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => ({
    reminder: `r${from + i}`,
    token: `ExponentPushToken[${from + i}]`,
    phone: '919800000000',
    wa_user_id: `w${from + i}`,
    lang: 'en',
    source: 'coverages',
    source_id: 's',
    kind: 'warranty',
    name: 'Fridge',
    part: null,
    item_id: 'i',
    due_on: '2027-01-31',
    offset_days: 7,
    amount_paise: null,
    provider: null,
  }));
const bill = { token: 'ExponentPushToken[b]', lang: 'en', channel: 'email', title: 'x', bills: 1 };
type Rows = Record<string, unknown[][]>;

/** Gives each claim its next part, and keeps what was marked */
function database(rows: Rows, broken: string[] = []) {
  const calls: string[] = [];
  const marked: string[][] = [];
  const query = {
    select: () => query,
    lt: () => query,
    limit: () => Promise.resolve({ data: [], error: null }),
  };
  const db = {
    from: () => query,
    rpc: (name: string, args?: { sent: string[] }) => {
      calls.push(name);
      if (broken.includes(name)) return Promise.resolve({ data: null, error: { code: 'XX000' } });
      if (name === 'reminders_sent') marked.push(args!.sent);
      return Promise.resolve({ data: rows[name]?.shift() ?? [], error: null });
    },
  } as unknown as SupabaseClient;
  return { db, calls, marked, sent: () => marked.flat() };
}
/** Expo and WhatsApp in one: `up` says whether they take what they are given */
function services(up: (url: string) => boolean = () => true) {
  const asked: number[] = [];
  const fetcher = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (!up(url)) return Promise.resolve(new Response('', { status: 503 }));
    const body = JSON.parse(String(init!.body));
    if (!url.includes('exp.host')) return Promise.resolve(Response.json({}));
    asked.push(body.length);
    return Promise.resolve(
      Response.json({ data: body.map((_: unknown, i: number) => ({ status: 'ok', id: `t${i}` })) }),
    );
  }) as typeof fetch;
  return { fetcher, asked };
}
const whatsapp = {
  config: { phoneNumberId: '1', token: 't' } as WhatsAppConfig,
  template: 'reminder',
};
const run = async (
  db: SupabaseClient,
  fetcher: typeof fetch,
  o: { whatsapp?: typeof whatsapp; now?: () => number } = {},
) => {
  const req = new Request('http://x', { method: 'POST', headers: { 'X-Cron-Secret': 'shh' } });
  const res = await handle(req, 'shh', () => db, fetcher, o.whatsapp ?? null, o.now);
  return { status: res.status, body: await res.json() };
};

Deno.test('asks again until nothing is waiting', async () => {
  const d = database({
    claim_due_reminders: [due(250), due(30, 250)],
    claim_new_bills: [[bill], [bill]],
    claim_due_whatsapp: [due(12), due(3, 12)],
  });
  const { fetcher, asked } = services();
  const { status, body } = await run(d.db, fetcher, { whatsapp });
  assertEquals([status, body], [200, { pushes: 282, ok: 282, whatsapp: 15 }]);
  assertEquals(asked, [100, 100, 50, 30, 1, 1]);
  assertEquals(new Set(d.sent()).size, 280);
});

Deno.test('writes down each batch before the next one is sent', async () => {
  const d = database({ claim_due_reminders: [due(150)], claim_due_whatsapp: [due(25)] });
  const before: number[] = [];
  const { fetcher } = services();
  await run(
    d.db,
    ((...a: Parameters<typeof fetch>) => {
      before.push(d.sent().length);
      return fetcher(...a);
    }) as typeof fetch,
    { whatsapp },
  );
  // Two batches of pushes, then ten messages at a time
  assertEquals(before.slice(0, 2), [0, 100]);
  assertEquals([before[2], before[12], before[22]], [150, 160, 170]);
});

Deno.test('stops in time, and keeps what it did', async () => {
  const d = database({ claim_due_reminders: [due(250)], claim_new_bills: [[bill]] });
  let clock = 0;
  const { fetcher, asked } = services();
  const slow = ((...a: Parameters<typeof fetch>) => {
    clock += 25_000;
    return fetcher(...a);
  }) as typeof fetch;
  const { status } = await run(d.db, slow, { now: () => clock });
  assertEquals([status, asked], [200, [100, 100]]);
  assertEquals(d.sent().length, 200);
  assert(!d.calls.includes('claim_new_bills'));
});

Deno.test('with Expo down, new bills wait and WhatsApp still goes', async () => {
  const d = database({
    claim_due_reminders: [due(150)],
    claim_new_bills: [[bill]],
    claim_due_whatsapp: [due(2)],
  });
  const { fetcher } = services((url) => !url.includes('exp.host'));
  const { body } = await run(d.db, fetcher, { whatsapp });
  assertEquals(body, { pushes: 100, ok: 0, whatsapp: 2 });
  assert(!d.calls.includes('claim_new_bills'));
});

Deno.test('one claim that fails does not stop the others, and is reported', async () => {
  const d = database({ claim_new_bills: [[bill]] }, ['claim_due_reminders']);
  const { fetcher, asked } = services();
  assertEquals((await run(d.db, fetcher)).status, 500);
  assertEquals(asked, [1]);
});

Deno.test('nothing more is sent when it cannot be written down', async () => {
  const d = database({ claim_due_reminders: [due(150)] }, ['reminders_sent']);
  const { fetcher, asked } = services();
  assertEquals((await run(d.db, fetcher)).status, 500);
  assertEquals(asked, []);
});
