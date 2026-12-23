// Buying, renewing and stopping a plan, against a pretend Razorpay with the answers of its documentation
import { assert, assertEquals } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { mayBuy, PRICES, type RazorpayConfig, signed, stop } from '../_shared/razorpay.ts';
import { handle as subscription } from '../subscription/index.ts';
import { handle as webhook } from '../webhook-razorpay/index.ts';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

Deno.test('prices are the ones the website and the app show', async () => {
  const file = new URL('../../../packages/shared/src/plans.ts', import.meta.url);
  const { PLAN_PRICES } = await import(file.href);
  assertEquals(PRICES, { plus: PLAN_PRICES.plus, family: PLAN_PRICES.family });
});

Deno.test('who may buy', () => {
  const who = (live: boolean, testers: string[], email: string | null) =>
    mayBuy({ keyId: '', keySecret: '', webhookSecret: '', live, testers }, email);
  assertEquals(who(false, [], 'a@x.in'), false);
  assertEquals(who(false, ['a@x.in'], 'A@x.in'), true);
  // Live keys, still being tried
  assertEquals(who(true, ['a@x.in'], 'b@x.in'), false);
  assertEquals(who(true, ['a@x.in'], null), false);
  assertEquals(who(true, ['a@x.in'], 'a@x.in'), true);
  // Open to everybody
  assertEquals(who(true, [], 'b@x.in'), true);
  assertEquals(who(true, [], null), true);
});

