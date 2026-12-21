// Server reminders: the words match the app's, and the sender against the local database with a
// stand-in for Expo.
import { assertEquals, assertStringIncludes } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { moneyText, reminderText, words } from '../_shared/reminderText.ts';
import { handle } from '../cron-reminders/index.ts';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.test('pushed words are the app’s words', async () => {
  for (const lang of ['en', 'hi'] as const) {
    const file = new URL(`../../../packages/shared/i18n/${lang}.json`, import.meta.url);
    const app = JSON.parse(await Deno.readTextFile(file)).remind;
    for (const [key, value] of Object.entries(words[lang])) {
      const theirs = key.split('.').reduce((o, k) => o?.[k], app);
      assertEquals(value, theirs, `${lang} remind.${key}`);
    }
  }
});

Deno.test('what a reminder says', () => {
  const base = {
    reminder: 'r',
    token: 't',
    lang: 'en' as const,
    source: 'coverages' as const,
    source_id: 's',
    kind: 'warranty',
    name: 'LG Washing Machine',
    part: null,
    item_id: 'i',
    due_on: '2027-01-31',
    offset_days: 7,
    amount_paise: null,
    provider: null,
  };
  assertEquals(reminderText(base), {
    title: 'LG Washing Machine warranty ends in 7 days',
    body: 'Covered until 31 Jan 2027. Tap to see the item.',
    url: '/items/i',
  });
  assertEquals(
    reminderText({ ...base, kind: 'part_warranty', part: 'Motor', offset_days: 1 }).title,
    'LG Washing Machine Motor warranty ends tomorrow',
  );
  assertEquals(
    reminderText({ ...base, kind: 'return_window', offset_days: 0 }).title,
    'Return window closes today · LG Washing Machine',
  );
  const car = {
    ...base,
    source: 'renewals' as const,
    kind: 'vehicle_insurance',
    name: 'Car insurance',
    part: 'Honda City',
    provider: 'ACKO',
    amount_paise: 1234550,
    offset_days: 3,
  };
  assertEquals(reminderText(car), {
    title: 'Car insurance renews in 3 days',
    body: 'Honda City · ACKO · ₹12,345.50. Tap to renew or snooze.',
    url: '/renewals/s',
  });
  assertEquals(reminderText({ ...car, lang: 'hi' }).title.includes('Car insurance'), true);
  assertEquals(moneyText(48230000), '₹4,82,300');
});

