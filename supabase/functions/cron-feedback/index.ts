// POST /cron-feedback (03_API_DESIGN.md section 11; FR-SET-6), called by the database every five
// minutes: emails the team the feedback that has come in, from the app and the website, and their ticket
// number to those who left an address.
import type { SupabaseClient } from '@supabase/supabase-js';
import { type EmailConfig, emailConfig, sendEmail } from '../_shared/email.ts';
import { type Copy, copyEmail } from '../_shared/feedbackCopy.ts';
import { type Feedback, feedbackEmail } from '../_shared/feedbackMail.ts';
import { fail, json, newRequestId, sameSecret } from '../_shared/http.ts';
import { logProblem, serve } from '../_shared/log.ts';
import { adminClient } from '../_shared/supabase.ts';

export async function handle(
  req: Request,
  secret: string | undefined,
  config: EmailConfig | null,
  /** The team's address (FEEDBACK_EMAIL), which nobody else may see: it is never in an answer, a log
   * or the code. Until it is set, messages wait. */
  to: string | undefined,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (!secret || !config || !to) return fail('not_found', requestId);
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (!sameSecret(req.headers.get('X-Cron-Secret') ?? '', secret)) {
    return fail('unauthenticated', requestId);
  }
  const db = admin();
  const { data, error } = await db.rpc('feedback_to_mail');
  if (error) {
    logProblem(requestId, `feedback_to_mail failed: ${error.code}`);
    return fail('internal', requestId);
  }
  const copies = await sendCopies(db, config, requestId, fetcher);
  const list = data as Feedback[];
  if (!list.length) return json({ sent: 0, copies }, requestId);
  const how = await sendEmail(config, feedbackEmail(list, to, config.siteUrl), fetcher);
  // Still in the admin panel, and tried again in five minutes
  if (how !== 'sent') return json({ sent: 0, copies }, requestId);
  const marked = await db.rpc('feedback_mailed', { ids: list.map((f) => f.id) });
  if (marked.error) {
    logProblem(requestId, `feedback_mailed failed: ${marked.error.code}`);
    return fail('internal', requestId);
  }
  return json({ sent: list.length, copies }, requestId);
}

/** To whoever wrote and left an address: their ticket number. How many went. */
async function sendCopies(
  db: SupabaseClient,
  config: EmailConfig,
  requestId: string,
  fetcher: typeof fetch,
): Promise<number> {
  const { data, error } = await db.rpc('feedback_to_copy');
  if (error) {
    logProblem(requestId, `feedback_to_copy failed: ${error.code}`);
    return 0;
  }
  let sent = 0;
  for (const f of (data ?? []) as Copy[]) {
    const how = await sendEmail(config, copyEmail(f, config.siteUrl), fetcher);
    // An outage: the rest wait for the next round too
    if (how === 'retry') break;
    if (how === 'sent') sent++;
    // One that will never go is marked too, or it would be tried for ever
    const marked = await db.rpc('feedback_copied', { id: f.id });
    if (marked.error) {
      logProblem(requestId, `feedback_copied failed: ${marked.error.code}`);
      break;
    }
  }
  return sent;
}

if (import.meta.main)
  serve('cron-feedback', (req) =>
    handle(
      req,
      Deno.env.get('CRON_SECRET')?.trim() || undefined,
      emailConfig(),
      Deno.env.get('FEEDBACK_EMAIL')?.trim() || undefined,
    ),
  );
