// POST /files-complete { document_id } (03_API_DESIGN.md section 5.2): looks whether the whole file is
// in storage, and only then says so on the document, which tells every other phone.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { fail, json, newRequestId, withCors } from '../_shared/http.ts';
import { fieldErrors } from '../_shared/schemas.ts';
import { hasFile, type StorageConfig, storageConfig } from '../_shared/storage.ts';
import { adminClient, userClient } from '../_shared/supabase.ts';

const body = z.object({ document_id: z.uuid() });

export async function handle(
  req: Request,
  config: StorageConfig | null,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  if (!config) return fail('not_found', requestId);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));

  // Read as the user: row-level security decides whose document it is. Saying that a file arrived
  // is harmless from anyone who can see it, since storage is asked.
  const { data: doc, error } = await supabase
    .from('documents')
    .select('id, file_key, bytes, sha256, upload_state')
    .eq('id', parsed.data.document_id)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) return fail(error.code === 'PGRST301' ? 'unauthenticated' : 'internal', requestId);
  if (!doc) return fail('not_found', requestId);
  if (doc.upload_state === 'uploaded') return json({ uploaded: true }, requestId);

  try {
    if (!(await hasFile(config, doc, fetcher))) return json({ uploaded: false }, requestId);
  } catch (e) {
    logProblem(requestId, e instanceof Error ? e.message : 'storage failed');
    return fail('internal', requestId);
  }
  const done = await admin().rpc('file_upload_done', { doc: doc.id, key: doc.file_key });
  if (done.error) {
    logProblem(requestId, `file_upload_done failed: ${done.error.code}`);
    return fail('internal', requestId);
  }
  return json({ uploaded: done.data === true }, requestId);
}

if (import.meta.main)
  serve(
    'files-complete',
    withCors((req) => handle(req, storageConfig())),
  );
