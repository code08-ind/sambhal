// Calls a minute for one person (03_API_DESIGN.md section 2.4). The numbers are in the database's
// rate_take: far above real use, against a runaway or hostile client.
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail } from './http.ts';
import { logProblem } from './log.ts';
import { PG_FORBIDDEN } from './supabase.ts';

/** Counts this call. Seconds to wait when there were too many, else 0. */
export async function secondsToWait(
  supabase: SupabaseClient,
  what: string,
  requestId: string,
): Promise<number> {
  const { data, error } = await supabase.rpc('rate_take', { what });
  // A count that fails stops nobody. A token that isn't good any more is the function's to refuse.
  if (error && error.code !== PG_FORBIDDEN && !error.code?.startsWith('PGRST30')) {
    logProblem(requestId, `rate_take failed: ${error.code}`);
  }
  return error ? 0 : Number(data) || 0;
}

/** The answer to send instead when there were too many calls, else null */
export async function tooMany(
  supabase: SupabaseClient,
  what: string,
  requestId: string,
): Promise<Response | null> {
  const wait = await secondsToWait(supabase, what, requestId);
  if (!wait) return null;
  const res = fail('rate_limited', requestId, { retry_after: wait });
  res.headers.set('Retry-After', String(wait));
  return res;
}
