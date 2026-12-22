// POST /sync-push: apply a device's local changes (03_API_DESIGN.md section 4.1).
import { logProblem, serve } from '../_shared/log.ts';
import { MIN_APP_VERSION, MIN_SCHEMA_VERSION } from '../_shared/config.ts';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { tooMany } from '../_shared/rate.ts';
import { fieldErrors, pushBody } from '../_shared/schemas.ts';
import { PG_FORBIDDEN, userClient } from '../_shared/supabase.ts';

export async function handler(req: Request): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);

  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  const over = await tooMany(supabase, 'sync-push', requestId);
  if (over) return over;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail('invalid_request', requestId, { fields: { '(body)': 'Body must be JSON' } });
  }
  const parsed = pushBody.safeParse(raw);
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));

  if (parsed.data.schema_version < MIN_SCHEMA_VERSION) {
    return fail('upgrade_required', requestId, { min_version: MIN_APP_VERSION });
  }

  const { data, error } = await supabase.rpc('sync_push', { changes: parsed.data.changes });
  if (error) {
    if (error.code === PG_FORBIDDEN || error.code === 'PGRST301')
      return fail('unauthenticated', requestId);
    logProblem(requestId, `sync_push failed: ${error.code}`);
    return fail('internal', requestId);
  }
  return json(data, requestId);
}

if (import.meta.main) serve('sync-push', handler);
