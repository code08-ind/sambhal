// Paid plans through Razorpay (03_API_DESIGN.md section 10.1). Everything Razorpay is in this file.
// Off until RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are set.
import type { SupabaseClient } from '@supabase/supabase-js';
import { sameSecret } from './http.ts';

export type PaidPlan = 'plus' | 'family';
export type Period = 'month' | 'year';

/** In paise. The same as packages/shared/src/plans.ts (tests/payments_test.ts checks). */
export const PRICES: Record<PaidPlan, Record<Period, number>> = {
  plus: { month: 14900, year: 119900 },
  family: { month: 29900, year: 249900 },
};

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  /** False with test keys: no real money moves */
  live: boolean;
  /**
   * When there are any, only they may buy, with live keys too: for trying it before everybody can. With test
   * keys nobody else ever may, because anybody can pay with a test card.
   */
  testers: string[];
}

export function razorpayConfig(): RazorpayConfig | null {
  const env = (name: string) => Deno.env.get(`RAZORPAY_${name}`)?.trim() ?? '';
  const [keyId, keySecret] = [env('KEY_ID'), env('KEY_SECRET')];
  if (!keyId || !keySecret) return null;
  return {
    keyId,
    keySecret,
    webhookSecret: env('WEBHOOK_SECRET'),
    live: keyId.startsWith('rzp_live_'),
    testers: env('TEST_EMAILS')
      .toLowerCase()
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean),
  };
}

export const mayBuy = (config: RazorpayConfig, email: string | null | undefined) =>
  config.testers.length ? !!email && config.testers.includes(email.toLowerCase()) : config.live;

export interface Subscription {
  id: string;
  status: string;
  paid_count: number;
  current_end: number | null;
  ended_at: number | null;
}

export class RazorpayError extends Error {
  constructor(readonly status: number) {
    super(`Razorpay answered ${status}`);
  }
}

const API = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 15_000;

