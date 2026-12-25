// GET and POST /message-settings (03_API_DESIGN.md section 10.6). GET: what can be sent at all yet, and
// the caller's choices. POST { sample: true }: their own monthly summary now, to their own address.
// Choices are changed with rpc('message_prefs_set').
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { type Digest, digestEmail, oneClickUrl } from '../_shared/digest.ts';
import { type EmailConfig, emailConfig, sendEmail } from '../_shared/email.ts';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { tooMany } from '../_shared/rate.ts';
import { adminClient, userClient } from '../_shared/supabase.ts';
import { whatsappRemindersOn } from '../_shared/whatsapp.ts';

export async function handle(
  req: Request,
  email: EmailConfig | null,
  whatsapp: boolean,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'GET' && req.method !== 'POST') return fail('method_not_allowed', requestId);
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);

  if (req.method === 'GET') {
    const { data, error } = await supabase.rpc('message_prefs_get');
    if (error || !data)
      return fail(!error || error.code === 'PGRST301' ? 'unauthenticated' : 'internal', requestId);
    const { allowed, wa_allowed, wa_left, email: address, ...choices } = data;
    return json(
      {
        // `paid_only`: it is on, but not on this person's plan
        email: {
          available: email !== null && allowed,
          paid_only: email !== null && !allowed,
          address,
        },
        // `left`: tries, on the free plan. Null: as many as there are.
        whatsapp: {
          available: whatsapp && wa_allowed,
          paid_only: whatsapp && !wa_allowed,
          left: wa_left,
        },
        ...choices,
      },
      requestId,
    );
  }

  if (!email) return fail('not_found', requestId);
  const over = await tooMany(supabase, 'message-settings', requestId);
  if (over) return over;
  const body = z.object({ sample: z.literal(true) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return fail('invalid_request', requestId);
  const { data: me, error: who } = await supabase.auth.getUser();
  if (who || !me.user) return fail('unauthenticated', requestId);
  const { data: prefs } = await supabase.rpc('message_prefs_get');
  if (!prefs?.allowed) return fail('forbidden', requestId);
  const { data, error } = await admin().rpc('digest_sample', { uid: me.user.id });
  if (error) {
    logProblem(requestId, `digest_sample failed: ${error.code}`);
    return fail('internal', requestId);
  }
  const d = (data as Digest[])[0];
  // Asked a moment ago
  if (!d) return json({ outcome: 'wait' }, requestId);
  const how = await sendEmail(
    email,
    { ...digestEmail(d, email.siteUrl, oneClickUrl(d.stop_token)), once: crypto.randomUUID() },
    fetcher,
  );
  return json({ outcome: how === 'sent' ? 'sent' : 'failed' }, requestId);
}

if (import.meta.main)
  serve('message-settings', (req) => handle(req, emailConfig(), whatsappRemindersOn() !== null));
