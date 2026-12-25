// POST /ai-complaint-draft (03_API_DESIGN.md section 6.3; FR-CLM-7): the middle of a complaint letter
// for a refused claim. Counted with the questions (GET /ai-ask says how many are left). Nothing is kept.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { type AiConfig, aiConfig, AiError } from '../_shared/ai.ts';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { type LetterFacts, writeLetter } from '../_shared/letter.ts';
import { tooMany } from '../_shared/rate.ts';
import { fieldErrors } from '../_shared/schemas.ts';
import { adminClient, userClient } from '../_shared/supabase.ts';

const body = z.object({
  claim_id: z.uuid(),
  /** What went wrong, in the customer's words */
  problem: z.string().trim().min(3).max(2000),
  wants: z.enum(['repair', 'replacement', 'refund']),
  tone: z.enum(['polite', 'firm']),
  language: z.enum(['en', 'hi']),
});

const day = (date: string | null, language: 'en' | 'hi') =>
  date &&
  new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN-u-nu-latn' : 'en-IN', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));

export async function handle(
  req: Request,
  config: AiConfig | null,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'GET' && req.method !== 'POST') return fail('method_not_allowed', requestId);
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  const usage = async () => (await supabase.rpc('ai_usage', { what: 'complaint_draft' })).data;
  // What is left: letters have tries of their own on the free plan
  if (req.method === 'GET') {
    return json({ available: config !== null, ...(config ? await usage() : {}) }, requestId);
  }
  if (!config) return fail('not_found', requestId);
  const over = await tooMany(supabase, 'ai-complaint-draft', requestId);
  if (over) return over;
  const { data: me, error: who } = await supabase.auth.getUser();
  if (who || !me.user) return fail('unauthenticated', requestId);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));
  const { claim_id, problem, ...wishes } = parsed.data;

  // Read as the user: row-level security decides
  const found = await supabase
    .from('claims')
    .select(
      'status, sealed, opened_on, closed_on, items(name, brand, purchase_date, store_name), coverages(starts_on, ends_on), claim_events(status, note, deleted_at)',
    )
    .eq('id', claim_id)
    .is('deleted_at', null)
    .maybeSingle();
  if (found.error) {
    logProblem(requestId, `ai-complaint-draft read failed: ${found.error.code}`);
    return fail('internal', requestId);
  }
  if (!found.data) return fail('not_found', requestId);
  // One claim has one item and at most one coverage
  const claim = found.data as unknown as {
    status: string;
    sealed: string | null;
    opened_on: string;
    closed_on: string | null;
    items: {
      name: string;
      brand: string | null;
      purchase_date: string | null;
      store_name: string | null;
    };
    coverages: { starts_on: string; ends_on: string } | null;
    claim_events: { status: string; note: string | null; deleted_at: string | null }[];
  };
  // An extra-private thing's words are locked on the person's phones: nothing here to write from
  if (claim.sealed) return fail('not_found', requestId);
  if (claim.status !== 'rejected') {
    return fail('invalid_request', requestId, { fields: { claim_id: 'Not a refused claim' } });
  }

  const db = admin();
  const { data: start, error } = await db.rpc('ai_start', {
    uid: me.user.id,
    ai_model: config.model,
    what: 'complaint_draft',
  });
  if (error) {
    logProblem(requestId, `ai_start failed: ${error.code}`);
    return fail('internal', requestId);
  }
  // Refusals the app words itself: 200 with an outcome
  if (start.outcome !== 'ok') {
    return json({ outcome: start.outcome, usage: await usage() }, requestId);
  }
  const finish = (why: string | null, tokensIn: number | null, tokensOut: number | null) =>
    db.rpc('ai_finish', {
      job: start.job,
      problem: why,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
    });
  const l = wishes.language;
  const facts: LetterFacts = {
    thing: claim.items.name,
    brand: claim.items.brand,
    bought_on: day(claim.items.purchase_date, l),
    shop: claim.items.store_name,
    warranty: claim.coverages && {
      from: day(claim.coverages.starts_on, l)!,
      last_day: day(claim.coverages.ends_on, l)!,
    },
    problem,
    claimed_on: day(claim.opened_on, l)!,
    refused_on: day(claim.closed_on, l),
    reason_given:
      claim.claim_events.find((e) => e.status === 'rejected' && e.note && !e.deleted_at)?.note ??
      null,
  };
  try {
    const said = await writeLetter(config, facts, wishes, fetcher);
    await finish(null, said.tokensIn, said.tokensOut);
    return json({ outcome: 'ok', letter: said.value, usage: await usage() }, requestId);
  } catch (e) {
    const why = e instanceof AiError ? e.message : 'internal';
    logProblem(requestId, `ai-complaint-draft: ${why}`);
    await finish(why, null, null);
    return json({ outcome: 'failed', usage: await usage() }, requestId);
  }
}

if (import.meta.main) serve('ai-complaint-draft', (req) => handle(req, aiConfig()));