Deno.test('cron-reminders', async (t) => {
  const email = `rem-${crypto.randomUUID()}@example.com`;
  const made = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (made.error) throw made.error;
  const userId = made.data.user.id;
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const session = await signIn(admin, client, email);
  if (session.error) throw session.error;
  const token = `ExponentPushToken[${crypto.randomUUID().replaceAll('-', '')}]`;
  const device = crypto.randomUUID();
  let answer: (path: string) => Response = () => new Response('', { status: 503 });
  const asked: { path: string; body: unknown }[] = [];
  const expo = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const path = new URL(req.url).pathname.split('/').pop()!;
    asked.push({ path, body: await req.json() });
    return answer(path);
  };
  const run = async (secret = 'shh') => {
    asked.length = 0;
    const req = new Request('http://x/cron-reminders', {
      method: 'POST',
      headers: { 'X-Cron-Secret': secret },
    });
    const res = await handle(req, 'shh', () => admin, expo);
    return { status: res.status, body: await res.json() };
  };
  const mine = () =>
    asked
      .filter((a) => a.path === 'send')
      .flatMap((a) => a.body as { to: string; title: string; data: { url: string } }[])
      .filter((p) => p.to === token);
  try {
    // Due today at this very minute in India, with no quiet hours
    const at = new Date(Date.now() - 60_000);
    const india = (o: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', hourCycle: 'h23', ...o }).format(
        at,
      );
    const today = india({});
    const time = india({ hour: '2-digit', minute: '2-digit' });
    await admin
      .from('profiles')
      .update({ reminder_defaults: { time }, quiet_start: '00:00', quiet_end: '00:00' })
      .eq('id', userId);
    const vault = await admin.from('vaults').select('id').eq('owner_id', userId).single();
    const renewal = {
      vault_id: vault.data!.id,
      kind: 'puc',
      title: 'Scooter PUC',
      due_on: today,
      reminder_offsets: [0],
    };
    const added = await client.from('renewals').insert(renewal);
    assertEquals(added.error, null);
    const registered = await client.rpc('register_device', {
      device,
      os: 'android',
      token,
      version: '1.0',
      seen_seq: 0,
    });
    assertEquals(registered.error, null);

    await t.step('needs its secret', async () => {
      assertEquals((await run('guess')).status, 401);
      const off = await handle(new Request('http://x', { method: 'POST' }), undefined);
      assertEquals(off.status, 404);
    });
    await t.step('keeps what Expo did not take, and sends it later, once', async () => {
      assertEquals((await run()).status, 200);
      assertEquals(mine()[0]?.title, `Scooter PUC ${words.en.renewsToday}`);
      await admin
        .from('reminders')
        .update({ sent_at: new Date(Date.now() - 11 * 60_000).toISOString() })
        .eq('user_id', userId);
      answer = () =>
        Response.json({
          data: (asked.at(-1)!.body as unknown[]).map((_, i) => ({
            status: 'ok',
            id: `${device}-${i}`,
          })),
        });
      await run();
      assertEquals(mine().length, 1);
      await run();
      assertEquals(mine().length, 0);
    });
    await t.step('says once that a bill arrived', async () => {
      await admin
        .from('forwarded_bills')
        .insert({ user_id: userId, channel: 'email', title: 'Croma order', body: 'x' });
      await run();
      assertEquals(
        mine().map((p) => [p.title, p.data.url]),
        [['New bill to review', '/forwarded']],
      );
      await run();
      assertEquals(mine().length, 0);
    });
    await t.step('forgets a phone its receipt says is gone', async () => {
      await admin.from('push_tickets').insert({
        id: `old-${device}`,
        token,
        created_at: new Date(Date.now() - 3_600_000).toISOString(),
      });
      answer = (path) =>
        Response.json({
          data:
            path === 'getReceipts'
              ? {
                  [`old-${device}`]: { status: 'error', details: { error: 'DeviceNotRegistered' } },
                }
              : [],
        });
      await run();
      const left = await admin.from('devices').select('push_token').eq('id', device).single();
      assertEquals(left.data?.push_token, null);
      const ticket = await admin.from('push_tickets').select('id').eq('id', `old-${device}`);
      assertEquals(ticket.data, []);
    });
  } finally {
    await admin.from('push_tickets').delete().eq('token', token);
    await admin.from('renewals').delete().eq('updated_by', userId);
    await admin.from('entitlements').delete().eq('user_id', userId);
    await admin.from('vault_members').delete().eq('user_id', userId);
    await admin.from('vaults').delete().eq('owner_id', userId);
    await admin.auth.admin.deleteUser(userId);
  }
});

Deno.test('an extra-private thing is named in the reader’s language, never by its words', () => {
  const r = {
    reminder: 'r',
    token: 't',
    source: 'coverages' as const,
    source_id: 's',
    kind: 'warranty',
    name: 'Extra private',
    part: null,
    item_id: 'i',
    due_on: '2031-03-14',
    offset_days: 30,
    amount_paise: null,
    provider: null,
  };
  assertStringIncludes(reminderText({ ...r, lang: 'en' }).title, 'Extra private thing');
  assertStringIncludes(reminderText({ ...r, lang: 'hi' }).title, 'अतिरिक्त निजी चीज़');
  assertEquals(
    reminderText({ ...r, name: 'LG Fridge', lang: 'en' }).title.includes('private'),
    false,
  );
});
