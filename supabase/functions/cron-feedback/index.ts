// POST /cron-feedback (03_API_DESIGN.md section 11; FR-SET-6), called by the database every five
// minutes: emails the team the feedback that has come in, from the app and the website.
import type { SupabaseClient } from '@supabase/supabase-js';
import { type EmailConfig, emailConfig, sendEmail } from '../_shared/email.ts';
import { type Feedback, feedbackEmail } from '../_shared/feedbackMail.ts';
import { fail, json, newRequestId, sameSecret } from '../_shared/http.ts';
import { logProblem, serve } from '../_shared/log.ts';
import { adminClient } from '../_shared/supabase.ts';

export async function handle(
  req: Request,
  secret: string | undefined,
  config: EmailConfig | null,
  /** The team's address (FEEDBACK_EMAIL). Until it is set, messages wait. */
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
  const list = data as Feedback[];
  if (!list.length) return json({ sent: 0 }, requestId);
  let how = await sendEmail(config, feedbackEmail(list, to, config.siteUrl), fetcher);
  // A reply address the sender won't take must not keep the message from the team
  if (how === 'refused') {
    const plain = feedbackEmail(list, to, config.siteUrl);
    how = await sendEmail(
      config,
      { ...plain, replyTo: undefined, once: `${plain.once}/plain` },
      fetcher,
    );
  }
  // Still in the admin panel, and tried again in five minutes
  if (how !== 'sent') return json({ sent: 0 }, requestId);
  const marked = await db.rpc('feedback_mailed', { ids: list.map((f) => f.id) });
  if (marked.error) {
    logProblem(requestId, `feedback_mailed failed: ${marked.error.code}`);
    return fail('internal', requestId);
  }
  return json({ sent: list.length }, requestId);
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
