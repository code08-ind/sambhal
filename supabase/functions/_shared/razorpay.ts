// Paid plans through Razorpay (03_API_DESIGN.md section 10.1). Everything Razorpay is in this file.
// Off until RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are set.
import type { SupabaseClient } from '@supabase/supabase-js';
import { sameSecret } from './http.ts';

export type PaidPlan = 'plus' | 'family';
export type Period = 'month' | 'year';

/** In paise. The same as packages/shared/src/plans.ts (tests/payments_test.ts checks). */
export const PRICES: Record<PaidPlan, Record<Period, number>> = {
  plus: { month: 12900, year: 99900 },
  family: { month: 24900, year: 199900 },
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

/** Asks Razorpay how a subscription stands and notes it. Null when it isn't one of ours. */
export async function refresh(
  config: RazorpayConfig,
  admin: SupabaseClient,
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<Subscription | null> {
  const known = await admin.from('subscriptions').select('id').eq('id', id).maybeSingle();
  if (known.error) throw new Error(`subscriptions: ${known.error.code}`);
  if (!known.data) return null;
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

/** Opens a subscription, not paid yet. Its id is what the checkout needs. */
export async function open(
  config: RazorpayConfig,
  admin: SupabaseClient,
  userId: string,
  plan: PaidPlan,
  period: Period,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const s = await call<Subscription>(config, fetcher, '/subscriptions', {
    plan_id: await planId(config, admin, plan, period, fetcher),
    // The most Razorpay allows: ten years. It runs until it is cancelled.
    total_count: period === 'year' ? 10 : 120,
    quantity: 1,
    customer_notify: true,
    expire_by: Math.floor(Date.now() / 1000) + DAY_S,
  });
  const { error } = await admin.from('subscriptions').insert({
    id: s.id,
    user_id: userId,
    plan,
    period,
    amount_paise: PRICES[plan][period],
    live: config.live,
  });
  if (error) throw new Error(`subscriptions: ${error.code}`);
  return s.id;
}

const OVER = ['cancelled', 'completed', 'expired'];

/** No more charges. What is paid for stays until its end. */
export async function stop(
  config: RazorpayConfig,
  admin: SupabaseClient,
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const cancel = (atEnd: boolean) =>
    call(config, fetcher, `/subscriptions/${id}/cancel`, { cancel_at_cycle_end: atEnd });
  const now = await refresh(config, admin, id, fetcher);
  if (!now || OVER.includes(now.status)) return;
  // One whose payment failed has no paid period left to wait for
  if (now.status !== 'active') await cancel(false);
  else await cancel(true);
  const { error } = await admin.rpc('subscription_stopped', { sub: id });
  if (error) throw new Error(`subscription_stopped: ${error.code}`);
  await refresh(config, admin, id, fetcher);
}

/** Subscriptions of a person that could still charge them */
export async function running(
  config: RazorpayConfig,
  admin: SupabaseClient,
  userId: string,
): Promise<{ id: string; status: string; cancel_at_end: boolean; paid_until: string | null }[]> {
  const { data, error } = await admin
    .from('subscriptions')
    .select('id, status, cancel_at_end, paid_until')
    .eq('user_id', userId)
    .eq('live', config.live)
    .in('status', ['authenticated', 'active', 'pending', 'halted']);
  if (error) throw new Error(`subscriptions: ${error.code}`);
  return data;
}
