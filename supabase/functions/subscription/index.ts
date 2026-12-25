// GET and POST /subscription (03_API_DESIGN.md section 10.1). GET: the caller's plan, and whether plans can
// be bought. POST: { action: 'start', plan, period, once } opens a checkout, { action: 'confirm', ... } is what the
// checkout gives back, { action: 'cancel' } stops the renewals, { action: 'receipts' } lists what was paid.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { fail, json, newRequestId, withCors } from '../_shared/http.ts';
import { tooMany } from '../_shared/rate.ts';
import {
  isId,
  mayBuy,
  offers,
  open,
  type RazorpayConfig,
  razorpayConfig,
  receipts,
  refresh,
  running,
  signatureOk,
  stop,
} from '../_shared/razorpay.ts';
import { fieldErrors } from '../_shared/schemas.ts';
import { adminClient, userClient } from '../_shared/supabase.ts';

const body = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('start'),
    plan: z.enum(['plus', 'family']),
    period: z.enum(['month', 'year']),
    /** Paid once, or renewing by itself */
    once: z.boolean().default(false),
  }),
  z.object({
    action: z.literal('confirm'),
    // Of a subscription or an order. The website before 25 December 2026 calls it subscription_id.
    id: z.string().refine(isId).optional(),
    subscription_id: z.string().refine(isId).optional(),
    payment_id: z.string().regex(/^pay_[A-Za-z0-9]{1,40}$/),
    signature: z.string().max(200),
  }),
  z.object({ action: z.literal('cancel') }),
  z.object({ action: z.literal('receipts') }),
]);

export async function handle(
  req: Request,
  config: RazorpayConfig | null,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'GET' && req.method !== 'POST') return fail('method_not_allowed', requestId);
  const caller = userClient(req);
  // The auth server checks the token itself: what follows runs with full access
  const user = caller && (await caller.auth.getUser()).data.user;
  if (!caller || !user) return fail('unauthenticated', requestId);
  const over = await tooMany(caller, 'subscription', requestId);
  if (over) return over;

  const db = admin();
  const sell = config && mayBuy(config, user.email_confirmed_at ? user.email : null);
  const status = async (outcome?: string) => {
    const { data, error } = await db.rpc('plan_status', { uid: user.id });
    if (error) throw new Error(`plan_status: ${error.code}`);
    const list = sell ? await offers(config, db, user.id, data.plan) : [];
    const paid = await db
      .from('subscriptions')
      .select('id')
      .eq('user_id', user.id)
      .eq('live', !!config?.live)
      .gt('paid_count', 0)
      .limit(1);
    if (paid.error) throw new Error(`subscriptions: ${paid.error.code}`);
    return json(
      {
        ...(outcome ? { outcome } : {}),
        ...data,
        available: !!sell,
        test: !!sell && !config.live,
        has_receipts: !!config && paid.data.length > 0,
        offers: list.map(({ replaces: _, ...o }) => o),
      },
      requestId,
    );
  };

  // Checkouts that were opened lately and not paid, as far as we know
  const opened = async (hours: number) => {
    const { data, error } = await db
      .from('subscriptions')
      .select('id, plan, period, amount_paise, starts_at, credit_paise')
      .eq('user_id', user.id)
      .eq('live', config!.live)
      .eq('status', 'created')
      .gt('created_at', new Date(Date.now() - hours * 3_600_000).toISOString())
      .order('created_at', { ascending: false })
      .limit(5);
    if (error) throw new Error(`subscriptions: ${error.code}`);
    return data;
  };

  try {
    if (req.method === 'GET') {
      // A notice can get lost: past its date, ask
      if (config) {
        const late = (await running(config, db, user.id)).filter(
          (s) => s.paid_until && Date.parse(s.paid_until) < Date.now(),
        );
        // A bank transfer can take an hour to be confirmed
        const slow = (await opened(2)).filter((s) => s.id.startsWith('order_'));
        for (const s of [...late, ...slow]) {
          await refresh(config, db, s.id, fetcher).catch((e: Error) =>
            logProblem(requestId, `subscription refresh failed: ${e.message}`),
          );
        }
      }
      return await status();
    }

    const read = body.safeParse(await req.json().catch(() => null));
    if (!read.success) {
      return fail('invalid_request', requestId, fieldErrors(read.error));
    }
    const ask = read.data;
    // Whoever has a plan can stop it and see what they paid, also when nothing is sold any more
    const always = ask.action === 'cancel' || ask.action === 'receipts';
    if (!config || (!sell && !always)) return fail('not_found', requestId);

    if (ask.action === 'receipts') {
      return json({ receipts: await receipts(config, db, user.id, fetcher) }, requestId);
    }

    if (ask.action === 'start') {
      // Paid in another tab a moment ago, or a checkout that was closed: never two at once
      const before = await opened(23);
      const still: typeof before = [];
      for (const s of before) {
        if ((await refresh(config, db, s.id, fetcher))?.status === 'created') still.push(s);
      }
      const plan = await db.rpc('plan_status', { uid: user.id });
      if (plan.error) throw new Error(`plan_status: ${plan.error.code}`);
      const offer = (await offers(config, db, user.id, plan.data.plan)).find(
        (o) => o.plan === ask.plan && o.period === ask.period && (ask.once || o.auto),
      );
      if (!offer) return await status('already');
      const time = (at: string | null) => (at ? Date.parse(at) : null);
      const again = still.find(
        (s) =>
          s.id.startsWith('order_') === ask.once &&
          s.plan === offer.plan &&
          s.period === offer.period &&
          s.amount_paise - s.credit_paise === offer.pay_paise &&
          time(s.starts_at) === time(offer.starts),
      );
      const id = again?.id ?? (await open(config, db, user.id, offer, ask.once, fetcher));
      return json(
        {
          outcome: 'ok',
          id,
          ...(ask.once ? {} : { subscription_id: id }),
          key_id: config.keyId,
        },
        requestId,
      );
    }

    if (ask.action === 'confirm') {
      const id = ask.id ?? ask.subscription_id;
      if (!id) return fail('invalid_request', requestId);
      const mine = await db
        .from('subscriptions')
        .select('id')
        .eq('id', id)
        .eq('user_id', user.id)
        .maybeSingle();
      if (mine.error) throw new Error(`subscriptions: ${mine.error.code}`);
      const text = id.startsWith('order_') ? `${id}|${ask.payment_id}` : `${ask.payment_id}|${id}`;
      if (!mine.data || !(await signatureOk(text, ask.signature, config.keySecret))) {
        return fail('forbidden', requestId);
      }
      await refresh(config, db, id, fetcher);
      return await status('ok');
    }

    for (const s of await running(config, db, user.id)) {
      if (!s.cancel_at_end) await stop(config, db, s.id, fetcher);
    }
    return await status('ok');
  } catch (e) {
    logProblem(
      requestId,
      `subscription failed: ${e instanceof Error ? `${e.name}: ${e.message}` : 'unknown'}`,
    );
    return fail('internal', requestId);
  }
}

if (import.meta.main)
  serve(
    'subscription',
    withCors((req) => handle(req, razorpayConfig())),
  );