Deno.test('payments', async (t) => {
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const run = crypto.randomUUID().replaceAll('-', '').slice(0, 10);
  const people = await Promise.all(
    ['buyer', 'other'].map(async (name) => {
      const email = `${name}-${run}@example.com`;
      const made = await admin.auth.admin.createUser({ email, email_confirm: true });
      if (made.error) throw made.error;
      const client = createClient(url, anonKey, { auth: { persistSession: false } });
      const s = await signIn(admin, client, email);
      if (s.error) throw s.error;
      return { id: made.data.user.id, email, token: s.data.session!.access_token };
    }),
  );
  const [buyer, other] = people as [(typeof people)[0], (typeof people)[0]];
  const config: RazorpayConfig = {
    keyId: `rzp_test_${run}`,
    keySecret: 'key-secret',
    webhookSecret: 'hook-secret',
    live: false,
    testers: [buyer.email],
  };

  type Sub = Record<string, unknown> & { id: string; status: string };
  const subs = new Map<string, Sub>();
  const calls: { path: string; body: Record<string, unknown> | null }[] = [];
  let down = false;
  const razorpay = ((input: string, init?: RequestInit) => {
    const path = String(input).replace('https://api.razorpay.com/v1', '');
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ path, body });
    assertEquals(
      new Headers(init?.headers).get('Authorization'),
      `Basic ${btoa(`${config.keyId}:key-secret`)}`,
    );
    const say = (x: unknown, status = 200) =>
      Promise.resolve(new Response(JSON.stringify(x), { status }));
    if (down) return say({ error: {} }, 502);
    if (path === '/plans') return say({ id: `plan_${run}${calls.length}` });
    if (path === '/subscriptions') {
      const s = {
        id: `sub_${run}${subs.size}`,
        status: 'created',
        paid_count: 0,
        current_end: null,
        ended_at: null,
      };
      subs.set(s.id, s);
      return say(s);
    }
    const [, , id, action] = path.split('/');
    const s = subs.get(id!);
    if (!s) return say({ error: {} }, 400);
    if (action === 'cancel' && !body.cancel_at_cycle_end) {
      Object.assign(s, { status: 'cancelled', ended_at: Math.floor(Date.now() / 1000) });
    }
    return say(s);
  }) as typeof fetch;
  const days = (n: number) => Math.floor(Date.now() / 1000) + n * 86_400;

  const call = async (
    who: { token: string },
    body?: unknown,
    c: RazorpayConfig | null = config,
  ) => {
    const res = await subscription(
      new Request('http://x/subscription', {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${who.token}` },
        body: body ? JSON.stringify(body) : undefined,
      }),
      c,
      () => admin,
      razorpay,
    );
    return { status: res.status, body: await res.json() };
  };
  const notice = async (id: string, secret = 'hook-secret') => {
    const raw = JSON.stringify({
      event: 'subscription.charged',
      payload: { subscription: { entity: { id, status: 'made up', paid_count: 99 } } },
    });
    const res = await webhook(
      new Request('http://x/webhook-razorpay', {
        method: 'POST',
        headers: { 'X-Razorpay-Signature': await signed(raw, secret) },
        body: raw,
      }),
      config,
      () => admin,
      razorpay,
    );
    return { status: res.status, body: await res.json() };
  };
  const start = { action: 'start', plan: 'plus', period: 'year' };

  try {
    await t.step('nothing is sold without keys, or to others while testing', async () => {
      const off = await call(buyer, undefined, null);
      assertEquals([off.body.available, off.body.plan], [false, 'free']);
      assertEquals((await call(buyer, start, null)).status, 404);
      assertEquals((await call(other)).body.available, false);
      assertEquals((await call(other, start)).status, 404);
      const mine = await call(buyer);
      assertEquals([mine.body.available, mine.body.test], [true, true]);
      assertEquals((await call({ token: anonKey })).status, 401);
      assertEquals((await call(buyer, { ...start, plan: 'free' })).status, 400);
    });

    let id = '';
    await t.step('opens a checkout at our price, and the same one the next time', async () => {
      const one = await call(buyer, { ...start, amount: 1 });
      assertEquals([one.status, one.body.key_id], [200, config.keyId]);
      id = one.body.subscription_id;
      const plan = calls.find((c) => c.path === '/plans')!.body as {
        period: string;
        item: { amount: number; currency: string };
      };
      assertEquals([plan.period, plan.item.amount, plan.item.currency], ['yearly', 99900, 'INR']);
      assertEquals((await call(buyer, start)).body.subscription_id, id);
      assertEquals(subs.size, 1);
      assertEquals((await call(buyer)).body.plan, 'free');
    });

    await t.step('a made-up payment turns nothing on', async () => {
      const said = { action: 'confirm', subscription_id: id, payment_id: 'pay_1' };
      assertEquals((await call(buyer, { ...said, signature: 'a'.repeat(64) })).status, 403);
      const real = await signed(`pay_1|${id}`, 'key-secret');
      // Signed, but not charged yet
      const early = await call(buyer, { ...said, signature: real });
      assertEquals([early.status, early.body.plan], [200, 'free']);
      assertEquals((await notice(id, 'wrong')).status, 401);
    });

    await t.step('a payment turns Plus on, for the person who paid only', async () => {
      Object.assign(subs.get(id)!, { status: 'active', paid_count: 1, current_end: days(365) });
      const signature = await signed(`pay_1|${id}`, 'key-secret');
      const said = { action: 'confirm', subscription_id: id, payment_id: 'pay_1', signature };
      const paid = await call(buyer, said);
      assertEquals(
        [paid.body.plan, paid.body.period, paid.body.renews, paid.body.amount_paise],
        ['plus', 'year', true, 99900],
      );
      assertEquals(Date.parse(paid.body.paid_until) / 1000, days(365));
      const c2 = { ...config, testers: [buyer.email, other.email] };
      assertEquals((await call(other, said, c2)).status, 403);
      assertEquals((await call(buyer, { ...start, plan: 'family' })).body.outcome, 'already');
      assertEquals(subs.size, 1);
    });

    await t.step('a failed renewal gives no free period', async () => {
      // As if the year were over: Razorpay has begun the next one, and its charge failed
      await admin
        .from('subscriptions')
        .update({ paid_until: new Date(days(-1) * 1000).toISOString() })
        .eq('id', id);
      Object.assign(subs.get(id)!, { status: 'pending', current_end: days(364) });
      assertEquals((await notice(id)).body.outcome, 'ok');
      const late = (await call(buyer)).body;
      assertEquals([late.plan, late.payment_failed], ['plus', true]); // a few days to put it right
      Object.assign(subs.get(id)!, { status: 'halted' });
      await notice(id);
      assertEquals((await call(buyer)).body.plan, 'free');
      Object.assign(subs.get(id)!, { status: 'active', paid_count: 2 });
      await notice(id);
      assertEquals((await call(buyer)).body.plan, 'plus');
    });

    await t.step('cancelling keeps what is paid for', async () => {
      const said = (await call(buyer, { action: 'cancel' })).body;
      assertEquals([said.plan, said.renews], ['plus', false]);
      assertEquals(calls.findLast((c) => c.path.endsWith('/cancel'))!.body, {
        cancel_at_cycle_end: true,
      });
      const n = calls.length;
      await call(buyer, { action: 'cancel' }); // again: nothing more to stop
      assertEquals(calls.slice(n).filter((c) => c.path.endsWith('/cancel')).length, 0);
      Object.assign(subs.get(id)!, { status: 'cancelled', ended_at: days(-1) });
      await notice(id);
      assertEquals((await call(buyer)).body.plan, 'free');
      // An old answer that comes late changes nothing
      Object.assign(subs.get(id)!, { status: 'active' });
      await notice(id);
      assertEquals((await call(buyer)).body.plan, 'free');
    });

    await t.step('Family gives Plus to the people in the vault', async () => {
      // The steps before used up the minute's calls
      const fresh = await admin.from('rate_counts').delete().eq('user_id', buyer.id);
      if (fresh.error) throw fresh.error;
      const made = await call(buyer, { action: 'start', plan: 'family', period: 'month' });
      const fam = made.body.subscription_id;
      Object.assign(subs.get(fam)!, { status: 'active', paid_count: 1, current_end: days(30) });
      await notice(fam);
      const vault = await admin
        .from('vaults')
        .insert({ owner_id: buyer.id, kind: 'family', name: 'Test' })
        .select('id')
        .single();
      if (vault.error) throw vault.error;
      const joined = await admin
        .from('vault_members')
        .insert({ vault_id: vault.data.id, user_id: other.id, role: 'member' });
      if (joined.error) throw joined.error;
      const theirs = (await call(other)).body;
      assertEquals([theirs.plan, theirs.from_family, theirs.amount_paise], ['plus', true, null]);
      assertEquals((await call(buyer)).body.plan, 'family');

      down = true;
      let failed = false;
      await stop(config, admin, fam, razorpay).catch(() => (failed = true));
      assert(failed);
      assertEquals((await notice(fam)).status, 500); // so Razorpay sends it again
      down = false;
      await stop(config, admin, fam, razorpay);
      assertEquals((await call(buyer)).body.renews, false);
    });

    await t.step('notices about other things are left alone', async () => {
      assertEquals((await notice('sub_unknown')).body.outcome, 'ignored');
      assertEquals((await notice('order_1')).body.outcome, 'ignored');
      const res = await webhook(new Request('http://x', { method: 'POST' }), null);
      assertEquals(res.status, 404);
      await res.body?.cancel();
    });
  } finally {
    for (const p of people) {
      await admin.from('vaults').delete().eq('owner_id', p.id);
      await admin.auth.admin.deleteUser(p.id);
    }
  }
});
