// Buying, renewing and stopping a plan, against a pretend Razorpay with the answers of its documentation
import { assert, assertEquals } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import {
  mayBuy,
  periodEnd,
  PRICES,
  type RazorpayConfig,
  signed,
  stop,
  worth,
} from '../_shared/razorpay.ts';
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

Deno.test('what is left of a plan', () => {
  const now = Date.now();
  const left = (amount_paise: number, period: 'month' | 'year', days: number) =>
    worth(
      { amount_paise, period, paid_until: new Date(now + days * 86_400_000).toISOString() },
      now,
    );
  assertEquals(left(12900, 'month', 31), 12900); // never more than was paid
  assertEquals(left(12900, 'month', 15), 6500); // half, up to a rupee
  assertEquals(left(99900, 'year', 1), 300);
  assertEquals(left(99900, 'year', 500), 99900); // bought ahead, not begun
});

Deno.test('the end of a period, in India', () => {
  // 31 January 2027, 10:00 in India, then midnight there
  assertEquals(periodEnd('2027-01-31T04:30:00Z', 'month'), '2027-02-27T18:30:00.000Z');
  assertEquals(periodEnd('2026-12-24T18:30:00Z', 'month'), '2027-01-24T18:30:00.000Z');
  assertEquals(periodEnd('2028-02-29T04:30:00Z', 'year'), '2029-02-27T18:30:00.000Z');
});