async function call<T>(
  config: RazorpayConfig,
  fetcher: typeof fetch,
  path: string,
  body?: unknown,
): Promise<T> {
  const res = await fetcher(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Basic ${btoa(`${config.keyId}:${config.keySecret}`)}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Its error text can repeat what was sent, so only the number goes on
  if (!res.ok) {
    await res.body?.cancel();
    throw new RazorpayError(res.status);
  }
  return (await res.json()) as T;
}

/** HMAC-SHA256 in hex, as Razorpay signs its notices and the end of a payment */
export async function signed(text: string | Uint8Array, secret: string): Promise<string> {
  const bytes = (s: string) => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey(
    'raw',
    bytes(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const data = typeof text === 'string' ? bytes(text) : text;
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, data as BufferSource));
  return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const signatureOk = async (
  text: string | Uint8Array,
  signature: string | null,
  secret: string,
) => !!secret && !!signature && sameSecret(await signed(text, secret), signature.toLowerCase());

const day = (seconds: number | null) => (seconds ? new Date(seconds * 1000).toISOString() : null);

export const isId = (id: unknown): id is string =>
  typeof id === 'string' && /^(sub|order)_[A-Za-z0-9]{1,40}$/.test(id);

/** Asks Razorpay how a purchase stands, notes it, and stops what it takes the place of. Null: not ours. */
export async function refresh(
  config: RazorpayConfig,
  admin: SupabaseClient,
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<{ status: string } | null> {
  const known = await admin.from('subscriptions').select('id').eq('id', id).maybeSingle();
  if (known.error) throw new Error(`subscriptions: ${known.error.code}`);
  if (!known.data) return null;
  const s = id.startsWith('order_')
    ? await refreshOrder(config, admin, id, fetcher)
    : await refreshSubscription(config, admin, id, fetcher);
  await settle(config, admin, id, fetcher);
  return s;
}

async function refreshSubscription(
  config: RazorpayConfig,
  admin: SupabaseClient,
  id: string,
  fetcher: typeof fetch,
): Promise<Subscription> {
  const s = await call<Subscription>(config, fetcher, `/subscriptions/${id}`);
  const { error } = await admin.rpc('subscription_apply', {
    sub: id,
    now_status: s.status,
    times_paid: s.paid_count ?? 0,
    period_ends: day(s.current_end),
    ended: day(s.ended_at),
  });
  if (error) throw new Error(`subscription_apply: ${error.code}`);
  return s;
}

interface Payment {
  id: string;
  status: string;
  amount: number;
  currency: string;
  amount_refunded?: number | null;
  /** In seconds */
  created_at: number;
}

async function refreshOrder(
  config: RazorpayConfig,
  admin: SupabaseClient,
  id: string,
  fetcher: typeof fetch,
): Promise<{ status: string }> {
  const ask = async () =>
    (await call<{ items: Payment[] }>(config, fetcher, `/orders/${id}/payments`)).items;
  const is = (list: Payment[], status: string) => list.find((p) => p.status === status);
  let list = await ask();
  const held = is(list, 'authorized');
  // Held by the bank, not taken yet. Razorpay does this by itself unless its settings say otherwise, and
  // refuses it when it already has: so whatever it answers, ask how things stand.
  if (held && !is(list, 'captured')) {
    await call(config, fetcher, `/payments/${held.id}/capture`, {
      amount: held.amount,
      currency: held.currency,
    }).catch((e: Error) => {
      if (!(e instanceof RazorpayError && e.status === 400)) throw e;
    });
    list = await ask();
  }
  const taken = !!is(list, 'captured');
  if (!taken && !is(list, 'refunded')) return { status: 'created' };
  const { error } = await admin.rpc('order_apply', { ord: id, refunded: !taken });
  if (error) throw new Error(`order_apply: ${error.code}`);
  return { status: taken ? 'paid' : 'refunded' };
}

/** After a purchase is paid for, nothing bought before it may charge again */
async function settle(
  config: RazorpayConfig,
  admin: SupabaseClient,
  id: string,
  fetcher: typeof fetch,
): Promise<void> {
  const { data: s, error } = await admin
    .from('subscriptions')
    .select('user_id, status, bought_at, replaces')
    .eq('id', id)
    .single();
  if (error) throw new Error(`subscriptions: ${error.code}`);
  if (!s.user_id || !s.bought_at || !['paid', 'active', 'authenticated'].includes(s.status)) return;
  for (const old of await running(config, admin, s.user_id)) {
    if (old.id === id || old.cancel_at_end) continue;
    if (!old.bought_at || Date.parse(old.bought_at) >= Date.parse(s.bought_at)) continue;
    await stop(config, admin, old.id, fetcher, s.replaces.includes(old.id));
  }
}

/** Razorpay's id for a price; made the first time it is sold */
async function planId(
  config: RazorpayConfig,
  admin: SupabaseClient,
  plan: PaidPlan,
  period: Period,
  fetcher: typeof fetch,
): Promise<string> {
  const row = { account: config.keyId, plan, period, amount_paise: PRICES[plan][period] };
  const kept = await admin.from('payment_plans').select('provider_id').match(row).maybeSingle();
  if (kept.error) throw new Error(`payment_plans: ${kept.error.code}`);
  if (kept.data) return kept.data.provider_id;
  const made = await call<{ id: string }>(config, fetcher, '/plans', {
    period: period === 'year' ? 'yearly' : 'monthly',
    interval: 1,
    item: {
      name: `Sambhal ${plan === 'plus' ? 'Plus' : 'Family'}, ${period === 'year' ? 'yearly' : 'monthly'}`,
      amount: row.amount_paise,
      currency: 'INR',
    },
  });
  // Two at once: both work, one is kept
  await admin
    .from('payment_plans')
    .upsert({ ...row, provider_id: made.id }, { ignoreDuplicates: true });
  return made.id;
}

const DAY_S = 86_400;

/** Opens a purchase, not paid yet. Its id is what the checkout needs. */
export async function open(
  config: RazorpayConfig,
  admin: SupabaseClient,
  userId: string,
  { plan, period, starts, credit_paise, replaces }: Offer,
  once: boolean,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const start = starts ? Math.floor(Date.parse(starts) / 1000) : null;
  const soon = Math.floor(Date.now() / 1000) + DAY_S;
  const s = once
    ? await call<{ id: string }>(config, fetcher, '/orders', {
        amount: PRICES[plan][period] - credit_paise,
        currency: 'INR',
      })
    : await call<{ id: string }>(config, fetcher, '/subscriptions', {
        plan_id: await planId(config, admin, plan, period, fetcher),
        // The most Razorpay allows: ten years. It runs until it is cancelled.
        total_count: period === 'year' ? 10 : 120,
        quantity: 1,
        customer_notify: true,
        expire_by: start ? Math.min(soon, start - 60) : soon,
        ...(start ? { start_at: start } : {}),
      });
  const { error } = await admin.from('subscriptions').insert({
    id: s.id,
    user_id: userId,
    plan,
    period,
    amount_paise: PRICES[plan][period],
    live: config.live,
    starts_at: starts,
    credit_paise,
    replaces,
  });
  if (error) throw new Error(`subscriptions: ${error.code}`);
  return s.id;
}

const OVER = ['cancelled', 'completed', 'expired'];

/** No more charges. What is paid for stays until its end, unless it was exchanged for another plan. */
export async function stop(
  config: RazorpayConfig,
  admin: SupabaseClient,
  id: string,
  fetcher: typeof fetch = fetch,
  atOnce = false,
): Promise<void> {
  const cancel = (atEnd: boolean) =>
    call(config, fetcher, `/subscriptions/${id}/cancel`, { cancel_at_cycle_end: atEnd });
  const now = await refreshSubscription(config, admin, id, fetcher);
  if (OVER.includes(now.status)) return;
  // One whose payment failed has no paid period left to wait for
  if (atOnce || now.status !== 'active') await cancel(false);
  else await cancel(true);
  const { error } = await admin.rpc('subscription_stopped', { sub: id });
  if (error) throw new Error(`subscription_stopped: ${error.code}`);
  await refreshSubscription(config, admin, id, fetcher);
}

/** Subscriptions of a person that could still charge them */
export async function running(config: RazorpayConfig, admin: SupabaseClient, userId: string) {
  const { data, error } = await admin
    .from('subscriptions')
    .select('id, status, cancel_at_end, paid_until, bought_at')
    .eq('user_id', userId)
    .eq('live', config.live)
    .like('id', 'sub%')
    .in('status', ['authenticated', 'active', 'pending', 'halted']);
  if (error) throw new Error(`subscriptions: ${error.code}`);
  return data as {
    id: string;
    status: string;
    cancel_at_end: boolean;
    paid_until: string | null;
    bought_at: string | null;
  }[];
}

export interface Offer {
  plan: PaidPlan;
  period: Period;
  /** When it starts: null is at once, else when the time already paid for ends */
  starts: string | null;
  /** Can renew by itself. A bigger plan in the middle of a paid period is always paid once. */
  auto: boolean;
  /** Taken off for the time not used */
  credit_paise: number;
  /** To pay now when paying once */
  pay_paise: number;
  replaces: string[];
}

/** What is left of something paid for, in whole days, rounded up to a rupee */
export function worth(
  s: { amount_paise: number; period: Period; paid_until: string },
  now = Date.now(),
): number {
  const days = Math.ceil((Date.parse(s.paid_until) - now) / (DAY_S * 1000));
  const part = Math.min(1, days / (s.period === 'year' ? 365 : 30));
  return Math.min(s.amount_paise, Math.ceil((s.amount_paise * part) / 100) * 100);
}

/** What this person can buy now: a first plan, or a move from the one they have */
export async function offers(
  config: RazorpayConfig,
  admin: SupabaseClient,
  userId: string,
  plan: 'free' | PaidPlan,
): Promise<Offer[]> {
  const { data, error } = await admin
    .from('subscriptions')
    .select('id, plan, period, amount_paise, status, cancel_at_end, paid_until, starts_at')
    .eq('user_id', userId)
    .eq('live', config.live)
    .gt('paid_count', 0)
    .not('paid_until', 'is', null);
  if (error) throw new Error(`subscriptions: ${error.code}`);
  const paid = data as {
    id: string;
    plan: PaidPlan;
    period: Period;
    amount_paise: number;
    status: string;
    cancel_at_end: boolean;
    paid_until: string;
    starts_at: string | null;
  }[];
  const now = Date.now();
  // Its next charge is being taken at this moment
  if (
    paid.some((s) => s.status === 'active' && !s.cancel_at_end && Date.parse(s.paid_until) <= now)
  ) {
    return [];
  }
  // The last hour isn't worth waiting for
  const left = paid.filter((s) => Date.parse(s.paid_until) > now + 3_600_000);
  // Given by hand, or from the family: nothing to move from
  if (!left.length && plan !== 'free' && !paid.some((s) => s.status === 'pending')) return [];
  const has = left.some(
    (s) => s.plan === 'family' && !(s.starts_at && Date.parse(s.starts_at) > now),
  )
    ? 'family'
    : left.length
      ? 'plus'
      : null;
  const end = left
    .map((s) => s.paid_until)
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(-1);
  const credit = left.reduce((sum, s) => sum + worth(s, now), 0);
  const list: Offer[] = [];
  for (const p of ['plus', 'family'] as const) {
    for (const per of ['year', 'month'] as const) {
      const base = { plan: p, period: per };
      const price = PRICES[p][per];
      if (has === 'plus' && p === 'family') {
        // Razorpay takes nothing under a rupee; what is left is worth more than a month of Family
        if (price - credit < 100) continue;
        const replaces = left.map((s) => s.id);
        list.push({
          ...base,
          starts: null,
          auto: false,
          credit_paise: credit,
          pay_paise: price - credit,
          replaces,
        });
        continue;
      }
      const same = left.some(
        (s) => s.plan === p && s.period === per && s.status === 'active' && !s.cancel_at_end,
      );
      if (same) continue;
      list.push({
        ...base,
        starts: end ?? null,
        auto: true,
        credit_paise: 0,
        pay_paise: price,
        replaces: [],
      });
    }
  }
  return list;
}

/** One payment that went through, for its receipt. Razorpay keeps them; nothing is stored here. */
export interface Receipt {
  payment_id: string;
  paid_at: string;
  plan: PaidPlan;
  period: Period;
  amount_paise: number;
  /** Taken off the price for the time left on another plan */
  credit_paise: number;
  refunded_paise: number;
  /** The time it pays for, to midnight in India; null when it isn't known */
  from: string | null;
  until: string | null;
}

const INDIA_MS = 330 * 60_000;
/** A month or a year from that day in India, as order_apply counts it: 31 January + 1 month is 28 February */
export function periodEnd(from: string, period: Period): string {
  const d = new Date(Date.parse(from) + INDIA_MS);
  const [y, m] = [d.getUTCFullYear(), d.getUTCMonth() + (period === 'year' ? 12 : 1)];
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last)) - INDIA_MS).toISOString();
}

