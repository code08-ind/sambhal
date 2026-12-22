// GET /sync-pull?since=<seq>&limit=500[&vault_id=<uuid>]: rows changed after `since`
// (03_API_DESIGN.md section 4.2). With vault_id, returns that vault from the start: the device
// calls this for each vault listed in `joined_vaults`.
import { logProblem, serve } from '../_shared/log.ts';
import { MIN_APP_VERSION, MIN_SCHEMA_VERSION } from '../_shared/config.ts';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { tooMany } from '../_shared/rate.ts';
import { fieldErrors, pullQuery } from '../_shared/schemas.ts';
import { PG_FORBIDDEN, userClient } from '../_shared/supabase.ts';

export async function handler(req: Request): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'GET') return fail('method_not_allowed', requestId);

  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  const over = await tooMany(supabase, 'sync-pull', requestId);
  if (over) return over;

  const params = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = pullQuery.safeParse(params);
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));
  const { since, limit, vault_id, schema_version } = parsed.data;

  if (schema_version !== undefined && schema_version < MIN_SCHEMA_VERSION) {
    return fail('upgrade_required', requestId, { min_version: MIN_APP_VERSION });
  }

  const { data, error } = await supabase.rpc('sync_pull', {
    since,
    lim: limit,
    only_vault: vault_id ?? null,
  });
  if (error) {
    if (error.code === PG_FORBIDDEN) {
      // Signed out, or asking for a vault the caller is not in
      return vault_id ? fail('forbidden', requestId) : fail('unauthenticated', requestId);
    }
    if (error.code === 'PGRST301') return fail('unauthenticated', requestId);
    logProblem(requestId, `sync_pull failed: ${error.code}`);
    return fail('internal', requestId);
  }
  return json(data, requestId);
}

if (import.meta.main) serve('sync-pull', handler);
