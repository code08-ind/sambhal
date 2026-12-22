// POST /email-stop?t=<token>: the "Unsubscribe" button of mail apps (RFC 8058). No log-in: the token is
// in the person's own email. A GET does nothing, because mail scanners open every link. The link in the
// email itself goes to the website's page, which asks first.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { adminClient } from '../_shared/supabase.ts';

export async function handle(
  req: Request,
  admin: () => SupabaseClient = adminClient,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  const token = new URL(req.url).searchParams.get('t') ?? '';
  if (!/^[0-9a-f]{48}$/.test(token)) return fail('not_found', requestId);
  const { data, error } = await admin().rpc('digest_stop', { token });
  if (error) {
    logProblem(requestId, `digest_stop failed: ${error.code}`);
    return fail('internal', requestId);
  }
  return data ? json({ stopped: true }, requestId) : fail('not_found', requestId);
}

if (import.meta.main) serve('email-stop', (req) => handle(req));
