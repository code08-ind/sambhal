// POST /cron-files, called by the database every hour: deletes the files in files_to_delete from
// storage (purged bills, deleted accounts, uploads nobody finished). One that fails stays on the list.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, json, newRequestId, sameSecret } from '../_shared/http.ts';
import { removeFile, type StorageConfig, storageConfig } from '../_shared/storage.ts';
import { adminClient } from '../_shared/supabase.ts';

const AT_ONCE = 10;

export async function handle(
  req: Request,
  secret: string | undefined,
  config: StorageConfig | null,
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
  const { data, error } = await db.rpc('files_to_remove');
  if (error) {
    logProblem(requestId, `files_to_remove failed: ${error.code}`);
    return fail('internal', requestId);
  }
  const keys = data as string[];
  let removed = 0;
  for (let i = 0; i < keys.length; i += AT_ONCE) {
    const batch = keys.slice(i, i + AT_ONCE);
    const ok = await Promise.all(
      batch.map((key) => removeFile(config, key, fetcher).catch(() => false)),
    );
    const gone = batch.filter((_, n) => ok[n]);
    if (!gone.length) break; // storage is down: the next run tries again
    const marked = await db.rpc('files_removed', { keys: gone });
    if (marked.error) {
      logProblem(requestId, `files_removed failed: ${marked.error.code}`);
      return fail('internal', requestId);
    }
    removed += gone.length;
  }
  if (removed < keys.length) logProblem(requestId, `${keys.length - removed} files stay`);
  return json({ removed, left: keys.length - removed }, requestId);
}

if (import.meta.main)
  serve('cron-files', (req) => handle(req, Deno.env.get('CRON_SECRET'), storageConfig()));
