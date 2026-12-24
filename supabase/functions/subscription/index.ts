// GET and POST /subscription (03_API_DESIGN.md section 10.1). GET: the caller's plan, and whether plans can
// be bought. POST: { action: 'start', plan, period } opens a checkout, { action: 'confirm', ... } is what the
// checkout gives back, { action: 'cancel' } stops the renewals.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { fail, json, newRequestId, withCors } from '../_shared/http.ts';
import { tooMany } from '../_shared/rate.ts';
import {
  mayBuy,
  open,
  PRICES,
  type RazorpayConfig,
  razorpayConfig,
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
  }),
  z.object({
    action: z.literal('confirm'),
    subscription_id: z.string().regex(/^sub_[A-Za-z0-9]{1,40}$/),
    payment_id: z.string().regex(/^pay_[A-Za-z0-9]{1,40}$/),
    signature: z.string().max(200),
  }),
  z.object({ action: z.literal('cancel') }),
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
    return json(
      { ...(outcome ? { outcome } : {}), ...data, available: !!sell, test: !!sell && !config.live },
      requestId,
    );
  };

  try {
    if (req.method === 'GET') {
      // A notice can get lost: past its date, ask
      if (config) {
        const late = (await running(config, db, user.id)).filter(
          (s) => s.paid_until && Date.parse(s.paid_until) < Date.now(),
        );
        for (const s of late) {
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
    // Whoever has a plan can stop it, also when nothing is sold any more
    if (!config || (!sell && ask.action !== 'cancel')) return fail('not_found', requestId);

    if (ask.action === 'start') {
      // Paid in another tab a moment ago, or a checkout that was closed: never two at once
      const { data: opened, error } = await db
        .from('subscriptions')
        .select('id, plan, period, amount_paise')
        .eq('user_id', user.id)
        .eq('live', config.live)
        .eq('status', 'created')
        .gt('created_at', new Date(Date.now() - 23 * 3_600_000).toISOString())
        .order('created_at', { ascending: false })
        .limit(5);
      if (error) throw new Error(`subscriptions: ${error.code}`);
      let again: string | null = null;
      for (const s of opened) {
        const now = await refresh(config, db, s.id, fetcher);
        const same =
          s.plan === ask.plan &&
          s.period === ask.period &&
          s.amount_paise === PRICES[ask.plan][ask.period];
        if (same && now?.status === 'created') again ??= s.id;
      }
      for (const s of await running(config, db, user.id)) {
        // Its payments failed for good: the new one takes its place
        if (s.status !== 'halted') return await status('already');
        await stop(config, db, s.id, fetcher);
      }
      const id = again ?? (await open(config, db, user.id, ask.plan, ask.period, fetcher));
      return json({ outcome: 'ok', subscription_id: id, key_id: config.keyId }, requestId);
    }

    if (ask.action === 'confirm') {
      const mine = await db
        .from('subscriptions')
        .select('id')
        .eq('id', ask.subscription_id)
        .eq('user_id', user.id)
        .maybeSingle();
      if (mine.error) throw new Error(`subscriptions: ${mine.error.code}`);
      const text = `${ask.payment_id}|${ask.subscription_id}`;
      if (!mine.data || !(await signatureOk(text, ask.signature, config.keySecret))) {
        return fail('forbidden', requestId);
      }
      await refresh(config, db, ask.subscription_id, fetcher);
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
