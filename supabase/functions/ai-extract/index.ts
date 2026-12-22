// GET and POST /ai-extract (03_API_DESIGN.md section 6.1; FR-CAP-7). GET: is AI reading on, and how
// many readings are left this month. POST with a bill's file as the body: reads it. The file goes
// straight to the AI and is not kept; nothing is saved to the user's items.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { encodeBase64 } from '@std/encoding/base64';
import { type AiConfig, aiConfig, AiError, extract } from '../_shared/ai.ts';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { tooMany } from '../_shared/rate.ts';
import { adminClient, userClient } from '../_shared/supabase.ts';
import { BILL_MIMES } from '../_shared/whatsapp.ts';

/** The AI takes 20 MB for the whole request, and base64 adds a third */
const MAX_BYTES = 10 * 1024 * 1024;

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

  const usage = async () =>
    (await supabase.rpc('ai_usage')).data as { used: number; limit: number };
  if (req.method === 'GET') {
    return json({ available: config !== null, ...(config ? await usage() : {}) }, requestId);
  }
  if (!config) return fail('not_found', requestId);
  const over = await tooMany(supabase, 'ai-extract', requestId);
  if (over) return over;

  // The database checks the token, not only its contents, before the file is read or anything is spent
  const { data: me, error: who } = await supabase.auth.getUser();
  if (who || !me.user) return fail('unauthenticated', requestId);
  const mime = req.headers.get('Content-Type')?.split(';')[0]?.trim() ?? '';
  if (!BILL_MIMES.includes(mime)) {
    return fail('invalid_request', requestId, { fields: { 'Content-Type': 'Not a PDF or photo' } });
  }
  if (Number(req.headers.get('Content-Length') ?? 0) > MAX_BYTES)
    return fail('too_large', requestId);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > MAX_BYTES) return fail('too_large', requestId);
  if (!bytes.length) return fail('invalid_request', requestId);

  const db = admin();
  const { data: start, error } = await db.rpc('ai_start', {
    uid: me.user.id,
    ai_model: config.model,
  });
  if (error) {
    logProblem(requestId, `ai_start failed: ${error.code}`);
    return fail('internal', requestId);
  }
  // Refusals the app words itself: 200 with an outcome
  if (start.outcome !== 'ok') {
    return json({ outcome: start.outcome, usage: await usage() }, requestId);
  }

  const finish = (problem: string | null, tokensIn: number | null, tokensOut: number | null) =>
    db.rpc('ai_finish', {
      job: start.job,
      problem,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
    });
  try {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const { reading, tokensIn, tokensOut } = await extract(
      config,
      { mime, base64: encodeBase64(bytes) },
      today,
      fetcher,
    );
    await finish(null, tokensIn, tokensOut);
    return json({ outcome: 'ok', fields: reading, usage: await usage() }, requestId);
  } catch (e) {
    const problem = e instanceof AiError ? e.message : 'internal';
    logProblem(requestId, `ai-extract: ${problem}`);
    await finish(problem, null, null);
    return json({ outcome: 'failed', usage: await usage() }, requestId);
  }
}

if (import.meta.main) serve('ai-extract', (req) => handle(req, aiConfig()));