const MOST_PURCHASES = 10;
const MOST_RENEWALS = 24;

/** What a person has paid, the newest first */
export async function receipts(
  config: RazorpayConfig,
  admin: SupabaseClient,
  userId: string,
  fetcher: typeof fetch = fetch,
): Promise<Receipt[]> {
  const { data, error } = await admin
    .from('subscriptions')
    .select('id, plan, period, credit_paise, starts_at, bought_at, created_at')
    .eq('user_id', userId)
    .eq('live', config.live)
    .gt('paid_count', 0)
    .order('created_at', { ascending: false })
    .limit(MOST_PURCHASES);
  if (error) throw new Error(`subscriptions: ${error.code}`);
  const list: Receipt[] = [];
  for (const s of data) {
    const add = (p: Payment, paid: number, from: string | null, until: string | null) =>
      list.push({
        payment_id: p.id,
        paid_at: day(paid)!,
        plan: s.plan,
        period: s.period,
        amount_paise: p.amount,
        credit_paise: s.credit_paise,
        refunded_paise: p.amount_refunded ?? 0,
        from,
        until,
      });
    if (s.id.startsWith('order_')) {
      const { items } = await call<{ items: Payment[] }>(
        config,
        fetcher,
        `/orders/${s.id}/payments`,
      );
      const from = s.starts_at ?? s.bought_at;
      // Paid so late that the time was worked out anew (order_apply)
      const late =
        s.credit_paise > 0 &&
        !!s.bought_at &&
        Date.parse(s.bought_at) - Date.parse(s.created_at) > 4 * DAY_S * 1000;
      for (const p of items.filter((x) => ['captured', 'refunded'].includes(x.status))) {
        add(p, p.created_at, from, from && !late ? periodEnd(from, s.period) : null);
      }
      continue;
    }
    const { items } = await call<{
      items: {
        status: string;
        payment_id: string | null;
        paid_at: number | null;
        billing_start?: number | null;
        billing_end?: number | null;
      }[];
    }>(config, fetcher, `/invoices?subscription_id=${s.id}`);
    const paid = items
      .filter((i) => i.status === 'paid' && i.payment_id)
      .sort((a, b) => (b.paid_at ?? 0) - (a.paid_at ?? 0))
      .slice(0, MOST_RENEWALS);
    // Only the payment itself says whether it was given back. A few at a time.
    for (let n = 0; n < paid.length; n += 6) {
      const some = paid.slice(n, n + 6);
      const found = await Promise.all(
        some.map((i) => call<Payment>(config, fetcher, `/payments/${i.payment_id}`)),
      );
      found.forEach((p, k) => {
        const i = some[k]!;
        add(p, i.paid_at ?? p.created_at, day(i.billing_start ?? null), day(i.billing_end ?? null));
      });
    }
  }
  return list.sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at));
}
