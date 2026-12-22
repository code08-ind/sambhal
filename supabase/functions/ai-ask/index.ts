// GET and POST /ai-ask (03_API_DESIGN.md section 6.2; FR-CLM-6). GET: is it on, and how many questions
// are left this month. POST { item_id, question, document_ids }: an answer from that item's own papers.
// Files come from the backup storage. Neither the question nor the answer is kept.
import { logProblem, serve } from '../_shared/log.ts';
import { encodeBase64 } from '@std/encoding/base64';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { type AiConfig, aiConfig, AiError } from '../_shared/ai.ts';
import { ask, type Cover, type Paper, typedTerms } from '../_shared/ask.ts';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { tooMany } from '../_shared/rate.ts';
import { fieldErrors } from '../_shared/schemas.ts';
import { downloadUrl, type StorageConfig, storageConfig } from '../_shared/storage.ts';
import { adminClient, userClient } from '../_shared/supabase.ts';

/** The AI takes 20 MB for the whole request, and base64 adds a third */
const MAX_BYTES = 12 * 1024 * 1024;
const FILE_TIMEOUT_MS = 20_000;
const body = z.object({
  item_id: z.uuid(),
  question: z.string().trim().min(3).max(500),
  document_ids: z.array(z.uuid()).max(5).default([]),
});
/** The ones most likely to have the terms first, in case not all fit */
const ORDER = ['warranty_card', 'policy', 'manual', 'certificate', 'invoice', 'other', 'photo'];

interface Doc {
  id: string;
  kind: string;
  file_key: string;
  mime_type: string;
  bytes: number;
}

export async function fetchPapers(
  storage: StorageConfig,
  docs: readonly Doc[],
  fetcher: typeof fetch,
): Promise<Paper[]> {
  let room = MAX_BYTES;
  const fits = [...docs]
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
    .filter((d) => d.bytes <= room && (room -= d.bytes) >= 0);
  return Promise.all(
    fits.map(async (d) => {
      const res = await fetcher(await downloadUrl(storage, d.file_key, d.mime_type, d.id), {
        signal: AbortSignal.timeout(FILE_TIMEOUT_MS),
      });
      if (!res.ok) throw new AiError(`storage_${res.status}`);
      const base64 = encodeBase64(new Uint8Array(await res.arrayBuffer()));
      return { id: d.id, kind: d.kind, mime: d.mime_type, base64 };
    }),
  );
}

export async function handle(
  req: Request,
  config: AiConfig | null,
  storage: StorageConfig | null,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'GET' && req.method !== 'POST') return fail('method_not_allowed', requestId);
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  const usage = async () =>
    (await supabase.rpc('ai_usage', { what: 'qa' })).data as { used: number; limit: number };
  if (req.method === 'GET') {
    return json({ available: config !== null, ...(config ? await usage() : {}) }, requestId);
  }
  if (!config) return fail('not_found', requestId);
  const over = await tooMany(supabase, 'ai-ask', requestId);
  if (over) return over;

  const { data: me, error: who } = await supabase.auth.getUser();
  if (who || !me.user) return fail('unauthenticated', requestId);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));
  const { item_id, question, document_ids } = parsed.data;

  // Read as the user: row-level security decides what may be asked about
  const [item, covers, docs] = await Promise.all([
    supabase
      .from('items')
      .select('name, brand, model, purchase_date, sealed')
      .eq('id', item_id)
      .is('deleted_at', null)
      .maybeSingle(),
    supabase
      .from('coverages')
      .select('kind, part_name, starts_on, ends_on, terms_text')
      .eq('item_id', item_id)
      .is('deleted_at', null)
      .neq('kind', 'return_window'),
    supabase
      .from('documents')
      .select('id, kind, file_key, mime_type, bytes')
      .eq('item_id', item_id)
      .in('id', document_ids)
      .eq('upload_state', 'uploaded')
      .is('deleted_at', null),
  ]);
  const problem = item.error ?? covers.error ?? docs.error;
  if (problem) {
    logProblem(requestId, `ai-ask read failed: ${problem.code}`);
    return fail('internal', requestId);
  }
  // An extra-private thing's words and bills are locked on the person's phones: the AI can't read them
  if (!item.data || item.data.sealed) return fail('not_found', requestId);
  const cover = covers.data as Cover[];
  const files = storage ? (docs.data as Doc[]) : [];
  // Refusals the app words itself: 200 with an outcome. Nothing to read costs nothing.
  if (!files.length && !typedTerms(cover)) {
    return json({ outcome: 'no_papers', usage: await usage() }, requestId);
  }

  const db = admin();
  const { data: start, error } = await db.rpc('ai_start', {
    uid: me.user.id,
    ai_model: config.model,
    what: 'qa',
  });
  if (error) {
    logProblem(requestId, `ai_start failed: ${error.code}`);
    return fail('internal', requestId);
  }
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
  try {
    const papers = storage ? await fetchPapers(storage, files, fetcher) : [];
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const facts = { ...item.data, covers: cover };
    const said = await ask(config, question, facts, papers, today, fetcher);
    await finish(null, said.tokensIn, said.tokensOut);
    return json(
      { outcome: 'ok', job: start.job, answer: said.value, usage: await usage() },
      requestId,
    );
  } catch (e) {
    const why = e instanceof AiError ? e.message : 'internal';
    logProblem(requestId, `ai-ask: ${why}`);
    await finish(why, null, null);
    return json({ outcome: 'failed', usage: await usage() }, requestId);
  }
}

if (import.meta.main) serve('ai-ask', (req) => handle(req, aiConfig(), storageConfig()));
