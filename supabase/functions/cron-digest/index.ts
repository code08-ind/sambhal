// POST /cron-digest (03_API_DESIGN.md section 11; FR-REM-6), called by the database every hour of the
// 1st and 2nd: sends the monthly summary to those who turned it on.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { type Digest, digestEmail, isEmpty, oneClickUrl } from '../_shared/digest.ts';
import { type EmailConfig, emailConfig, sendEmail } from '../_shared/email.ts';
import { fail, json, newRequestId, sameSecret } from '../_shared/http.ts';
import { adminClient } from '../_shared/supabase.ts';

const BATCH = 50;
/** Well inside the time a function may run; the rest goes out with the next hour */
const MAX_MS = 45_000;

export async function handle(
  req: Request,
  secret: string | undefined,
  config: EmailConfig | null,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (!secret || !config) return fail('not_found', requestId);
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (!sameSecret(req.headers.get('X-Cron-Secret') ?? '', secret)) {
    return fail('unauthenticated', requestId);
  }
  const db = admin();
  const started = Date.now();
  const count = { sent: 0, empty: 0, retry: 0, refused: 0 };
  while (Date.now() - started < MAX_MS) {
    const { data, error } = await db.rpc('claim_digests', { most: BATCH });
    if (error) {
      logProblem(requestId, `claim_digests failed: ${error.code}`);
      return fail('internal', requestId);
    }
    const people = data as Digest[];
    const done: string[] = [];
    for (const d of people) {
      // Senders take a few a second: one after the other keeps to that
      const how = isEmpty(d.contents)
        ? ('empty' as const)
        : await sendEmail(
            config,
            {
              ...digestEmail(d, config.siteUrl, oneClickUrl(d.stop_token)),
              once: `digest/${d.user_id}/${d.today.slice(0, 7)}`,
            },
            fetcher,
          );
      count[how]++;
      if (how !== 'retry') done.push(d.user_id);
    }
    if (done.length) {
      const marked = await db.rpc('digests_done', { people: done });
      if (marked.error) {
        logProblem(requestId, `digests_done failed: ${marked.error.code}`);
        return fail('internal', requestId);
      }
    }
    if (people.length < BATCH) break;
  }
  return json(count, requestId);
}

if (import.meta.main)
  serve('cron-digest', (req) =>
    handle(req, Deno.env.get('CRON_SECRET')?.trim() || undefined, emailConfig()),
  );