Deno.test('payments', async (t) => {
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const run = crypto.randomUUID().replaceAll('-', '').slice(0, 10);
  const people = await Promise.all(
    ['buyer', 'other', 'mover'].map(async (name) => {
      const email = `${name}-${run}@example.com`;
      const made = await admin.auth.admin.createUser({ email, email_confirm: true });
      if (made.error) throw made.error;
      const client = createClient(url, anonKey, { auth: { persistSession: false } });
      const s = await signIn(admin, client, email);
      if (s.error) throw s.error;
      return { id: made.data.user.id, email, token: s.data.session!.access_token };
    }),
  );
  type Person = (typeof people)[0];
  const [buyer, other, mover] = people as [Person, Person, Person];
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
  type Pay = {
    id: string;
    status: string;
    amount: number;
    currency: string;
    created_at: number;
    amount_refunded?: number;
  };
  const invoices = new Map<string, Record<string, unknown>[]>();
  const renewals = new Map<string, Pay>();
  const orders = new Map<string, { amount: number; payments: Pay[] }>();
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
        start_at: body.start_at,
        paid_count: 0,
        current_end: null,
        ended_at: null,
      };
      subs.set(s.id, s);
      return say(s);
    }
    if (path === '/orders') {
      const id = `order_${run}${orders.size}`;
      orders.set(id, { amount: body.amount, payments: [] });
      return say({ id, status: 'created' });
    }
    const [, kind, id, action] = path.split('/');
    if (kind === 'orders') return say({ items: orders.get(id!)!.payments });
    if (path.startsWith('/invoices?')) {
      return say({ items: invoices.get(path.split('=')[1]!) ?? [] });
    }
    if (kind === 'payments' && !action) return say(renewals.get(id!));
    if (kind === 'payments') {
      const p = [...orders.values()].flatMap((o) => o.payments).find((x) => x.id === id)!;
      assertEquals([action, body.amount], ['capture', p.amount]);
      p.status = 'captured';
      return say(p);
    }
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
    const raw = JSON.stringify(
      id.startsWith('order_')
        ? { event: 'payment.captured', payload: { payment: { entity: { order_id: id } } } }
        : {
            event: 'subscription.charged',
            payload: { subscription: { entity: { id, status: 'made up', paid_count: 99 } } },
          },
    );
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
      assertEquals([plan.period, plan.item.amount, plan.item.currency], ['yearly', 119900, 'INR']);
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
        ['plus', 'year', true, 119900],
      );
      assertEquals(Date.parse(paid.body.paid_until) / 1000, days(365));
      const c2 = { ...config, testers: [buyer.email, other.email] };
      assertEquals((await call(other, said, c2)).status, 403);
      // The same again is refused; so is a bigger plan that renews by itself
      assertEquals((await call(buyer, start)).body.outcome, 'already');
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

    await t.step('a receipt for each renewal, for the person who paid only', async () => {
      const pay = (n: string, refunded: number) => {
        const p = {
          id: n,
          status: 'captured',
          amount: 119900,
          currency: 'INR',
          created_at: days(0),
        };
        renewals.set(n, { ...p, amount_refunded: refunded });
      };
      pay('pay_a', 119900);
      pay('pay_b', 0);
      const bill = { status: 'paid', billing_start: days(0), billing_end: days(365) };
      invoices.set(id, [
        { ...bill, payment_id: 'pay_a', paid_at: days(-365) },
        { ...bill, payment_id: 'pay_b', paid_at: days(0) },
        { status: 'issued', payment_id: null, paid_at: null },
      ]);
      const mine = (await call(buyer, { action: 'receipts' })).body.receipts;
      assertEquals(
        mine.map((r: Record<string, unknown>) => [r.payment_id, r.amount_paise, r.refunded_paise]),
        [
          ['pay_b', 119900, 0],
          ['pay_a', 119900, 119900],
        ],
      );
      assertEquals(Date.parse(mine[0].until) / 1000, days(365));
      // Nothing is for sale to this one, and nothing is shown
      assertEquals((await call(other, { action: 'receipts' })).body.receipts, []);
      assertEquals((await call(other)).body.has_receipts, false);
      const n = await admin.from('rate_counts').delete().eq('user_id', buyer.id);
      if (n.error) throw n.error;
      assertEquals((await call(buyer)).body.has_receipts, true);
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
    const c3 = { ...config, testers: [buyer.email, other.email, mover.email] };
    const ask = (body?: unknown) => call(mover, body, c3);
    const fresh = () => admin.from('rate_counts').delete().eq('user_id', mover.id);
    /** Pays an order the way Razorpay's window does */
    const payOrder = async (id: string, how = 'captured') => {
      const o = orders.get(id)!;
      const payment_id = `pay_${id.slice(6)}`;
      o.payments = [
        { id: payment_id, status: how, amount: o.amount, currency: 'INR', created_at: days(0) },
      ];
      const signature = await signed(`${id}|${payment_id}`, 'key-secret');
      return await ask({ action: 'confirm', id, payment_id, signature });
    };
    const offer = (body: { offers: Record<string, unknown>[] }, plan: string, period: string) =>
      body.offers.find((o) => o.plan === plan && o.period === period);
    const near = (at: string, n: number) =>
      assert(Math.abs(Date.parse(at) / 1000 - days(n)) < 2 * 86_400, `${at} is not in ${n} days`);

    await t.step('paying once: on for a month, and never charged again', async () => {
      assertEquals((await ask()).body.offers.length, 4);
      const buy = { action: 'start', plan: 'plus', period: 'month', once: true };
      const { id, key_id } = (await ask(buy)).body;
      assertEquals(
        [id.slice(0, 6), key_id, orders.get(id)!.amount],
        ['order_', config.keyId, 14900],
      );
      assertEquals((await ask(buy)).body.id, id); // closed and opened again
      const wrong = { action: 'confirm', id, payment_id: 'pay_1', signature: 'a'.repeat(64) };
      assertEquals((await ask(wrong)).status, 403);
      const failed = await payOrder(id, 'failed');
      assertEquals([failed.status, failed.body.plan], [200, 'free']);
      // Held by the bank: we take it
      const paid = (await payOrder(id, 'authorized')).body;
      assertEquals(
        [paid.plan, paid.period, paid.renews, paid.next],
        ['plus', 'month', false, null],
      );
      near(paid.paid_until, 30);
      const until = paid.paid_until;
      await notice(id);
      assertEquals((await ask()).body.paid_until, until); // a notice that comes twice adds nothing
    });

    await t.step('Plus to Family at once, with the rest of Plus taken off', async () => {
      await fresh();
      const family = offer((await ask()).body, 'family', 'month')!;
      assertEquals([family.starts, family.auto, family.replaces], [null, false, undefined]);
      assert((family.credit_paise as number) >= 12400, `${family.credit_paise}`);
      const { id } = (await ask({ action: 'start', plan: 'family', period: 'month', once: true }))
        .body;
      assertEquals(orders.get(id)!.amount, 29900 - (family.credit_paise as number));
      await payOrder(id);
      const now = (await ask()).body;
      assertEquals([now.plan, now.renews, now.amount_paise], ['family', false, 29900]);
      const [newest] = (await ask({ action: 'receipts' })).body.receipts;
      assertEquals(
        [newest.plan, newest.amount_paise + newest.credit_paise, newest.until],
        ['family', 29900, new Date(now.paid_until).toISOString()],
      );
      near(now.paid_until, 30);
    });

    let later = '';
    await t.step('renewing by itself can be turned on for when it ends', async () => {
      const before = (await ask()).body;
      later = (await ask({ action: 'start', plan: 'family', period: 'year' })).body.id;
      const sub = subs.get(later)!;
      assertEquals(sub.start_at, Date.parse(before.paid_until) / 1000);
      sub.status = 'authenticated';
      await notice(later);
      const now = (await ask()).body;
      assertEquals([now.plan, now.period, now.paid_until], ['family', 'month', before.paid_until]);
      assertEquals([now.next.plan, now.next.period, now.next.renews], ['family', 'year', true]);
    });

    await t.step('Family to Plus: when Family ends, in place of what was to come', async () => {
      await fresh();
      const { id } = (await ask({ action: 'start', plan: 'plus', period: 'month' })).body;
      subs.get(id)!.status = 'authenticated';
      await notice(id);
      assertEquals(subs.get(later)!.status, 'cancelled');
      const now = (await ask()).body;
      assertEquals([now.plan, now.next.plan, now.next.period], ['family', 'plus', 'month']);

      // Family ends
      const past = new Date(Date.now() - 60_000).toISOString();
      const rows = admin.from('subscriptions').update({ paid_until: past }).eq('user_id', mover.id);
      assertEquals((await rows.eq('status', 'paid')).error, null);
      const start = { starts_at: past, paid_until: past };
      assertEquals((await admin.from('subscriptions').update(start).eq('id', id)).error, null);
      await notice(id);
      assertEquals((await ask()).body.plan, 'plus'); // its first charge is on the way
      Object.assign(subs.get(id)!, { status: 'active', paid_count: 1, current_end: days(30) });
      await notice(id);
      const after = (await ask()).body;
      assertEquals([after.plan, after.renews, after.next], ['plus', true, null]);
    });

    await t.step('a plan that renews is stopped at once when it is exchanged', async () => {
      await fresh();
      const old = [...subs.values()].findLast((s) => s.status === 'active')!;
      const { id } = (await ask({ action: 'start', plan: 'family', period: 'year', once: true }))
        .body;
      const now = (await payOrder(id)).body;
      assertEquals([now.plan, now.period], ['family', 'year']);
      assertEquals(old.status, 'cancelled');
      assertEquals(calls.findLast((c) => c.path === `/subscriptions/${old.id}/cancel`)!.body, {
        cancel_at_cycle_end: false,
      });
      // More of the same, bought ahead
      const more = (await ask({ action: 'start', plan: 'family', period: 'month', once: true }))
        .body;
      assertEquals(orders.get(more.id)!.amount, 29900);
      const both = (await payOrder(more.id)).body;
      assertEquals([both.next.starts, both.next.renews], [now.paid_until, false]);
      near(both.next.until, 395);

      // Given back in full
      for (const o of [id, more.id]) {
        orders.get(o)!.payments[0]!.status = 'refunded';
        await notice(o);
      }
      assertEquals((await ask()).body.plan, 'free');
    });
  } finally {
    for (const p of people) {
      await admin.from('vaults').delete().eq('owner_id', p.id);
      await admin.auth.admin.deleteUser(p.id);
    }
  }
});
